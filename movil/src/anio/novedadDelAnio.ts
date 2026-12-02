import { quienSoy } from '@compartido/quienSoy';
import { eventos } from '@compartido/eventos';
import { aISO, hoyISO } from '@nucleo/fechas';
import { anioALaVista, DIAS_MINIMOS, periodoDelAnio } from '@nucleo/resumenDelAnio';
import { supabase } from '../supabase';

/** Hay que volver a mirar si se muestra (el adelanto, o terminó la entrada). */
export const ANIO_MIRAR = 'ascent:anio-mirar';
/** La tarjeta de Ajustes se enciende: se llegó tocando el aviso. */
export const ANIO_ENCENDER = 'ascent:anio-encender';
/** El botón se agranda hasta ser la pantalla y abre «Mi año». Lleva un `Portal`. */
export const ANIO_PORTAL = 'ascent:anio-portal';

export type Portal = { x: number; y: number; w: number; h: number; antes: boolean };

/** El último día en que salió el aviso (uno por cuenta). */
export const claveAvisoDelAnio = (uid: string) => `ascent:anio-aviso:${uid}`;

// LA ENTRADA TAPA TODO: el aviso espera a que termine. Queda acá porque Pestanas puede montarse antes o después.
let entradaLista = false;
export const entradaTermino = () => entradaLista;
export function marcarEntradaTerminada() {
  entradaLista = true;
  eventos.emitir(ANIO_MIRAR);
}

// EL ADELANTO ESCONDIDO (30/11, para que el dueño lo vea antes del 25/12; se saca después de sus notas): mantener
// apretado el título de Ajustes. Vale hasta que se cierra la app.
let adelanto = false;
export function prenderAdelanto() {
  adelanto = true;
  eventos.emitir(ANIO_MIRAR, { adelanto: true });
}

export type NovedadDelAnio = { uid: string; anio: number; dias: number; antes: boolean };

/**
 * ¿HAY UN RESUMEN PARA MOSTRAR HOY? Lo justo para la tarjeta de Ajustes y el aviso de Inicio, con la regla de
 * `resumenDelAnio` (los días entrenados del período, y el mínimo). Fuera de los 15 días no pide nada.
 */
export async function novedadDelAnio(): Promise<NovedadDelAnio | null> {
  const hoy = hoyISO();
  const aLaVista = anioALaVista(hoy);
  if (aLaVista === null && !adelanto) return null;
  const yo = await quienSoy(supabase);
  if (yo.estado !== 'con') return null;
  const { data: perfil } = await supabase.from('profiles').select('creado').eq('id', yo.uid).single();
  if (!perfil) return null;
  const antes = aLaVista === null;
  const anio = aLaVista ?? Number(hoy.slice(0, 4));
  const periodo = periodoDelAnio(anio, aISO(new Date(perfil.creado as string)), antes ? hoy : undefined);
  if (!periodo) return null;
  const { count, error } = await supabase
    .from('logs')
    .select('fecha', { count: 'exact', head: true })
    .eq('user_id', yo.uid)
    .eq('es_descanso', false)
    .gte('fecha', periodo.desde)
    .lte('fecha', periodo.hasta);
  if (error || count === null || count < DIAS_MINIMOS) return null;
  return { uid: yo.uid, anio, dias: count, antes };
}
