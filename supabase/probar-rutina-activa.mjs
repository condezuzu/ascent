// LA RUTINA QUE NO ES LA TUYA (30/11, el dueño: «me apareció una rutina cualquiera que nunca hice»).
//
// Dos caminos por los que la rutina copiada de un amigo aparecía como la de hoy:
// 1. Copiarla con la lectura de las tuyas caída: «no se pudo leer» pasaba por «no tienes ninguna» y quedaba activa.
// 2. Sin ninguna activa (borraste la que usabas), «Editar este día» abría la primera guardada, o sea la del amigo.
//
// Vista web de la nativa (:8090), dos cuentas descartables amigas. Las rutinas, copiar y borrar van a la base real;
// lo único de mentira es la lectura que falla.
//
//   node --env-file=.env.local supabase/probar-rutina-activa.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(8);

const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'rutina-activa');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
const clave = `Ra-${sello}-Kp3`;
let fallos = 0;
const chequear = (que, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`  ${bien ? 'ok  ' : 'FALLA'} ${que}${bien ? '' : `: esperado ${JSON.stringify(esperado)}, obtuve ${JSON.stringify(real)}`}`);
};

async function cuenta(k) {
  const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const correo = `agusconde20+ascent-ra${k}-${sello}@gmail.com`;
  const { error } = await s.auth.signUp({ email: correo, password: clave });
  if (error) throw new Error(`no se pudo crear la cuenta ${k}: ${error.message}`);
  const id = (await s.auth.getUser()).data.user.id;
  await s.from('profiles').update({ username: `ra${k}_${sello.slice(-6)}` }).eq('id', id);
  return { s, id, correo };
}
const semana = (ids) => Array.from({ length: 7 }, () => ({ descanso: false, ejercicios: ids.map((ejercicio) => ({ ejercicio, series: 3 })) }));

console.log('La rutina de un amigo no pasa a ser la tuya');
const cuentas = [];
const nav = await chromium.launch();
const page = await (await nav.newContext({ viewport: { width: 390, height: 900 }, locale: 'es-UY', timezoneId: 'America/Montevideo' })).newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
try {
  const yo = await cuenta('a');
  cuentas.push(yo);
  const amigo = await cuenta('b');
  cuentas.push(amigo);
  const { data: pedido } = await yo.s.from('friendships').insert({ solicitante: yo.id, destinatario: amigo.id }).select('id').single();
  await amigo.s.from('friendships').update({ estado: 'aceptada' }).eq('id', pedido.id);
  await amigo.s.rpc('guardar_rutina', { p_id: null, p_nombre: 'De glúteos', p_dias: semana(['hip_thrust', 'puente_gluteo']) });
  await yo.s.rpc('guardar_rutina', { p_id: null, p_nombre: 'Mía', p_dias: semana(['press_banca', 'fondos']) });
  const NOMBRE = Object.fromEntries(((await yo.s.from('ejercicios').select('id, nombre').in('id', ['hip_thrust', 'puente_gluteo'])).data ?? []).map((e) => [e.id, e.nombre]));
  chequear('los ejercicios del amigo están en el catálogo', Object.keys(NOMBRE).sort(), ['hip_thrust', 'puente_gluteo']);
  const enLaBase = async () => ((await yo.s.rpc('mis_rutinas')).data ?? []).map((r) => [r.nombre, r.activa]);
  const enElTelefono = () => page.evaluate(() => JSON.parse(localStorage.getItem('ascent:rutina-activa') ?? 'null')?.dias?.[1]?.ejercicios?.map((e) => e.ejercicio) ?? null);

  // Con `cae`, la lectura de mis rutinas no llega: es la señal que se corta un segundo.
  let cae = false;
  await page.route((u) => u.pathname.endsWith('/rest/v1/rpc/mis_rutinas'), (route) => (cae ? route.abort() : route.continue()));

  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.evaluate(([u]) => localStorage.setItem(`ascent:guia:${u}`, JSON.stringify({ uid: u, recorrido: true, paso: 0, globos: ['elegir', 'series', 'descanso', 'peso', 'terminar', 'carga', 'sugerido', 'mas', 'grupo', 'stats', 'rutina'] })), [yo.id]);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(yo.correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(clave);
  await page.getByText('Entrar', { exact: true }).last().click({ timeout: 60000 });
  await page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).last().waitFor({ timeout: 120000 });

  // ---- 1. COPIAR CON LA LECTURA CAÍDA ----
  await page.goto(`http://localhost:8090/perfil/${amigo.id}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const suRutina = page.getByTestId('rutina-de-amigo').filter({ visible: true }).first();
  await suRutina.getByTestId('rutina-copiar').click({ timeout: 60000 });
  for (let d = 0; d < 7; d++) await suRutina.getByTestId(`copiar-dia-${d}`).click({ timeout: 15000 });
  cae = true;
  await suRutina.getByTestId('copiar-elegidos').click();
  await suRutina.getByText(TX.general.noSePudo, { exact: true }).waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(SALIDA, '1-copiar-sin-senal.png') });
  chequear('con la lectura caída no se copia, lo dice, y la mía sigue siendo la activa', [
    await suRutina.getByText(TX.general.noSePudo, { exact: true }).count(), await enLaBase(),
  ], [1, [['Mía', true]]]);
  cae = false;
  await suRutina.getByTestId('copiar-elegidos').click();
  await page.waitForTimeout(4000);
  chequear('con señal se copia y la mía sigue activa, en la base y en el teléfono', [
    (await enLaBase()).map(([, activa]) => activa), await enElTelefono(),
  ], [[true, false], ['press_banca', 'fondos']]);

  // ---- 2. SIN NINGUNA ACTIVA ----
  // Se borra la que se usaba, como se hace: Stats → Entrenamiento → Editar → Borrar.
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByTestId('inicio-rutina').first().click({ timeout: 90000 });
  await page.getByTestId('rutina-elegir').filter({ hasText: 'Mía' }).first().click({ timeout: 60000 });
  await page.getByTestId('rutina-editar').filter({ visible: true }).first().click();
  const borrar = page.getByText(TX.rutina.borrar, { exact: true }).filter({ visible: true });
  await borrar.last().click({ timeout: 15000 });
  await page.waitForTimeout(900);
  await borrar.last().click({ timeout: 15000 });
  await page.waitForTimeout(3000);
  chequear('borrada la que usaba, queda la del amigo, sin activar', (await enLaBase()).map(([, activa]) => activa), [false]);

  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).last().click({ timeout: 120000 });
  await page.getByLabel(TX.inicio.sumarSerie).first().waitFor({ timeout: 90000 });
  await page.getByTestId('lista-de-hoy').first().click();
  const hoja = page.getByTestId('hoja').filter({ visible: true }).first();
  await hoja.getByTestId('lo-que-sigue').waitFor({ timeout: 20000 });
  chequear('la lista dice que hoy no hay nada en tu rutina', (await hoja.getByTestId('lo-que-sigue').innerText()).trim(), TX.sesion.listaSinRutina);
  await hoja.getByTestId('editar-este-dia-abrir').click();
  await hoja.getByTestId('editar-este-dia').waitFor({ timeout: 20000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: join(SALIDA, '2-editar-sin-activa.png') });
  const enElEditor = await hoja.getByTestId('editar-este-dia').innerText();
  chequear('y «Editar este día» no abre la del amigo: ofrece armar la tuya', [
    Object.values(NOMBRE).filter((n) => enElEditor.includes(n)), enElEditor.includes(TX.rutina.armarNueva),
  ], [[], true]);
  await hoja.getByTestId('editar-este-dia').getByText(TX.rutina.armarNueva, { exact: true }).click();
  await page.waitForTimeout(5000);
  await page.screenshot({ path: join(SALIDA, '3-armada.png') });
  chequear('al armarla queda activa una sola nueva, y es la que se edita', [
    (await enLaBase()).map(([, activa]) => activa).sort(), (await hoja.getByTestId('editar-este-dia').innerText()).includes(TX.rutina.armarNueva),
  ], [[false, true], false]);
  chequear('sin errores de la página', errores, []);
} catch (e) {
  fallos++;
  console.log('  FALLA ' + String(e).split('\n')[0].slice(0, 200));
  await page.screenshot({ path: join(SALIDA, 'error.png') }).catch(() => {});
}
await nav.close();
for (const c of cuentas) {
  const { error } = await borrarCuentaDePrueba(c.s);
  console.log(`  ${error ? 'FALLA' : 'ok  '} cuenta borrada${error ? ': ' + error.message : ''}`);
  if (error) fallos++;
}
process.exit(fallos ? 1 : 0);
