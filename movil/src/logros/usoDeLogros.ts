import { useCallback, useEffect, useState } from 'react';
import { disponible } from '@nucleo/esquema';
import { equipadaEn, type MisLogros } from '@nucleo/logros';
import { versionDelEsquema } from '@compartido/esquema';
import { eventos } from '@compartido/eventos';
import { miId } from '@compartido/quienSoy';
import { supabase } from '../supabase';

/** Cambiaron tus tres desde afuera de Medallas («Equipar»): Inicio las vuelve a pedir. */
export const LOGROS_PUESTOS = 'ascent:logros-puestos';

/** Tus medallas, de la base (`mis_logros`). `null` mientras carga, y siempre antes de la migración 106. */
export function useMisLogros() {
  const [mis, setMis] = useState<MisLogros | null>(null);
  const [error, setError] = useState(false);
  const cargar = useCallback(async () => {
    if (!disponible('logros', await versionDelEsquema(supabase))) return;
    const { data, error: e } = await supabase.rpc('mis_logros');
    if (e || !data) return setError(true);
    setError(false);
    setMis(data as MisLogros);
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);
  /** Pone una tuya en el lugar 1, 2 o 3 (con `null`, lo vacía). Se ve en el momento; si la base no la toma, vuelve. */
  const poner = useCallback(
    async (lugar: number, id: string | null) => {
      const antes = mis;
      if (antes) {
        const puestas = antes.puestas.map((x, i) => (i === lugar - 1 ? id : x === id ? null : x));
        setMis({ ...antes, puestas });
      }
      const { error: e } = await supabase.rpc('poner_logro', { p_lugar: lugar, p_id: id });
      if (e) {
        setMis(antes);
        return false;
      }
      return true;
    },
    [mis]
  );
  return { mis, error, cargar, poner };
}

/**
 * Las tuyas que todavía no tuvieron su aviso, de la más vieja a la más nueva. Antes pasa por `mis_logros`, que es la que
 * anota las que acabas de ganar.
 */
export async function logrosSinAviso(): Promise<string[]> {
  if (!disponible('avisoDeLogro', await versionDelEsquema(supabase))) return [];
  const uid = await miId(supabase);
  if (!uid) return [];
  if ((await supabase.rpc('mis_logros')).error) return [];
  // Con el user_id: la RLS también deja leer las de tus amigos.
  const { data } = await supabase.from('logros').select('id').eq('user_id', uid).eq('avisada', false).order('ganada').order('id');
  return ((data ?? []) as { id: string }[]).map((f) => f.id);
}

export async function marcarAvisados(ids: string[]): Promise<void> {
  await supabase.rpc('logros_avisados', { p_ids: ids });
}

/** Tus tres lugares, como están en la base; `null` si no se pudo leer. */
export async function misPuestas(): Promise<(string | null)[] | null> {
  const { data, error } = await supabase.rpc('mis_logros');
  return error || !data ? null : [0, 1, 2].map((i) => (data as MisLogros).puestas[i] ?? null);
}

/** «Equipar»: la pone en el lugar elegido de los que viste (`equipadaEn`). */
export async function equipar(id: string, lugar: number, antes: readonly (string | null)[]): Promise<boolean> {
  const despues = equipadaEn(antes, id, lugar);
  // De a un lugar y en orden: `poner_logro` saca la medalla de donde estaba, así que nunca queda repetida.
  for (let i = 0; i < 3; i++) {
    if (despues[i] === (antes[i] ?? null)) continue;
    if ((await supabase.rpc('poner_logro', { p_lugar: i + 1, p_id: despues[i] })).error) return false;
  }
  eventos.emitir(LOGROS_PUESTOS);
  return true;
}

/** Las tres de alguien, tuyas o de un amigo (la base no deja ver las de otros). */
export async function puestasDe(uid: string): Promise<(string | null)[]> {
  return (await puestasDeMuchos([uid]))[uid] ?? [null, null, null];
}

/** Las tres de cada uno, en una sola consulta: para el ranking. */
export async function puestasDeMuchos(uids: string[]): Promise<Record<string, (string | null)[]>> {
  const salida: Record<string, (string | null)[]> = {};
  if (!disponible('logros', await versionDelEsquema(supabase))) return salida;
  const { data } = await supabase.from('logros_puestos').select('user_id, lugar, id').in('user_id', uids);
  for (const f of (data ?? []) as { user_id: string; lugar: number; id: string }[]) {
    (salida[f.user_id] ??= [null, null, null])[f.lugar - 1] = f.id;
  }
  return salida;
}
