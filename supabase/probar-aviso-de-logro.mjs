// EL AVISO DEL LOGRO (13/12, galería 40, la B; migración 110). En la vista web de la nativa (:8090), con dos cuentas
// descartables: la base dice qué medallas faltan avisar y la app las baja de a una. Se prueba lo que ve quien la gana:
// que baje (desde arriba, no de golpe), que no vuelva, que «Mostrar a todos» la ponga primera de tus tres y que
// «Guarda este momento» deje la foto en el álbum con la medalla y el día.
//
//   node --env-file=.env.local supabase/probar-aviso-de-logro.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda } from './utiles.mjs';

limiteDeSonda(6);

const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const { fechaDelSello, hoyISO } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'fechas.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'aviso-de-logro');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
let fallos = 0;
const chequear = (que, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`  ${bien ? 'ok  ' : 'FALLA'} ${que}${bien ? '' : `: esperado ${JSON.stringify(esperado)}, obtuve ${JSON.stringify(real)}`}`);
};

async function cuenta(letra) {
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const correo = `agusconde20+ascent-lg${letra}-${sello}@gmail.com`;
  const clave = `Lg-${sello}-Kp3`;
  const { error } = await c.auth.signUp({ email: correo, password: clave });
  if (error) throw new Error('No se pudo crear la cuenta: ' + error.message);
  const id = (await c.auth.getUser()).data.user.id;
  await c.from('profiles').update({ username: `lg${letra}_${sello.slice(-6)}` }).eq('id', id);
  return { c, id, correo, clave };
}

const A = await cuenta('a');
const B = await cuenta('b');
// Un amigo antes de abrir la app: «Primer amigo» la espera.
const pedido = await B.c.from('friendships').insert({ solicitante: B.id, destinatario: A.id }).select('id').single();
await A.c.from('friendships').update({ estado: 'aceptada' }).eq('id', pedido.data.id);

const sinAvisar = async () => ((await A.c.from('logros').select('id').eq('user_id', A.id).eq('avisada', false).order('id')).data ?? []).map((f) => f.id);

console.log('El aviso del logro');
const nav = await chromium.launch();
const page = await (await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-UY', timezoneId: 'America/Montevideo' })).newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
const texto = (t) => page.getByText(t, { exact: true }).last();
const aviso = page.getByTestId('aviso-logro');

// Dónde está el aviso cuadro por cuadro desde que aparece: tiene que bajar, no aparecer ya puesto.
const vigilarLaBajada = () =>
  page.evaluate(() => {
    window.__bajada = null;
    const mirar = () => {
      const n = document.querySelector('[data-testid="aviso-logro"]');
      if (!n) return requestAnimationFrame(mirar);
      const ys = [];
      const t0 = performance.now();
      const paso = () => {
        ys.push(n.getBoundingClientRect().top);
        if (performance.now() - t0 < 1000) requestAnimationFrame(paso);
        else window.__bajada = ys;
      };
      paso();
    };
    mirar();
  });

try {
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  // Sin la guía ni los globos de la primera vez, que bajan al mismo lugar.
  await page.evaluate((u) => {
    localStorage.setItem(`ascent:guia:${u}`, JSON.stringify({ uid: u, recorrido: true, paso: 0, globos: ['elegir', 'series', 'descanso', 'peso', 'terminar', 'carga', 'sugerido', 'mas', 'grupo', 'stats', 'album', 'amigos', 'rutina', 'pasos', 'calendario', 'subir'] }));
  }, A.id);
  await pasarLaEntradaNativa(page);
  await vigilarLaBajada();
  await page.locator('input[type=email], input[inputmode=email]').first().fill(A.correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(A.clave);
  await texto('Entrar').click({ timeout: 60000 });

  // 1. Al entrar, la que ya tenía esperando.
  await aviso.waitFor({ timeout: 120000 });
  chequear('al entrar baja «Primer amigo», con «Felicidades»', [await page.getByTestId('aviso-logro-nombre').textContent(), await aviso.getByText(TX.logros.aviso.etiqueta).count()], [TX.logros.deVida['amigo-1'].nombre, 1]);
  await page.waitForFunction(() => window.__bajada, null, { timeout: 5000 });
  const ys = await page.evaluate(() => window.__bajada);
  chequear('baja desde arriba de la pantalla hasta su lugar', [ys[0] < 0, ys[ys.length - 1] > 0, ys[ys.length - 1] < 80], [true, true, true]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(SALIDA, '1-primer-amigo.png') });
  await aviso.waitFor({ state: 'detached', timeout: 15000 });
  chequear('se va solo, y la base la da por avisada', await sinAvisar(), []);

  // 2. Una nueva mientras está abierta: el día, anotado por la API, y la app que vuelve al frente.
  const { error: eReg } = await A.c.rpc('registrar_dia', { p_origen: 'manual' });
  chequear('el día entra por la API', eReg?.message ?? null, null);
  // La nativa escucha AppState, que en la web es `visibilitychange`: la pestaña se esconde y vuelve.
  await page.evaluate(async () => {
    const fijar = (v) => {
      Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
      Object.defineProperty(document, 'hidden', { value: v === 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    fijar('hidden');
    await new Promise((r) => setTimeout(r, 400));
    fijar('visible');
  });
  await aviso.waitFor({ timeout: 30000 });
  chequear('al volver, baja «Primer día»', await page.getByTestId('aviso-logro-nombre').textContent(), TX.logros.deVida['dias-1'].nombre);
  await page.getByTestId('aviso-logro-mostrar').click();
  await page.getByTestId('aviso-logro-mostrada').waitFor({ timeout: 15000 });
  const puestas = (await A.c.from('logros_puestos').select('lugar, id').eq('user_id', A.id).order('lugar')).data;
  chequear('«Mostrar a todos» la pone primera de tus tres', puestas.map((p) => `${p.lugar}:${p.id}`)[0], '1:dias-1');
  await page.screenshot({ path: join(SALIDA, '2-mostrada.png') });

  const [elegir] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), page.getByTestId('aviso-logro-guardar').click()]);
  const foto = await page.screenshot({ type: 'jpeg', quality: 80 });
  await elegir.setFiles({ name: 'momento.jpg', mimeType: 'image/jpeg', buffer: foto });
  await texto(TX.logros.aviso.guardada).waitFor({ timeout: 60000 });
  await page.screenshot({ path: join(SALIDA, '3-guardada.png') });
  await aviso.waitFor({ state: 'detached', timeout: 15000 });
  const fotos = (await A.c.from('photos').select('logro').eq('user_id', A.id)).data;
  chequear('«Guarda este momento»: la foto queda en el álbum con su medalla', fotos.map((f) => f.logro), ['dias-1']);
  chequear('y las dos quedaron avisadas', await sinAvisar(), []);

  // 3. En el álbum: la medalla en la celda, y en la foto abierta con el día.
  await page.getByTestId('nombre-album').first().click();
  const enCelda = page.getByTestId('sello-logro').first();
  await enCelda.waitFor({ timeout: 30000 });
  await page.screenshot({ path: join(SALIDA, '4-album.png') });
  await enCelda.click({ force: true });
  await texto(fechaDelSello(hoyISO())).waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SALIDA, '5-visor.png') });
  chequear('en el álbum, la medalla en la celda y, abierta, con el día que se ganó', await texto(fechaDelSello(hoyISO())).isVisible(), true);

  // 4. Avisadas, no vuelven.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await texto(TX.inicio.iniciarEntrenamiento).waitFor({ timeout: 120000 });
  await page.waitForTimeout(6000);
  chequear('al volver a abrir, ningún aviso repetido', await aviso.count(), 0);
  chequear('sin errores de la página', errores, []);
} catch (e) {
  fallos++;
  console.log('  FALLA ' + String(e).split('\n')[0].slice(0, 200));
  await page.screenshot({ path: join(SALIDA, 'error.png') }).catch(() => {});
}
await nav.close();

for (const x of [A, B]) {
  const { error: eBorrar } = await borrarCuentaDePrueba(x.c);
  console.log(`  ${eBorrar ? 'FALLA' : 'ok  '} cuenta borrada${eBorrar ? ': ' + eBorrar.message : ''}`);
  if (eBorrar) fallos++;
}
process.exit(fallos ? 1 : 0);
