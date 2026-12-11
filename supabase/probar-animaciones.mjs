// LAS ANIMACIONES EN EL SELECTOR (9/12, la «3 + 1» de la galería 39). En la vista web de la nativa (:8090), con una
// cuenta descartable: arriba, los tres del DOTS con su chica; en Bíceps, las 21 con su chica, pintadas con los colores
// de los músculos y cambiando de cuadro solas. Tocar el nombre sigue eligiendo de un toque; tocar la chica abre la
// grande debajo (una sola a la vez) y «Usar» la elige.
//
//   node --env-file=.env.local supabase/probar-animaciones.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(8);

const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'animaciones');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
const correo = `agusconde20+ascent-an-${sello}@gmail.com`;
const clave = `An-${sello}-Kp3`;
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
await s.from('profiles').update({ username: `an_${sello.slice(-6)}` }).eq('id', uid);
const { data: catalogo } = await s.from('ejercicios').select('id, nombre, grupo').is('creado_por', null);
const nombre = Object.fromEntries((catalogo ?? []).map((e) => [e.id, e.nombre]));
const biceps = (catalogo ?? []).filter((e) => e.grupo === 'biceps').map((e) => e.id).sort();

console.log('Las animaciones en el selector');
const nav = await chromium.launch();
const page = await (await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-UY', timezoneId: 'America/Montevideo' })).newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
const texto = (t) => page.getByText(t, { exact: true }).last();
const hoja = () => page.getByTestId('hoja').filter({ visible: true });
// En la sesión el nombre va con el grupo al lado («Curl 21 · bíceps»), en el mismo texto.
const enLaSesion = (n) => page.getByText(n).filter({ visible: true });
// Las chicas a la vista: id, cuántos dibujos tiene adentro, qué cuadro se ve y si algún músculo está pintado.
const chicas = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-testid^="ver-"]')]
      .filter((n) => n.getBoundingClientRect().width > 0)
      .map((n) => {
        const capas = [...n.querySelectorAll('svg')].map((svg) => Number(getComputedStyle(svg.parentElement).opacity));
        const pintado = [...n.querySelectorAll('path')].some((p) => /#F0443A|rgb\(240, 68, 58\)/i.test(p.getAttribute('fill') ?? ''));
        return { id: n.dataset.testid.slice(4), capas: capas.length, ve: capas.indexOf(1), pintado };
      })
  );

try {
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(clave);
  await texto('Entrar').click({ timeout: 60000 });
  await texto(TX.inicio.iniciarEntrenamiento).click({ timeout: 120000 });
  await page.getByLabel(TX.inicio.sumarSerie).first().waitFor({ timeout: 90000 });
  await page.getByText(TX.sesion.sinEjercicio, { exact: true }).first().click({ timeout: 30000 });
  await page.waitForTimeout(1800);

  const arriba = await chicas();
  chequear('arriba, los tres del DOTS con su chica de tres cuadros', [arriba.length, arriba.every((c) => c.capas === 3 && c.ve >= 0)], [3, true]);

  await hoja().getByText(TX.ejercicios.superior, { exact: true }).click();
  await hoja().getByText(TX.ejercicios.grupos.biceps, { exact: true }).click();
  await page.waitForTimeout(1500);
  const enBiceps = await chicas();
  chequear('en Bíceps, todas con su chica, pintada con los colores de los músculos', [enBiceps.map((c) => c.id).sort(), enBiceps.every((c) => c.capas === 3 && c.pintado)], [biceps, true]);
  await page.screenshot({ path: join(SALIDA, '1-biceps.png') });
  // Ida y vuelta a 3 cuadros por segundo: en un segundo y medio se ven al menos dos distintos.
  const vistos = new Set();
  for (let i = 0; i < 6; i++) {
    vistos.add((await chicas())[0]?.ve);
    await page.waitForTimeout(250);
  }
  chequear('las chicas se mueven solas', vistos.size >= 2, true);

  // El nombre elige de un toque, como siempre.
  const primero = biceps.find((id) => id !== 'martillo');
  await hoja().getByText(nombre[primero], { exact: true }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(SALIDA, '2-elegido.png') });
  chequear('tocar el nombre elige de un toque y cierra la hoja', [await hoja().count(), await enLaSesion(nombre[primero]).count() > 0], [0, true]);

  // La chica abre la grande debajo; otra chica la cambia; «Usar» elige.
  await enLaSesion(nombre[primero]).first().click();
  await page.waitForTimeout(1500);
  await page.getByTestId('ver-martillo').click();
  await page.waitForTimeout(700);
  const persiana = page.getByTestId('persiana-ejercicio');
  const abierta = await persiana.evaluate((n) => ({ alto: Math.round(n.getBoundingClientRect().height), grande: Math.round(n.querySelector('svg').getBoundingClientRect().width) })).catch(() => null);
  const chicaApagada = await page.getByTestId('ver-martillo').evaluate((n) => getComputedStyle(n).opacity);
  await page.screenshot({ path: join(SALIDA, '2-abierta.png') });
  chequear('tocar la chica abre la grande debajo, y la chica se apaga', [abierta, chicaApagada], [{ alto: 204, grande: 190 }, '0']);
  await page.getByTestId(`ver-${primero}`).click();
  await page.waitForTimeout(700);
  chequear('otra chica cierra la primera: abierta hay una sola', [await persiana.count(), await page.getByTestId('ver-martillo').evaluate((n) => getComputedStyle(n).opacity)], [1, '1']);
  // Una de las últimas de la lista: la hoja se corre lo justo para que la grande se vea entera. Antes se cierra la
  // abierta, que es la última.
  await page.getByTestId(`ver-${primero}`).click();
  await page.waitForTimeout(700);
  await page.locator(`[data-testid^="ver-"]:not([data-testid="ver-${primero}"])`).last().click();
  await page.waitForTimeout(1400);
  const entera = await page.evaluate(() => {
    const p = document.querySelector('[data-testid="persiana-ejercicio"]')?.getBoundingClientRect();
    const h = [...document.querySelectorAll('[data-testid="hoja"]')].find((n) => n.getBoundingClientRect().width > 0)?.getBoundingClientRect();
    return !!p && !!h && p.height > 200 && p.top >= h.top && p.bottom <= Math.min(h.bottom, innerHeight) + 1;
  });
  await page.screenshot({ path: join(SALIDA, '3-la-ultima.png') });
  chequear('abrir una de las últimas corre la hoja hasta verla entera', entera, true);
  await page.getByTestId('ver-martillo').click();
  await page.waitForTimeout(700);
  await page.getByTestId('usar-ejercicio').filter({ visible: true }).click();
  await page.waitForTimeout(1200);
  chequear('«Usar» elige ese y cierra la hoja', [await hoja().count(), await enLaSesion(nombre.martillo).count() > 0], [0, true]);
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
