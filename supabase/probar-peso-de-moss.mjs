// EL PESO DE MOSS EN ASCENT (2/12, pedido del dueño por la sesión de Moss). Con las cuentas vinculadas, Stats › Peso
// dibuja los pesos anotados en Moss, «Anotar peso» arranca del último y el DOTS sale con él (migración 105). Uno
// anotado hoy en Ascent manda sobre los de días anteriores de Moss.
//
// Contra la base real, en la vista web de la nativa (:8090): la cuenta de Ascent no tiene ningún peso propio al
// empezar, así que todo lo que aparezca es de Moss. El DOTS se lee de `mi_fuerza`, la misma que usa Stats.
//
//   node --env-file=.env.local supabase/probar-peso-de-moss.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';
limiteDeSonda(8);
const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'peso-de-moss');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
let fallos = 0;
const chequear = (que, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`  ${bien ? 'ok  ' : 'FALLA'} ${que}${bien ? '' : `: esperado ${JSON.stringify(esperado)}, obtuve ${JSON.stringify(real)}`}`);
};
const nuevo = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const s = nuevo();
const m = nuevo();
const correo = `agusconde20+ascent-pm-${sello}@gmail.com`;
const clave = `Pm-${sello}-Kp3`;
console.log('El peso de Moss en Ascent');
const { error: eA } = await s.auth.signUp({ email: correo, password: clave });
const { error: eM } = await m.auth.signUp({ email: `agusconde20+moss-pm-${sello}@gmail.com`, password: `Mp-${sello}-Kp3` });
if (eA || eM) {
  console.log('No se pudieron crear las cuentas:', eA?.message, eM?.message);
  process.exit(1);
}
const uid = (await s.auth.getUser()).data.user.id;
await s.from('profiles').update({ username: `pm_${sello.slice(-6)}`, sexo: 'm' }).eq('id', uid);
const HOY = (await s.rpc('mi_hoy')).data;
const dia = (n) => {
  const d = new Date(`${HOY}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

// Las tres marcas del DOTS (140 + 100 + 180) y ningún peso en Ascent: sin peso no hay DOTS.
await s.from('prs').insert([['sentadilla', 140], ['press_banca', 100], ['peso_muerto', 180]].map(([ejercicio, peso]) => ({ user_id: uid, ejercicio, peso, reps: 1, es_real: true, fecha: dia(3) })));
const dots = async () => {
  const d = (await s.rpc('mi_fuerza')).data?.dots;
  return d === null || d === undefined ? null : Number(d);
};
chequear('sin ningún peso, no hay DOTS', await dots(), null);

// En Moss, hace 12, 6 y 1 días.
const { error: eP } = await m.schema('moss').from('pesos').insert([[12, 92], [6, 91], [1, 90]].map(([n, kg]) => ({ fecha: dia(n), kg, origen: 'manual', momento: new Date().toISOString() })));
if (eP) console.log('  aviso: pesos de Moss', eP.message);
const compartidos = async () => ((await s.schema('moss').rpc('pesos_compartidos', { desde: '2000-01-01', app: 'ascent' })).data ?? []).length;
chequear('sin vínculo, Ascent no ve los de Moss y sigue sin DOTS', [!eP, await compartidos(), await dots()], [true, 0, null]);

const { data: codigo } = await m.schema('moss').rpc('crear_codigo_de_vinculo');
const { error: eV } = await s.schema('moss').rpc('vincular_con_codigo', { p_codigo: codigo });
const conMoss = await dots();
chequear('vinculadas: los tres de Moss llegan, y el DOTS sale con el último (la 105)', [!eV, await compartidos(), conMoss !== null], [true, 3, true]);

const nav = await chromium.launch();
const page = await (await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-UY', timezoneId: 'America/Montevideo' })).newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
const texto = (t) => page.getByText(t, { exact: true }).last();
const visible = (id) => page.getByTestId(id).filter({ visible: true }).first();
const puntos = () => page.locator('[data-testid="peso-lienzo"] [data-testid="grafico-anotaciones"] circle').count();
// «Lo que anotaste» corrige y borra por día en `weights`: ahí van solo los de Ascent.
const corregibles = () => page.getByRole('button', { name: TX.peso.corregir, exact: true }).count();
const ultima = async () => {
  await visible('abrir-anotar-peso').scrollIntoViewIfNeeded();
  await visible('abrir-anotar-peso').click();
  const t = page.getByText(/^La última: /).filter({ visible: true }).first();
  await t.waitFor({ timeout: 30000 });
  const leido = await t.innerText();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  return leido;
};
try {
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.evaluate(([u]) => localStorage.setItem(`ascent:guia:${u}`, JSON.stringify({ uid: u, recorrido: true, paso: 0, globos: ['elegir', 'series', 'descanso', 'peso', 'terminar', 'carga', 'sugerido', 'mas', 'grupo', 'stats', 'album', 'amigos', 'rutina', 'pasos', 'calendario'] })), [uid]);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(clave);
  await texto(TX.entrar.entrar).click({ timeout: 60000 });
  await page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).first().waitFor({ timeout: 180000 });
  await texto(TX.nav.stats).click({ timeout: 30000 });
  await page.getByTestId('peso-lienzo').first().waitFor({ timeout: 60000 });
  await page.getByTestId('peso-lienzo').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(SALIDA, '1-con-los-de-moss.png') });
  chequear('Stats › Peso dibuja los tres de Moss, y ninguno se puede corregir ni borrar desde Ascent', [await puntos(), await corregibles()], [3, 0]);
  chequear('«Anotar peso» arranca del último de Moss', await ultima(), TX.peso.ultima('90,0', 'kg', (await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'fechas.ts')).href)).fechaLinda(dia(1))));

  // Hoy en Ascent: es el más nuevo, así que manda en la lista, en «Anotar peso» y en el DOTS.
  const { error: eAnotar } = await s.rpc('anotar_peso', { p_valor: 85 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await texto(TX.nav.stats).click({ timeout: 120000 });
  await page.getByTestId('peso-lienzo').first().waitFor({ timeout: 60000 });
  await page.getByTestId('peso-lienzo').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(SALIDA, '2-con-el-de-hoy.png') });
  const conHoy = await dots();
  chequear('anotado hoy en Ascent: cuatro puntos, solo ese en la lista, «Anotar peso» lo toma y el DOTS sube (85 kg pesa menos que 90)', [
    !eAnotar, await puntos(), await corregibles(),(await ultima()).startsWith(TX.peso.ultima('85,0', 'kg', '').split(' · ')[0]), conHoy !== null && conMoss !== null && conHoy > conMoss,
  ], [true, 4, 1, true, true]);
  chequear('sin errores de la página', errores, []);
} catch (e) {
  fallos++;
  console.log('  FALLA ' + String(e).split('\n')[0].slice(0, 200));
  await page.screenshot({ path: join(SALIDA, 'error.png') }).catch(() => {});
}
await nav.close();
const { error: eBorrar } = await borrarCuentaDePrueba(s);
const { error: eBorrarM } = await borrarCuentaDePrueba(m);
console.log(`  ${eBorrar || eBorrarM ? 'FALLA' : 'ok  '} cuentas borradas`);
if (eBorrar || eBorrarM) fallos++;
process.exit(fallos ? 1 : 0);
