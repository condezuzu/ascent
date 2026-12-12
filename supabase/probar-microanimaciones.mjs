// LO QUE APARECÍA DE GOLPE (11/12, a pedido: «buscá cosas que aparezcan de la nada y haceles microanimaciones»). En la
// vista web de la nativa (:8090), con una cuenta descartable: desde que cada cosa aparece se mide, cuadro por cuadro,
// cuánto se ve (la opacidad de verdad, multiplicando la de todo lo que la envuelve) y dónde está. Tiene que arrancar
// casi invisible, terminar entera y, el globo y la palabra del botón, viajar unos píxeles.
//
//   node --env-file=.env.local supabase/probar-microanimaciones.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(6);

const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'microanimaciones');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
const correo = `agusconde20+ascent-mi-${sello}@gmail.com`;
const clave = `Mi-${sello}-Kp3`;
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
await s.from('profiles').update({ username: `mi_${sello.slice(-6)}` }).eq('id', uid);

console.log('Lo que aparecía de golpe');
const nav = await chromium.launch();
const page = await (await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-UY', timezoneId: 'America/Montevideo' })).newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
const texto = (t) => page.getByText(t, { exact: true }).last();

// Se instala antes de que aparezcan. Cada blanco se busca en cada cambio del DOM; la primera vez que está y ocupa
// lugar, se lo sigue 1,2 s cuadro por cuadro.
const vigilar = (blancos) =>
  page.evaluate((b) => {
    window.__vistos = {};
    const buscar = ({ testid, texto }) =>
      testid
        ? document.querySelector(`[data-testid="${testid}"]`)
        : [...document.querySelectorAll('div')].find((n) => n.childElementCount === 0 && n.textContent === texto);
    const cuanto = (n) => {
      let o = 1;
      for (let x = n; x && x !== document.body; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
      return o;
    };
    // Lo que se corre por su propia animación: solo los envoltorios más cercanos, porque la pantalla de la sesión
    // entera también entra deslizándose y arrastra todo.
    const corrido = (n) => {
      let y = 0;
      for (let x = n, i = 0; x && i < 3; x = x.parentElement, i++) {
        const t = getComputedStyle(x).transform;
        if (t && t !== 'none') y += new DOMMatrixReadOnly(t).m42;
      }
      return y;
    };
    const seguir = (nombre, n, blanco) => {
      const muestras = [];
      const t0 = performance.now();
      const paso = () => {
        // Aparece cambia de envoltorio al terminar y el nodo se vuelve a montar: se lo busca de nuevo.
        if (!n.isConnected) n = buscar(blanco) ?? n;
        muestras.push({ op: cuanto(n), y: corrido(n) });
        if (performance.now() - t0 < 1200) requestAnimationFrame(paso);
        else window.__vistos[nombre] = muestras;
      };
      paso();
    };
    const pendientes = new Map(Object.entries(b));
    const mirar = () => {
      for (const [nombre, blanco] of pendientes) {
        const n = buscar(blanco);
        if (n && n.getBoundingClientRect().width > 0) {
          pendientes.delete(nombre);
          seguir(nombre, n, blanco);
        }
      }
    };
    new MutationObserver(mirar).observe(document.body, { childList: true, subtree: true, characterData: true });
    mirar();
  }, blancos);
const resumen = async (nombre) => {
  const m = await page.evaluate((x) => window.__vistos[x] ?? null, nombre);
  if (!m) return null;
  const ys = m.map((x) => x.y);
  return { primera: m[0].op < 0.5, ultima: m[m.length - 1].op > 0.95, viaja: Math.round(Math.max(...ys) - Math.min(...ys)) };
};

try {
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(clave);
  await texto('Entrar').click({ timeout: 60000 });
  await texto(TX.inicio.iniciarEntrenamiento).waitFor({ timeout: 120000 });
  await page.waitForTimeout(1500);
  await vigilar({
    globo: { testid: 'globo-series' },
    terminarSerie: { texto: TX.sesion.terminarSerie },
    sumarOtra: { texto: TX.sesion.sumarOtra },
  });

  // El globo del +, que una cuenta nueva ve la primera vez que entrena.
  await texto(TX.inicio.iniciarEntrenamiento).click();
  await page.getByLabel(TX.inicio.sumarSerie).first().waitFor({ timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(SALIDA, '1-globo.png') });
  const globo = await resumen('globo');
  chequear('el globo del + entra: arranca casi invisible, termina entero y baja desde lo que explica', globo && [globo.primera, globo.ultima, globo.viaja >= 4], [true, true, true]);

  // La meta más chica es ×2; hechas las dos, el + se vuelve «Terminar serie» y abajo aparece «Sumar otra».
  await texto('×2').click({ timeout: 30000 });
  await page.waitForTimeout(600);
  for (let i = 0; i < 2; i++) {
    await page.getByLabel(TX.inicio.sumarSerie).first().click();
    await page.waitForTimeout(1500);
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SALIDA, '2-terminar-serie.png') });
  const terminar = await resumen('terminarSerie');
  chequear('en el +, «Terminar serie» entra subiendo, no de golpe', terminar && [terminar.primera, terminar.ultima, terminar.viaja >= 4], [true, true, true]);
  const otra = await resumen('sumarOtra');
  chequear('«Sumar otra» entra abriéndose lugar', otra && [otra.primera, otra.ultima], [true, true]);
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
