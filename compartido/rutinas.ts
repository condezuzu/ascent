import type { Cliente } from '@cliente';
import { plataforma } from '@plataforma';
import { disponible } from '@nucleo/esquema';
import { rutinaPorDia } from '@nucleo/rutina';
import { diasLimpios, ejerciciosDeHoy, entrenamientoParaCopiar, hayAlgo, semanaDeLaDeducida, type DiaDeSemana, type Rutina } from '@nucleo/rutinas';
import { restarDias } from '@nucleo/fechas';
import { versionDelEsquema } from '@compartido/esquema';
import { leerPerfilCache } from '@compartido/cache';
import { miId } from '@compartido/quienSoy';
import { eventos, RUTINA_CAMBIO } from '@compartido/eventos';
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

/** La rutina activa que el teléfono tiene guardada, o `null`. Sin red. */
export async function rutinaActivaDelTelefono(): Promise<{ dias: DiaDeSemana[] } | null> {
  try {
    const de = (await leerPerfilCache())?.id;
    const crudo = await plataforma.almacenamiento.leer(CLAVE_ACTIVA);
    if (!de || !crudo) return null;
    const g = JSON.parse(crudo) as { de?: unknown; dias?: unknown };
    return g.de === de && g.dias ? { dias: diasLimpios(g.dias) } : null;
  } catch {
    return null;
  }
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
export async function guardarRutina(supabase: Cliente, r: { id: string | null; nombre: string; dias: DiaDeSemana[]; activa?: boolean }): Promise<string | null> {
  if (!disponible('rutinas', await versionDelEsquema(supabase).catch(() => null))) return null;
  const yo = await miId(supabase);
  const activaAlSalir = cambiosDeActiva;
  const { data, error } = await supabase.rpc('guardar_rutina', { p_id: r.id, p_nombre: r.nombre, p_dias: r.dias });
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
