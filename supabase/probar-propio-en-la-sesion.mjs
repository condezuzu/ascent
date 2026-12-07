// UN EJERCICIO CREADO EN PLENA SESIÓN SIGUE LA RUTINA (7/12, del gimnasio: «cambié el 1 y se fue al 2, hice el 1 y
// ahora me manda al 3 cuando me tuvo que mandar al 2»). La sesión lee al empezar qué ejercicios existen y saltea de la
// rutina de hoy los que no conoce: el recién creado quedaba afuera.
//
// En la vista web de la nativa (:8090), con una cuenta descartable y la rutina press de banca, sentadilla y remo con
// barra todos los días: se empieza, en la lista se cambia el press por uno propio que se crea ahí mismo, el bloque tiene
// que proponer ese; se hace una serie, se termina el bloque y tiene que proponer sentadilla, no remo.
//
//   node --env-file=.env.local supabase/probar-propio-en-la-sesion.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(8);
const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'propio-en-la-sesion');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
const correo = `agusconde20+ascent-pps-${sello}@gmail.com`;
const clave = `Pp-${sello}-Kp3`;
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
await s.from('profiles').update({ username: `pps_${sello.slice(-6)}` }).eq('id', uid);
const delDia = { descanso: false, ejercicios: [{ ejercicio: 'press_banca', series: 3 }, { ejercicio: 'sentadilla', series: 3 }, { ejercicio: 'remo_barra', series: 3 }] };
const { error: eRutina } = await s.rpc('guardar_rutina', { p_id: null, p_nombre: 'Entrenamiento 1', p_dias: Array.from({ length: 7 }, () => delDia) });
if (eRutina) console.log('  --   no se guardó la rutina: ' + eRutina.message);
const PROPIO = `Remo propio ${sello.slice(-4)}`;

console.log('Un ejercicio creado en plena sesión sigue la rutina');
const nav = await chromium.launch();
const page = await (await nav.newContext({ viewport: { width: 390, height: 900 }, locale: 'es-UY', timezoneId: 'America/Montevideo' })).newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
const hoja = page.getByTestId('hoja').filter({ visible: true }).first();
const texto = (t) => page.getByText(t, { exact: true }).filter({ visible: true }).last();
const propone = () => page.getByText(new RegExp(`^(Press de banca|Sentadilla|Remo con barra|${PROPIO}) · `)).filter({ visible: true }).first().innerText({ timeout: 30000 }).then((t) => t.split(' · ')[0]);
try {
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  // Sin la guía ni el cielo, que en la web va lento.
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
  await page.getByText(/^Press de banca · /).filter({ visible: true }).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);

  // En la lista, ⋯ del press → Cambiar → de vuelta al buscador → se crea uno propio.
  await page.getByTestId('lista-de-hoy').first().click({ timeout: 20000 });
  await hoja.getByTestId('lo-que-sigue').waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
  await hoja.getByTestId('lista-opciones-press_banca').click();
  await hoja.getByTestId('lista-panel').waitFor({ timeout: 10000 });
  await hoja.getByTestId('lista-cambiar').click();
  const buscar = page.getByTestId('buscar-ejercicio').filter({ visible: true }).first();
  for (let i = 0; i < 3 && !(await buscar.isVisible().catch(() => false)); i++) {
    await page.getByLabel(TX.general.volver).filter({ visible: true }).first().click({ timeout: 15000 });
    await page.waitForTimeout(500);
  }
  await buscar.fill(PROPIO, { timeout: 15000 });
  await page.waitForTimeout(800);
  await texto(TX.ejercicios.agregarPropio(PROPIO)).click({ timeout: 30000 });
  await page.getByTestId('crear-ejercicio').filter({ visible: true }).first().waitFor({ timeout: 15000 });
  await texto('Espalda').click({ timeout: 15000 });
  await page.getByTestId('crear-ejercicio-listo').filter({ visible: true }).first().click({ timeout: 15000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(SALIDA, '1-lista-cambiada.png') });
  await hoja.getByTestId('lista-listo').click();
  await page.waitForTimeout(2500);
  const primero = await propone();
  await page.screenshot({ path: join(SALIDA, '2-propone.png') });
  chequear('cambiado el press por uno recién creado, el bloque propone ese y no salta a sentadilla', primero, PROPIO);

  // Como en el gimnasio: si no lo propuso, se elige a mano. Se hace, se termina el bloque: sigue sentadilla.
  if (primero !== PROPIO) {
    await page.getByText(new RegExp(`^${primero} · `)).filter({ visible: true }).first().click();
    await page.getByTestId('buscar-ejercicio').filter({ visible: true }).first().fill(PROPIO, { timeout: 30000 });
    await page.waitForTimeout(800);
    await texto(PROPIO).click({ timeout: 30000 });
    await page.getByText(new RegExp(`^${PROPIO} · `)).filter({ visible: true }).first().waitFor({ timeout: 30000 });
  }
  // Las tres de la meta: «Terminar serie» aparece con la meta cumplida.
  for (let i = 0; i < 6 && !(await texto(TX.sesion.terminarSerie).isVisible().catch(() => false)); i++) {
    await page.getByLabel(TX.inicio.sumarSerie).first().click();
    await page.waitForTimeout(1600);
  }
  await page.waitForTimeout(2000);
  await texto(TX.sesion.terminarSerie).click({ timeout: 30000 });
  await page.waitForTimeout(3000);
  const segundo = await propone();
  await page.screenshot({ path: join(SALIDA, '3-despues.png') });
  chequear('hecho el propio, propone sentadilla (la 2), no remo (la 3)', segundo, 'Sentadilla');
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
