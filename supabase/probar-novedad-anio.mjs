// LA TARJETA DE NOVEDADES Y EL AVISO DEL RESUMEN DEL AÑO (galerías 30 y 33; adelantado el 3/12: del 1/12 al 8/1), por
// los días que importan: el 30/11 no hay nada; el 1/12 a las 00 sale el aviso, se cierra solo y no vuelve ese día; el 2
// vuelve, se toca y lleva a la tarjeta, que abre «Mi año»; después de abrirlo no sale más; el 8/1 la tarjeta sigue y el
// 9/1 no hay nada ni se pide nada. Con 9 días entrenados, tampoco. Entrenando, el aviso no se pone encima.
//
// Vista web de la nativa (:8090), cuenta descartable con sus días en la base real (todos antes del 1/12, corra el día
// que corra). De mentira: la fecha del teléfono (la sesión no vence por adelantarla), el alta en marzo (la base no deja
// cambiarla) y la cuenta de 9 días.
//
//   node --env-file=.env.local supabase/probar-novedad-anio.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(10);
const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const { restarDias, hoyISO } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'fechas.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'novedad-anio');
mkdirSync(SALIDA, { recursive: true });

let fallos = 0;
const chequear = (que, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`  ${bien ? 'ok  ' : 'FALLA'} ${que}${bien ? '' : `: esperado ${JSON.stringify(esperado)}, obtuve ${JSON.stringify(real)}`}`);
};

const sello = Date.now().toString(36);
const correo = `agusconde20+ascent-na-${sello}@gmail.com`;
const clave = `Na-${sello}-Kp3`;
const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
console.log('La novedad del resumen del año: la tarjeta y el aviso');
const { error: eAlta } = await s.auth.signUp({ email: correo, password: clave });
if (eAlta) {
  console.log('No se pudo crear la cuenta:', eAlta.message);
  process.exit(1);
}
const uid = (await s.auth.getUser()).data.user.id;
await s.from('profiles').update({ username: `na_${sello.slice(-6)}` }).eq('id', uid);
const hoy = hoyISO();
const ANIO = Number(hoy.slice(0, 4));
const ALTA = `${ANIO}-03-02`;
// Doce días entrenados, todos antes del 20/12 (y del día de hoy). Un descanso y un día de antes del alta, que no cuentan.
const tope = hoy < `${ANIO}-12-20` ? hoy : `${ANIO}-12-19`;
const DIAS = Array.from({ length: 12 }, (_, i) => restarDias(tope, 2 + i * 3));
const { error: eDias } = await s.from('logs').insert([
  ...DIAS.map((fecha) => ({ user_id: uid, fecha, es_descanso: false })),
  { user_id: uid, fecha: restarDias(tope, 3), es_descanso: true },
  { user_id: uid, fecha: restarDias(ALTA, 10), es_descanso: false },
]);
const enLaBase = (await s.from('logs').select('fecha').eq('user_id', uid).eq('es_descanso', false).gte('fecha', ALTA)).data?.length;
chequear('la cuenta tiene sus doce días en la base', [eDias?.message ?? null, enLaBase], [null, DIAS.length]);

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-UY', timezoneId: 'America/Montevideo' });
// Sin el cielo, como las otras pruebas de movimiento: con él, la vista web va a los saltos y el aviso, que dura unos
// segundos, se cerraba antes de poder tocarlo.
await ctx.addInitScript(() => localStorage.setItem('ascent:fondo', 'nunca'));
// La hora del teléfono: la que diga `__fecha` al cargar, y desde ahí corre normal.
await ctx.addInitScript(() => {
  let cual = null;
  try { cual = localStorage.getItem('__fecha'); } catch { /* todavía sin origen */ }
  if (!cual) return;
  const Real = Date;
  const corrido = Real.parse(cual) - Real.now();
  window.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + corrido); }
    static now() { return Real.now() + corrido; }
  };
});
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 200)));
// Una consulta que la base rechaza, o que no llega: la pantalla solo dice que no se pudo.
page.on('response', (r) => r.status() >= 400 && r.url().includes('/rest/v1/') && errores.push(`${r.status()} ${decodeURIComponent(r.url().split('/rest/v1/')[1]).slice(0, 160)}`));
// Con la fecha corrida, la sesión parecería vencida: dura más para el teléfono. El permiso de verdad es el de siempre.
await page.route('**/auth/v1/token*', async (ruta) => {
  const r = await ruta.fetch();
  const j = await r.json().catch(() => null);
  if (!j?.access_token) return ruta.fulfill({ response: r });
  const dura = 90 * 86400;
  return ruta.fulfill({ response: r, json: { ...j, expires_in: dura, expires_at: Math.floor(Date.now() / 1000) + dura } });
});
await page.route('**/rest/v1/profiles*', async (ruta) => {
  if (!ruta.request().url().includes('creado')) return ruta.fallback();
  const r = await ruta.fetch();
  const j = await r.json().catch(() => null);
  return j && !Array.isArray(j) ? ruta.fulfill({ response: r, json: { ...j, creado: `${ALTA}T15:00:00Z` } }) : ruta.fulfill({ response: r });
});
// Los pedidos de la novedad: la cuenta de los días. `nueve` contesta que son nueve.
let pedidos = 0;
let nueve = false;
await page.route('**/rest/v1/logs*', async (ruta) => {
  const p = ruta.request();
  if (p.method() !== 'HEAD' || !p.url().includes('es_descanso=eq.false')) return ruta.fallback();
  pedidos++;
  if (!nueve) return ruta.fallback();
  const r = await ruta.fetch();
  return ruta.fulfill({ response: r, headers: { ...r.headers(), 'content-range': '0-8/9' } });
});

const aviso = () => page.getByTestId('aviso-anio').first();
const tarjeta = () => page.getByTestId('novedad-anio').filter({ visible: true }).first();
// Un toque donde está, como el dedo.
const tocarAviso = async () => {
  const c = await aviso().boundingBox();
  await page.mouse.click(c.x + 150, c.y + c.height / 2);
};
const irA = async (p) => {
  const icono = await page.getByTestId(`luz-${p}`).first().boundingBox();
  await page.mouse.click(icono.x + icono.width / 2, icono.y + icono.height / 2);
  await page.waitForTimeout(1500);
};
const enInicio = () => page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).last().waitFor({ timeout: 120000 });
const olvidarLoVisto = () =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('anio-abierto') || k.includes('anio-aviso')).forEach((k) => localStorage.removeItem(k)));
// Abre la app ese día. Devuelve si salió el aviso en los primeros segundos.
async function abrir(fecha, esperar = enInicio) {
  await page.evaluate((f) => (f ? localStorage.setItem('__fecha', f) : localStorage.removeItem('__fecha')), fecha);
  pedidos = 0;
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await esperar();
  return aviso().waitFor({ state: 'visible', timeout: 9000 }).then(() => true, () => false);
}
const hayTarjeta = async () => {
  await irA('ajustes');
  return tarjeta().waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false);
};

try {
  await page.evaluate(([f]) => localStorage.setItem('__fecha', f), [`${ANIO}-12-19T23:30:00-03:00`]).catch(() => undefined);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(clave);
  await page.getByText('Entrar', { exact: true }).last().click({ timeout: 60000 });
  await enInicio();
  await page.evaluate(([u]) => localStorage.setItem(`ascent:guia:${u}`, JSON.stringify({ uid: u, recorrido: true, paso: 0, globos: [] })), [uid]);

  if (ANIO === 2026) {
    // ---- EL DE 2026 YA NO SALE (13/12, a pedido), con doce días entrenados: ni antes, ni en la fecha nueva, ni en enero ----
    const vistos = [];
    for (const f of ['2026-12-01T10:00:00-03:00', '2026-12-20T10:00:00-03:00', '2027-01-05T10:00:00-03:00']) vistos.push([await abrir(f), await hayTarjeta(), pedidos]);
    chequear('el de 2026 ya no sale: ni el 1/12, ni el 20/12, ni el 5/1, y no se pide nada', vistos, [[false, false, 0], [false, false, 0], [false, false, 0]]);
  }
  // La base no deja anotar el futuro: el aviso y la tarjeta de un año se prueban cuando entran sus doce días (25/12 en adelante).
  if (ANIO === 2026 || DIAS.at(-1) < `${ANIO - 1}-12-25`) {
    console.log('  --   el aviso, la tarjeta y «Mi año» de 2027 se prueban cuando haya doce días entrenados posibles desde el 25/12/2026');
  } else {

    // ---- EL 19/12: nada, y ni se pide ----
    chequear('el 19/12 a las 23:30 no hay aviso ni tarjeta, y no se pide nada', [await abrir(`${ANIO}-12-19T23:30:00-03:00`), await hayTarjeta(), pedidos], [false, false, 0]);

    // ---- EL 20/12 ----
    const salio = await abrir(`${ANIO}-12-20T00:05:00-03:00`);
    const t0 = Date.now();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: join(SALIDA, '1-aviso.png') });
    const seFue = salio && (await aviso().waitFor({ state: 'detached', timeout: 12000 }).then(() => true, () => false));
    const duro = Date.now() - t0;
    chequear('el 20/12 a las 00:05 sale el aviso y se va solo, después de unos 5,5 s en total', [salio, seFue, duro > 3800 && duro < 8500], [true, true, true]);
    chequear('y ese día no vuelve a salir, pero la tarjeta está', [await abrir(`${ANIO}-12-20T18:00:00-03:00`), await hayTarjeta()], [false, true]);

    // ---- EL 21/12: SE TOCA Y SE ABRE ----
    chequear('el 21/12 vuelve a salir', await abrir(`${ANIO}-12-21T10:00:00-03:00`), true);
    await page.getByText(TX.anio.aviso, { exact: true }).first().waitFor({ timeout: 5000 });
    // Se toca ya desplegado: tocado mientras se abre, el toque no lo agarra.
    await page.waitForTimeout(900);
    await tocarAviso();
    await tarjeta().waitFor({ state: 'visible', timeout: 10000 });
    // LO QUE SE MUEVE, SE MUEVE: en una captura sola, quieto no se nota. Se mide recién montada la tarjeta (la recarga del
    // 21/12 desmonta Ajustes), en su primera vuelta: en la vista web, un loop de una sola animación con el motor nativo
    // corre una vez y queda ahí (`_startNativeLoop` de react-native-web). Que se repita es del teléfono: esto no lo prueba.
    const [luz, lamina] = await page.evaluate(async () => {
      const lugares = [new Set(), new Set()];
      for (let i = 0; i < 7; i++) {
        ['novedad-anio-luz', 'novedad-anio-lamina'].forEach((id, k) => lugares[k].add(document.querySelector(`[data-testid="${id}"]`)?.style.transform ?? 'no está'));
        await new Promise((r) => setTimeout(r, 120));
      }
      return lugares.map((l) => l.size);
    });
    chequear('la luz recorre el borde y la lámina flota', [luz >= 3 || `la luz, ${luz} lugares`, lamina >= 3 || `la lámina, ${lamina} lugares`], [true, true]);
    await page.screenshot({ path: join(SALIDA, '2-tarjeta-encendida.png') });
    chequear('tocarlo lleva a la tarjeta, con el año de hoy', (await tarjeta().innerText()).includes(TX.anio.novedadBajada(ANIO)), true);
    await page.waitForTimeout(1600);
    await page.screenshot({ path: join(SALIDA, '3-tarjeta.png') });
    await page.getByTestId('novedad-anio-ver').first().click({ position: { x: 60, y: 60 } });
    const hoja = page.getByTestId('novedad-anio-hoja').filter({ visible: true }).first();
    await hoja.waitFor({ timeout: 10000 });
    await page.waitForTimeout(3200);
    await page.screenshot({ path: join(SALIDA, '4-que-es.png') });
    const enLaHoja = await hoja.innerText();
    chequear('«Qué es» tiene los tres pasos y tus días de verdad, sin el descanso ni el de antes del alta', [
      TX.anio.novedadPasos(ANIO).every((p) => enLaHoja.includes(p.que) && enLaHoja.includes(p.texto)), enLaHoja.split('\n').map((x) => x.trim()).includes(String(DIAS.length)),
    ], [true, true]);
    await page.getByText(TX.anio.ahoraNo, { exact: true }).last().click();
    await page.waitForTimeout(1200);
    await page.getByTestId('novedad-anio-abrir').first().click();
    await page.waitForTimeout(330);
    await page.screenshot({ path: join(SALIDA, '5-portal.png') });
    await page.getByText(TX.anio.tocaParaEmpezar, { exact: true }).first().waitFor({ timeout: 30000 });
    chequear('y la tarjeta abre «Mi año» de verdad', new URL(page.url()).pathname + new URL(page.url()).search, '/mi-anio');
    await page.screenshot({ path: join(SALIDA, '6-mi-anio.png') });
    await page.waitForTimeout(800);
    chequear('el 22/12, ya abierto, el aviso no sale más y la tarjeta sigue', [await abrir(`${ANIO}-12-22T10:00:00-03:00`), await hayTarjeta()], [false, true]);

    // ---- EL FINAL: EL 8/1 ----
    await abrir(`${ANIO + 1}-01-08T23:30:00-03:00`);
    chequear('el 8/1 a las 23:30 la tarjeta sigue, con el año que terminó', (await hayTarjeta()) && (await tarjeta().innerText()).includes(TX.anio.novedadBajada(ANIO)), true);
    chequear('el 9/1 a las 00:05 no hay nada, y no se pide nada', [await abrir(`${ANIO + 1}-01-09T00:05:00-03:00`), await hayTarjeta(), pedidos], [false, false, 0]);

    // ---- CON 9 DÍAS ----
    nueve = true;
    await olvidarLoVisto();
    const conNueve = [await abrir(`${ANIO}-12-23T10:00:00-03:00`), await hayTarjeta()];
    chequear('con 9 días entrenados no hay aviso ni tarjeta, aunque se pregunte', [...conNueve, pedidos > 0], [false, false, true]);
    nueve = false;

    // ---- ENTRENANDO: con una sesión andando, aunque ese día no haya salido, el aviso no se pone encima ----
    await olvidarLoVisto();
    await abrir(`${ANIO}-12-24T09:00:00-03:00`);
    await aviso().waitFor({ state: 'detached', timeout: 12000 }).catch(() => undefined);
    await page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).last().click({ timeout: 60000 });
    await page.getByLabel(TX.inicio.sumarSerie).first().waitFor({ timeout: 90000 });
    await olvidarLoVisto();
    const entrenando = await abrir(`${ANIO}-12-24T09:30:00-03:00`, () => page.getByLabel(TX.inicio.sumarSerie).first().waitFor({ timeout: 120000 }));
    chequear('entrenando, el aviso no se pone encima', entrenando, false);
  }
  chequear('sin errores de la página', errores, []);
} catch (e) {
  fallos++;
  console.log('  FALLA ' + String(e).split('\n')[0].slice(0, 220));
  await page.screenshot({ path: join(SALIDA, 'error.png') }).catch(() => {});
  if (errores.length) console.log('  --   ' + errores.join(' | '));
}
await nav.close();
const { error: eBorrar } = await borrarCuentaDePrueba(s);
console.log(`  ${eBorrar ? 'FALLA' : 'ok  '} cuenta borrada${eBorrar ? ': ' + eBorrar.message : ''}`);
if (eBorrar) fallos++;
process.exit(fallos ? 1 : 0);
