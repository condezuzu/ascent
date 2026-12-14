// LAS MEDALLAS (3/12, galería 29, migración 106): la base decide cuáles tienes y la pantalla lo muestra igual. Contra la
// base real, en la vista web de la nativa (:8090), con dos cuentas amigas: tu perfil dice cuántas tienes, el muro las
// cuenta igual, cada filtro muestra lo suyo, una que no tienes dice cuánto falta y no se puede poner, y las que pones
// en el 1, el 2 o el 3 quedan en la base, al lado de tu nombre y en tu perfil como lo ve tu amigo.
// 6/12 (migración 108): mientras no elijas, tus tres son tus mejores de fuerza (las da la base con el percentil que deja
// el teléfono al abrir la app), tu amigo las ve en el ranking, y la que sacas no vuelve.
//
//   node --env-file=.env.local supabase/probar-medallas.mjs
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { pasarLaEntradaNativa, borrarCuentaDePrueba, limiteDeSonda, sinAvisoDeLogro } from './utiles.mjs';
limiteDeSonda(10);
const AQUI = dirname(fileURLToPath(import.meta.url));
const { TEXTOS_ES: TX } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'textos.ts')).href);
const { cuantas, estadoDe } = await import(pathToFileURL(join(AQUI, '..', 'nucleo', 'logros.ts')).href);
const SALIDA = join(AQUI, '..', 'capturas', 'medallas');
mkdirSync(SALIDA, { recursive: true });
const sello = Date.now().toString(36);
let fallos = 0;
const chequear = (que, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`  ${bien ? 'ok  ' : 'FALLA'} ${que}${bien ? '' : `: esperado ${JSON.stringify(esperado)}, obtuve ${JSON.stringify(real)}`}`);
};
const nuevo = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
console.log('Las medallas');
const cuenta = async (letra) => {
  const s = nuevo();
  const correo = `agusconde20+ascent-me${letra}-${sello}@gmail.com`;
  const clave = `Me${letra}-${sello}-Kp3`;
  const { error } = await s.auth.signUp({ email: correo, password: clave });
  if (error) throw new Error('no se pudo crear la cuenta: ' + error.message);
  const id = (await s.auth.getUser()).data.user.id;
  const username = `me${letra}_${sello.slice(-6)}`;
  await s.from('profiles').update({ username, sexo: 'm' }).eq('id', id);
  return { s, id, correo, clave, username };
};
const yo = await cuenta('a');
const amigo = await cuenta('b');
const HOY = (await yo.s.rpc('mi_hoy')).data;
const dia = (n) => {
  const d = new Date(`${HOY}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
// Dos semanas de días, las tres marcas (420) y 80 kg: banca, sentadilla, muerto, total y las de tu peso.
await yo.s.from('logs').insert(Array.from({ length: 14 }, (_, i) => ({ user_id: yo.id, fecha: dia(i + 1), racha_del_dia: 14 - i })));
await yo.s.from('prs').insert([['sentadilla', 140], ['press_banca', 100], ['peso_muerto', 180]].map(([ejercicio, peso]) => ({ user_id: yo.id, ejercicio, peso, reps: 1, es_real: true, fecha: dia(2) })));
await yo.s.rpc('anotar_peso', { p_valor: 80 });
const { data: pedido } = await yo.s.from('friendships').insert({ solicitante: yo.id, destinatario: amigo.id }).select('id').single();
await amigo.s.from('friendships').update({ estado: 'aceptada' }).eq('id', pedido.id);
const enLaBase = async () => (await yo.s.rpc('mis_logros')).data;
let mis = await enLaBase();
let { tengo, de } = cuantas(mis, HOY);
chequear('la base da las de los datos (días, marcas, kilos, total, las de tu peso, amigo)', ['dias-1', 'marcas-1', 'banca-100', 'total-400', 'muerto-doble', 'amigo-1'].map((id) => !!mis.ganadas[id]), [true, true, true, true, true, true]);
await sinAvisoDeLogro(yo.s);
await sinAvisoDeLogro(amigo.s);

const nav = await chromium.launch();
const contexto = () => nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-UY', timezoneId: 'America/Montevideo' });
const errores = [];
const entrar = async (quien) => {
  const page = await (await contexto()).newPage();
  page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.evaluate(([u]) => localStorage.setItem(`ascent:guia:${u}`, JSON.stringify({ uid: u, recorrido: true, paso: 0, globos: ['elegir', 'series', 'descanso', 'peso', 'terminar', 'carga', 'sugerido', 'mas', 'grupo', 'stats', 'album', 'amigos', 'rutina', 'pasos', 'calendario'] })), [quien.id]);
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await pasarLaEntradaNativa(page);
  await page.locator('input[type=email], input[inputmode=email]').first().fill(quien.correo, { timeout: 90000 });
  await page.locator('input[type=password]').first().fill(quien.clave);
  await page.getByText(TX.entrar.entrar, { exact: true }).last().click({ timeout: 60000 });
  await page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).first().waitFor({ timeout: 180000 });
  return page;
};
const visible = (page, id) => page.getByTestId(id).filter({ visible: true }).first();
// 14/12: ganar una medalla baja el aviso del logro, que tapa tu nombre y el de arriba; varias, de a una. Se espera a
// que no quede ninguno (tres vueltas seguidas sin aviso), como el que mira sin tocar.
const sinAviso = async (page) => {
  for (let quieto = 0, i = 0; quieto < 3 && i < 150; i++) {
    quieto = (await page.getByTestId('aviso-logro').filter({ visible: true }).count()) ? 0 : quieto + 1;
    await page.waitForTimeout(700);
  }
};
try {
  const page = await entrar(yo);
  // Abrir la app deja tu percentil en `medallas`: con eso la base te da las de fuerza y te llena los tres lugares.
  const guardado = async () => (await yo.s.from('medallas').select('actualizado').order('actualizado', { ascending: false }).limit(1)).data?.[0]?.actualizado ?? null;
  const esperarGuardado = async (antes) => {
    for (let i = 0; i < 40 && (await guardado()) === antes; i++) await page.waitForTimeout(500);
  };
  await esperarGuardado(null);
  mis = await enLaBase();
  ({ tengo, de } = cuantas(mis, HOY));
  // LAS QUE SE VEN (8/12): con las cinco pestañas montadas detrás, el primer «logros-al-lado» de la página puede ser el
  // de tu fila en Ranking, fuera de la pantalla. Cuenta el que está a la vista: lo que hay en su centro es él.
  const alLado = (donde) => donde.locator('[data-testid="logros-al-lado"]').evaluateAll((ns) => {
    const n = ns.find((x) => {
      const r = x.getBoundingClientRect();
      if (r.width === 0 || r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight) return false;
      const y = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!y && (x === y || x.contains(y));
    });
    return n ? n.querySelectorAll('svg').length : 0;
  });
  const alLadoEnInicio = () => alLado(page);
  await sinAviso(page);
  chequear('en Inicio, al lado de tu nombre, ya están las tres de fuerza (las pide después de guardar tu percentil)', await alLadoEnInicio(), 3);
  await page.goto('http://localhost:8090/yo', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await visible(page, 'abrir-medallas').waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(SALIDA, '1-perfil.png') });
  const solas = (await enLaBase()).puestas;
  chequear('sin elegir, al lado de tu nombre van tres de fuerza, que da la base', [solas.every((id) => /^fuerza-[a-z]+-(luna|planeta|estrella)$/.test(id ?? '')), await alLado(page)], [true, 3]);
  chequear('tu perfil dice cuántas tienes de las que hay', (await visible(page, 'abrir-medallas').innerText()).replace(/\s+/g, ' ').trim(), `${TX.logros.titulo} ${TX.logros.deCuantas(String(tengo), String(de))}`);
  await visible(page, 'abrir-medallas').click();
  await visible(page, 'logros-lista').waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SALIDA, '2-muro.png') });
  // 5/12: la ficha está desde el principio, y tocar una medalla no corre la lista (antes saltaba debajo del dedo).
  const arribaDeLaLista = async () => Math.round((await visible(page, 'logros-lista').boundingBox()).y);
  const antes = [await page.getByTestId('logros-ficha').filter({ visible: true }).count() > 0 && (await visible(page, 'logros-ficha').innerText()).includes(TX.logros.tocaUna), await arribaDeLaLista()];
  await visible(page, 'logro-dias-1').click();
  await page.waitForTimeout(400);
  chequear('la ficha está antes de tocar, y tocar una no corre la lista', [antes[0], await arribaDeLaLista()], [true, antes[1]]);
  const enPantalla = async () => page.locator('[data-testid^="logro-"]').filter({ visible: true }).evaluateAll((ns) => ns.map((n) => n.dataset.testid.slice('logro-'.length)));
  const todas = await enPantalla();
  await visible(page, 'logros-tengo').click();
  await page.waitForTimeout(400);
  const lasMias = await enPantalla();
  await visible(page, 'logros-progreso').click();
  await page.waitForTimeout(400);
  const enCamino = await enPantalla();
  chequear('el muro cuenta igual, y cada filtro muestra lo suyo según la base', [
    await visible(page, 'logros-cuantas').innerText(), todas.length, lasMias.length, lasMias.every((id) => estadoDe(id, mis) === 'tengo'), enCamino.length > 0 && enCamino.every((id) => estadoDe(id, mis) === 'progreso'),
  ], [TX.logros.cuantas(tengo, de), de, tengo, true, true]);

  // Una que no tienes: dice cuánto falta y no tiene lugares.
  await visible(page, 'logros-todas').click();
  await visible(page, 'logro-dias-1000').click();
  await page.waitForTimeout(400);
  const ficha = await visible(page, 'logros-ficha').innerText();
  chequear('una que no tienes dice cuánto falta y no se puede poner', [ficha.includes(TX.logros.deCuantas(String(mis.progreso['dias-1000'][0]), '1000')), await page.getByTestId('logros-lugar-1').filter({ visible: true }).count()], [true, 0]);

  // Poner: banca 100 en el 1, después días 1 en el 1 (la banca sale), y la banca en el 2; la tercera de fuerza queda.
  const poner = async (id, n) => {
    await visible(page, `logro-${id}`).click();
    await page.waitForTimeout(300);
    await visible(page, `logros-lugar-${n}`).click();
    await page.waitForTimeout(1500);
  };
  await poner('banca-100', 1);
  await poner('dias-1', 1);
  await poner('banca-100', 2);
  await page.screenshot({ path: join(SALIDA, '3-puestas.png') });
  chequear('lo que pones queda en la base y al lado de tu nombre', [(await enLaBase()).puestas, await alLado(page)], [['dias-1', 'banca-100', solas[2]], 3]);
  // Tocar el lugar de la que está ahí la saca, también a la que vino sola.
  await poner('banca-100', 2);
  await poner(solas[2], 3);
  chequear('tocar su lugar la saca, también a la de fuerza que vino sola', (await enLaBase()).puestas, ['dias-1', null, null]);
  // Y no vuelve: abrir la app guarda tu percentil otra vez, y la base ya no toca tus lugares.
  const antesDeVolver = await guardado();
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).first().waitFor({ timeout: 120000 });
  await esperarGuardado(antesDeVolver);
  chequear('la que sacaste no vuelve aunque la app guarde tu percentil de nuevo', [(await guardado()) !== antesDeVolver, (await enLaBase()).puestas], [true, ['dias-1', null, null]]);
  await page.goto('http://localhost:8090/medallas', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await visible(page, 'logros-lista').waitFor({ timeout: 60000 });
  await poner('banca-100', 2);
  await page.goto('http://localhost:8090/yo', { waitUntil: 'domcontentloaded', timeout: 120000 });

  await visible(page, 'abrir-medallas').waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(SALIDA, '4-perfil-con-tres.png') });
  chequear('al volver, tu perfil las muestra', await alLado(page), 2);

  // Como lo ve tu amigo.
  const suya = await entrar(amigo);
  await suya.goto(`http://localhost:8090/perfil/${yo.id}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await suya.getByText(yo.username, { exact: true }).first().waitFor({ timeout: 60000 });
  await suya.waitForTimeout(2500);
  await suya.screenshot({ path: join(SALIDA, '5-como-te-ve-tu-amigo.png') });
  chequear('tu amigo ve tus dos al lado de tu nombre', await alLado(suya), 2);
  // 8/12: tocadas, las de un amigo dicen su nombre (no se podían tocar). El globo, a la vista: lo de su centro es él. El
  // globo no recibe toques, y `elementFromPoint` saltea lo que no los recibe: al texto se le habilitan para medir.
  const primerDia = TX.logros.deVida['dias-1'].nombre;
  // Todos los textos con ese nombre (puede haber otro en una pestaña de abajo): alguno tiene que estar a la vista.
  const globoALaVista = () => suya.getByText(primerDia, { exact: true }).evaluateAll((ns) => {
    const tapan = [];
    for (const n of ns) {
      n.style.pointerEvents = 'auto';
      const r = n.getBoundingClientRect();
      const x = r.width > 0 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (x && (n === x || n.contains(x))) return true;
      if (x) tapan.push((x.textContent ?? '').slice(0, 30));
    }
    return tapan.length ? `tapado por: ${tapan.join(' | ')}` : null;
  }).catch(() => null);
  await suya.getByRole('button', { name: primerDia, exact: true }).filter({ visible: true }).first().click({ timeout: 15000 }).catch(() => {});
  await suya.waitForTimeout(400);
  chequear('en su perfil, tocar una de sus medallas dice su nombre', await globoALaVista(), true);
  // Y en el ranking, en tu fila (las de marca ya no van ahí: son del muro).
  await suya.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await suya.getByText(TX.nav.social, { exact: true }).last().click({ timeout: 60000 });
  const tuFila = suya.getByTestId('ranking-fila').filter({ hasText: yo.username }).first();
  await tuFila.waitFor({ timeout: 60000 });
  await suya.waitForTimeout(2500);
  await suya.screenshot({ path: join(SALIDA, '6-ranking-de-tu-amigo.png') });
  chequear('tu amigo ve tus dos al lado de tu nombre en el ranking', await alLado(tuFila), 2);
  // Y en el ranking: tu fila es la primera (tienes racha), así que el globo cae sobre la de tu amigo, que lo tapaba.
  const filas = await suya.getByTestId('ranking-fila').filter({ visible: true }).allInnerTexts();
  await tuFila.getByRole('button', { name: primerDia, exact: true }).first().click({ timeout: 15000 }).catch(() => {});
  await suya.waitForTimeout(400);
  const enElRanking = await globoALaVista();
  await suya.screenshot({ path: join(SALIDA, '6b-globo-en-el-ranking.png') });
  chequear('en el ranking, tocar una de sus elegidas dice su nombre, encima de la fila de abajo', [filas.length >= 2 && filas[0].includes(yo.username), enElRanking], [true, true]);

  // 8/12, como el dueño: Social abierto, cambias una medalla desde tu perfil y vuelves a Social sin cerrar la app. Las
  // del ranking se pedían solo cuando cambiaba la lista de amigos: seguían las de antes.
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByText(TX.inicio.iniciarEntrenamiento, { exact: true }).first().waitFor({ timeout: 180000 });
  await sinAviso(page);
  const social = page.getByText(TX.nav.social, { exact: true }).filter({ visible: true }).last();
  await social.click({ timeout: 60000 });
  const miFila = page.getByTestId('ranking-fila').filter({ hasText: yo.username }).filter({ visible: true }).first();
  await miFila.waitFor({ timeout: 60000 });
  await page.waitForTimeout(2500);
  const enSocialAntes = await alLado(miFila);
  await page.getByText(TX.nav.inicio, { exact: true }).filter({ visible: true }).last().click();
  await page.getByLabel(TX.nav.yo).filter({ visible: true }).first().click({ timeout: 30000 });
  await visible(page, 'abrir-medallas').click({ timeout: 60000 });
  await visible(page, 'logros-lista').waitFor({ timeout: 60000 });
  await poner(solas[2], 3);
  for (let i = 0; i < 4 && !(await social.isVisible().catch(() => false)); i++) {
    await page.getByText(TX.general.volver, { exact: true }).filter({ visible: true }).first().click({ timeout: 15000 });
    await page.waitForTimeout(700);
  }
  await social.click({ timeout: 30000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: join(SALIDA, '7-social-despues-de-cambiar.png') });
  chequear('pones una tercera y vuelves a Social sin recargar: tu fila ya tiene las tres', [enSocialAntes, await alLado(miFila)], [2, 3]);
  chequear('sin errores de la página', errores, []);
} catch (e) {
  fallos++;
  console.log('  FALLA ' + String(e).split('\n')[0].slice(0, 200));
}
await nav.close();
const { error: e1 } = await borrarCuentaDePrueba(yo.s);
const { error: e2 } = await borrarCuentaDePrueba(amigo.s);
console.log(`  ${e1 || e2 ? 'FALLA' : 'ok  '} cuentas borradas`);
if (e1 || e2) fallos++;
process.exit(fallos ? 1 : 0);
