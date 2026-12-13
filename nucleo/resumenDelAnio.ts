/**
 * EL RESUMEN DEL AÑO (27/11/2026, galería 28; plan aprobado el 28/11). Todo lo que dice «Mi año» sale de acá: el
 * teléfono trae lo suyo, como Stats, y esto lo cuenta. Los textos, en `T.anio`.
 *
 * NO IMPORTA NADA del teléfono: se prueba con node pelado.
 */
import { kilosMovidos, llevaNumero } from './carga.ts';
import { grupoGrueso, zonaDeGrupo } from './ejercicios.ts';
import { diaDeLaSemana, diasQueTocaban, type SemanaDeRutina } from './faltados.ts';
import { restarDias } from './fechas.ts';
import { e1rm } from './puntajeMuscular.ts';
import { numeroDeRango, type ConfigDescanso } from './reglas.ts';
import type { DiaDeSemana } from './rutinas.ts';
import { kilosDelBloque, leerBloques, type Catalogo, type MarcaParaMaximo, type SesionConBloques } from './volumen.ts';

// Del 20/12 al 8/1 (13/12, a pedido: «más o menos la fecha en la que todas las apps tiran su resumen»).
export const SE_VE_DESDE = '12-20';
export const SE_VE_HASTA = '01-08';
/** El de 2026 se sacó el 13/12, a pedido, ya visto; el primero que sale solo es el de 2027. */
export const PRIMER_ANIO = 2027;
/** Con menos días entrenados no hay resumen. */
export const DIAS_MINIMOS = 10;

const navidad = (anio: number) => `${anio}-12-25`;

/** El año cuyo resumen se ve hoy; fuera del 20/12 al 8/1, null. El año sale de la fecha: no se escribe en ningún lado. */
export function anioALaVista(hoy: string): number | null {
  const a = Number(hoy.slice(0, 4));
  const dia = hoy.slice(5);
  const cual = dia >= SE_VE_DESDE ? a : dia <= SE_VE_HASTA ? a - 1 : null;
  return cual !== null && cual >= PRIMER_ANIO ? cual : null;
}

/** Hasta dónde cuenta: hoy, mientras no termine el año (se va sumando); desde el 25/12, el 24/12. */
export const hastaDelResumen = (anio: number, hoy: string) => {
  const fin = restarDias(navidad(anio), 1);
  return hoy < fin ? hoy : fin;
};

export type Periodo = { anio: number; desde: string; hasta: string };

/**
 * Lo que cuenta el resumen de `anio`, con los dos extremos: el primero desde el alta («no sabemos lo que pasó
 * antes»), los siguientes de Navidad a Navidad. `hasta` es el 24/12, u hoy para verlo antes (el enlace de las pruebas).
 */
export function periodoDelAnio(anio: number, alta: string, hasta = restarDias(navidad(anio), 1)): Periodo | null {
  const desde = alta > navidad(anio - 1) ? alta : navidad(anio - 1);
  return desde <= hasta ? { anio, desde, hasta } : null;
}

/** El aviso de arriba de Inicio: una vez por día mientras se ve el resumen, hasta que se abre «Mi año». */
export const tocaElAviso = (hoy: string, abierto: boolean, ultimoAviso: string | null) => !abierto && ultimoAviso !== hoy;

// ------------------------------------------------------------ las comparaciones

/** Kilos de cada cosa con la que se compara lo movido: un 747-400ER y un Falcon 9 al despegar, una ballena azul, un elefante africano. */
export const KILOS_DE = { cohete: 549_000, avion: 412_000, ballena: 150_000, elefante: 6_000 } as const;
/** Horas: el Apolo 11 hasta la órbita de la Luna, y ida y vuelta; las ocho películas de Harry Potter. */
export const HORAS_DE = { apoloIda: 76, apoloIdaYVuelta: 195, harryPotter: 19.7 } as const;
/** Kilómetros de cada mapa de los pasos (`_tmp-mapas`): el Camino francés desde Roncesvalles, Argel a Agadez. */
export const KM_DE = { 'tour-francia': 3400, sahara: 1800, 'camino-santiago': 780, maratones: 42.195, 'vuelta-mundo': 40075 } as const;
export const METROS_POR_PASO = 0.75;

/** Lo que entra como «lo mismo que»: de un 10 % menos a un 15 % más. */
const PARECIDO = [0.9, 1.15] as const;
const parecido = (v: number) => v >= PARECIDO[0] && v <= PARECIDO[1];

export type ComparacionDeKilos = { cual: 'cohete' | 'avion' | 'ballena'; veces: number } | { cual: 'elefantes'; veces: number };

export function comparacionDeKilos(kilos: number): ComparacionDeKilos | null {
  for (const cual of ['cohete', 'avion', 'ballena'] as const) {
    if (parecido(kilos / KILOS_DE[cual])) return { cual, veces: kilos / KILOS_DE[cual] };
  }
  const n = Math.round(kilos / KILOS_DE.elefante);
  return n >= 1 ? { cual: 'elefantes', veces: n } : null;
}

export type ComparacionDeHoras = { cual: 'apoloIdaYVuelta' | 'apoloIda' | 'harryPotter' | 'dias'; veces: number };

export function comparacionDeHoras(horas: number): ComparacionDeHoras | null {
  for (const cual of ['apoloIdaYVuelta', 'apoloIda'] as const) {
    if (parecido(horas / HORAS_DE[cual])) return { cual, veces: horas / HORAS_DE[cual] };
  }
  if (horas >= 24) return { cual: 'dias', veces: horas / 24 };
  return parecido(horas / HORAS_DE.harryPotter) ? { cual: 'harryPotter', veces: horas / HORAS_DE.harryPotter } : null;
}

export type ComparacionDePasos = { mapa: keyof typeof KM_DE; veces: number };

export function comparacionDePasos(km: number): ComparacionDePasos | null {
  for (const mapa of ['tour-francia', 'sahara'] as const) {
    if (parecido(km / KM_DE[mapa])) return { mapa, veces: km / KM_DE[mapa] };
  }
  const camino = km / KM_DE['camino-santiago'];
  // Más de cinco Caminos ya no se imagina: la vuelta al mundo sí.
  if (camino > 5) return { mapa: 'vuelta-mundo', veces: km / KM_DE['vuelta-mundo'] };
  if (camino >= PARECIDO[0]) return { mapa: 'camino-santiago', veces: camino };
  const maratones = Math.floor(km / KM_DE.maratones);
  return maratones >= 1 ? { mapa: 'maratones', veces: maratones } : null;
}

// ------------------------------------------------------------ los amigos

/** La lámina de amigos sale con más de tres. */
export const AMIGOS_PARA_EL_PODIO = 3;
/** Los levantamientos que suman los DOTS, en el orden de la leyenda. */
export const LEVANTAMIENTOS = ['press_banca', 'peso_muerto', 'sentadilla'] as const;

/** Una fila de `ranking_fuerza`: el 1RM de cada levantamiento (`kg`) y los DOTS del total. */
export type FilaDeFuerza = { id: string; username: string; total: number; dots: number; marcas: { ejercicio: string; kg: number }[] };
/** Una fila de `anio_de_amigos` (migración 104). */
export type AnioDeAlguien = { id: string; dias: number; tocaban: number; cumplidos: number };
export type EnElPodio = {
  id: string;
  username: string;
  puntos: number;
  /** Los DOTS de cada levantamiento: el total de DOTS repartido según el peso de cada uno. */
  partes: { ejercicio: string; puntos: number }[];
  dias: number | null;
  constancia: number | null;
};

/** Todos los que tienen DOTS, de más a menos fuerte, y en qué puesto quedaste; sin podio entero o sin ti, null. */
export function podioDeAmigos(filas: FilaDeFuerza[], anios: AnioDeAlguien[], yo: string, amigos: number): { gente: EnElPodio[]; puesto: number } | null {
  if (amigos <= AMIGOS_PARA_EL_PODIO) return null;
  const gente = filas
    .filter((f) => f.dots > 0 && f.total > 0)
    .map((f) => {
      const partes = LEVANTAMIENTOS.map((ejercicio) => ({ ejercicio, puntos: Math.round(((f.marcas.find((m) => m.ejercicio === ejercicio)?.kg ?? 0) * f.dots) / f.total) }));
      const a = anios.find((x) => x.id === f.id);
      return {
        id: f.id,
        username: f.username,
        // La suma de lo que se ve, no los DOTS redondeados aparte: si no, 92 + 124 + 102 diría 317.
        puntos: partes.reduce((t, p) => t + p.puntos, 0),
        partes,
        dias: a ? a.dias : null,
        constancia: a && a.tocaban > 0 ? Math.round((a.cumplidos / a.tocaban) * 100) : null,
      };
    })
    .sort((a, b) => b.puntos - a.puntos);
  const puesto = gente.findIndex((g) => g.id === yo) + 1;
  return puesto > 0 && gente.length >= 3 ? { gente, puesto } : null;
}

// ------------------------------------------------------------ las cuentas

export type SesionDelAnio = SesionConBloques & {
  /** Lo que duró, si terminó; null si quedó corriendo o se abandonó. */
  segundos: number | null;
  /** A qué hora empezó, en minutos desde la medianoche del teléfono. */
  minutoDelDia: number | null;
};

export type DatosDelAnio = {
  periodo: Periodo;
  logs: { fecha: string; es_descanso: boolean; racha_del_dia: number | null }[];
  sesiones: SesionDelAnio[];
  marcas: (MarcaParaMaximo & { reps?: number })[];
  semanas: SemanaDeRutina[];
  descansos: ConfigDescanso[];
  /** La rutina activa: la base no guarda cómo era antes, así que lo de pierna se mira con la de hoy. */
  rutina: DiaDeSemana[] | null;
  catalogo: Catalogo;
  /** Los pasos de cada día; null sin Apple Salud. */
  pasos: { fecha: string; valor: number }[] | null;
  metaDePasos: number;
};

export type Avance = {
  ejercicio: string;
  desde: { fecha: string; kilos: number };
  hasta: { fecha: string; kilos: number };
  porciento: number;
  /** Con repeticiones en todas sus sesiones: la fuerza estimada (1RM). Si no, la serie más pesada. */
  estimado: boolean;
  puntos: { fecha: string; kilos: number }[];
};

export type ResumenDelAnio = {
  periodo: Periodo;
  dias: {
    fue: number;
    tocaban: number;
    /** De los que tocaban, a cuántos fuiste. */
    cumplidos: number;
    porciento: number;
    /** Cada día que fuiste o que te tocaba: el mapa del año. */
    estado: Record<string, 'fue' | 'falto'>;
    porMes: number[];
    mejorMes: number;
  };
  kilos: { total: number; series: number; comparacion: ComparacionDeKilos | null } | null;
  horas: { total: number; comparacion: ComparacionDeHoras | null; horaDeSiempre: number | null } | null;
  pasos: { total: number; km: number; comparacion: ComparacionDePasos | null; vecesMeta: number } | null;
  progreso: { mayor: Avance; otros: Avance[] } | null;
  marcas: { cuantas: number; mayor: { ejercicio: string; kilos: number; reps: number | null } | null; porMes: number[]; mejorMes: number } | null;
  pierna: { tocaban: number; faltadas: number; dias: { fecha: string; fue: boolean }[] } | null;
  favorito: { grupo: string; porciento: number }[] | null;
  racha: { mejor: number; perdidas: number; sigue: boolean } | null;
};

const enElPeriodo = (p: Periodo, f: string) => f >= p.desde && f <= p.hasta;
const mesDe = (p: Periodo, f: string) => (f.startsWith(`${p.anio}-`) ? Number(f.slice(5, 7)) - 1 : -1);
/** El mes con más; con empate, el primero. */
const mejorDe = (porMes: number[]) => porMes.indexOf(Math.max(...porMes));

/** Porcentajes enteros que suman 100 (el resto más grande se lleva lo que falta). Sin nada que repartir, ceros. */
function porcientos(valores: number[]): number[] {
  const total = valores.reduce((a, b) => a + b, 0);
  if (total <= 0) return valores.map(() => 0);
  const crudos = valores.map((v) => (v * 100) / total);
  const salida = crudos.map(Math.floor);
  const orden = crudos.map((c, i) => [c - Math.floor(c), i] as const).sort((a, b) => b[0] - a[0]);
  const faltan = 100 - salida.reduce((a, b) => a + b, 0);
  for (let k = 0; k < faltan; k++) salida[orden[k][1]]++;
  return salida;
}

export const DIAS_DE_LA_PUNTA = 30;
export const SESIONES_PARA_PROGRESO = 4;

/** El progreso de un ejercicio: lo mejor de su primer mes contra lo mejor del último, si hay 60 días entre los dos. */
function avanceDe(ejercicio: string, sesiones: SesionDelAnio[]): Avance | null {
  const dias = new Map<string, { kilos: number; e1rm: number | null }>();
  for (const s of sesiones) {
    if (s.copiada) continue;
    for (const b of leerBloques(s.bloques)) {
      if (b.ejercicio !== ejercicio || !llevaNumero(b.carga)) continue;
      b.pesos.forEach((peso, j) => {
        if (peso === null) return;
        const kilos = kilosMovidos(peso, b.carga);
        const v = e1rm(kilos, b.reps[j]);
        const d = dias.get(s.fecha) ?? { kilos: 0, e1rm: null };
        dias.set(s.fecha, { kilos: Math.max(d.kilos, kilos), e1rm: v === null ? d.e1rm : Math.max(d.e1rm ?? 0, v) });
      });
    }
  }
  if (dias.size < SESIONES_PARA_PROGRESO) return null;
  const orden = [...dias.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  // Mezclar 1RM y series pesadas inventa un salto: las repeticiones se anotan desde el 21/10.
  const estimado = orden.every(([, d]) => d.e1rm !== null);
  const puntos = orden.map(([fecha, d]) => ({ fecha, kilos: Math.round(estimado ? (d.e1rm as number) : d.kilos) }));
  const primero = puntos[0].fecha;
  const ultimo = puntos[puntos.length - 1].fecha;
  if (restarDias(ultimo, 2 * DIAS_DE_LA_PUNTA) < primero) return null;
  const mejor = (lista: typeof puntos) => lista.reduce((a, b) => (b.kilos > a.kilos ? b : a));
  const desde = mejor(puntos.filter((p) => p.fecha < restarDias(primero, -DIAS_DE_LA_PUNTA)));
  const hasta = mejor(puntos.filter((p) => p.fecha > restarDias(ultimo, DIAS_DE_LA_PUNTA)));
  const porciento = Math.round((hasta.kilos / desde.kilos - 1) * 100);
  return porciento > 0 ? { ejercicio, desde, hasta, porciento, estimado, puntos } : null;
}

export function resumenDelAnio(d: DatosDelAnio): ResumenDelAnio | null {
  const p = d.periodo;
  const entrenados = new Set(d.logs.filter((l) => !l.es_descanso && enElPeriodo(p, l.fecha)).map((l) => l.fecha));
  if (entrenados.size < DIAS_MINIMOS) return null;
  const sesiones = d.sesiones.filter((s) => enElPeriodo(p, s.fecha));
  // Con los grupos de antes del 8/12: el resumen del año arrancó el 1/12 contando brazos y piernas.
  const grupoDe = (ejercicio: string) => grupoGrueso(d.catalogo.get(ejercicio)?.grupo);

  // Los días
  const tocaban = diasQueTocaban(d.semanas, d.descansos, p.desde, restarDias(p.hasta, -1));
  const estado: Record<string, 'fue' | 'falto'> = {};
  for (const f of tocaban) estado[f] = 'falto';
  for (const f of entrenados) estado[f] = 'fue';
  const cumplidos = tocaban.filter((f) => entrenados.has(f)).length;
  const diasPorMes = Array.from({ length: 12 }, () => 0);
  for (const f of entrenados) if (mesDe(p, f) >= 0) diasPorMes[mesDe(p, f)]++;

  // Los kilos y las series (el cardio se mide en minutos)
  let kilos = 0;
  let series = 0;
  for (const s of sesiones) {
    for (const b of leerBloques(s.bloques)) {
      kilos += kilosDelBloque(b);
      if (b.minutos === undefined) series += b.series;
    }
  }

  // Las horas, de las sesiones que terminaron; la hora de siempre, de a media hora
  const terminadas = sesiones.filter((s) => s.segundos !== null);
  const horas = Math.round(terminadas.reduce((t, s) => t + (s.segundos as number), 0) / 3600);
  const cuantasA = new Map<number, number>();
  for (const s of sesiones) {
    if (s.minutoDelDia === null) continue;
    const m = (Math.round(s.minutoDelDia / 30) * 30) % 1440;
    cuantasA.set(m, (cuantasA.get(m) ?? 0) + 1);
  }
  const horaDeSiempre = [...cuantasA.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;

  // Los pasos
  const pasosDelAnio = d.pasos?.filter((x) => enElPeriodo(p, x.fecha)) ?? [];
  const pasos = pasosDelAnio.reduce((t, x) => t + x.valor, 0);
  const km = Math.round((pasos * METROS_POR_PASO) / 1000);

  // Las marcas: cada una anotada en el período; la más pesada, de las marcas y de las series
  const marcas = d.marcas.filter((m) => enElPeriodo(p, m.fecha));
  const marcasPorMes = Array.from({ length: 12 }, () => 0);
  for (const m of marcas) if (mesDe(p, m.fecha) >= 0) marcasPorMes[mesDe(p, m.fecha)]++;
  let mayor: { ejercicio: string; kilos: number; reps: number | null } | null = null;
  const probar = (ejercicio: string, k: number, reps: number | null) => {
    if (k > 0 && (!mayor || k > mayor.kilos)) mayor = { ejercicio, kilos: k, reps };
  };
  for (const m of marcas) probar(m.ejercicio, Number(m.peso), Number.isInteger(m.reps) ? (m.reps as number) : null);
  for (const s of sesiones) {
    if (s.copiada) continue;
    for (const b of leerBloques(s.bloques)) {
      if (llevaNumero(b.carga)) b.pesos.forEach((peso, j) => peso !== null && probar(b.ejercicio, kilosMovidos(peso, b.carga), b.reps[j]));
    }
  }

  // El progreso
  const ejercicios = new Set(sesiones.flatMap((s) => leerBloques(s.bloques).map((b) => b.ejercicio)));
  const avances = [...ejercicios]
    .map((e) => avanceDe(e, sesiones))
    .filter((a): a is Avance => a !== null)
    .sort((a, b) => b.porciento - a.porciento || (a.ejercicio < b.ejercicio ? -1 : 1));

  // Pierna: los días que tocaban y que la rutina de hoy tiene con pierna
  const deTodos = new Set(sesiones.flatMap((s) => (leerBloques(s.bloques).some((b) => grupoDe(b.ejercicio) === 'piernas') ? [s.fecha] : [])));
  const diasDePierna = (d.rutina ?? []).flatMap((dia, i) => (!dia.descanso && dia.ejercicios.some((e) => grupoDe(e.ejercicio) === 'piernas') ? [i] : []));
  const tocabaPierna = tocaban.filter((f) => diasDePierna.includes(diaDeLaSemana(f))).map((fecha) => ({ fecha, fue: deTodos.has(fecha) }));

  // El favorito: las series de cada grupo de fuerza
  const porGrupo = new Map<string, number>();
  for (const s of sesiones) {
    for (const b of leerBloques(s.bloques)) {
      const g = grupoDe(b.ejercicio);
      if (g && (zonaDeGrupo(g) === 'superior' || zonaDeGrupo(g) === 'inferior')) porGrupo.set(g, (porGrupo.get(g) ?? 0) + b.series);
    }
  }
  const grupos = [...porGrupo.entries()].sort((a, b) => b[1] - a[1]);
  const pcts = porcientos(grupos.map(([, n]) => n));

  // La racha: la que dijo cada día, y las veces que bajó de rango
  const rachas = d.logs
    .filter((l) => enElPeriodo(p, l.fecha) && l.racha_del_dia !== null)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1))
    .map((l) => l.racha_del_dia as number);
  const perdidas = rachas.filter((r, i) => i > 0 && numeroDeRango(r) < numeroDeRango(rachas[i - 1])).length;
  const sigue = [...entrenados].some((f) => f > restarDias(p.hasta, 7));

  return {
    periodo: p,
    dias: {
      fue: entrenados.size,
      tocaban: tocaban.length,
      cumplidos,
      porciento: tocaban.length ? Math.round((cumplidos / tocaban.length) * 100) : 100,
      estado,
      porMes: diasPorMes,
      mejorMes: mejorDe(diasPorMes),
    },
    kilos: kilos > 0 ? { total: Math.round(kilos), series, comparacion: comparacionDeKilos(kilos) } : null,
    horas: horas >= 1 ? { total: horas, comparacion: comparacionDeHoras(horas), horaDeSiempre } : null,
    pasos: pasos > 0 ? { total: pasos, km, comparacion: comparacionDePasos(km), vecesMeta: pasosDelAnio.filter((x) => x.valor >= d.metaDePasos).length } : null,
    progreso: avances.length ? { mayor: avances[0], otros: avances.slice(1, 3) } : null,
    marcas: marcas.length ? { cuantas: marcas.length, mayor, porMes: marcasPorMes, mejorMes: mejorDe(marcasPorMes) } : null,
    pierna: tocabaPierna.length ? { tocaban: tocabaPierna.length, faltadas: tocabaPierna.filter((x) => !x.fue).length, dias: tocabaPierna } : null,
    favorito: grupos.length >= 2 ? grupos.map(([grupo], i) => ({ grupo, porciento: pcts[i] })) : null,
    racha: rachas.length ? { mejor: Math.max(...rachas), perdidas, sigue } : null,
  };
}
