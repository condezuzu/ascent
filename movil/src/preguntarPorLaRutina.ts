import { T } from '@nucleo/textos';
import { hoyISO } from '@nucleo/fechas';
import { cambiosDeSoloHoy, diaDeLaSesion, hayQuePreguntarPorLaRutina, rutinaTrasLaVentana, sinSoloHoy, type EjercicioDeRutina, type SoloHoy } from '@nucleo/rutina';
import { nombreNuevo, type DiaDeSemana, type Rutina } from '@nucleo/rutinas';
import { cambiosDelBloqueDeHoy, cargarMisRutinas, guardarRutina, olvidarSoloHoy, rutinaActivaDelTelefono } from '@compartido/rutinas';
import { historialConPesosRef, sesionesRutinaRef } from '@compartido/sesionViva';
import { plataforma } from '@plataforma';
import { supabase } from './supabase';

type BloqueGuardado = { ejercicio?: string | null; series?: number | null; minutos?: number | null };

/**
 * `antesHoy`: lo hecho en las sesiones anteriores de hoy, con sus series. «Reemplazar» no pisa
 * su lugar (20/10); «Crear rutina nueva» lo pone adelante (6/11).
 */
export type PreguntaDeRutina = { rutinas: Rutina[]; actual: Rutina; dia: number; hecho: ReturnType<typeof diaDeLaSesion>; antesHoy: EjercicioDeRutina[]; soloHoy: SoloHoy };

/** El día que se eligió «Olvidar este día»: ese día la ventana no vuelve a preguntar. */
export const CLAVE_DIA_OLVIDADO = 'ascent:rutina-dia-olvidado';

/**
 * AL TERMINAR, SI SE HIZO OTRO DÍA QUE EL DE LA RUTINA GUARDADA (16/10, a pedido). Qué
 * preguntar, o `null` si no hay nada: sin rutina guardada, sin señal, con los mismos
 * ejercicios, o con el día olvidado. La ventana es `VentanaRutina` (19/10: ya no una
 * alerta del sistema).
 */
export async function rutinaParaPreguntar(bloques: BloqueGuardado[]): Promise<PreguntaDeRutina | null> {
  if ((await plataforma.almacenamiento.leer(CLAVE_DIA_OLVIDADO).catch(() => null)) === hoyISO()) return null;
  const dia = new Date().getDay();
  const hecho = diaDeLaSesion(bloques);
  // Primero la copia del teléfono, que no gasta red: casi siempre no hay nada que preguntar.
  // La rutina como está, sin lo de «Solo hoy»: lo que se puso solo por hoy no se pregunta (1/12).
  const activa = await rutinaActivaDelTelefono(true);
  const ids = (r: { dias: DiaDeSemana[] } | null) => r?.dias[dia]?.ejercicios.map((e) => e.ejercicio) ?? [];
  const soloHoy = cambiosDeSoloHoy(ids(activa), ids(await rutinaActivaDelTelefono()), await cambiosDelBloqueDeHoy());
  const paraLaRutina = sinSoloHoy(hecho, [], soloHoy).hecho;
  if (!activa || !hayQuePreguntarPorLaRutina(activa.dias[dia], paraLaRutina)) return null;
  // El nombre va en la pregunta, y guardar pide señal: sin ella no se pregunta.
  const rutinas = await cargarMisRutinas(supabase);
  const actual = rutinas?.find((r) => r.activa);
  if (!rutinas || !actual || !hayQuePreguntarPorLaRutina(actual.dias[dia], paraLaRutina)) return null;
  // El historial lo trajo la sesión al empezar: son las sesiones ya terminadas de hoy, sin esta.
  // Las series salen del que tiene los bloques; los ejercicios que no se ven (un propio borrado),
  // del otro, que ya los sacó.
  const hoy = hoyISO();
  const vistos = new Set(sesionesRutinaRef.current.filter((x) => x.fecha === hoy).flatMap((x) => x.ejercicios));
  const antesHoy = diaDeLaSesion(historialConPesosRef.current.filter((x) => x.fecha === hoy).flatMap((x) => x.bloques)).ejercicios.filter((e) => vistos.has(e.ejercicio));
  return { rutinas, actual, dia, hecho, antesHoy, soloHoy };
}

/** Cómo queda la rutina si se toca «Reemplazar»: lo que lista la confirmación (26/10). */
export function rutinaReemplazada({ actual, dia, soloHoy, ...p }: PreguntaDeRutina): DiaDeSemana[] | null {
  const { hecho, antesHoy } = sinSoloHoy(p.hecho, p.antesHoy, soloHoy);
  return rutinaTrasLaVentana(actual.dias, dia, hecho, 'reemplazar', antesHoy);
}

/**
 * Reemplazar el día de la rutina que se está usando, crear una nueva —copia de la activa
 * con este día puesto, sin tocar la que estaba— u olvidar el día (20/10): no se guarda nada
 * y la ventana no vuelve a preguntar hoy. `false` si no se pudo guardar.
 */
export async function guardarDiaDeRutina(
  { rutinas, actual, dia, soloHoy, ...p }: PreguntaDeRutina,
  como: 'esta' | 'nueva' | 'olvidar',
  // «Reemplazar» guarda la que se mostró en la confirmación (26/10), no una calculada de nuevo.
  mostrada?: DiaDeSemana[],
): Promise<boolean> {
  const { hecho, antesHoy } = como === 'esta' ? sinSoloHoy(p.hecho, p.antesHoy, soloHoy) : p;
  const dias = (como === 'esta' && mostrada) || rutinaTrasLaVentana(actual.dias, dia, hecho, como === 'esta' ? 'reemplazar' : como, antesHoy);
  if (!dias) {
    await plataforma.almacenamiento.guardar(CLAVE_DIA_OLVIDADO, hoyISO()).catch(() => undefined);
    return true;
  }
  const id =
    como === 'esta'
      ? await guardarRutina(supabase, { id: actual.id, nombre: actual.nombre, dias, activa: true })
      : await guardarRutina(supabase, { id: null, nombre: nombreNuevo(rutinas.map((r) => r.nombre), T.rutina.nombreBase), dias });
  // Con el día reemplazado en la rutina, la lista de hoy vuelve a ser la de la rutina.
  if (id && como === 'esta') await olvidarSoloHoy();
  return !!id;
}
