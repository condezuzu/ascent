import { restarDias } from './fechas.ts';
import { descansosVigentes, type ConfigDescanso } from './reglas.ts';

/** Un renglón de `rutina_semanas` (migración 97): desde cuándo vale y qué días entrena; null es sin rutina. */
export type SemanaDeRutina = { desde: string; entrena: number[] | null };

/**
 * LOS DÍAS FALTADOS (26/10; desde el 28/10, desde que se empezó a usar la app y siempre a la
 * vista en Stats). Los días desde \`desde\` hasta ayer en que tocaba entrenar y no hay día
 * registrado. Qué tocaba lo dice la rutina vigente ese día; sin rutina guardada, los días de
 * descanso de Ajustes (las configuraciones fechadas, las mismas de la racha). Un día salvado con
 * una vida cuenta: no se fue. Hoy no, que todavía se puede.
 */
export function diasFaltados(
  semanas: SemanaDeRutina[],
  descansos: ConfigDescanso[],
  registrados: ReadonlySet<string>,
  desde: string,
  hoy: string,
): number {
  return diasQueTocaban(semanas, descansos, desde, hoy).filter((f) => !registrados.has(f)).length;
}

/** Los días de `desde` a `hasta` (sin incluirlo) en que tocaba entrenar, con la misma regla que `diasFaltados`. */
export function diasQueTocaban(semanas: SemanaDeRutina[], descansos: ConfigDescanso[], desde: string, hasta: string): string[] {
  const orden = [...semanas].sort((a, b) => (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0));
  const salida: string[] = [];
  let i = -1;
  for (let f = desde; f < hasta; f = restarDias(f, -1)) {
    while (i + 1 < orden.length && orden[i + 1].desde <= f) i++;
    const entrena = i >= 0 ? orden[i].entrena : null;
    if (entrena ? entrena.includes(diaDeLaSemana(f)) : !descansosVigentes(descansos, f).includes(diaDeLaSemana(f))) salida.push(f);
  }
  return salida;
}

/** El día de la semana de una fecha (0 = domingo), sin pasar por el huso del teléfono. */
export function diaDeLaSemana(f: string): number {
  const [y, m, d] = f.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
