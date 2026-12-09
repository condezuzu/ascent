import { quienSoy } from '@compartido/quienSoy';
import { eventos } from '@compartido/eventos';
import { aISO, hoyISO } from '@nucleo/fechas';
import { anioALaVista, DIAS_MINIMOS, hastaDelResumen, periodoDelAnio } from '@nucleo/resumenDelAnio';
import { supabase } from '../supabase';

/** Hay que volver a mirar si se muestra (el adelanto, o terminó la entrada). */
export const ANIO_MIRAR = 'ascent:anio-mirar';
/** La tarjeta de Ajustes se enciende: se llegó tocando el aviso. */
export const ANIO_ENCENDER = 'ascent:anio-encender';
/** El botón se agranda hasta ser la pantalla y abre «Mi año». Lleva un `Portal`. */
export const ANIO_PORTAL = 'ascent:anio-portal';

export type Portal = { x: number; y: number; w: number; h: number };

/** El último día en que salió el aviso (uno por cuenta). */
export const claveAvisoDelAnio = (uid: string) => `ascent:anio-aviso:${uid}`;

// LA ENTRADA TAPA TODO: el aviso espera a que termine. Queda acá porque Pestanas puede montarse antes o después.
let entradaLista = false;
export const entradaTermino = () => entradaLista;
export function marcarEntradaTerminada() {
  entradaLista = true;
  eventos.emitir(ANIO_MIRAR);
}

export type NovedadDelAnio = { uid: string; anio: number; dias: number };

// Lo último que se supo, para que la tarjeta de Ajustes arranque con eso y no aparezca de la nada (8/12).
let conocida: NovedadDelAnio | null = null;
export const novedadConocida = () => conocida;

/**
 * ¿HAY UN RESUMEN PARA MOSTRAR HOY? Lo justo para la tarjeta de Ajustes y el aviso de Inicio, con la regla de
 * `resumenDelAnio` (los días entrenados del período, y el mínimo). Fuera del 1/12 al 8/1 no pide nada.
 */
export async function novedadDelAnio(): Promise<NovedadDelAnio | null> {
  conocida = await calcular();
  return conocida;
}

async function calcular(): Promise<NovedadDelAnio | null> {
  const hoy = hoyISO();
  const anio = anioALaVista(hoy);
  if (anio === null) return null;
  const yo = await quienSoy(supabase);
  if (yo.estado !== 'con') return null;
  const { data: perfil } = await supabase.from('profiles').select('creado').eq('id', yo.uid).single();
  if (!perfil) return null;
  const periodo = periodoDelAnio(anio, aISO(new Date(perfil.creado as string)), hastaDelResumen(anio, hoy));
  if (!periodo) return null;
  const { count, error } = await supabase
    .from('logs')
    .select('fecha', { count: 'exact', head: true })
    .eq('user_id', yo.uid)
    .eq('es_descanso', false)
    .gte('fecha', periodo.desde)
    .lte('fecha', periodo.hasta);
  if (error || count === null || count < DIAS_MINIMOS) return null;
  return { uid: yo.uid, anio, dias: count };
}
