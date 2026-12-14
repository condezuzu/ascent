import { quienSoy } from '@compartido/quienSoy';
import { cargarMisRutinas } from '@compartido/rutinas';
import { versionDelEsquema } from '@compartido/esquema';
import { disponible } from '@nucleo/esquema';
import { DEL_ANIO, type MisLogros } from '@nucleo/logros';
import { aISO, hoyISO } from '@nucleo/fechas';
import { leerMeta, CLAVE_META_PASOS } from '@nucleo/pasos';
import {
  anioALaVista,
  hastaDelResumen,
  periodoDelAnio,
  podioDeAmigos,
  resumenDelAnio,
  type AnioDeAlguien,
  type EnElPodio,
  type FilaDeFuerza,
  type Periodo,
  type ResumenDelAnio,
  type SesionDelAnio,
} from '@nucleo/resumenDelAnio';
import type { SemanaDeRutina } from '@nucleo/faltados';
import type { ConfigDescanso } from '@nucleo/reglas';
import { diasEntre } from '@nucleo/grafico';
import { plataforma } from '@plataforma';
import { supabase } from '../supabase';

export type MiAnio = {
  uid: string;
  resumen: ResumenDelAnio;
  /** Desde cuándo cuenta, si es el primero (el alta); null si es de Navidad a Navidad. */
  alta: string | null;
  racha: number;
  /** Para que la imagen que compartes diga de quién es (7/12). */
  username: string;
  avatarUrl: string | null;
  catalogo: Map<string, { nombre: string; grupo: string }>;
  podio: { gente: EnElPodio[]; puesto: number } | null;
  /** Las medallas del año que ganaste (sin el año: `asistencia-80`), en el orden del catálogo. */
  medallas: string[];
  /** Las de siempre que ganaste, las que tienes puestas primero: completan las tres de la imagen para compartir. */
  deVida: string[];
};

/**
 * EL AÑO DE LA PERSONA, con lo mismo que trae Stats. `antes`: para verlo fuera de fecha (el enlace de las pruebas; el botón de Diagnóstico se sacó el 13/12), contando
 * hasta hoy. Sin resumen (fuera de fecha o con menos de 10 días), `null`; si algo no llegó, tira.
 */
/** Lo que guarda el teléfono cuando se abrió «Mi año» de verdad: el aviso de Inicio deja de salir (uno por cuenta). */
export const claveAnioAbierto = (uid: string, anio: number) => `ascent:anio-abierto:${uid}:${anio}`;

export async function traerMiAnio(antes = false): Promise<MiAnio | null> {
  const yo = await quienSoy(supabase);
  if (yo.estado !== 'con') throw new Error('sin sesión');
  const uid = yo.uid;
  const hoy = hoyISO();
  const { data: perfil, error: ePerfil } = await supabase.from('profiles').select('racha_actual, creado, username, avatar_url').eq('id', uid).single();
  if (ePerfil || !perfil) throw new Error('sin perfil');
  // El alta en Ascent es el perfil: la cuenta puede ser de Moss y más vieja.
  const alta = aISO(new Date(perfil.creado as string));
  const anio = antes ? anioALaVista(hoy) ?? Number(hoy.slice(0, 4)) : anioALaVista(hoy);
  if (anio === null) return null;
  const periodo: Periodo | null = periodoDelAnio(anio, alta, hastaDelResumen(anio, hoy));
  if (!periodo) return null;

  const version = await versionDelEsquema(supabase);
  const [logs, ses, prs, cat, sem, desc, rut, amigos, fuerza, anios, pasos, meta] = await Promise.all([
    supabase.from('logs').select('fecha, es_descanso, racha_del_dia').eq('user_id', uid).gte('fecha', periodo.desde).lte('fecha', periodo.hasta),
    supabase.from('sesiones').select('bloques, copiada, inicio, fin, estado, logs!inner(fecha)').eq('user_id', uid).gte('logs.fecha', periodo.desde).lte('logs.fecha', periodo.hasta),
    // Solo las mías: la RLS también deja leer las de los amigos.
    supabase.from('prs').select('ejercicio, peso, reps, fecha').eq('user_id', uid).gte('fecha', periodo.desde).lte('fecha', periodo.hasta),
    supabase.from('ejercicios').select('id, nombre, grupo'),
    disponible('diasFaltados', version) ? supabase.from('rutina_semanas').select('desde, entrena').eq('user_id', uid) : Promise.resolve({ data: [], error: null }),
    supabase.from('descansos').select('desde, dias').eq('user_id', uid),
    // Las rutinas no se leen de la tabla: la app las pide así.
    cargarMisRutinas(supabase),
    supabase.from('friendships').select('solicitante', { count: 'exact', head: true }).eq('estado', 'aceptada').or(`solicitante.eq.${uid},destinatario.eq.${uid}`),
    supabase.rpc('ranking_fuerza'),
    disponible('anioDeAmigos', version) ? supabase.rpc('anio_de_amigos', { p_anio: anio }) : Promise.resolve({ data: null, error: null }),
    // Los pasos de cada día desde el principio del período (HealthKit cuenta hacia atrás desde hoy).
    plataforma.salud.pasosPorDia(Math.max(1, diasEntre(periodo.desde, hoy) + 1)).catch(() => null),
    plataforma.almacenamiento.leer(CLAVE_META_PASOS).catch(() => null),
  ]);
  for (const r of [logs, ses, prs, cat, sem, desc]) if (r.error) throw new Error(r.error.message);

  const catalogo = new Map((cat.data ?? []).map((e) => [e.id as string, { nombre: e.nombre as string, grupo: e.grupo as string }]));
  const sesiones: SesionDelAnio[] = (ses.data ?? []).flatMap((s) => {
    const log = s.logs as unknown as { fecha?: string } | null;
    if (!log?.fecha) return [];
    const inicio = new Date(s.inicio as string);
    const fin = s.fin ? new Date(s.fin as string) : null;
    return [
      {
        fecha: log.fecha,
        bloques: s.bloques,
        ...(s.copiada === true ? { copiada: true } : {}),
        segundos: s.estado === 'terminada' && fin ? Math.max(0, (fin.getTime() - inicio.getTime()) / 1000) : null,
        // La copiada no tiene hora de verdad: la puso «Registrar el día».
        minutoDelDia: s.copiada === true ? null : inicio.getHours() * 60 + inicio.getMinutes(),
      },
    ];
  });
  const resumen = resumenDelAnio({
    periodo,
    logs: (logs.data ?? []) as { fecha: string; es_descanso: boolean; racha_del_dia: number | null }[],
    sesiones,
    marcas: (prs.data ?? []).map((m) => ({ ejercicio: m.ejercicio as string, peso: Number(m.peso), reps: Number(m.reps), fecha: m.fecha as string })),
    semanas: (sem.data ?? []) as SemanaDeRutina[],
    descansos: (desc.data ?? []) as ConfigDescanso[],
    rutina: rut?.find((x) => x.activa)?.dias ?? null,
    catalogo,
    pasos: pasos ?? null,
    metaDePasos: leerMeta(meta),
  });
  if (!resumen) return null;
  const podio =
    fuerza.error || !anios.data
      ? null
      : podioDeAmigos(
          ((fuerza.data ?? []) as Record<string, unknown>[]).map((f) => ({
            id: f.id as string,
            username: f.username as string,
            total: Number(f.total),
            dots: Number(f.dots),
            marcas: ((f.marcas as { ejercicio: string; kg: number }[] | null) ?? []).map((m) => ({ ejercicio: m.ejercicio, kg: Number(m.kg) })),
          })) as FilaDeFuerza[],
          anios.data as AnioDeAlguien[],
          uid,
          amigos.count ?? 0,
        );
  // Las medallas del año: la base las da al cerrar el año (el 25/12); antes, las que ya alcanzaste.
  const cerrado = hoy >= `${anio}-12-25`;
  let medallas: string[] = [];
  let deVida: string[] = [];
  if (disponible('logros', version)) {
    const { data } = await supabase.rpc('mis_logros');
    const mis = data as MisLogros | null;
    if (mis) {
      medallas = DEL_ANIO.map((l) => l.id).filter((id) => {
        const p = mis.progreso[`${anio}-${id}`];
        return !!mis.ganadas[`${anio}-${id}`] || (!cerrado && !!p && Number(p[0]) >= Number(p[1]));
      });
      const deSiempre = (id: string | null): id is string => !!id && !/^[0-9]{4}-/.test(id) && !!mis.ganadas[id];
      deVida = [...new Set([...mis.puestas.filter(deSiempre), ...Object.keys(mis.ganadas).filter(deSiempre)])];
    }
  }
  return { uid, resumen, alta: periodo.desde === alta ? alta : null, racha: perfil.racha_actual ?? 0, username: perfil.username ?? '', avatarUrl: perfil.avatar_url ?? null, catalogo, podio, medallas, deVida };
}

