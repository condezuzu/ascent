// CAMBIAR DESDE EL BLOQUE EL QUE TOCABA DE LA LISTA (14/12, del gimnasio: «se reemplaza, pero también se añade el mismo
// al final»). Tocar el nombre del bloque y elegir otro ponía el nuevo, pero la lista de hoy seguía esperando el de antes
// y el bloque lo volvía a proponer después del último. Lo mismo con «eran de» el nuevo, con una serie ya contada.
//
// En la vista web de la nativa (:8090), con una cuenta descartable y la rutina press de banca, sentadilla, remo con
// barra y fondos todos los días, 2 series cada uno:
//  1. Con una serie de press contada, se cambia a curl martillo y las series «eran de» él: la lista lo pone en lugar
//     del press.
//  2. Sin series, la sentadilla que propone el bloque se cambia por jalón: la lista lo pone en su lugar.
//  3. Hecho el remo, en la lista se corrige por dominadas (de afuera): toma su lugar y el remo no vuelve.
//  4. Hecho todo, el bloque no vuelve a la sentadilla, al press ni al remo.
//  5. Al terminar, la ventana pregunta, y «Reemplazar» deja el día con los tres nuevos en su lugar y nada repetido.
//
//   node --env-file=.env.local supabase/probar-cambiar-desde-el-bloque.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda, terminarManteniendo } from './utiles.mjs';

limiteDeSonda(10);
const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'cambiar-desde-el-bloque');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
const correo = `agusconde20+ascent-cb-${sello}@gmail.com`;
const clave = `Cb-${sello}-Kp3`;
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
await s.from('profiles').update({ username: `cb_${sello.slice(-6)}` }).eq('id', uid);
const DIA = ['press_banca', 'sentadilla', 'remo_barra', 'fondos'].map((ejercicio) => ({ ejercicio, series: 2 }));
const { error: eRutina } = await s.rpc('guardar_rutina', { p_id: null, p_nombre: 'Mía', p_dias: Array.from({ length: 7 }, () => ({ descanso: false, ejercicios: DIA })) });
const NOMBRE = Object.fromEntries(((await s.from('ejercicios').select('id, nombre').in('id', [...DIA.map((e) => e.ejercicio), 'jalon', 'martillo', 'dominadas'])).data ?? []).map((e) => [e.id, e.nombre]));

console.log('Cambiar desde el bloque el que tocaba de la lista');
const nav = await chromium.launch();
const page = await (await nav.newContext({ viewport: { width: 390, height: 900 }, locale: 'es-UY', timezoneId: 'America/Montevideo' })).newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
const hoja = page.getByTestId('hoja').filter({ visible: true }).first();
const texto = (t) => page.getByText(t, { exact: true }).filter({ visible: true }).last();
const deLosNombres = () => new RegExp(`^(${Object.values(NOMBRE).join('|')}) · `);
// El ejercicio del bloque, como se lee arriba: «Nombre · grupo».
const bloque = () => page.getByText(deLosNombres()).filter({ visible: true }).first().innerText({ timeout: 15000 }).then((t) => t.split(' · ')[0]).catch(() => null);
// «Lo que sigue», en el orden en que está dibujado.
const sigue = () => hoja.locator('[data-testid^="lista-opciones-"]').evaluateAll((ns) => ns.filter((n) => n.getClientRects().length).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((n) => n.dataset.testid.slice('lista-opciones-'.length)));
const listo = async () => {
  await hoja.getByTestId('lista-listo').click();
  await page.waitForTimeout(1500);
};
async function laLista() {
  const avance = (await page.getByTestId('lista-de-hoy').first().innerText()).replace(/\s+/g, ' ').trim();
  await page.getByTestId('lista-de-hoy').first().click({ timeout: 20000 });
  await hoja.getByTestId('lo-que-sigue').waitFor({ timeout: 20000 });
  await page.waitForTimeout(900);
  const s2 = await sigue();
  await listo();
  return [avance, s2];
}
// El selector abre en el grupo del que está: si no está ahí, se vuelve al buscador.
async function elegirEnElBloque(id) {
  await page.getByText(deLosNombres()).filter({ visible: true }).first().click();
  const buscar = page.getByTestId('buscar-ejercicio').filter({ visible: true }).first();
  const volver = page.getByLabel(TX.general.volver).filter({ visible: true }).first();
  await buscar.or(texto(NOMBRE[id])).or(volver).first().waitFor({ timeout: 30000 });
  for (let i = 0; i < 3 && !(await texto(NOMBRE[id]).isVisible().catch(() => false)) && !(await buscar.isVisible().catch(() => false)); i++) {
    await volver.click({ timeout: 15000 });
    await page.waitForTimeout(500);
  }
  if (await buscar.isVisible().catch(() => false)) {
    await buscar.fill(NOMBRE[id]);
    await page.waitForTimeout(800);
  }
  await texto(NOMBRE[id]).click({ timeout: 30000 });
  await page.waitForTimeout(2000);
}
// Las series que faltan y «Terminar serie»; la lista que se abre sola, se cierra.
async function hacerElBloque() {
  for (let i = 0; i < 6 && !(await texto(TX.sesion.terminarSerie).isVisible().catch(() => false)); i++) {
    await page.getByLabel(TX.inicio.sumarSerie).first().click();
    await page.waitForTimeout(1500);
  }
  await page.waitForTimeout(1200);
  await texto(TX.sesion.terminarSerie).click({ timeout: 30000 });
  await page.waitForTimeout(3000);
  if (await hoja.getByTestId('lista-listo').isVisible().catch(() => false)) await listo();
}

try {
  chequear('la rutina se guardó en la base real', [eRutina?.message ?? null, Object.keys(NOMBRE).length], [null, 7]);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  // Sin la guía, sin la muestra de arrastrar y sin el cielo, que en la web va lento.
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
  await page.waitForTimeout(2500);
  chequear('al empezar, el bloque propone el press', await bloque(), NOMBRE.press_banca);

  // ---- 1. CON UNA SERIE CONTADA, «ERAN DE» EL NUEVO ----
  await page.getByLabel(TX.inicio.sumarSerie).first().click();
  await page.waitForTimeout(1500);
  await elegirEnElBloque('martillo');
  await texto(TX.sesion.eranDe(NOMBRE.martillo)).click({ timeout: 20000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(SALIDA, '1-mudadas.png') });
  chequear('las series eran del curl: el press sale de la lista y el curl cuenta como hecho', [await bloque(), await laLista()], [
    NOMBRE.martillo, [`${TX.sesion.verLista} ${TX.sesion.listaAvance(1, 4)}`, ['sentadilla', 'remo_barra', 'fondos']],
  ]);
  await hacerElBloque();
  chequear('cerrado el curl, propone la sentadilla, no el press', await bloque(), NOMBRE.sentadilla);

  // ---- 2. SIN SERIES, CAMBIAR LA QUE PROPONE ----
  await elegirEnElBloque('jalon');
  await page.screenshot({ path: join(SALIDA, '2-cambiada.png') });
  chequear('el jalón toma el lugar de la sentadilla en la lista', [await bloque(), await laLista()], [
    NOMBRE.jalon, [`${TX.sesion.verLista} ${TX.sesion.listaAvance(1, 4)}`, ['jalon', 'remo_barra', 'fondos']],
  ]);
  await hacerElBloque();
  chequear('hecho el jalón, sigue el remo', [await bloque(), await laLista()], [NOMBRE.remo_barra, [`${TX.sesion.verLista} ${TX.sesion.listaAvance(2, 4)}`, ['remo_barra', 'fondos']]]);

  // ---- 3. EN LA LISTA, CORREGIR UNO HECHO POR UNO DE AFUERA ----
  await hacerElBloque();
  await page.getByTestId('lista-de-hoy').first().click({ timeout: 20000 });
  await hoja.getByLabel(TX.sesion.listaCambiarEjercicio(NOMBRE.remo_barra)).click({ timeout: 20000 });
  const buscar = page.getByTestId('buscar-ejercicio').filter({ visible: true }).first();
  const volver = page.getByLabel(TX.general.volver).filter({ visible: true }).first();
  await buscar.or(volver).first().waitFor({ timeout: 30000 });
  for (let i = 0; i < 3 && !(await buscar.isVisible().catch(() => false)); i++) {
    await volver.click({ timeout: 15000 });
    await page.waitForTimeout(500);
  }
  await buscar.fill(NOMBRE.dominadas);
  await page.waitForTimeout(800);
  await texto(NOMBRE.dominadas).click({ timeout: 30000 });
  await page.waitForTimeout(2500);
  await listo();
  await page.screenshot({ path: join(SALIDA, '3-corregido.png') });
  chequear('corregido el remo por dominadas, toman su lugar y sigue fondos', [await bloque(), await laLista()], [NOMBRE.fondos, [`${TX.sesion.verLista} ${TX.sesion.listaAvance(3, 4)}`, ['fondos']]]);

  // ---- 4. EL RESTO: NO VUELVE NINGUNO DE LOS CAMBIADOS ----
  await hacerElBloque();
  await page.screenshot({ path: join(SALIDA, '4-todo-hecho.png') });
  const despues = await bloque();
  chequear('hecho todo, la lista está completa y el bloque no vuelve a la sentadilla, al press ni al remo', [[NOMBRE.sentadilla, NOMBRE.press_banca, NOMBRE.remo_barra].includes(despues), await laLista()], [
    false, [`${TX.sesion.verLista} ${TX.sesion.listaAvance(4, 4)}`, []],
  ]);

  // ---- 5. LA VENTANA DEL FINAL ----
  await terminarManteniendo(page);
  const ventana = page.getByTestId('ventana-rutina').first();
  const pregunto = await ventana.waitFor({ timeout: 30000 }).then(() => true).catch(() => false);
  let queda = null;
  if (pregunto) {
    await page.getByTestId('ventana-rutina-reemplazar').first().click();
    await page.getByTestId('ventana-rutina-lista').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(SALIDA, '5-asi-queda.png') });
    // La lista empieza el lunes, no hoy: el día de hoy va desde su título hasta el del día siguiente.
    const renglones = (await page.getByTestId('ventana-rutina-lista').first().innerText()).split('\n').map((x) => x.trim()).filter(Boolean);
    const desde = renglones.findIndex((r) => r.startsWith(`${TX.fechas.diasLargos[new Date().getDay()]} — `));
    const hasta = renglones.findIndex((r, i) => i > desde && r.includes(' — '));
    const hoy = desde < 0 ? null : renglones.slice(desde + 1, hasta < 0 ? undefined : hasta);
    queda = hoy;
    await page.getByTestId('ventana-rutina-no').first().click();
  }
  chequear('al terminar pregunta, y «Reemplazar» deja el curl, el jalón y las dominadas en el lugar de los que cambiaron, sin repetir nada', [pregunto, queda], [
    true, [NOMBRE.martillo, NOMBRE.jalon, NOMBRE.dominadas, NOMBRE.fondos],
  ]);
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
