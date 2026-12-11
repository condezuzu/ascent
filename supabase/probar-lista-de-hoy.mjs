// LA LISTA DE HOY, AL DÍA Y DONDE ESTÁS (27/11, dos cosas que contó el dueño desde el gimnasio), Y TERMINAR (1/12).
//
// 1. «Cambia la rutina, pero cuando vuelvo a entrar a la lista sigue estando la vieja.» El editor abre con lo que ya
//    estaba precargado y se toca enseguida. Con la red lenta, la lectura de las rutinas que salió al abrir llegaba
//    DESPUÉS del cambio y dejaba en el teléfono la rutina de antes; y lo precargado nunca se enteraba de lo guardado.
//    Pasaba en «Editar este día»; desde el 1/12 ese editor está solo en Stats, y se prueba ahí. Acá la lectura de
//    `mis_rutinas` tarda 4 s en llegar. (Cambiar la lista misma: `probar-cambiar-la-lista`.)
// 2. Al tocar «Terminar serie» se abre la lista: el ejercicio recién hecho tiene que quedar en el medio, y «Listo»,
//    siempre abajo y a la vista, sin desplazar.
// 3. Con todo lo de la lista hecho (desde el 5/12, también con la última serie contada sin cerrar), «Terminar» crece; tocarlo avisa «Mantén para terminar» y
//    el aviso sigue después de soltar; mantenerlo un segundo termina. Sin señal no termina, y se puede volver a intentar;
//    con la señal lenta dice «Guardando…» hasta que cierra (5/12). El llenado va de borde a borde.
//
// Vista web de la nativa (:8090), teléfono chico (390 × 667) para que la lista no entre. Cuenta descartable; la rutina
// y lo que se le quita van a la base real.
//
//   node --env-file=.env.local supabase/probar-lista-de-hoy.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(10);

const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'lista-de-hoy');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
const correo = `agusconde20+ascent-lh-${sello}@gmail.com`;
const clave = `Lh-${sello}-Kp3`;
let fallos = 0;
const chequear = (que, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`  ${bien ? 'ok  ' : 'FALLA'} ${que}${bien ? '' : `: esperado ${JSON.stringify(esperado)}, obtuve ${JSON.stringify(real)}`}`);
};

const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { error: eAlta } = await s.auth.signUp({ email: correo, password: clave });
if (eAlta) {
  console.log('No se pudo crear la cuenta:', eAlta.message);
  process.exit(1);
}
const uid = (await s.auth.getUser()).data.user.id;
await s.from('profiles').update({ username: `lh_${sello.slice(-6)}` }).eq('id', uid);
// Nueve ejercicios de una serie, todos los días: cada «Terminar serie» cierra un bloque y la lista crece rápido.
const IDS = ['sentadilla', 'press_banca', 'fondos', 'jalon', 'remo_maquina', 'pec_deck', 'press_inclinado', 'martillo', 'triceps_polea'];
const cadaDia = { descanso: false, ejercicios: IDS.map((ejercicio) => ({ ejercicio, series: 1 })) };
const { error: eRutina } = await s.rpc('guardar_rutina', { p_id: null, p_nombre: 'Larga', p_dias: Array.from({ length: 7 }, () => cadaDia) });
const NOMBRE = Object.fromEntries(((await s.from('ejercicios').select('id, nombre').in('id', IDS)).data ?? []).map((e) => [e.id, e.nombre]));
const nombres = (ids) => ids.map((id) => NOMBRE[id]);
const deHoyEnLaBase = async (dia) => ((await s.rpc('mis_rutinas')).data ?? []).find((r) => r.activa)?.dias[dia]?.ejercicios.map((e) => e.ejercicio) ?? null;

console.log('La lista de hoy, al día y donde estás');
const nav = await chromium.launch();
const page = await (await nav.newContext({ viewport: { width: 390, height: 667 }, locale: 'es-UY', timezoneId: 'America/Montevideo' })).newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));

// LA RED LENTA: la lectura llega al servidor enseguida (lee lo que hay en ese momento) y la respuesta tarda 4 s.
let lenta = false;
let alLeer = null;
await page.route((u) => u.pathname.endsWith('/rest/v1/rpc/mis_rutinas'), async (route) => {
  const r = await route.fetch().catch(() => null);
  if (!r) return route.abort().catch(() => {});
  alLeer?.();
  if (lenta) await new Promise((ok) => setTimeout(ok, 4000));
  await route.fulfill({ response: r }).catch(() => {});
});
const proximaLectura = () => new Promise((ok) => (alLeer = () => { alLeer = null; ok(); }));

const hoja = page.getByTestId('hoja').filter({ visible: true }).first();
const sigue = async () => (await hoja.getByTestId('lo-que-sigue').innerText()).split('\n').map((x) => x.trim()).filter((x) => x && x !== '⋯' && !/^\d/.test(x));
// Los ejercicios que el editor del día tiene dibujados, en orden.
const enElEditor = async (dia) => {
  const texto = await page.getByTestId(`rutina-filas-${dia}`).filter({ visible: true }).first().innerText({ timeout: 5000 }).catch(() => '');
  return Object.values(NOMBRE).filter((n) => texto.includes(n)).sort((a, b) => texto.indexOf(a) - texto.indexOf(b));
};
const abrirLista = async () => {
  await page.getByTestId('lista-de-hoy').first().click();
  await hoja.getByTestId('lo-que-sigue').waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
};
const cerrarLista = async () => {
  await hoja.getByTestId('lista-listo').click();
  await page.waitForTimeout(1200);
};
// Dónde quedó cada cosa de la hoja abierta: el desplazamiento, la fila de lo recién hecho y «Listo».
const medir = () => page.evaluate(() => {
  const hojas = [...document.querySelectorAll('[data-testid="hoja"]')].filter((n) => n.getClientRects().length);
  const h = hojas.at(-1);
  if (!h) return null;
  const lienzo = [...h.querySelectorAll('*')].find((n) => /(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1);
  const fila = h.querySelector('[data-testid="lista-reciente"]');
  const listo = h.querySelector('[data-testid="lista-listo"]');
  if (!lienzo || !fila || !listo) return { lienzo: !!lienzo, fila: !!fila, listo: !!listo };
  const L = lienzo.getBoundingClientRect(), F = fila.getBoundingClientRect(), B = listo.getBoundingClientRect();
  return {
    nombre: fila.innerText.split('\n')[0].trim(),
    // Cuánto se aparta el centro de la fila del centro de lo que se ve, en puntos.
    corrido: Math.round(F.top + F.height / 2 - (L.top + L.height / 2)),
    alFinal: lienzo.scrollTop + lienzo.clientHeight >= lienzo.scrollHeight - 1,
    desplazada: lienzo.scrollTop > 0,
    filaEntera: F.top >= L.top - 1 && F.bottom <= L.bottom + 1,
    listoFijo: !lienzo.contains(listo) && B.top >= L.bottom - 1,
    listoALaVista: B.bottom <= window.innerHeight && B.top >= 0,
  };
});

try {
  chequear('la rutina se guardó en la base real', eRutina?.message ?? null, null);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.evaluate(([u]) => localStorage.setItem(`ascent:guia:${u}`, JSON.stringify({ uid: u, recorrido: true, paso: 0, globos: ['elegir', 'series', 'descanso', 'peso', 'terminar', 'carga', 'sugerido', 'mas', 'grupo', 'stats', 'rutina', 'subir'] })), [uid]);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(clave);
  await page.getByText('Entrar', { exact: true }).last().click({ timeout: 60000 });
  await page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).last().click({ timeout: 120000 });
  await page.getByLabel(TX.inicio.sumarSerie).first().waitFor({ timeout: 90000 });
  await page.getByText(new RegExp(`^${NOMBRE.sentadilla}`)).filter({ visible: true }).first().waitFor({ timeout: 30000 });
  const HOY = await page.evaluate(() => new Date().getDay());

  // ---- 1. LA LISTA DESPUÉS DE EDITAR EN STATS ----
  const visible = (t) => page.getByText(t, { exact: true }).filter({ visible: true }).last();
  const editar = () => page.getByTestId('rutina-editar').filter({ visible: true }).first().click({ timeout: 30000 });
  const cruz = (i) => page.getByTestId(`rutina-filas-${HOY}`).filter({ visible: true }).first().getByLabel(TX.rutina.quitar).nth(i);
  await abrirLista();
  chequear('lo que sigue, antes de tocar nada: los nueve', await sigue(), nombres(IDS));
  await cerrarLista();
  await page.getByRole('tab', { name: /^Stats/ }).first().click();
  await visible(TX.stats.pestanaEntrenamiento).click({ timeout: 30000 });
  await editar();
  await page.waitForTimeout(1200);
  await cruz(0).click({ timeout: 20000 });
  await page.waitForTimeout(2500);
  await page.getByRole('tab', { name: /^Inicio/ }).first().click();
  await page.waitForTimeout(1200);
  await abrirLista();
  chequear('se quita la sentadilla de hoy: la lista queda con los otros ocho', await sigue(), nombres(IDS.slice(1)));
  await cerrarLista();

  // Desde acá la red es lenta. Se sale de la rutina y se vuelve: tiene que mostrar ya cómo quedó, sin esperar.
  lenta = true;
  await page.getByRole('tab', { name: /^Stats/ }).first().click();
  await visible(TX.stats.pestanaGeneral).click({ timeout: 30000 });
  await page.waitForTimeout(6000);
  const leyo = proximaLectura();
  await visible(TX.stats.pestanaEntrenamiento).click({ timeout: 30000 });
  await editar();
  await page.waitForTimeout(300);
  const alAbrir = await enElEditor(HOY);
  await page.screenshot({ path: join(SALIDA, '1-editor-al-volver.png') });
  chequear('al volver a la rutina, con la red lenta: abre como quedó, sin la sentadilla', alAbrir, nombres(IDS.slice(1)));

  // Y se toca enseguida, con la lectura que salió al abrir todavía en viaje: se quita el press de banca.
  await leyo;
  await cruz(Math.max(0, alAbrir.indexOf(NOMBRE.press_banca))).click({ timeout: 20000 });
  // Lo que tarda la lectura vieja en llegar, y la que se pide de nuevo después.
  await page.waitForTimeout(10000);
  const enStats = await enElEditor(HOY);
  await page.getByRole('tab', { name: /^Inicio/ }).first().click();
  await page.waitForTimeout(1200);
  await abrirLista();
  await page.screenshot({ path: join(SALIDA, '2-lista-al-volver.png') });
  chequear('se quita el press con la lectura en viaje: quedan los otros siete, en Stats y en la lista', [enStats, await sigue()], [nombres(IDS.slice(2)), nombres(IDS.slice(2))]);
  chequear('y la base quedó con el día de hoy sin la sentadilla ni el press', await deHoyEnLaBase(HOY), IDS.slice(2));
  await cerrarLista();
  lenta = false;

  // ---- 2. DONDE ESTÁS: lo recién hecho en el medio, y «Listo» fijo abajo ----
  // La sesión ya propone lo primero que queda (fondos). Cada vuelta: una serie, «Terminar serie», y la lista se abre sola.
  const medidas = [];
  for (let i = 0; i < 6; i++) {
    await page.getByLabel(TX.inicio.sumarSerie).first().click({ timeout: 30000 });
    await page.waitForTimeout(900);
    await page.getByText(TX.sesion.terminarSerie, { exact: true }).filter({ visible: true }).first().click({ timeout: 20000 });
    await hoja.getByTestId('lo-que-sigue').waitFor({ timeout: 20000 });
    await page.waitForTimeout(1200);
    medidas.push(await medir());
    if (i === 3) await page.screenshot({ path: join(SALIDA, '3-el-cuarto-en-el-medio.png') });
    if (i === 5) await page.screenshot({ path: join(SALIDA, '4-el-sexto.png') });
    await cerrarLista();
  }
  const hechos = nombres(IDS.slice(2, 8));
  chequear('la fila marcada es la del ejercicio recién terminado, cada vez', medidas.map((m) => m?.nombre ?? null), hechos);
  chequear('«Listo» queda fijo abajo de la lista y a la vista, las seis veces', medidas.map((m) => !!m?.listoFijo && !!m?.listoALaVista), [true, true, true, true, true, true]);
  // Con cuatro hechos la lista ya no entra y quedan filas abajo: se puede centrar de verdad.
  const cuarta = medidas[3];
  chequear('con cuatro hechos, la lista se desplazó sola y el recién terminado quedó en el medio (a 24 puntos o menos)', [cuarta?.desplazada ?? null, cuarta ? Math.abs(cuarta.corrido) <= 24 : null], [true, true]);
  chequear('el recién terminado se ve entero las seis veces; al final de la lista, lo más al medio que se puede', medidas.map((m) => !!m?.filaEntera && (Math.abs(m.corrido) <= 24 || m.alFinal || !m.desplazada)), [true, true, true, true, true, true]);

  // ---- 3. TERMINAR ----
  const grande = page.getByTestId('terminar-grande').filter({ visible: true });
  const chico = page.getByText(TX.sesion.terminar, { exact: true }).filter({ visible: true });
  const cuales = async () => [await chico.count() > 0, await grande.count()];
  const conUnoSinHacer = await cuales();
  // 11/12, a pedido: se prende (toma color) recién con la rutina de hoy hecha. Lo que se mira es la opacidad de la capa de color.
  const prendido = async () => Number(await page.getByTestId('terminar-prendido').first().evaluate((n) => getComputedStyle(n).opacity));
  await grande.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(SALIDA, '4b-terminar-apagado.png') });
  const apagadoAntes = await prendido();
  await page.getByLabel(TX.inicio.sumarSerie).first().click({ timeout: 30000 });
  await page.waitForTimeout(1500);
  chequear('«Terminar entrenamiento» apagado con algo de la rutina sin hacer, y prendido al terminarla', [apagadoAntes < 0.05, (await prendido()) > 0.95], [true, true]);
  // 5/12: con la última serie de lo último contada ya es el grande, sin «Terminar serie» antes; ese queda de enlace.
  const terminarSerie = page.getByText(TX.sesion.terminarSerie, { exact: true }).filter({ visible: true });
  // Enlace: uno solo, y sin la fila grande del − y «Terminar serie».
  const enlace = (await terminarSerie.count()) === 1 && (await page.getByLabel(TX.inicio.sacarSerie).filter({ visible: true }).count()) === 0;
  // 9/12, a pedido: el grande también con algo sin hacer, «que tenga siempre el mismo efecto».
  chequear('«Terminar» es el grande que se mantiene también con algo sin hacer; con la última serie contada sigue, y «Terminar serie» queda de enlace', [conUnoSinHacer, await cuales(), enlace], [[false, 1], [false, 1], true]);
  await grande.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(SALIDA, '5-terminar-grande.png') });
  const caja = await grande.boundingBox();
  chequear('más chico (11/12): 46 de alto, angosto y al medio, no de borde a borde', [Math.round(caja.height) <= 48, caja.width < 300, Math.abs(caja.x + caja.width / 2 - 195) <= 2], [true, true, true]);
  // Devuelve cuánto estuvo apretado: lo del medio (una foto) cuenta dentro de los `ms`, no se suma.
  const apretar = async (ms, alMedio) => {
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    const t0 = Date.now();
    await page.mouse.down();
    await page.waitForTimeout(ms / 2);
    await alMedio?.();
    await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
    await page.mouse.up();
    return Date.now() - t0;
  };
  const avisa = () => page.getByTestId('terminar-avisa').filter({ visible: true }).count();
  // «Lista de hoy» solo está con la sesión corriendo; el + no, con lo último de la lista en su meta.
  const sigueEntrenando = async () => (await page.getByTestId('lista-de-hoy').filter({ visible: true }).count()) > 0;
  let lleno = 0;
  let bordes = null;
  const apretado = await apretar(600, async () => {
    // La ventana corre de -ancho a 0; el octágono de adentro queda quieto, del ancho entero del botón (5/12).
    [lleno, bordes] = await page.getByTestId('terminar-lleno').first().evaluate((n) => {
      const b = n.parentElement.getBoundingClientRect(), o = n.querySelector('polygon').getBoundingClientRect();
      return [1 + new DOMMatrix(getComputedStyle(n).transform).e / n.offsetWidth, [Math.abs(o.left - b.left) <= 1.5, Math.abs(o.right - b.right) <= 1.5]];
    });
    await page.screenshot({ path: join(SALIDA, '6-llenando.png') });
  });
  await page.waitForTimeout(700);
  const alSoltar = await avisa();
  await page.screenshot({ path: join(SALIDA, '7-soltado.png') });
  await page.waitForTimeout(1800);
  chequear('soltado antes del segundo: se iba llenando, el aviso sigue un momento y después se va, y el entrenamiento sigue', [apretado < 950 ? true : apretado, lleno > 0.05 && lleno < 1, alSoltar, await avisa(), await sigueEntrenando()], [true, true, 1, 0, true]);
  chequear('el llenado va de borde a borde, con las esquinas cortadas del botón', bordes, [true, true]);
  // Sin señal no se puede cerrar: el botón tiene que volver a servir.
  let sinSenal = true;
  let demoraCierre = 0;
  await page.route((u) => u.pathname.endsWith('/rest/v1/rpc/terminar_sesion'), async (route) => {
    if (sinSenal) return route.abort();
    await new Promise((ok) => setTimeout(ok, demoraCierre));
    await route.continue();
  });
  await apretar(1400);
  await page.waitForTimeout(9000);
  const trasFallar = [await sigueEntrenando(), await grande.count()];
  await page.screenshot({ path: join(SALIDA, '8-sin-senal.png') });
  // UNA RAYITA DE SEÑAL (5/12): el cierre tarda 6 s. Mientras, dice «Guardando…»; otro toque no hace nada; después termina.
  sinSenal = false;
  demoraCierre = 6000;
  await grande.scrollIntoViewIfNeeded();
  Object.assign(caja, await grande.boundingBox());
  await apretar(1400);
  await page.waitForTimeout(2500);
  // Se mira la opacidad de verdad: el aviso de encima está siempre en la página.
  const guardando = await grande.getByText(TX.sesion.guardando, { exact: true }).evaluate((n) => {
    let o = 1;
    for (let x = n; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
    return o > 0.9;
  }, null, { timeout: 2000 }).catch(() => false);
  await apretar(1400);
  chequear('con la señal lenta, mientras cierra dice «Guardando…» y otro mantenido no hace nada', [guardando, await sigueEntrenando()], [true, true]);
  const termino = await page.getByText(TX.sesion.resumenTitulo, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 30000 }).then(() => true, () => false);
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SALIDA, '9-terminado.png') });
  const { data: ultimas } = await s.from('sesiones').select('estado, bloques').order('inicio', { ascending: false }).limit(1);
  chequear('mantenido un segundo: sin señal no termina y se puede reintentar; con señal termina, también en la base, con el último ejercicio sin cerrar', [trasFallar, termino, ultimas?.[0]?.estado ?? null, (ultimas?.[0]?.bloques ?? []).at(-1)?.ejercicio ?? null], [[true, 1], true, 'terminada', IDS.at(-1)]);
  chequear('sin errores de la página', errores, []);
} catch (e) {
  fallos++;
  console.log('  FALLA ' + String(e).split('\n')[0].slice(0, 200));
  await page.screenshot({ path: join(SALIDA, 'error.png') }).catch(() => {});
}
await nav.close();
const { error: eBorrar } = await borrarCuentaDePrueba(s);
console.log(`  ${eBorrar ? 'FALLA' : 'ok  '} cuenta borrada${eBorrar ? ': ' + eBorrar.message : ''}`);
if (eBorrar) fallos++;
process.exit(fallos ? 1 : 0);
