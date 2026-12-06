import { useCallback, useEffect, useState } from 'react';
import { disponible } from '@nucleo/esquema';
import type { MisLogros } from '@nucleo/logros';
import { versionDelEsquema } from '@compartido/esquema';
import { supabase } from '../supabase';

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
