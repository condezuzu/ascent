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
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(10);
const AQUI = dirname(fileURLToPath(import.meta.url));
const { restarDias, hoyISO } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'fechas.ts')).href);
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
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
const ALTA = `${hoy.slice(0, 4)}-03-02`;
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
  { user_id: uid, ejercicio: 'press_banca', peso: 80, reps: 1, es_real: true, fecha: `${hoy.slice(0, 4)}-05-12` },
  { user_id: uid, ejercicio: 'peso_muerto', peso: 150, reps: 3, es_real: false, fecha: `${hoy.slice(0, 4)}-08-20` },
  { user_id: uid, ejercicio: 'sentadilla', peso: 120, reps: 2, es_real: false, fecha: `${hoy.slice(0, 4)}-10-03` },
]);
if (eMarcas) console.log('  aviso: marcas', eMarcas.message);
const ej = (ejercicio, series) => ({ ejercicio, series });
const SEMANA = [[], [ej('press_banca', 4)], [ej('peso_muerto', 3)], [], [ej('sentadilla', 4)], [ej('curl_barra', 3)], []];
await s.rpc('guardar_rutina', { p_id: null, p_nombre: 'Prueba', p_dias: SEMANA.map((e) => ({ descanso: !e.length, ejercicios: e })) });

// Las sesiones del año (sustituto): lo de cada día de la semana, con los kilos subiendo, a las 19:10, 65 minutos.
const sesiones = dias.map((fecha, i) => {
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
const page = await ctx.newPage();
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
const misLogros = (await s.rpc('mis_logros')).data;
const alcanzadas = Object.entries(misLogros?.progreso ?? {}).filter(([id, [v, m]]) => id.startsWith(`${hoy.slice(0, 4)}-`) && Number(v) >= Number(m)).length;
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
    await page.waitForTimeout(ESPERA[lamina] ?? 4000);
    await page.screenshot({ path: join(SALIDA, `${String(n + 1).padStart(2, '0')}-${lamina}.png`) });
    if (lamina === 'dias') {
      const texto = await page.locator('[data-testid="anio-dias"]').innerText();
      chequear('«Fuiste» son los días sembrados', Number(texto.split('\n').map((l) => l.trim()).find((l) => /^\d+$/.test(l))), dias.length);
    }
    if (lamina === 'medallas') {
      chequear('las medallas del año: cuántas, como dice la base', (await page.locator('[data-testid="anio-medallas"]').innerText()).includes(TX.anio.ganaste(alcanzadas)), true);
    }
    if (lamina === 'cierre') break;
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
await nav.close();
const { error: eBorrar } = await borrarCuentaDePrueba(s);
console.log(`  ${eBorrar ? 'FALLA' : 'ok  '} cuenta borrada${eBorrar ? ': ' + eBorrar.message : ''}`);
if (eBorrar) fallos++;
process.exit(fallos ? 1 : 0);
