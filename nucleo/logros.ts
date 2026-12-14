/**
 * LAS MEDALLAS (galería 29, decididas el 3/12): cuáles hay, de qué familia y de qué material. Si la ganaste y
 * cuánto falta lo decide la base (`mis_logros`, migración 106); los nombres están en `T.logros`, los dibujos en
 * `movil/src/logros/dibujos.ts`. Las del año van sin el año (`asistencia-80`): la base las llama `2026-asistencia-80`.
 * Generado desde `_tmp-medallas/dibujos.json` (chat de modelos). Sin las de metas hasta que salgan las Metas.
 */
export type Material = 'luna' | 'planeta' | 'estrella' | 'galaxia' | 'origen';
export const FAMILIAS = ['especiales', 'delAnio', 'constancia', 'fuerza', 'volumen', 'cardio', 'rutina', 'rangos', 'amigos', 'moss', 'curiosas'] as const;
export type Familia = (typeof FAMILIAS)[number];
export type Logro = { id: string; familia: Familia; material: Material };
/** Dónde está su dibujo: las del año, sin el año; las de fuerza por zona, uno por zona (el material le da el color). */
export const claveDeDibujo = (l: Logro) => (l.familia === 'delAnio' ? `anio:${l.id}` : l.id.replace(/^(fuerza-[a-z]+)-(luna|planeta|estrella|galaxia)$/, '$1'));

/** Las de toda la vida. */
export const DE_VIDA: readonly Logro[] = [
  { id: 'fundador', familia: 'especiales', material: 'origen' },
  { id: 'beta-tester', familia: 'especiales', material: 'galaxia' },
  { id: 'tripulacion', familia: 'especiales', material: 'estrella' },
  { id: 'ceo', familia: 'especiales', material: 'origen' },
  { id: 'dias-1', familia: 'constancia', material: 'luna' },
  { id: 'dias-50', familia: 'constancia', material: 'luna' },
  { id: 'dias-100', familia: 'constancia', material: 'planeta' },
  { id: 'dias-250', familia: 'constancia', material: 'estrella' },
  { id: 'dias-500', familia: 'constancia', material: 'galaxia' },
  { id: 'racha-30', familia: 'constancia', material: 'luna' },
  { id: 'racha-60', familia: 'constancia', material: 'planeta' },
  { id: 'racha-100', familia: 'constancia', material: 'estrella' },
  { id: 'racha-365', familia: 'constancia', material: 'galaxia' },
  { id: 'mes-completo', familia: 'constancia', material: 'planeta' },
  { id: 'volviste', familia: 'constancia', material: 'luna' },
  { id: 'semana-completa', familia: 'constancia', material: 'luna' },
  { id: 'vida-usada', familia: 'constancia', material: 'planeta' },
  { id: 'racha-7', familia: 'constancia', material: 'luna' },
  { id: 'racha-180', familia: 'constancia', material: 'estrella' },
  { id: 'dias-1000', familia: 'constancia', material: 'galaxia' },
  { id: 'meses-completos-3', familia: 'constancia', material: 'estrella' },
  { id: 'lunes-20', familia: 'constancia', material: 'planeta' },
  { id: 'finde-20', familia: 'constancia', material: 'luna' },
  { id: 'sin-vidas-mes', familia: 'constancia', material: 'planeta' },
  { id: 'vidas-3', familia: 'constancia', material: 'luna' },
  { id: 'marcas-1', familia: 'fuerza', material: 'luna' },
  { id: 'marcas-25', familia: 'fuerza', material: 'planeta' },
  { id: 'marcas-100', familia: 'fuerza', material: 'estrella' },
  { id: 'marcas-3-en-un-dia', familia: 'fuerza', material: 'estrella' },
  { id: 'banca-60', familia: 'fuerza', material: 'luna' },
  { id: 'banca-80', familia: 'fuerza', material: 'planeta' },
  { id: 'banca-100', familia: 'fuerza', material: 'estrella' },
  { id: 'banca-120', familia: 'fuerza', material: 'galaxia' },
  { id: 'sentadilla-80', familia: 'fuerza', material: 'luna' },
  { id: 'sentadilla-100', familia: 'fuerza', material: 'planeta' },
  { id: 'sentadilla-140', familia: 'fuerza', material: 'estrella' },
  { id: 'sentadilla-180', familia: 'fuerza', material: 'galaxia' },
  { id: 'muerto-100', familia: 'fuerza', material: 'luna' },
  { id: 'muerto-140', familia: 'fuerza', material: 'planeta' },
  { id: 'muerto-180', familia: 'fuerza', material: 'estrella' },
  { id: 'muerto-220', familia: 'fuerza', material: 'galaxia' },
  { id: 'total-300', familia: 'fuerza', material: 'planeta' },
  { id: 'total-400', familia: 'fuerza', material: 'estrella' },
  { id: 'total-500', familia: 'fuerza', material: 'galaxia' },
  { id: 'banca-tu-peso', familia: 'fuerza', material: 'planeta' },
  { id: 'sentadilla-1-5', familia: 'fuerza', material: 'estrella' },
  { id: 'muerto-doble', familia: 'fuerza', material: 'estrella' },
  { id: 'marca-del-mes-6', familia: 'fuerza', material: 'planeta' },
  { id: 'sesion-10-toneladas', familia: 'fuerza', material: 'planeta' },
  // Las de marca por zona (6/12): las da la base con el percentil que deja el teléfono en `medallas`.
  { id: 'fuerza-pecho-luna', familia: 'fuerza', material: 'luna' },
  { id: 'fuerza-pecho-planeta', familia: 'fuerza', material: 'planeta' },
  { id: 'fuerza-pecho-estrella', familia: 'fuerza', material: 'estrella' },
  { id: 'fuerza-pecho-galaxia', familia: 'fuerza', material: 'galaxia' },
  { id: 'fuerza-espalda-luna', familia: 'fuerza', material: 'luna' },
  { id: 'fuerza-espalda-planeta', familia: 'fuerza', material: 'planeta' },
  { id: 'fuerza-espalda-estrella', familia: 'fuerza', material: 'estrella' },
  { id: 'fuerza-espalda-galaxia', familia: 'fuerza', material: 'galaxia' },
  { id: 'fuerza-piernas-luna', familia: 'fuerza', material: 'luna' },
  { id: 'fuerza-piernas-planeta', familia: 'fuerza', material: 'planeta' },
  { id: 'fuerza-piernas-estrella', familia: 'fuerza', material: 'estrella' },
  { id: 'fuerza-piernas-galaxia', familia: 'fuerza', material: 'galaxia' },
  { id: 'fuerza-hombros-luna', familia: 'fuerza', material: 'luna' },
  { id: 'fuerza-hombros-planeta', familia: 'fuerza', material: 'planeta' },
  { id: 'fuerza-hombros-estrella', familia: 'fuerza', material: 'estrella' },
  { id: 'fuerza-brazos-luna', familia: 'fuerza', material: 'luna' },
  { id: 'fuerza-brazos-planeta', familia: 'fuerza', material: 'planeta' },
  { id: 'fuerza-brazos-estrella', familia: 'fuerza', material: 'estrella' },
  { id: 'toneladas-100', familia: 'volumen', material: 'luna' },
  { id: 'toneladas-500', familia: 'volumen', material: 'planeta' },
  { id: 'toneladas-1000', familia: 'volumen', material: 'estrella' },
  { id: 'series-1000', familia: 'volumen', material: 'luna' },
  { id: 'series-10000', familia: 'volumen', material: 'estrella' },
  { id: 'horas-100', familia: 'volumen', material: 'luna' },
  { id: 'horas-500', familia: 'volumen', material: 'estrella' },
  { id: 'sesiones-100', familia: 'volumen', material: 'planeta' },
  { id: 'sesiones-500', familia: 'volumen', material: 'estrella' },
  { id: 'cardio-10km', familia: 'cardio', material: 'luna' },
  { id: 'cardio-maraton', familia: 'cardio', material: 'planeta' },
  { id: 'cardio-100km', familia: 'cardio', material: 'estrella' },
  { id: 'cardio-hora', familia: 'cardio', material: 'luna' },
  { id: 'rutina-propia', familia: 'rutina', material: 'luna' },
  { id: 'semanas-10', familia: 'rutina', material: 'estrella' },
  { id: 'ejercicios-30', familia: 'rutina', material: 'planeta' },
  { id: 'mismo-ejercicio-100', familia: 'rutina', material: 'planeta' },
  { id: 'equilibrado', familia: 'rutina', material: 'planeta' },
  { id: 'rango-2', familia: 'rangos', material: 'luna' },
  { id: 'rango-3', familia: 'rangos', material: 'luna' },
  { id: 'rango-4', familia: 'rangos', material: 'planeta' },
  { id: 'rango-5', familia: 'rangos', material: 'estrella' },
  { id: 'rango-6', familia: 'rangos', material: 'galaxia' },
  { id: 'rango-7', familia: 'rangos', material: 'galaxia' },
  { id: 'amigo-1', familia: 'amigos', material: 'luna' },
  { id: 'grupo-1', familia: 'amigos', material: 'luna' },
  { id: 'grupo-25', familia: 'amigos', material: 'estrella' },
  { id: 'mismo-amigo-10', familia: 'amigos', material: 'planeta' },
  { id: 'te-copiaron', familia: 'amigos', material: 'planeta' },
  { id: 'megusta-10', familia: 'amigos', material: 'planeta' },
  { id: 'anfitrion', familia: 'amigos', material: 'luna' },
  { id: 'podio', familia: 'amigos', material: 'estrella' },
  { id: 'te-copiaron-5', familia: 'amigos', material: 'estrella' },
  { id: 'moss', familia: 'moss', material: 'planeta' },
  { id: 'madrugador', familia: 'curiosas', material: 'planeta' },
  { id: 'nocturno', familia: 'curiosas', material: 'planeta' },
  { id: 'sesion-larga', familia: 'curiosas', material: 'luna' },
  { id: 'pierna-20', familia: 'curiosas', material: 'estrella' },
  { id: 'album-50', familia: 'curiosas', material: 'planeta' },
  { id: 'misma-hora-20', familia: 'curiosas', material: 'planeta' },
  { id: 'sesion-corta', familia: 'curiosas', material: 'luna' },
  { id: 'antes-y-despues', familia: 'curiosas', material: 'planeta' },
  { id: 'fiestas', familia: 'curiosas', material: 'planeta' },
  { id: 'doble-turno', familia: 'curiosas', material: 'planeta' },
];

/** Las de cada año, sin el año. */
export const DEL_ANIO: readonly Logro[] = [
  { id: 'asistencia-80', familia: 'delAnio', material: 'planeta' },
  { id: 'asistencia-90', familia: 'delAnio', material: 'estrella' },
  { id: 'toneladas-400', familia: 'delAnio', material: 'estrella' },
  { id: 'racha-60', familia: 'delAnio', material: 'planeta' },
  { id: 'racha-100', familia: 'delAnio', material: 'estrella' },
  { id: 'marcas-10', familia: 'delAnio', material: 'luna' },
  { id: 'pierna', familia: 'delAnio', material: 'estrella' },
  { id: 'primer-anio', familia: 'delAnio', material: 'galaxia' },
  { id: 'doce-meses', familia: 'delAnio', material: 'planeta' },
  { id: 'asistencia-50', familia: 'delAnio', material: 'luna' },
  { id: 'toneladas-100', familia: 'delAnio', material: 'luna' },
  { id: 'marcas-25', familia: 'delAnio', material: 'planeta' },
  { id: 'progreso-20', familia: 'delAnio', material: 'planeta' },
  { id: 'amigos-fuerza', familia: 'delAnio', material: 'estrella' },
  { id: 'amigos-constancia', familia: 'delAnio', material: 'planeta' },
  { id: 'amigos-vidas', familia: 'delAnio', material: 'luna' },
];

/** La medalla de un id de la base (`racha-60`, `2026-asistencia-80`), o `null` si no está en el catálogo. */
export function logroDe(idBase: string): Logro | null {
  const delAnio = /^\d{4}-(.+)$/.exec(idBase);
  return (delAnio ? DEL_ANIO.find((l) => l.id === delAnio[1]) : DE_VIDA.find((l) => l.id === idBase)) ?? null;
}

/** El id que usa la base: las del año llevan el año adelante. */
export const idEnLaBase = (l: Logro, anio: number) => (l.familia === 'delAnio' ? `${anio}-${l.id}` : l.id);

// ------------------------------------------------------------ lo que se ve

/** Lo que devuelve `mis_logros`: las ganadas con su fecha, cuánto va de cada una y tus tres lugares. */
export type MisLogros = { ganadas: Record<string, string>; progreso: Record<string, [number, number]>; puestas: (string | null)[] };

/** «Equipar» (aviso del logro, 14/12): la nueva va al lugar elegido; si ya estaba en otro, cambian de lugar. */
export const equipadaEn = (puestas: readonly (string | null)[], id: string, lugar: number): (string | null)[] => {
  const p = [0, 1, 2].map((i) => puestas[i] ?? null);
  const donde = p.indexOf(id);
  if (donde >= 0) p[donde] = p[lugar - 1];
  p[lugar - 1] = id;
  return p;
};

/** El año que se está jugando: desde el 25/12 ya es el que viene (de Navidad a Navidad, como el resumen). */
export const anioEnCurso = (hoy: string) => Number(hoy.slice(0, 4)) + (hoy.slice(5) >= '12-25' ? 1 : 0);

/** Los años con medallas del año que mostrar: los que ya diste (con alguna ganada) y el de ahora, del más nuevo. */
export function aniosAVer(ganadas: Record<string, string>, hoy: string): number[] {
  const anios = new Set([anioEnCurso(hoy)]);
  for (const id of Object.keys(ganadas)) {
    const m = /^(\d{4})-/.exec(id);
    if (m) anios.add(Number(m[1]));
  }
  return [...anios].sort((a, b) => b - a);
}

export type Estado = 'tengo' | 'progreso' | 'no';
/** «progreso»: la base dice cuánto falta y ya hay algo hecho. */
export function estadoDe(idBase: string, mis: MisLogros): Estado {
  if (mis.ganadas[idBase]) return 'tengo';
  const p = mis.progreso[idBase];
  return p && Number(p[0]) > 0 && Number(p[1]) > 0 ? 'progreso' : 'no';
}

/** Primero las que tienes, después las que estás por ganar (las más cerca primero) y al final las demás. */
export function ordenar(ids: string[], mis: MisLogros): string[] {
  const peso = { tengo: 0, progreso: 1, no: 2 } as const;
  const falta = (id: string) => {
    const p = mis.progreso[id];
    return p ? Number(p[0]) / Number(p[1]) : 0;
  };
  return [...ids].sort((a, b) => peso[estadoDe(a, mis)] - peso[estadoDe(b, mis)] || falta(b) - falta(a));
}

/** Cuántas tienes de las que se ven (las de vida y las de cada año a la vista): la misma cuenta en el perfil y el muro. */
export function cuantas(mis: MisLogros, hoy: string): { tengo: number; de: number } {
  const ids = [...DE_VIDA.map((l) => l.id), ...aniosAVer(mis.ganadas, hoy).flatMap((a) => DEL_ANIO.map((l) => idEnLaBase(l, a)))];
  return { tengo: ids.filter((id) => mis.ganadas[id]).length, de: ids.length };
}
