import { DESCANSO_PREDETERMINADO } from '@nucleo/reglas';
import { cierreSolo } from '@nucleo/sesiones';
import { plataforma } from '@plataforma';
import type { EstadoBloques } from '@nucleo/bloques';
import type { Vigilancia } from '@nucleo/llegada';
import { eventos } from '@compartido/eventos';

const CLAVE = 'ascent:sesion';
const CLAVE_LLEGADA = 'ascent:llegada';
const CLAVE_DURACION = 'ascent:descanso-sesion';
const CLAVE_META = 'ascent:meta-bloque';

/**
 * El evento `storage` del navegador solo llega a las OTRAS pestañas, nunca a
 * la que escribió. Sin este aviso propio, la franja no aparecía hasta cambiar
 * de pantalla: empezabas la sesión y no pasaba nada visible abajo.
 */
export const AVISO = 'ascent:sesion-cambio';

/**
 * El aviso lleva QUIÉN escribió. La instancia del hook que guardó no tiene
 * que volver a leer lo que acaba de escribir: esa relectura es asíncrona, y con
 * dos toques seguidos del `+` una lectura vieja terminaba DESPUÉS de una nueva
 * y le devolvía al total el número de antes ("2 de 3 · 1 en total"). Las otras
 * instancias —el vigilante del gimnasio— sí releen: para eso existe el aviso.
 */
const avisar = (dueno?: symbol) => eventos.emitir(AVISO, dueno ? { dueno } : undefined);

/** Si el aviso lo dio esta misma instancia. */
export function esMio(dato: unknown, yo: symbol): boolean {
  return !!dato && typeof dato === 'object' && (dato as { dueno?: unknown }).dueno === yo;
}

/**
 * Lo que se guarda de la sesión en curso.
 *
 * `porUbicacion`, `series` e `id` son OPCIONALES a propósito: una caché
 * escrita por una versión anterior sigue siendo válida, solo que sin esos
 * campos. Si fueran obligatorios, actualizar la app le borraría la sesión en
 * curso a quien estuviera entrenando justo en ese momento.
 *
 * POR QUÉ ESTÁN. Ahora hay DOS cosas mirando la sesión a la vez —la pantalla y
 * el vigilante del gimnasio, que vive en el armazón— y se sincronizan por esta
 * caché más un aviso. Con solo `inicio` y `desfasaje`, la segunda se enteraba
 * de que había sesión pero no de si había arrancado sola ni de cuántas series
 * llevaba, así que decidía con datos viejos.
 */
export type SesionCacheada = {
  inicio: string;
  desfasaje: number;
  porUbicacion?: boolean;
  series?: number;
  id?: string | null;
  /**
   * El bloque en curso y los ya cerrados. Vive en el teléfono y no en la base
   * porque la META es intención, no un hecho: "voy a hacer tres" no es algo
   * que haya pasado, y la base solo guarda lo que pasó. Lo que sí sube es la
   * lista de bloques cerrados, por `fijar_bloques`.
   */
  bloques?: EstadoBloques;
  /**
   * Si el bloque en curso es una SUGERENCIA de la rutina sin confirmar (fantasma).
   * Vive acá para que sobreviva a que iOS mate la app: sin esto, al reabrir la
   * sesión el ejercicio propuesto se vería como uno YA elegido, y el primer + le
   * anotaría una serie a lo adivinado —justo lo que el fantasma existe para
   * evitar—. Opcional como el resto: una caché vieja simplemente no lo trae.
   */
  sugerido?: boolean;
  /**
   * La última actividad, en hora de SERVIDOR (migración 37): la sesión se
   * cierra sola media hora después. Opcional, como el resto: una caché de
   * una versión anterior cae en la regla de las dos horas.
   */
  ultimaActividad?: string | null;
  /**
   * CUÁNDO SE TOCÓ "TERMINAR" Y NO SALIÓ, en hora del teléfono (13/10). Sin
   * señal el cierre falla y se reintenta más tarde: sin esto, la sesión se
   * cerraba a la hora del reintento y la duración salía inflada. Se borra si
   * después hubo actividad: siguió entrenando.
   */
  quisoTerminar?: number | null;
  /**
   * Los bloques de la base todavía no se trajeron (ver `unirConGuardados`):
   * los `bloques` de acá son solo lo contado en este teléfono y no se pueden
   * subir tal cual. Sobrevive a cerrar la app a propósito: sin señal, la
   * próxima apertura tiene que volver a intentarlo, no dar la caché por buena.
   */
  faltanBloques?: boolean;
  /**
   * La cadena de la rutina del día, calculada al iniciar (cacería del 15/10): vivía
   * solo en memoria y, si iOS mataba la app, la rutina dejaba de proponer. No se
   * recalcula al reabrir: pasada la medianoche daría la rutina de otro día.
   */
  rutina?: string[];
  rutinaGuardada?: boolean;
};

/**
 * Caché de la sesión en curso, en el propio teléfono.
 *
 * Existe para que la franja de arriba de la barra (§17.6b) se pinte en TODAS
 * las pantallas sin pedir un `mi_sesion` por navegación. La base sigue siendo
 * la autoridad: `/sesion` la consulta de verdad y pisa esto con lo que diga.
 *
 * Se guarda el `inicio` del servidor y el desfasaje del reloj del teléfono,
 * que es todo lo que hace falta para contar (§17.5).
 */
export async function guardarSesionCache(s: SesionCacheada, dueno?: symbol) {
  // En la fila de `actualizarSesionCache`: si no, un actualizar que ya había leído
  // la sesión anterior la guardaba encima de esta.
  await enFila(() => plataforma.almacenamiento.guardar(CLAVE, JSON.stringify(s)));
  avisar(dueno);
}

/**
 * Devuelve la sesión cacheada, o null si no hay o si ya pasó el tope de 4
 * horas. Ese vencimiento lo aplica también el servidor (§17.3): sin esto la
 * franja seguiría mostrando una sesión que la base ya dio por abandonada.
 */
export async function leerSesionCache(): Promise<SesionCacheada | null> {
  const crudo = await plataforma.almacenamiento.leer(CLAVE);
  if (!crudo) return null;
  try {
    const s = JSON.parse(crudo) as SesionCacheada;
    if (typeof s?.inicio !== 'string' || typeof s?.desfasaje !== 'number') return null;
    // La MISMA regla que la base: media hora sin actividad, o dos horas si nunca
    // se tocó nada. Sin esto el teléfono mostraría corriendo, sin señal, una
    // sesión que la base ya cerró.
    if (!Number.isFinite(Date.parse(s.inicio)) || cierreSolo(s, Date.now() - s.desfasaje)) {
      // Sin la fila: esto corre ADENTRO de un paso de ella (el leer de `actualizar`).
      await borrarSinFila();
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------
// EL RELOJ DE LOS TOQUES (4/10)
// ---------------------------------------------------------------
//
// Un refresco —`confirmar` contra la base, o `releerCache`— decide con una FOTO:
// la caché y la respuesta de la base, leídas un rato antes de aplicarlas. Un `+`
// tocado en el medio no está en la foto, y el refresco lo pisaba: el descanso
// arrancaba pero el punto y el total volvían atrás, y el `+` siguiente subía el
// mismo número. Quedaba una serie menos de las que se hicieron.
//
// Vive ACÁ, a nivel de módulo, y no en el hook: hay más de una instancia —la
// pantalla y el vigilante— y el refresco de una pisaba el toque de la otra a
// través de la caché.
let toques = 0; // cambios locales del conteo o de los bloques, desde que arrancó la app
let enVuelo = 0; // de esos, los que todavía no terminaron de escribirse en la caché

// EL LEER-MEZCLAR-GUARDAR, DE A UNO (4/10). Cambiar una clave de la sesión
// guardada es leer el objeto, mezclarle la clave y guardarlo. Dos que lo hacían
// cruzados —el `+` y la marca de actividad, o proponer el modo y la marca— se
// pisaban: el segundo en guardar escribía lo que había leído ANTES de que
// guardara el primero. La caché quedaba una serie atrás, o sin la marca de
// actividad (y media hora después daba la sesión por cerrada), o sin el modo
// del bloque. Es la misma fila que usa la cola (`enTurno`, en `cola.ts`).
let turno: Promise<unknown> = Promise.resolve();

function enFila<R>(fn: () => Promise<R>): Promise<R> {
  const paso = turno.then(fn);
  turno = paso.catch(() => undefined);
  return paso;
}

/**
 * LA ÉPOCA DE LA SESIÓN (15/10): empezar o terminar una sesión también invalida
 * lo que una pregunta a la base trajo antes. Sin esto, un "no hay sesión" que
 * salió antes de Iniciar borraba la nueva al llegar, y un "está corriendo" que
 * salió antes de Terminar la resucitaba. Mueve el mismo reloj que los toques,
 * así hay uno solo; no toca `enVuelo` (no queda nada a medio guardar).
 */
export function cambioDeSesion(): void {
  toques++;
}

/** Cuántos cambios locales van. Se anota al EMPEZAR a preguntarle a la base. */
export function relojDeToques(): number {
  return toques;
}

/**
 * Se llama justo ANTES de leer la caché y devuelve la pregunta "¿lo que leí
 * sigue valiendo?". Deja de valer si había un toque sin terminar de guardarse
 * —la lectura no lo trae— o si hubo otro después de `desde`.
 */
export function fotoDeLaCache(desde: number = toques): () => boolean {
  const completa = enVuelo === 0;
  return () => completa && toques === desde;
}

/**
 * Cambiar UNA cosa de la sesión cacheada sin tocar el resto.
 *
 * Existe por el contador de series: subirlo tenía que actualizar la caché para
 * que la otra instancia del hook lo vea, y reescribir el objeto entero desde
 * ahí obligaba a acordarse del `inicio` y del `desfasaje` — o sea, a poder
 * borrarlos por olvido en el archivo equivocado.
 *
 * Si no hay sesión guardada no hace nada: no se inventa una a partir de un
 * cambio parcial.
 *
 * `antes` es lo que tiene que quedar a salvo ANTES que la caché: la cola (ver
 * `serieHecha`). Va acá adentro para que el toque cuente como "en vuelo" desde
 * que se tocó, y no recién cuando le llega el turno a la caché.
 *
 * `parcial` como función recibe lo guardado EN SU TURNO: para lo que se decide mirando lo de antes (30/11).
 */
export async function actualizarSesionCache(
  parcial: Partial<SesionCacheada> | ((actual: SesionCacheada) => Partial<SesionCacheada>),
  dueno?: symbol,
  antes?: () => Promise<unknown>
) {
  // Un cambio del conteo o de los bloques es un TOQUE, y se anota YA, antes del
  // primer `await` (ver "el reloj de los toques").
  const esToque = typeof parcial !== 'function' && ('series' in parcial || 'bloques' in parcial);
  if (esToque) {
    toques++;
    enVuelo++;
  }
  let guardado = false;
  try {
    // `antes` va AFUERA de la fila: es la cola, que tiene la suya, y puede
    // tardar; adentro tendría esperando a todos los demás.
    if (antes) await antes();
    const paso = turno.then(async () => {
      const actual = await leerSesionCache();
      if (!actual) return false;
      await plataforma.almacenamiento.guardar(CLAVE, JSON.stringify({ ...actual, ...(typeof parcial === 'function' ? parcial(actual) : parcial) }));
      return true;
    });
    turno = paso.catch(() => undefined);
    guardado = await paso;
  } finally {
    // ANTES del aviso y no después: la otra instancia relee al oírlo, y con el
    // toque todavía "en vuelo" descartaría justo la lectura que ya es buena.
    if (esToque) enVuelo--;
  }
  if (guardado) avisar(dueno);
}

async function borrarSinFila() {
  await plataforma.almacenamiento.borrar(CLAVE);
  await plataforma.efimero.borrar(CLAVE_DURACION);
}

export async function borrarSesionCache(dueno?: symbol) {
  // En la fila: un actualizar que leyó antes de esto guardaba la sesión terminada
  // de nuevo, y volvía a aparecer en el teléfono.
  await enFila(borrarSinFila);
  avisar(dueno);
}

/**
 * La duración de descanso elegida con un preset vale para lo que queda de
 * ESTA sesión y no pisa el predeterminado de Ajustes (§18.5).
 *
 * Va en el almacenamiento EFÍMERO y no en estado de React porque la franja se
 * vuelve a montar en cada pantalla; y no en el persistente porque tiene que
 * morirse al cerrar la app: mañana se arranca con el predeterminado, no con
 * los 90 segundos de los accesorios de ayer.
 */
/**
 * La última meta que usaste, para que la próxima sesión arranque ahí.
 *
 * Va en `almacenamiento` y NO en `efimero` —al revés que la duración del
 * descanso— porque tiene que sobrevivir a cerrar la app: si entrenás siempre
 * de a cuatro, volver a elegirlo cada día es el impuesto que hace que se deje
 * de usar. Es la misma razón por la que el ejercicio arranca en
 * `ultimo_ejercicio()`.
 */
export async function leerMetaPreferida(): Promise<number | null> {
  const v = Number(await plataforma.almacenamiento.leer(CLAVE_META));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function guardarMetaPreferida(meta: number) {
  return plataforma.almacenamiento.guardar(CLAVE_META, String(meta));
}

export async function leerDuracionDeSesion(): Promise<number | null> {
  const v = Number(await plataforma.efimero.leer(CLAVE_DURACION));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function guardarDuracionDeSesion(segundos: number) {
  return plataforma.efimero.guardar(CLAVE_DURACION, String(segundos));
}

/** El predeterminado del perfil, o 3 minutos si todavía no llegó. */
export function duracionPredeterminada(perfil: { duracion_descanso?: number } | null): number {
  return perfil?.duracion_descanso ?? DESCANSO_PREDETERMINADO;
}

// ---------------------------------------------------------------
// La visita al gimnasio en curso (§13)
//
// Sobrevive a cerrar la app a propósito: si llegaste, cerraste la app y la
// volviste a abrir a los diez minutos, la llegada sigue siendo la de antes y
// la sesión arranca con la hora correcta. Si esto viviera en estado de React
// se perdería en cada recarga y la espera empezaría de nuevo cada vez.
// ---------------------------------------------------------------

export async function leerVigilancia(): Promise<Vigilancia | null> {
  const crudo = await plataforma.almacenamiento.leer(CLAVE_LLEGADA);
  if (!crudo) return null;
  try {
    const v = JSON.parse(crudo) as Vigilancia;
    if (typeof v?.desde !== 'number' || typeof v?.ultimoAdentro !== 'number') return null;
    if (!Number.isFinite(v.desde) || !Number.isFinite(v.ultimoAdentro)) return null;
    return { desde: v.desde, ultimoAdentro: v.ultimoAdentro, arranco: v.arranco === true };
  } catch {
    return null;
  }
}

export async function guardarVigilancia(v: Vigilancia | null) {
  if (!v) return plataforma.almacenamiento.borrar(CLAVE_LLEGADA);
  return plataforma.almacenamiento.guardar(CLAVE_LLEGADA, JSON.stringify(v));
}
