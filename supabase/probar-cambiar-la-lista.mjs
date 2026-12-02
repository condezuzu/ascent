// CAMBIAR LA LISTA DE HOY, SIN OTRA PANTALLA (1/12, G1 de la galería 35), por donde se usa:
//
// 1. Se arrastra SOLO desde los puntos: apoyar el dedo en el nombre y moverlo no cambia el orden.
// 2. ⋯ → Quitar, Dejar para el final, Cambiar; y + Agregar ejercicio. El último cambio se deshace.
// 3. «Solo hoy»: la base no se toca, y sigue puesto al volver a abrir la app.
// 4. «Hacer ahora» con una serie contada: esa queda cerrada, y el bloque pasa al otro con sus series.
// 5. El interruptor: con el guardado colgado avisa a los 10 segundos, corta el pedido y la hoja queda abierta; con
//    señal, cambia ese día en la base y ningún otro, y lo hecho no se pierde.
// 6. En Stats: cambiar el día de hoy deja sin efecto lo de «Solo hoy», y el último cambio se deshace.
//
// Vista web de la nativa (:8090): los toques son del ratón, no del dedo. Cuenta descartable, base real.
//
//   node --env-file=.env.local supabase/probar-cambiar-la-lista.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(10);

const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'cambiar-la-lista');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
const correo = `agusconde20+ascent-cl-${sello}@gmail.com`;
const clave = `Cl-${sello}-Kp3`;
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
await s.from('profiles').update({ username: `cl_${sello.slice(-6)}` }).eq('id', uid);
const DIA = [['sentadilla', 4], ['press_banca', 3], ['fondos', 3], ['jalon', 3], ['remo_maquina', 5]].map(([ejercicio, series]) => ({ ejercicio, series }));
const COMO_ERA = DIA.map((e) => e.ejercicio);
const { error: eRutina } = await s.rpc('guardar_rutina', { p_id: null, p_nombre: 'Mía', p_dias: Array.from({ length: 7 }, () => ({ descanso: false, ejercicios: DIA })) });
const NOMBRE = Object.fromEntries(((await s.from('ejercicios').select('id, nombre').in('id', [...COMO_ERA, 'dominadas', 'martillo'])).data ?? []).map((e) => [e.id, e.nombre]));
const enLaBase = async () => ((await s.rpc('mis_rutinas')).data ?? []).find((r) => r.activa)?.dias.map((d) => d.ejercicios.map((e) => e.ejercicio)) ?? [];

console.log('Cambiar la lista de hoy');
const nav = await chromium.launch();
const page = await (await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-UY', timezoneId: 'America/Montevideo' })).newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
// EL GUARDADO COLGADO: el pedido sale y nadie contesta. Se anota si la app lo corta.
let colgado = false;
const cortados = [];
await page.route((u) => u.pathname.endsWith('/rest/v1/rpc/guardar_rutina'), (route) => (colgado ? undefined : route.continue()));
page.on('requestfailed', (r) => r.url().endsWith('/rpc/guardar_rutina') && cortados.push(r.failure()?.errorText));

const hoja = page.getByTestId('hoja').filter({ visible: true }).first();
const texto = (t) => page.getByText(t, { exact: true }).filter({ visible: true }).last();
const foto = (n) => page.screenshot({ path: join(SALIDA, `${n}.png`) });
// Los ejercicios de «Lo que sigue», en el orden en que están dibujados.
const sigue = () => hoja.locator('[data-testid^="lista-opciones-"]').evaluateAll((ns) => ns.filter((n) => n.getClientRects().length).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((n) => n.dataset.testid.slice('lista-opciones-'.length)));
const cambio = async () => [await hoja.getByTestId('lista-cambio').count(), await hoja.getByTestId('lista-para-siempre').count()];
const abrirLista = async () => {
  await page.getByTestId('lista-de-hoy').first().click({ timeout: 20000 });
  await hoja.getByTestId('lo-que-sigue').waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
};
const listo = async () => {
  await hoja.getByTestId('lista-listo').click();
  await page.waitForTimeout(1200);
};
const opcion = async (id, cual) => {
  await hoja.getByTestId(`lista-opciones-${id}`).click();
  await hoja.getByTestId('lista-panel').waitFor({ timeout: 10000 });
  await page.waitForTimeout(300);
  await hoja.getByTestId(`lista-${cual}`).click();
  await page.waitForTimeout(700);
};
const elegir = async (id) => {
  // «Cambiar» abre en el grupo del que se cambia, sin buscador; «Agregar», con el buscador.
  const buscar = page.getByTestId('buscar-ejercicio').filter({ visible: true }).first();
  await buscar.or(texto(NOMBRE[id])).first().waitFor({ timeout: 30000 });
  if (await buscar.isVisible()) {
    await buscar.fill(NOMBRE[id]);
    await page.waitForTimeout(800);
  }
  await texto(NOMBRE[id]).click({ timeout: 30000 });
  await page.waitForTimeout(1000);
};
// Apretar en un punto, esperar y mover dos filas para abajo.
const arrastrar = async (caja) => {
  const x = caja.x + caja.width / 2, y = caja.y + caja.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.move(x, y + 100, { steps: 12 });
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForTimeout(900);
};

try {
  chequear('la rutina se guardó en la base real', [eRutina?.message ?? null, Object.keys(NOMBRE).length], [null, 7]);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  // Sin la guía, sin la muestra de arrastrar (la cuida `probar-subir-peso`) y sin el cielo, que en la web va lento.
  await page.evaluate(([u]) => {
    localStorage.setItem(`ascent:guia:${u}`, JSON.stringify({ uid: u, recorrido: true, paso: 0, globos: ['elegir', 'series', 'descanso', 'peso', 'terminar', 'carga', 'sugerido', 'mas', 'grupo', 'stats', 'rutina', 'subir'] }));
    localStorage.setItem('ascent:arrastrar-ensenado', '1');
    localStorage.setItem('ascent:fondo', 'nunca');
  }, [uid]);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(clave);
  await page.getByText('Entrar', { exact: true }).last().click({ timeout: 60000 });
  await texto(TX.inicio.iniciarEntrenamiento).click({ timeout: 120000 });
  await page.getByLabel(TX.inicio.sumarSerie).first().waitFor({ timeout: 90000 });
  await page.getByText(new RegExp(`^${NOMBRE.sentadilla}`)).filter({ visible: true }).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  const HOY = await page.evaluate(() => new Date().getDay());
  const avance = async () => (await page.getByTestId('lista-de-hoy').first().innerText()).replace(/\s+/g, ' ').trim();

  // ---- 1. ABRIRLA, Y ARRASTRAR SOLO DESDE LOS PUNTOS ----
  chequear('el enlace dice cuánto va', await avance(), `${TX.sesion.verLista} ${TX.sesion.listaAvance(0, 5)}`);
  await abrirLista();
  await foto('1-abierta');
  chequear('los cinco, sin nada para deshacer ni interruptor', [await sigue(), await cambio()], [COMO_ERA, [0, 0]]);
  await hoja.getByTestId('lista-opciones-press_banca').click();
  await page.waitForTimeout(500);
  await foto('2-opciones');
  const panel = (await hoja.getByTestId('lista-panel').innerText()).split('\n').map((x) => x.trim()).filter(Boolean);
  await hoja.getByTestId('lista-opciones-press_banca').click();
  await page.waitForTimeout(500);
  chequear('⋯ abre las cuatro opciones, y de nuevo las cierra', [panel, await hoja.getByTestId('lista-panel').count()], [
    [TX.sesion.listaHacerAhora, TX.sesion.listaAlFinal, TX.sesion.listaCambiar, TX.sesion.listaSacar], 0,
  ]);
  await arrastrar(await hoja.getByTestId('lista-filas').getByText(NOMBRE.sentadilla, { exact: true }).boundingBox());
  chequear('apretar el nombre y moverse no cambia nada', [await sigue(), await cambio()], [COMO_ERA, [0, 0]]);
  await arrastrar(await hoja.getByTestId('lista-filas').getByTestId('agarradera').first().boundingBox());
  await foto('3-arrastrada');
  const movida = [await sigue(), (await hoja.getByTestId('lista-cambio').innerText().catch(() => '')).includes(TX.sesion.listaMoviste(NOMBRE.sentadilla))];
  const interruptor = hoja.getByTestId('lista-para-siempre').getByRole('switch');
  const rotulo = (await hoja.getByTestId('lista-para-siempre').innerText()).split('\n').map((x) => x.trim()).filter(Boolean);
  chequear('desde los puntos baja dos lugares, lo dice, y aparece el interruptor apagado: vale solo hoy', [movida, rotulo, await interruptor.getAttribute('aria-checked')], [
    [['press_banca', 'fondos', 'sentadilla', 'jalon', 'remo_maquina'], true], [TX.sesion.listaParaSiempre(HOY), TX.sesion.listaSoloHoy], 'false',
  ]);
  await hoja.getByTestId('lista-deshacer').click();
  await page.waitForTimeout(700);
  chequear('«Deshacer» la vuelve a su lugar, y no queda nada por guardar', [await sigue(), await cambio()], [COMO_ERA, [0, 0]]);

  // ---- 2. LAS OPCIONES ----
  await opcion('fondos', 'sacar');
  const sinFondos = await sigue();
  await opcion('press_banca', 'al-final');
  const alFinal = await sigue();
  await opcion('jalon', 'cambiar');
  await elegir('dominadas');
  const cambiado = await sigue();
  await hoja.getByTestId('lista-agregar').click();
  await elegir('martillo');
  await foto('4-cambiada');
  const COMO_QUEDA = ['sentadilla', 'dominadas', 'remo_maquina', 'press_banca', 'martillo'];
  chequear('Quitar, Dejar para el final, Cambiar (queda en su lugar) y Agregar (al final)', [sinFondos, alFinal, cambiado, await sigue()], [
    ['sentadilla', 'press_banca', 'jalon', 'remo_maquina'], ['sentadilla', 'jalon', 'remo_maquina', 'press_banca'],
    ['sentadilla', 'dominadas', 'remo_maquina', 'press_banca'], COMO_QUEDA,
  ]);

  // ---- 3. SOLO HOY ----
  await listo();
  chequear('con el interruptor apagado, la base no cambia en ningún día', await enLaBase(), Array.from({ length: 7 }, () => COMO_ERA));
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByLabel(TX.inicio.sumarSerie).first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(3000);
  await abrirLista();
  chequear('al volver a abrir la app, la lista de hoy sigue cambiada', [await sigue(), await cambio()], [COMO_QUEDA, [0, 0]]);
  await listo();

  // ---- 4. HACER AHORA ----
  await page.getByLabel(TX.inicio.sumarSerie).first().click();
  await page.waitForTimeout(1500);
  await abrirLista();
  await opcion('remo_maquina', 'ahora');
  await page.waitForTimeout(1500);
  await foto('5-hacer-ahora');
  // La píldora prendida es la de las series: sentadilla era ×4, remo es ×5.
  const serie = await page.getByText('×5', { exact: true }).filter({ visible: true }).first().evaluate((n) => n.closest('[aria-selected]')?.getAttribute('aria-selected') ?? null).catch(() => null);
  const enBase = (await s.from('sesiones').select('bloques').order('inicio', { ascending: false }).limit(1)).data?.[0]?.bloques ?? [];
  chequear('con una serie de sentadilla: queda cerrada, la hoja se cierra y el bloque es el remo, con sus cinco series', [
    await page.getByTestId('hoja').filter({ visible: true }).count(), await page.getByText(new RegExp(`^${NOMBRE.remo_maquina}`)).filter({ visible: true }).count() > 0,
    serie, enBase.map((b) => [b.ejercicio, b.series]), await avance(),
  ], [0, true, 'true', [['sentadilla', 1]], `${TX.sesion.verLista} ${TX.sesion.listaAvance(1, 5)}`]);

  // ---- 5. EL INTERRUPTOR ----
  colgado = true;
  await abrirLista();
  await opcion('martillo', 'sacar');
  await interruptor.click();
  await page.waitForTimeout(500);
  const prendido = (await hoja.getByTestId('lista-para-siempre').innerText()).includes(TX.sesion.listaEnLaRutina);
  await foto('6-interruptor');
  const desde = Date.now();
  await hoja.getByTestId('lista-listo').click();
  await hoja.getByTestId('lista-error').waitFor({ timeout: 20000 });
  const tardo = Date.now() - desde;
  await page.waitForTimeout(500);
  await foto('7-no-se-guardo');
  chequear('con el guardado colgado avisa cerca de los 10 segundos, corta el pedido, la hoja queda abierta y el interruptor se apaga', [
    prendido, tardo > 9000 && tardo < 14000, cortados.length, await hoja.getByTestId('lista-error').innerText(), await interruptor.getAttribute('aria-checked'),
  ], [true, true, 1, TX.sesion.listaNoParaSiempre, 'false']);
  colgado = false;
  await listo();
  await abrirLista();
  chequear('el próximo «Listo» cierra: para hoy quedó, y la base sigue igual', [await sigue(), (await enLaBase())[HOY]], [['remo_maquina', 'dominadas', 'press_banca'], COMO_ERA]);
  await opcion('dominadas', 'al-final');
  await interruptor.click();
  await page.waitForTimeout(400);
  await hoja.getByTestId('lista-listo').click();
  await page.getByTestId('hoja').filter({ visible: true }).first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const guardada = await enLaBase();
  chequear('con señal se guarda ese día y ningún otro; la sentadilla, que ya se hizo, sigue en su lugar', [
    guardada[HOY], guardada.filter((d, i) => i !== HOY && JSON.stringify(d) === JSON.stringify(COMO_ERA)).length, await page.getByTestId('hoja').filter({ visible: true }).count(),
  ], [['sentadilla', 'remo_maquina', 'press_banca', 'dominadas'], 6, 0]);

  // ---- 6. EN STATS ----
  await page.getByRole('tab', { name: /^Stats/ }).first().click();
  await texto(TX.stats.pestanaEntrenamiento).click({ timeout: 30000 });
  await page.getByTestId('rutina-editar').filter({ visible: true }).first().click({ timeout: 30000 });
  const filas = page.getByTestId(`rutina-filas-${HOY}`).filter({ visible: true }).first();
  await filas.waitFor({ timeout: 20000 });
  await page.waitForTimeout(1200);
  const cruces = filas.getByLabel(TX.rutina.quitar);
  await cruces.last().click();
  await page.waitForTimeout(2500);
  await foto('8-stats');
  const sinLaUltima = (await enLaBase())[HOY];
  await page.getByTestId(`rutina-deshacer-${HOY}`).filter({ visible: true }).first().click();
  await page.waitForTimeout(2500);
  chequear('Stats: la ✕ la saca de la base, y «Deshacer» la devuelve y se va', [sinLaUltima, (await enLaBase())[HOY], await page.getByTestId(`rutina-deshacer-${HOY}`).filter({ visible: true }).count()], [
    ['sentadilla', 'remo_maquina', 'press_banca'], ['sentadilla', 'remo_maquina', 'press_banca', 'dominadas'], 0,
  ]);
  // Un cambio de «Solo hoy» y después otro en Stats, sobre el mismo día: manda el de Stats.
  await page.getByRole('tab', { name: /^Inicio/ }).first().click();
  await page.waitForTimeout(1200);
  await abrirLista();
  await opcion('press_banca', 'sacar');
  await listo();
  await page.getByRole('tab', { name: /^Stats/ }).first().click();
  await page.waitForTimeout(1200);
  await cruces.last().click();
  await page.waitForTimeout(2500);
  await page.getByRole('tab', { name: /^Inicio/ }).first().click();
  await page.waitForTimeout(1200);
  await abrirLista();
  await foto('9-manda-stats');
  chequear('cambiar el día de hoy en Stats deja sin efecto lo de «Solo hoy»', [await sigue(), (await enLaBase())[HOY]], [['remo_maquina', 'press_banca'], ['sentadilla', 'remo_maquina', 'press_banca']]);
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
