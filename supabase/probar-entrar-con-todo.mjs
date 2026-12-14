// AL ABRIR LA APP, TODO YA ESTÁ (8/12, del dueño: «quiero entrar y que de una aparezca… si hoy tengo 88 de racha y
// voy al gimnasio, entro y tengo que esperar unos segundos para que se dé cuenta que tiene que subir»).
//
// En la vista web de la nativa (:8090), con una cuenta descartable de doce días seguidos y el punto del gimnasio
// marcado: se entra lejos del gimnasio (la racha queda en 12), y se abre la app de cero parado en el gimnasio. Desde que
// aparece Inicio, la racha se lee cuadro por cuadro: tiene que ser 13 desde el primero, sin verla subir. Y al ir a
// Ajustes y a Social un rato después, lo que muestran tiene que estar al llegar, no aparecer después.
//
//   node --env-file=.env.local supabase/probar-entrar-con-todo.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(8);
const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const { restarDias, hoyISO } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'fechas.ts')).href);
const { anioALaVista } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'resumenDelAnio.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'entrar-con-todo');
mkdirSync(SALIDA, { recursive: true });
let fallos = 0;
const chequear = (que, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`  ${bien ? 'ok  ' : 'FALLA'} ${que}${bien ? '' : `: esperado ${JSON.stringify(esperado)}, obtuve ${JSON.stringify(real)}`}`);
};

const sello = Date.now().toString(36);
const correo = `agusconde20+ascent-ect-${sello}@gmail.com`;
const clave = `Ec-${sello}-Kp3`;
const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { error: eAlta } = await s.auth.signUp({ email: correo, password: clave });
if (eAlta) {
  console.log('No se pudo crear la cuenta:', eAlta.message);
  process.exit(1);
}
const uid = (await s.auth.getUser()).data.user.id;
// El gimnasio, en Montevideo.
const GIMNASIO = { latitude: -34.9058, longitude: -56.1913 };
await s.from('profiles').update({ username: `ect_${sello.slice(-6)}`, gimnasio_lat: GIMNASIO.latitude, gimnasio_lon: GIMNASIO.longitude, gimnasio_radio: 100 }).eq('id', uid);
const hoy = hoyISO();
const ANIO = Number(hoy.slice(0, 4));
// Doce días seguidos hasta ayer: la racha es 12 y hay resumen del año (la tarjeta de Ajustes pide 10).
const { error: eDias } = await s.from('logs').insert(Array.from({ length: 12 }, (_, i) => ({ user_id: uid, fecha: restarDias(hoy, i + 1), racha_del_dia: 12 - i })));
if (eDias) console.log('  --   no se guardaron los días: ' + eDias.message);

console.log('Al abrir la app, todo ya está');
const nav = await chromium.launch();
// Lejos del gimnasio para entrar: en el gimnasio se registraría el día al loguearse, no al abrir.
const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-UY', timezoneId: 'America/Montevideo', permissions: ['geolocation'], geolocation: { latitude: -34.95, longitude: -56.05, accuracy: 10 } });
await ctx.addInitScript(() => localStorage.setItem('ascent:fondo', 'nunca'));
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
// La cuenta es de hoy: para que haya resumen del año, la base dice que es de marzo (como probar-novedad-anio).
await page.route('**/rest/v1/profiles*', async (ruta) => {
  if (!ruta.request().url().includes('creado')) return ruta.fallback();
  const r = await ruta.fetch();
  const j = await r.json().catch(() => null);
  return j && !Array.isArray(j) ? ruta.fulfill({ response: r, json: { ...j, creado: `${ANIO}-03-02T15:00:00Z` } }) : ruta.fulfill({ response: r });
});
try {
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.evaluate(([u, d]) => {
    localStorage.setItem(`ascent:guia:${u}`, JSON.stringify({ uid: u, recorrido: true, paso: 0, globos: ['elegir', 'series', 'descanso', 'peso', 'terminar', 'carga', 'sugerido', 'mas', 'grupo', 'stats', 'album', 'amigos', 'rutina', 'pasos', 'calendario', 'subir'] }));
    // El aviso del resumen ya salió hoy: es un aviso que aparece a propósito, no lo que se mide.
    localStorage.setItem(`ascent:anio-aviso:${u}`, d);
  }, [uid, hoy]);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(clave);
  await page.getByText(TX.entrar.entrar, { exact: true }).last().click({ timeout: 60000 });
  await page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(3000);
  const lejos = await page.getByTestId('racha-numero').filter({ visible: true }).first().innerText();

  // ABRIR LA APP DE CERO, PARADO EN EL GIMNASIO. La racha, cuadro por cuadro desde que aparece Inicio, 4 s.
  await ctx.setGeolocation({ ...GIMNASIO, accuracy: 10 });
  await page.addInitScript(() => {
    const vistas = [];
    window.__rachas = vistas;
    const mirar = () => {
      const inicio = document.querySelector('[data-testid="pantalla-inicio"]');
      if (inicio && !window.__llegoInicio) window.__llegoInicio = performance.now();
      if (window.__llegoInicio) {
        for (const n of document.querySelectorAll('[data-testid="racha-numero"]')) if (n.getBoundingClientRect().width > 0) vistas.push(n.textContent);
        if (performance.now() - window.__llegoInicio > 4000) return void (window.__medido = true);
      }
      requestAnimationFrame(mirar);
    };
    requestAnimationFrame(mirar);
  });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__medido, null, { timeout: 120000 });
  const rachas = await page.evaluate(() => [...new Set(window.__rachas)]);
  await page.screenshot({ path: join(SALIDA, '1-inicio-al-abrir.png') });
  chequear('lejos del gimnasio la racha es 12; al abrir en el gimnasio es 13 desde el primer cuadro, sin verla subir', [lejos, rachas], ['12', ['13']]);

  // AJUSTES Y SOCIAL, un rato después de abrir: lo que tienen está al llegar.
  const llegar = async (pestana, que) => {
    await page.getByText(pestana, { exact: true }).filter({ visible: true }).last().click({ timeout: 30000 });
    await page.waitForTimeout(300);
    const alLlegar = await que();
    await page.waitForTimeout(3000);
    return [alLlegar, await que()];
  };
  await page.waitForTimeout(2500);
  const tarjeta = () => page.getByTestId('novedad-anio').filter({ visible: true }).count();
  const enAjustes = await llegar(TX.nav.ajustes, tarjeta);
  await page.screenshot({ path: join(SALIDA, '2-ajustes-al-llegar.png') });
  // Fuera de la fecha del resumen no hay tarjeta: [0, 0] daría verde sin probar nada.
  if (anioALaVista(hoy) !== null) chequear('en Ajustes, «Tu año» ya está al llegar (no aparece después)', enAjustes, [1, 1]);
  else console.log('  --   «Tu año» en Ajustes: hoy no es fecha del resumen (del 20/12 al 8/1, desde 2027), no hay tarjeta que mirar');
  // Sin amigos, Social es su pantalla vacía: lo que dice al llegar es lo mismo que dice después.
  const social = () => page.getByTestId('carril-ranking').innerText().then((t) => t.replace(/\s+/g, ' ').trim());
  const [socialAlLlegar, socialDespues] = await llegar(TX.nav.social, social);
  chequear('en Social, lo que hay ya está al llegar', [socialAlLlegar.length > 20, socialAlLlegar === socialDespues], [true, true]);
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
