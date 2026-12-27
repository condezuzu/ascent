// «MI AÑO» (28/11, galería 28): el resumen del año en la app, por el mismo camino que el dueño antes del 25/12 (el
// enlace ascent://mi-anio?antes=1, que en la vista web es /mi-anio?antes=1).
//
// Cuenta descartable, en la vista web de la nativa (:8090). Lo que la base deja escribir va de verdad: los días de
// este año (con la racha de cada uno y una caída de rango), las marcas y la rutina con pierna el jueves. Lo que no se
// puede sembrar se agrega a la respuesta, y es un sustituto: las sesiones del año (solo se crea la de hoy), el alta en
// marzo (el perfil nace hoy), y cuatro amigos con su fuerza y su año. Los pasos no están: la web no tiene Salud.
// Recorre las láminas tocando, deja fotos en capturas/mi-anio/ y compara «Fuiste» con los días sembrados.
//
//   node --env-file=.env.local supabase/probar-mi-anio.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(10);
const AQUI = dirname(fileURLToPath(import.meta.url));
const { restarDias, hoyISO } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'fechas.ts')).href);
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const { SITIO } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'enlace.ts')).href);
const { DEL_ANIO } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'logros.ts')).href);
const { anioALaVista } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'resumenDelAnio.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'mi-anio');
mkdirSync(SALIDA, { recursive: true });

let fallos = 0;
const chequear = (que, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`  ${bien ? 'ok  ' : 'FALLA'} ${que}${bien ? '' : `: esperado ${JSON.stringify(esperado)}, obtuve ${JSON.stringify(real)}`}`);
};

const sello = Date.now().toString(36);
const correo = `agusconde20+ascent-ma-${sello}@gmail.com`;
const clave = `Ma-${sello}-Kp3`;
const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
console.log('«Mi año»: el resumen del año, lámina por lámina');
const { error: eAlta } = await s.auth.signUp({ email: correo, password: clave });
if (eAlta) {
  console.log('No se pudo crear la cuenta:', eAlta.message);
  process.exit(1);
}
const uid = (await s.auth.getUser()).data.user.id;
await s.from('profiles').update({ username: `ma_${sello.slice(-6)}` }).eq('id', uid);

// Lunes, martes, jueves y viernes desde el 2/3 hasta ayer, salvo cada quinto día y algunos jueves (pierna).
const hoy = hoyISO();
// El año que abre el enlace, como la app: desde el 25/12 el resumen va hasta el 24 y las medallas ya las dio la base.
// Con el año escrito a mano, el 27/12 la prueba esperaba un día de más y medallas que la app ya no mira. Se siembra
// hasta ayer igual: si el resumen contara el 25/12, «Fuiste» da uno de más.
const ANIO = anioALaVista(hoy) ?? Number(hoy.slice(0, 4));
// Escrito acá y no importado: sacado del mismo archivo que la app, si el corte se rompe, la prueba se rompe igual.
const HASTA = hoy < `${ANIO}-12-25` ? hoy : `${ANIO}-12-24`;
const CERRADO = hoy >= `${ANIO}-12-25`;
const ALTA = `${ANIO}-03-02`;
const dias = [];
for (let f = ALTA, i = 0; f < hoy; f = restarDias(f, -1)) {
  const d = new Date(`${f}T12:00:00Z`).getUTCDay();
  if (![1, 2, 4, 5].includes(d)) continue;
  i++;
  if (i % 5 === 0 || (d === 4 && i % 3 === 0)) continue;
  dias.push(f);
}
// La racha de cada día: sube, y a mitad de año pierde 10 y baja de rango.
const rachaDe = (i) => (i < dias.length / 2 ? 20 + i : 10 + i);
for (let i = 0; i < dias.length; i += 50) {
  const { error } = await s.from('logs').insert(dias.slice(i, i + 50).map((fecha, k) => ({ user_id: uid, fecha, racha_del_dia: rachaDe(i + k) })));
  if (error) console.log('  aviso: logs', error.message);
}
const { error: eMarcas } = await s.from('prs').insert([
  { user_id: uid, ejercicio: 'press_banca', peso: 80, reps: 1, es_real: true, fecha: `${ANIO}-05-12` },
  { user_id: uid, ejercicio: 'peso_muerto', peso: 150, reps: 3, es_real: false, fecha: `${ANIO}-08-20` },
  { user_id: uid, ejercicio: 'sentadilla', peso: 120, reps: 2, es_real: false, fecha: `${ANIO}-10-03` },
]);
if (eMarcas) console.log('  aviso: marcas', eMarcas.message);
const ej = (ejercicio, series) => ({ ejercicio, series });
const SEMANA = [[], [ej('press_banca', 4)], [ej('peso_muerto', 3)], [], [ej('sentadilla', 4)], [ej('curl_barra', 3)], []];
await s.rpc('guardar_rutina', { p_id: null, p_nombre: 'Prueba', p_dias: SEMANA.map((e) => ({ descanso: !e.length, ejercicios: e })) });

// Las sesiones del año (sustituto): lo de cada día de la semana, con los kilos subiendo, a las 19:10, 65 minutos.
const delResumen = dias.filter((f) => f <= HASTA);
const sesiones = delResumen.map((fecha, i) => {
  const d = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  const sube = Math.floor(i / 4);
  const bloques = {
    1: [{ ejercicio: 'press_banca', series: 4, pesos: Array(4).fill(55 + sube), reps: [6, 6, 6, 6], carga: 'total' }],
    2: [{ ejercicio: 'peso_muerto', series: 3, pesos: Array(3).fill(100 + sube), reps: [5, 5, 5], carga: 'total' }],
    4: [{ ejercicio: 'sentadilla', series: 4, pesos: Array(4).fill(80 + sube), reps: [6, 6, 6, 6], carga: 'total' }],
    5: [{ ejercicio: 'curl_barra', series: 3, pesos: [30, 30, 30], reps: [10, 10, 10], carga: 'total' }],
  }[d];
  const inicio = new Date(`${fecha}T22:10:00Z`);
  return { bloques, copiada: false, inicio: inicio.toISOString(), fin: new Date(inicio.getTime() + 65 * 60000).toISOString(), estado: 'terminada', logs: { fecha } };
});
const AMIGOS = [
  { id: 'a1', username: 'martina', total: 420, dots: 290, kg: [110, 170, 140], dias: 171, tocaban: 211, cumplidos: 171 },
  { id: 'a2', username: 'lucas', total: 380, dots: 262, kg: [100, 150, 130], dias: 162, tocaban: 210, cumplidos: 160 },
  { id: 'a3', username: 'sofia', total: 300, dots: 230, kg: [70, 130, 100], dias: 150, tocaban: 214, cumplidos: 148 },
  { id: 'a4', username: 'mateo', total: 260, dots: 180, kg: [70, 110, 80], dias: 131, tocaban: 211, cumplidos: 130 },
];

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-UY', timezoneId: 'America/Montevideo' });
// Lo que se manda al compartir: Chromium no tiene la hoja de compartir, se anota lo que le llega.
await ctx.addInitScript(() => {
  navigator.share = (d) => {
    window.__compartido = d;
    return Promise.resolve();
  };
});
// Una foto de perfil de verdad (7/12, «con tu foto»): por el mismo camino que la app, al bucket y al perfil.
const retrato = await nav.newPage({ viewport: { width: 240, height: 240 } });
await retrato.setContent('<body style="margin:0;background:radial-gradient(circle at 50% 38%,#e9b98f 0 24%,#2f4f7f 25% 60%,#16233a 61%)">');
const jpg = await retrato.screenshot({ type: 'jpeg', quality: 85 });
await retrato.close();
await s.storage.from('avatares').upload(`${uid}/avatar.jpg`, jpg, { upsert: true, contentType: 'image/jpeg' });
const avatar = `${s.storage.from('avatares').getPublicUrl(`${uid}/avatar.jpg`).data.publicUrl}?v=${sello}`;
await s.from('profiles').update({ avatar_url: avatar }).eq('id', uid);
const page = await ctx.newPage();
// La hoja muestra la imagen de este código: la de producción se le pide al servidor local.
await page.route(`${SITIO}/compartir/anio*`, async (ruta) => {
  const u = new URL(ruta.request().url());
  const r = await fetch(`http://localhost:3020${u.pathname}${u.search}`);
  return ruta.fulfill({ status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? '', 'access-control-allow-origin': '*' }, body: Buffer.from(await r.arrayBuffer()) });
});
const errores = [];
page.on('console', async (m) => {
  if (m.type() !== 'error') return;
  // React manda el aviso con %s y los datos aparte: se arma entero para saber qué fue.
  const partes = await Promise.all(m.args().map((a) => a.jsonValue().catch(() => '?')));
  let texto = String(partes[0] ?? m.text());
  for (const p of partes.slice(1)) texto = texto.replace('%s', String(p));
  errores.push(texto.slice(0, 220));
});
// Una consulta que la base rechaza: el año no se arma y la pantalla dice que no se pudo.
page.on('response', (r) => r.status() >= 400 && r.url().includes('/rest/v1/') && errores.push(`${r.status()} ${decodeURIComponent(r.url().split('/rest/v1/')[1]).slice(0, 160)}`));
const conRespuesta = async (patron, cambiar) =>
  page.route(patron, async (ruta) => {
    const r = await ruta.fetch();
    let cuerpo;
    try { cuerpo = await r.json(); } catch { return ruta.fulfill({ response: r }); }
    return ruta.fulfill({ response: r, json: cambiar(cuerpo, ruta.request().url()) });
  });
await conRespuesta('**/rest/v1/profiles*', (x, url) => (url.includes('creado') && !Array.isArray(x) ? { ...x, creado: `${ALTA}T15:00:00Z`, racha_actual: 63 } : x));
await conRespuesta('**/rest/v1/sesiones*', (x, url) => (url.includes('logs.fecha') && Array.isArray(x) ? [...x, ...sesiones] : x));
await conRespuesta('**/rest/v1/rpc/ranking_fuerza*', (x) => [
  ...(Array.isArray(x) ? x : []),
  // Yo también, con DOTS: la cuenta nueva no tiene peso anotado.
  ...[{ id: uid, username: 'yo', total: 340, dots: 240, kg: [90, 140, 110] }, ...AMIGOS].map((a) => ({
    id: a.id, username: a.username, avatar_url: null, total: a.total, dots: a.dots,
    marcas: [{ ejercicio: 'press_banca', kg: a.kg[0] }, { ejercicio: 'peso_muerto', kg: a.kg[1] }, { ejercicio: 'sentadilla', kg: a.kg[2] }],
  })),
]);
await conRespuesta('**/rest/v1/rpc/anio_de_amigos*', (x) => [...(Array.isArray(x) ? x : []), ...AMIGOS.map(({ id, dias: d, tocaban, cumplidos }) => ({ id, dias: d, tocaban, cumplidos }))]);
// Cuántos amigos: la cuenta viene en un encabezado, con los permisos de CORS de la respuesta de verdad.
await page.route('**/rest/v1/friendships*', async (ruta) => {
  if (ruta.request().method() !== 'HEAD') return ruta.fallback();
  const r = await ruta.fetch();
  return ruta.fulfill({ response: r, headers: { ...r.headers(), 'content-range': '*/4', 'access-control-expose-headers': 'Content-Range' } });
});

const ESPERA = { portada: 4800, dias: 4200, kilos: 4200, horas: 4600, progreso: 5400, marcas: 4200, pierna: 4600, favorito: 4400, amigos: 4800, racha: 7600, medallas: 4200, cierre: 2600 };
// Las medallas del año (3/12): en el adelanto, las que ya alcanzaste; cuántas, lo dice la base.
// Sustituto (5/12): la cuenta nueva alcanza una sola, y con 3 o menos «todas» no se distingue de «las 3 primeras».
const MAS_DEL_ANIO = ['marcas-10', 'marcas-25', 'toneladas-100', 'doce-meses', 'asistencia-50', 'progreso-20'];
// Cerrado el año, la base las da como ganadas (la cuenta nació después del 25/12, así que no tiene ninguna de ese año).
const conMas = (x) => (x?.progreso ? {
  ...x,
  progreso: { ...x.progreso, ...Object.fromEntries(MAS_DEL_ANIO.map((id) => [`${ANIO}-${id}`, [1, 1]])) },
  ganadas: CERRADO ? { ...x.ganadas, ...Object.fromEntries(MAS_DEL_ANIO.map((id) => [`${ANIO}-${id}`, `${ANIO}-12-25`])) } : x.ganadas,
} : x);
await conRespuesta('**/rest/v1/rpc/mis_logros*', conMas);
const misLogros = conMas((await s.rpc('mis_logros')).data);
const alcanzada = (id) => {
  const p = misLogros?.progreso?.[`${ANIO}-${id}`];
  return !!misLogros?.ganadas?.[`${ANIO}-${id}`] || (!CERRADO && !!p && Number(p[0]) >= Number(p[1]));
};
const alcanzadas = DEL_ANIO.filter((l) => alcanzada(l.id)).length;
try {
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(clave);
  await page.getByText('Entrar', { exact: true }).last().click({ timeout: 60000 });
  await page.getByRole('tab', { name: /^Stats/ }).first().waitFor({ timeout: 120000 });
  // El enlace del dueño: ascent://mi-anio?antes=1.
  await page.goto('http://localhost:8090/mi-anio?antes=1', { waitUntil: 'domcontentloaded', timeout: 240000 });
  // Las láminas pasan solas: se empieza a mirar apenas aparece la portada.
  await page.locator('[data-testid="anio-portada"]').first().waitFor({ timeout: 120000 });
  const vistas = [];
  for (let n = 0; n < 14; n++) {
    const id = await page.locator('[data-testid^="anio-"]').first().getAttribute('data-testid');
    const lamina = id?.replace(/^anio-/, '');
    if (!lamina || vistas.includes(lamina)) break;
    vistas.push(lamina);
    // Mientras entran (7/12: «durante un momento se cortan las medallas»): cuadro por cuadro, lo que se ve de cada
    // renglón tiene que quedar dentro de la lista, que recorta lo que se sale. Para abajo, solo los que entran enteros.
    if (lamina === 'medallas') {
      const lista = page.locator('[data-testid="anio-medallas-lista"]').first();
      const [peor] = await Promise.all([
        lista.evaluate(
          (l) =>
            new Promise((listo) => {
              const filas = [...l.firstElementChild.children];
              const opacidad = (el) => {
                let o = 1;
                for (let x = el; x && x !== l; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
                return o;
              };
              const ancho = filas.map(() => 0);
              const alto = filas.map(() => 0);
              const t0 = performance.now();
              const paso = () => {
                const L = l.getBoundingClientRect();
                filas.forEach((f, i) => {
                  for (const el of [f, ...f.children, ...f.querySelectorAll('svg')]) {
                    const R = el.getBoundingClientRect();
                    if (!R.width || opacidad(el) < 0.3) continue;
                    ancho[i] = Math.max(ancho[i], L.left - R.left, R.right - L.right);
                    alto[i] = Math.max(alto[i], L.top - R.top, R.bottom - L.bottom);
                  }
                });
                if (performance.now() - t0 < 4500) return requestAnimationFrame(paso);
                const L2 = l.getBoundingClientRect();
                const enteras = filas.map((f) => f.getBoundingClientRect()).map((R) => R.top >= L2.top && R.bottom <= L2.bottom);
                listo(Math.max(0, ...ancho, ...alto.filter((_, i) => enteras[i])));
              };
              paso();
            }),
        ),
        (async () => {
          for (let i = 0; i < 8; i++) {
            await lista.screenshot({ path: join(SALIDA, `medallas-entrando-${i}.png`) }).catch(() => {});
            await page.waitForTimeout(250);
          }
        })(),
      ]);
      chequear(`las medallas no se cortan mientras entran (lo más que se salió de la lista: ${peor.toFixed(1)} px)`, peor <= 0.5, true);
    } else await page.waitForTimeout(ESPERA[lamina] ?? 4000);
    await page.screenshot({ path: join(SALIDA, `${String(n + 1).padStart(2, '0')}-${lamina}.png`) });
    if (lamina === 'dias') {
      const texto = await page.locator('[data-testid="anio-dias"]').innerText();
      chequear('«Fuiste» son los días sembrados', Number(texto.split('\n').map((l) => l.trim()).find((l) => /^\d+$/.test(l))), delResumen.length);
    }
    if (lamina === 'medallas') {
      chequear('las medallas del año: cuántas, como dice la base', (await page.locator('[data-testid="anio-medallas"]').innerText()).includes(TX.anio.ganaste(alcanzadas)), true);
      // TODAS (5/12): una fila por medalla, y desplazando se llega a la última.
      const lista = page.locator('[data-testid="anio-medallas-lista"]').first();
      const [filas, ultimaALaVista] = await lista.evaluate((n) => {
        n.scrollTop = n.scrollHeight;
        const u = n.firstElementChild.lastElementChild.getBoundingClientRect(), v = n.getBoundingClientRect();
        return [n.firstElementChild.children.length, u.bottom <= v.bottom + 1 && u.top >= v.top - 1];
      });
      console.log(`  (la cuenta alcanzó ${alcanzadas})`);
      chequear('todas las del año, una fila por medalla, y desplazando se ve la última', [filas, ultimaALaVista], [alcanzadas, true]);
    }
    if (lamina === 'cierre') {
      // Compartir (5/12): manda la imagen que dibuja la web, con lo que dice esta lámina y las medallas colgadas. La vista
      // web manda el enlace; el teléfono lo baja y manda el archivo (eso no se ve acá).
      // Antes, las prendidas: sin tapar las celdas ni el botón ni salirse, también en un teléfono chico (SE).
      const tapa = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      const medir = async () => {
        await page.waitForTimeout(700);
        const cajas = async (sel) => Promise.all((await page.locator(sel).all()).map((l) => l.boundingBox()));
        const prendidas = await cajas('[data-testid^="anio-prendida-"]');
        const [celdas] = await cajas('[data-testid="anio-celdas"]');
        const [boton] = await cajas('[data-testid="anio-compartir"]');
        const { width } = page.viewportSize();
        return { cuantas: prendidas.length, tapan: prendidas.filter((c) => tapa(c, celdas) || tapa(c, boton) || c.x < 0 || c.x + c.width > width).length };
      };
      await page.locator('[data-testid="anio-prendida-0"]').waitFor({ timeout: 8000 });
      const grande = await medir();
      // El brillo pasa cada 4 s: fotos de la primera cada medio segundo, alguna tiene que ser distinta.
      const fotos = new Set();
      for (let i = 0; i < 9; i++) {
        fotos.add((await page.locator('[data-testid="anio-prendida-0"]').screenshot()).toString('base64'));
        await page.waitForTimeout(500);
      }
      await page.setViewportSize({ width: 375, height: 667 });
      const chico = await medir();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(700);
      // La hoja (7/12, galería 37): sube con la imagen tal como se manda; mientras carga dice «Preparando…» y no se toca.
      await page.locator('[data-testid="anio-compartir"]').first().click();
      const boton = page.locator('[data-testid="anio-hoja-compartir"]').first();
      await boton.waitFor({ timeout: 5000 });
      const mientras = await boton.innerText();
      await boton.getByText(TX.anio.compartir, { exact: true }).waitFor({ timeout: 45000 });
      const imagenDeLaHoja = await page.locator('[data-testid="anio-hoja-imagen"] img').first().evaluate((i) => [i.complete, i.naturalWidth]).catch(() => null);
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(SALIDA, '14-hoja-de-compartir.png') });
      chequear('la hoja sube con «Preparando…» y se prende cuando la imagen cargó', [mientras, imagenDeLaHoja], [TX.anio.preparando, [true, 1080]]);
      await boton.click();
      await page.waitForTimeout(800);
      const mandado = await page.evaluate(() => window.__compartido ?? null);
      const enlace = mandado?.url ? new URL(mandado.url) : null;
      const datos = enlace ? JSON.parse(enlace.searchParams.get('d')) : null;
      const pantalla = (await page.locator('[data-testid="anio-cierre"]').innerText()).split('\n').map((l) => l.trim()).filter(Boolean);
      // La ruta es la de este código: se le pide al servidor local, no a producción.
      const local = enlace ? await fetch(`http://localhost:3020${enlace.pathname}${enlace.search}`) : null;
      const PESO = { origen: 0, galaxia: 1, estrella: 2, planeta: 3, luna: 4 };
      const esperadas = DEL_ANIO.filter((l) => alcanzada(l.id))
        .sort((a, b) => PESO[a.material] - PESO[b.material]).slice(0, 5).map((l) => `${ANIO}-${l.id}`);
      chequear('Compartir manda la imagen de la web, con lo que dice el cierre y las de más valor colgadas', [
        enlace && `${enlace.origin}${enlace.pathname}`, local?.status, local?.headers.get('content-type'), !!mandado?.text,
        pantalla.includes(datos?.dias), !!datos?.celdas.length && datos.celdas.every((c) => pantalla.includes(c.valor)), datos?.medallas,
      ], [`${SITIO}/compartir/anio`, 200, 'image/png', true, true, true, esperadas]);
      chequear(`Las medallas prendidas del cierre son las que se mandan, brillan y no tapan nada (en el SE salen ${chico.cuantas})`, [grande.cuantas, grande.tapan, chico.tapan, fotos.size > 1], [datos?.medallas.length, 0, 0, true]);
      const png = local?.ok ? Buffer.from(await local.arrayBuffer()) : null;
      if (png) writeFileSync(join(SALIDA, '13-imagen-compartida.png'), png);
      // Tu nombre y tu foto (7/12): van en el enlace, y la foto cambia la imagen (sin ella, la inicial).
      const sinFoto = new URL(enlace ?? SITIO);
      sinFoto.searchParams.set('d', JSON.stringify({ ...datos, foto: null }));
      const otra = enlace ? Buffer.from(await (await fetch(`http://localhost:3020${sinFoto.pathname}${sinFoto.search}`)).arrayBuffer()) : null;
      chequear('la imagen dice tu nombre y lleva tu foto de perfil', [datos?.nombre, datos?.foto, !!png && !!otra && !png.equals(otra)], [`ma_${sello.slice(-6)}`, avatar, true]);
      await page.locator('[data-testid="anio-hoja-cerrar"]').first().click();
      await page.waitForTimeout(600);
      chequear('la cruz de la hoja la cierra y deja el cierre', [await page.locator('[data-testid="anio-hoja"]').count(), await page.locator('[data-testid="anio-cierre"]').count()], [0, 1]);
      break;
    }
    // Si ya pasó sola (con la compu cargada, la espera y la foto llegan a lo que dura), tocar se saltearía la siguiente:
    // así faltó «marcas» en test:real el 2/12; con 9 s de espera en progreso pasa siempre.
    const ahora = (await page.locator('[data-testid^="anio-"]').first().getAttribute('data-testid'))?.replace(/^anio-/, '');
    if (ahora === lamina) await page.mouse.click(330, 500);
    await page.waitForTimeout(300);
  }
  console.log(`  láminas: ${vistas.join(' · ')}`);
  chequear('salen todas las que tienen datos, en orden (sin pasos: la web no tiene Salud)', vistas, [
    'portada', 'dias', 'kilos', 'horas', 'progreso', 'marcas', 'pierna', 'favorito', 'amigos', 'racha', ...(alcanzadas ? ['medallas'] : []), 'cierre',
  ]);
  // Tocar a la izquierda vuelve.
  await page.mouse.click(40, 500);
  await page.waitForTimeout(400);
  chequear('tocar a la izquierda vuelve a la anterior', await page.locator(`[data-testid="anio-${vistas[vistas.length - 2]}"]`).count(), 1);
  await page.locator('[data-testid="mi-anio-cerrar"]').first().click();
  await page.waitForTimeout(1200);
  chequear('cerrar se va', await page.locator('[data-testid="mi-anio"]').count(), 0);
  chequear('sin errores de consola', errores, []);
} catch (e) {
  fallos++;
  console.log('  FALLA ' + String(e).split('\n')[0].slice(0, 200));
  if (errores.length) console.log('  errores: ' + errores.join(' | '));
  await page.screenshot({ path: join(SALIDA, 'error.png') }).catch(() => {});
}
// Sin esto, un pedido desviado que seguía en vuelo al cerrar tiraba la sonda antes de borrar la cuenta (7/12).
await page.unrouteAll({ behavior: 'ignoreErrors' });
await nav.close();
const { error: eBorrar } = await borrarCuentaDePrueba(s);
console.log(`  ${eBorrar ? 'FALLA' : 'ok  '} cuenta borrada${eBorrar ? ': ' + eBorrar.message : ''}`);
if (eBorrar) fallos++;
process.exit(fallos ? 1 : 0);
