import { eventos } from '@compartido/eventos';

/**
 * QUIÉN ESTÁ ARRIBA (13/12): el aviso del año, el del logro y la subida de rango no se pisan. La medalla de rango se
 * gana justo cuando subes, y la del año el 25/12, con el aviso del resumen en pantalla. El que encuentra el lugar tomado
 * espera; al soltarse, `AVISO_LIBRE` hace que los demás vuelvan a mirar.
 */
export const AVISO_LIBRE = 'ascent:aviso-libre';

const ocupado = new Set<string>();

export const avisoLibre = () => ocupado.size === 0;

export function ocuparAviso(quien: string): void {
  ocupado.add(quien);
}

export function soltarAviso(quien: string): void {
  if (ocupado.delete(quien) && ocupado.size === 0) eventos.emitir(AVISO_LIBRE);
}
