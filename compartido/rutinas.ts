import type { Cliente } from '@cliente';
import { plataforma } from '@plataforma';
import { disponible } from '@nucleo/esquema';
import { rutinaPorDia, sumarCambioDelBloque, type CambioDelBloque } from '@nucleo/rutina';
import { diaConLaLista, diasLimpios, ejerciciosDeHoy, entrenamientoParaCopiar, hayAlgo, semanaDeLaDeducida, type DiaDeSemana, type EjercicioDelDia, type Rutina } from '@nucleo/rutinas';
import { hoyISO, restarDias } from '@nucleo/fechas';
import { versionDelEsquema } from '@compartido/esquema';
import { leerPerfilCache } from '@compartido/cache';
import { miId } from '@compartido/quienSoy';
import { eventos, LISTA_DE_HOY_CAMBIO, RUTINA_CAMBIO } from '@compartido/eventos';
import { esPropio } from '@nucleo/propios';

/**
 * LAS RUTINAS, del lado del teléfono (14/10). Las reglas viven en
 * `nucleo/rutinas.ts`; acá están los viajes a la base.
 *
 * Con la base anterior a la 75 no hay rutinas guardadas: se ve la deducida del
 * historial y nada más.
 */

export type DatoDeEjercicio = { nombre: string; grupo: string | null; mide: 'series' | 'tiempo' };
export type CatalogoDeRutina = Map<string, DatoDeEjercicio>;

export async function hayRutinasGuardadas(supabase: Cliente): Promise<boolean> {
  return disponible('rutinas', await versionDelEsquema(supabase).catch(() => null));
}

/** Nombre, grupo y si se mide en tiempo, de cada ejercicio que la cuenta puede ver. */
export async function catalogoDeRutina(supabase: Cliente): Promise<CatalogoDeRutina> {
  const { data } = await supabase.from('ejercicios').select('*');
  return new Map(
    ((data ?? []) as { id: string; nombre: string; grupo?: string | null; mide?: string | null }[]).map((e) => [
      e.id,
      { nombre: e.nombre, grupo: e.grupo ?? null, mide: e.mide === 'tiempo' ? 'tiempo' : 'series' },
    ])
  );
}

// LA ACTIVA, GUARDADA EN EL TELÉFONO: la sesión arranca con ella aunque no haya
// señal. Es de UNA cuenta: con otra en el mismo teléfono no se lee.
const CLAVE_ACTIVA = 'ascent:rutina-activa';

// UNA LECTURA NO PISA UN GUARDADO MÁS NUEVO (27/11, bug del dueño: «cambia la rutina, pero la lista sigue con la
// vieja»). «Editar este día» se toca con la lectura que salió al abrirlo todavía en viaje: con la red del gimnasio
// llegaba después del cambio y dejaba en el teléfono la rutina de antes. Cada guardado cuenta acá; la lectura que se
// cruzó con uno no se usa.
let guardados = 0;
// Cuántas veces cambió CUÁL es la activa: un guardado que salió antes y llega después no vuelve a poner la suya (30/11).
let cambiosDeActiva = 0;

/**
 * `cuenta`: la que lo pidió. Con otra ya puesta en el teléfono no se escribe: le quedaba la rutina de la anterior (30/11).
 * `leidaCon`: los guardados que había cuando salió la lectura que trae esto. Si después hubo otro, no se escribe.
 */
async function guardarActiva(rutinas: Rutina[], cuenta?: string | null, leidaCon?: number) {
  const de = (await leerPerfilCache())?.id;
  if (!de || (cuenta && cuenta !== de) || (leidaCon !== undefined && leidaCon !== guardados)) return;
  const activa = rutinas.find((r) => r.activa) ?? null;
  await plataforma.almacenamiento.guardar(CLAVE_ACTIVA, JSON.stringify({ de, id: activa?.id ?? null, dias: activa?.dias ?? null })).catch(() => undefined);
}

async function idDeLaActiva(): Promise<string | null> {
  try {
    const g = JSON.parse((await plataforma.almacenamiento.leer(CLAVE_ACTIVA)) ?? 'null') as { id?: unknown } | null;
    return typeof g?.id === 'string' ? g.id : null;
  } catch {
    return null;
  }
}

// LO DE «SOLO HOY» (1/12, a pedido): el día de hoy cambiado desde la lista, sin tocar la rutina. Vive en el teléfono:
// anda sin señal y no se pierde si la app se cierra. Vale para esa cuenta, esa fecha y esa rutina; mañana, en otra
// cuenta o con otra activa, no cuenta.
const CLAVE_SOLO_HOY = 'ascent:rutina-solo-hoy';

async function leerSoloHoy(rutina: string | null): Promise<{ ejercicios: EjercicioDelDia[]; delBloque: CambioDelBloque[] } | null> {
  try {
    const de = (await leerPerfilCache())?.id;
    const g = JSON.parse((await plataforma.almacenamiento.leer(CLAVE_SOLO_HOY)) ?? 'null') as { de?: unknown; fecha?: unknown; rutina?: unknown; ejercicios?: unknown; delBloque?: unknown } | null;
    if (!g || !de || !rutina || g.de !== de || g.fecha !== hoyISO() || g.rutina !== rutina || !Array.isArray(g.ejercicios)) return null;
    const delBloque = (Array.isArray(g.delBloque) ? (g.delBloque as Partial<CambioDelBloque>[]) : []).filter((c): c is CambioDelBloque => typeof c?.sale === 'string' && typeof c?.entra === 'string');
    return { ejercicios: diasLimpios([{ ejercicios: g.ejercicios }])[0].ejercicios, delBloque };
  } catch {
    return null;
  }
}

/** Lo que se cambió hoy desde el bloque (14/12): la ventana del final lo sigue ofreciendo. */
export async function cambiosDelBloqueDeHoy(): Promise<CambioDelBloque[]> {
  return (await leerSoloHoy(await idDeLaActiva()))?.delBloque ?? [];
}

/** Los días de esa rutina, con lo de «Solo hoy» en su lugar si es de hoy y de ella. */
export async function conLoDeHoy(dias: DiaDeSemana[], rutina: string | null): Promise<DiaDeSemana[]> {
  const ejercicios = (await leerSoloHoy(rutina))?.ejercicios;
  const hoy = new Date().getDay();
  return ejercicios ? dias.map((d, i) => (i === hoy ? { descanso: false, ejercicios } : d)) : dias;
}

/**
 * Deja la lista de hoy así, solo por hoy. `false` si no hay rutina activa en el teléfono o no se pudo guardar.
 * `delBloque`: el cambio vino del bloque, no de la lista. Los de antes, de hoy, se conservan.
 */
export async function guardarSoloHoy(ejercicios: EjercicioDelDia[], delBloque?: CambioDelBloque): Promise<boolean> {
  try {
    const de = (await leerPerfilCache())?.id;
    const rutina = await idDeLaActiva();
    if (!de || !rutina) return false;
    const antes = (await leerSoloHoy(rutina))?.delBloque ?? [];
    const cambios = delBloque ? sumarCambioDelBloque(antes, delBloque) : antes;
    await plataforma.almacenamiento.guardar(CLAVE_SOLO_HOY, JSON.stringify({ de, fecha: hoyISO(), rutina, ejercicios, delBloque: cambios }));
  } catch {
    return false;
  }
  eventos.emitir(LISTA_DE_HOY_CAMBIO);
  return true;
}

/** Vuelve la lista de hoy a la de la rutina. */
export async function olvidarSoloHoy(): Promise<void> {
  await plataforma.almacenamiento.borrar(CLAVE_SOLO_HOY).catch(() => undefined);
  eventos.emitir(LISTA_DE_HOY_CAMBIO);
}

/**
 * La rutina activa que el teléfono tiene guardada, o `null`. Sin red. Con lo de «Solo hoy» puesto; `comoEsta` la da
 * sin eso, para comparar las dos.
 */
export async function rutinaActivaDelTelefono(comoEsta = false): Promise<{ dias: DiaDeSemana[] } | null> {
  try {
    const de = (await leerPerfilCache())?.id;
    const crudo = await plataforma.almacenamiento.leer(CLAVE_ACTIVA);
    if (!de || !crudo) return null;
    const g = JSON.parse(crudo) as { de?: unknown; id?: unknown; dias?: unknown };
    if (g.de !== de || !g.dias) return null;
    const dias = diasLimpios(g.dias);
    return { dias: comoEsta ? dias : await conLoDeHoy(dias, typeof g.id === 'string' ? g.id : null) };
  } catch {
    return null;
  }
}

/**
 * «TODOS LOS LUNES»: la lista de hoy pasa a la rutina activa. Parte de la de la base, que pudo cambiar en otro
 * aparato, y después de lo que Stats todavía esté guardando. Lo de «Solo hoy» queda puesto: es el mismo día, con lo
 * hecho adelante.
 */
export function guardarListaEnLaRutina(supabase: Cliente, hechos: EjercicioDelDia[], pendientes: EjercicioDelDia[]): Promise<boolean> {
  return conLimite(async (corte) => {
    await Promise.all([...enViaje.values()].map((v) => v.fin));
    const activa = (await cargarMisRutinas(supabase))?.find((r) => r.activa);
    if (!activa) return false;
    const hoy = new Date().getDay();
    const dias = activa.dias.map((d, i) => (i === hoy ? { descanso: false, ejercicios: diaConLaLista(d.ejercicios, hechos, pendientes) } : d));
    return !!(await guardarRutina(supabase, { ...activa, dias }, corte));
  }, false);
}

/**
 * Cuánto se espera para guardar. Pasado eso EL PEDIDO SE CORTA, no alcanza con dejar de esperarlo (1/12): si llegaba
 * tarde, pisaba lo que se había guardado después.
 */
const LIMITE_MS = 10000;
async function conLimite<R>(pedir: (corte: AbortSignal) => Promise<R>, siNo: R): Promise<R> {
  const corte = new AbortController();
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const tarde = new Promise<R>((listo) => {
    reloj = setTimeout(() => {
      corte.abort();
      listo(siNo);
    }, LIMITE_MS);
  });
  try {
    return await Promise.race([pedir(corte.signal).catch(() => siNo), tarde]);
  } finally {
    clearTimeout(reloj);
  }
}

/**
 * GUARDAR DE A UNA Y EN ORDEN (1/12). Cada toque en «Tu rutina» guarda la semana entera, y salían todos juntos: con la
 * red del gimnasio el primero podía llegar último y pisar a los demás. Ahora va uno por vez y después el último, que
 * lleva todo lo anterior. Vive acá y no en la pantalla: sigue aunque se cierre, y al volver se ve lo que está en viaje.
 *
 * Todos los que esperan reciben lo mismo: si el último entró y cómo quedó guardada la rutina.
 */
type Guardado = { rutina: Rutina; ok: boolean };
const enViaje = new Map<string, { ultima: Rutina; fin: Promise<Guardado> }>();

export function guardarEnOrden(supabase: Cliente, antes: Rutina, nueva: Rutina): Promise<Guardado> {
  const ya = enViaje.get(nueva.id);
  if (ya) {
    ya.ultima = nueva;
    return ya.fin;
  }
  const viaje = { ultima: nueva, fin: Promise.resolve<Guardado>({ rutina: antes, ok: false }) };
  enViaje.set(nueva.id, viaje);
  viaje.fin = (async () => {
    let rutina = antes;
    for (;;) {
      const va = viaje.ultima;
      const ok = !!(await conLimite((corte) => guardarRutina(supabase, va, corte), null));
      if (ok) rutina = va;
      if (viaje.ultima !== va) continue;
      enViaje.delete(nueva.id);
      return { rutina, ok };
    }
  })();
  return viaje.fin;
}

/** Lo que se está guardando manda sobre lo leído, que puede ser de antes: editar sobre eso borraba el cambio en viaje. */
export function conLoQueViaja(rutinas: Rutina[]): Rutina[] {
  return rutinas.map((r) => {
    const v = enViaje.get(r.id);
    return v ? { ...v.ultima, activa: r.activa } : r;
  });
}

/** Mis rutinas, o `null` si no se pudo (o la base todavía no las tiene). */
export async function cargarMisRutinas(supabase: Cliente): Promise<Rutina[] | null> {
  if (!disponible('rutinas', await versionDelEsquema(supabase).catch(() => null))) return null;
  for (;;) {
    const yo = await miId(supabase);
    const antes = guardados;
    const { data, error } = await supabase.rpc('mis_rutinas');
    if (error || !Array.isArray(data)) return null;
    // Se guardó una mientras esta viajaba: puede traer la de antes. Se pide de nuevo.
    if (guardados !== antes) continue;
    const rutinas = (data as { id: string; nombre: string; activa: boolean; dias: unknown }[]).map((r) => ({
      id: r.id,
      nombre: r.nombre,
      activa: r.activa === true,
      dias: diasLimpios(r.dias),
    }));
    await guardarActiva(rutinas, yo, antes);
    return rutinas;
  }
}

/** Sin `id` crea una nueva. Devuelve el id, o `null` si no se guardó. */
export async function guardarRutina(supabase: Cliente, r: { id: string | null; nombre: string; dias: DiaDeSemana[]; activa?: boolean }, corte?: AbortSignal): Promise<string | null> {
  if (!disponible('rutinas', await versionDelEsquema(supabase).catch(() => null))) return null;
  const yo = await miId(supabase);
  const activaAlSalir = cambiosDeActiva;
  const pedido = supabase.rpc('guardar_rutina', { p_id: r.id, p_nombre: r.nombre, p_dias: r.dias });
  const { data, error } = await (corte ? pedido.abortSignal(corte) : pedido);
  if (error || typeof data !== 'string') return null;
  guardados++;
  // LA SESIÓN ARRANCA CON LA COPIA DEL TELÉFONO (cacería del 15/10): editar la activa
  // sin pisarla acá hacía que el primer entrenamiento propusiera la de antes.
  if (r.activa && activaAlSalir === cambiosDeActiva) await guardarActiva([{ id: data, nombre: r.nombre, activa: true, dias: r.dias }], yo);
  // Con lo guardado: lo precargado lo anota sin volver a pedirlo (`rutinaPrecargada`).
  eventos.emitir(RUTINA_CAMBIO, { id: data, nombre: r.nombre, dias: r.dias });
  return data;
}

// `dias`: los de la que se activa. La copia del teléfono se escribe con ellos y no depende
// de la lectura de después, que sin señal fallaba (cacería del 15/10).
export async function activarRutina(supabase: Cliente, id: string, dias?: DiaDeSemana[]): Promise<boolean> {
  if (!disponible('rutinas', await versionDelEsquema(supabase).catch(() => null))) return false;
  const yo = await miId(supabase);
  const ok = !(await supabase.rpc('activar_rutina', { p_id: id })).error;
  if (ok) {
    guardados++;
    cambiosDeActiva++;
  }
  if (ok && dias) await guardarActiva([{ id, nombre: '', activa: true, dias }], yo);
  if (ok) eventos.emitir(RUTINA_CAMBIO);
  return ok;
}

/**
 * COPIAR LA RUTINA DE UN AMIGO (15/10): queda guardada como tuya y activa, y se
 * devuelve cuál estaba activa antes, para poder volver con un toque.
 */
// UNA RUTINA MÁS, NUNCA EN LUGAR DE LA TUYA (16/10, a pedido): la copia queda en la lista
// y la activa sigue siendo la que era. Activarla parecía reemplazarla. Solo queda activa
// si no tenías ninguna: ahí no hay nada que reemplazar.
export async function copiarRutina(supabase: Cliente, nombre: string, dias: DiaDeSemana[]): Promise<{ nueva: string; activa: boolean } | null> {
  // SIN PODER LEER LAS TUYAS NO SE COPIA (30/11): «no se pudo leer» pasaba por «no tienes ninguna», y la rutina del
  // amigo quedaba activa en lugar de la tuya.
  const mias = await cargarMisRutinas(supabase);
  if (!mias) return null;
  const antes = mias.find((r) => r.activa) ?? null;
  // Sus ejercicios propios no viajan: son solo suyos y acá quedarían sin nombre (migración 80).
  const sinAjenos = dias.map((d) => ({ ...d, ejercicios: d.ejercicios.filter((e) => !esPropio(e.ejercicio)) }));
  const nueva = await guardarRutina(supabase, { id: null, nombre, dias: sinAjenos });
  if (!nueva) return null;
  if (!antes && !(await activarRutina(supabase, nueva, sinAjenos))) return null;
  await cargarMisRutinas(supabase);
  return { nueva, activa: !antes };
}

export async function borrarRutina(supabase: Cliente, id: string): Promise<boolean> {
  if (!disponible('rutinas', await versionDelEsquema(supabase).catch(() => null))) return false;
  const ok = !(await supabase.rpc('borrar_rutina', { p_id: id })).error;
  if (ok) {
    guardados++;
    cambiosDeActiva++;
  }
  // Si era la activa, la sesión ya no la puede proponer.
  if (ok && (await idDeLaActiva()) === id) await guardarActiva([]);
  if (ok) eventos.emitir(RUTINA_CAMBIO);
  return ok;
}

/**
 * LA RUTINA DE ALGUIEN PARA MIRARLA (la mía o la de un amigo). Primero la
 * activa guardada; si no tiene, la deducida de sus últimas cuatro semanas.
 *
 * - `deducida`: no es una guardada, es la que sale del historial.
 * - `escondida`: es de un amigo que la escondió (no se dibuja nada).
 * - `null`: no se pudo preguntar.
 */
export type RutinaParaVer = {
  /** La guardada tiene id (es lo que lleva el corazón, migración 92); la deducida, no. */
  id: string | null;
  nombre: string | null;
  dias: DiaDeSemana[];
  deducida: boolean;
  escondida: boolean;
};

export async function cargarRutinaParaVer(supabase: Cliente, quien: string, esYo: boolean): Promise<RutinaParaVer | null> {
  const version = await versionDelEsquema(supabase).catch(() => null);
  if (disponible('rutinas', version)) {
    const antes = guardados;
    const { data, error } = await supabase.rpc('rutina_activa_de', { p_quien: quien });
    if (error) return null;
    const g = data as { id?: string; nombre?: string; dias?: unknown } | null;
    // LO QUE MUESTRA INICIO ES LO QUE USAN LA SESIÓN Y LA LISTA (30/11): Inicio miraba la base y la lista la copia del
    // teléfono, y si la activa había cambiado en otro lado decían rutinas distintas.
    if (esYo) await guardarActiva(g?.dias ? [{ id: g.id ?? '', nombre: g.nombre ?? '', activa: true, dias: diasLimpios(g.dias) }] : [], quien, antes);
    if (g?.dias) return { id: g.id ?? null, nombre: g.nombre ?? null, dias: diasLimpios(g.dias), deducida: false, escondida: false };
  }
  if (!disponible('rutinaDeAmigo', version)) return { id: null, nombre: null, dias: diasLimpios(null), deducida: true, escondida: !esYo };
  const { data: filas, error } = await supabase.rpc('rutina_de_amigo', { p_quien: quien });
  if (error) return null;
  const sesiones = ((filas ?? []) as { fecha: string; bloques: { ejercicio: string; series: number | null }[] | null }[]).map((f) => ({
    fecha: f.fecha,
    bloques: f.bloques ?? [],
  }));
  const dias = semanaDeLaDeducida(rutinaPorDia(sesiones));
  if (esYo || hayAlgo(dias)) return { id: null, nombre: null, dias, deducida: true, escondida: false };
  // Vacía: ¿la escondió, o no tiene datos? Solo contesta que sí a un amigo que la muestra.
  if (!disponible('entrenarConOtro', version)) return { id: null, nombre: null, dias, deducida: true, escondida: true };
  const { data: muestra, error: eMuestra } = await supabase.rpc('me_muestra_su_rutina', { p_quien: quien });
  return { id: null, nombre: null, dias, deducida: true, escondida: eMuestra ? true : muestra !== true };
}

/**
 * «REGISTRAR EL DÍA» CON LO DE LA RUTINA (26/11, a pedido, migración 103): el día recién registrado a mano se lleva lo
 * del último entrenamiento del día de la rutina que toca hoy, sin preguntar, marcado `copiada`. Sin rutina, en un día
 * de descanso o sin uno de antes, queda el día solo, como siempre. Nunca tira: si algo falla, el día queda como está.
 */
export async function copiarElUltimoEntrenamiento(supabase: Cliente): Promise<boolean> {
  try {
    const { data: hoy } = await supabase.rpc('mi_hoy');
    if (typeof hoy !== 'string') return false;
    // La de la base (también deja al día la del teléfono, que solo se escribe al abrir Stats o empezar una sesión: recién
    // entrado, no estaba); sin red, la del teléfono.
    const rutinas = await cargarMisRutinas(supabase);
    const activa = rutinas ? (rutinas.find((r) => r.activa) ?? null) : await rutinaActivaDelTelefono();
    const delDia = ejerciciosDeHoy(activa, new Date(`${hoy}T12:00:00Z`).getUTCDay());
    if (!delDia.length) return false;
    const { data } = await supabase
      .from('sesiones')
      .select('bloques, inicio, fin, logs!inner(fecha)')
      .neq('estado', 'abandonada')
      .gte('logs.fecha', restarDias(hoy, 90))
      .lt('logs.fecha', hoy);
    const sesiones = ((data ?? []) as { bloques?: unknown; inicio?: string; fin?: string | null; logs?: { fecha?: string } | { fecha?: string }[] }[]).flatMap((s) => {
      const fecha = (Array.isArray(s.logs) ? s.logs[0] : s.logs)?.fecha;
      const minutos = s.inicio && s.fin ? Math.round((Date.parse(s.fin) - Date.parse(s.inicio)) / 60000) : null;
      return typeof fecha === 'string' && Array.isArray(s.bloques) ? [{ fecha, bloques: s.bloques as { ejercicio?: string | null; series?: number }[], minutos }] : [];
    });
    const elegida = entrenamientoParaCopiar(sesiones, delDia, hoy);
    if (!elegida || !disponible('diaConLoDeLaRutina', await versionDelEsquema(supabase).catch(() => null))) return false;
    const { data: id } = await supabase.rpc('anotar_entrenamiento_copiado', { p_bloques: elegida.bloques, p_minutos: elegida.minutos ?? 60 });
    return typeof id === 'string';
  } catch {
    return false;
  }
}
