/**
 * EL VOLUMEN: qué venís haciendo, en kilos y en series.
 *
 * SIN REPETICIONES, a propósito (`spec/peso-y-estadistica.md` §1.5): el volumen
 * es `peso × series`, no `peso × reps × series`. No es el número de un libro de
 * entrenamiento y no se lo presenta como tal: sirve para comparar tus semanas
 * entre sí, que es para lo único que se lo usa acá.
 *
 * LOS KILOS SON LOS QUE SE MOVIERON, con el modo que quedó escrito EN CADA
 * BLOQUE (`carga.ts`): "30 por mancuerna" son 60, la goblet de 30 son 30, y
 * "dominadas con 20 de lastre" son 20 —el peso corporal no se suma, decisión
 * del humano—. Nunca se lee el modo del catálogo para un bloque ya hecho:
 * reclasificar un ejercicio no puede cambiar el volumen de hace un mes.
 *
 * LAS SERIES CUENTAN AUNQUE NO TENGAN PESO. Quien no anota pesos tiene su
 * volumen en series igual; los kilos son una capa encima.
 *
 * LO QUE LA APP SABE ES LO QUE SE ANOTÓ, no lo que se entrenó. Por eso "dónde
 * no estás entrenando" solo habla si en esas semanas SÍ se anotaron
 * ejercicios: a quien dejó de usar el selector no se le avisa que dejó pierna.
 *
 * NO IMPORTA NADA salvo `carga` y `fechas`: se prueba con node pelado.
 */

import { cargaValida, kilosMovidos, llevaNumero, type Carga } from './carga.ts';
import { deISO, restarDias } from './fechas.ts';
import { grupoGrueso, ORDEN_ZONAS, ZONAS } from './ejercicios.ts';
import { repsDe } from './bloques.ts';

/** Un bloque leído de la base sin confiar en la forma. */
export type BloqueLeido = {
  ejercicio: string;
  series: number;
  /** Uno por serie, en kilos; `null` las que se hicieron sin anotar. */
  pesos: (number | null)[];
  /** Las repeticiones de cada serie, alineadas con `pesos`; `null` las que no se anotaron (migración 94). */
  reps: (number | null)[];
  /** El modo del bloque; `total` si no tiene (antes de la 38). */
  carga: Carga;
  /** Se anotó antes de que existieran los modos y puede estar mal (migración 39). */
  supuesta: boolean;
  /** Posición en la lista guardada, desde 1: la que usa `revisar_carga`. */
  orden: number;
  /** Los minutos, si es cardio (migración 76). */
  minutos?: number;
  /** Los kilómetros, si es cardio y se anotaron (migración 95). */
  distancia?: number;
};

export function leerBloques(crudo: unknown): BloqueLeido[] {
  if (!Array.isArray(crudo)) return [];
  return crudo.flatMap((b, i) => {
    if (!b || typeof b !== 'object') return [];
    const x = b as { ejercicio?: unknown; series?: unknown; pesos?: unknown; carga?: unknown; carga_supuesta?: unknown; minutos?: unknown; distancia?: unknown; reps?: unknown };
    const s = Number(x.series);
    if (typeof x.ejercicio !== 'string' || !Number.isFinite(s) || s <= 0) return [];
    const n = Math.floor(s);
    const lista = Array.isArray(x.pesos) ? x.pesos : [];
    // Uno por serie: lo que venga de más se ignora y lo que falte es null.
    const pesos = Array.from({ length: n }, (_, j) => {
      const v = Number(lista[j]);
      return lista[j] !== null && Number.isFinite(v) && v > 0 ? v : null;
    });
    return [
      {
        ejercicio: x.ejercicio,
        series: n,
        pesos,
        reps: repsDe(x.reps, n),
        carga: cargaValida(x.carga) ?? 'total',
        supuesta: x.carga_supuesta === true && pesos.some((p) => p !== null),
        orden: i + 1,
        // El cardio (migración 76): los minutos del bloque, aparte de los pesos.
        ...(typeof x.minutos === 'number' && x.minutos > 0 ? { minutos: Math.round(x.minutos) } : {}),
        ...(typeof x.distancia === 'number' && x.distancia > 0 ? { distancia: x.distancia } : {}),
      },
    ];
  });
}

/** Los kilos que se movieron en un bloque: la suma de sus series con peso. */
export function kilosDelBloque(b: Pick<BloqueLeido, 'pesos' | 'carga'>): number {
  const total = b.pesos.reduce<number>((t, p) => (p === null ? t : t + kilosMovidos(p, b.carga)), 0);
  return Math.round(total * 100) / 100;
}

export type Catalogo = Map<string, { nombre: string; grupo: string }>;

/** Los grupos en el orden de la interfaz (el mismo del selector), no alfabético. */
// El cardio queda afuera (14/10): se mide en minutos, no son series por músculo.
const GRUPOS_FINOS: string[] = ORDEN_ZONAS.filter((z) => z !== 'cardio').flatMap((z) => ZONAS[z]);
// Las filas de Stats siguen siendo seis con el catálogo por músculo (8/12): bíceps y tríceps cuentan en brazos, y
// lo de la pierna en piernas. Las de «los seis siempre» del 15/9 serían once, casi todas vacías.
export const ORDEN_GRUPOS: string[] = [...new Set(GRUPOS_FINOS.map((g) => grupoGrueso(g)))];
const grupoDe = (catalogo: Catalogo, ejercicio: string) => grupoGrueso(catalogo.get(ejercicio)?.grupo);

function ordenDeGrupo(g: string): number {
  const i = ORDEN_GRUPOS.indexOf(g);
  return i === -1 ? ORDEN_GRUPOS.length : i;
}

export type VolumenDeGrupo = { grupo: string; kilos: number; series: number };

/**
 * EL VOLUMEN POR MÚSCULO de un conjunto de bloques (un día, una semana).
 * Solo los grupos que tuvieron algo, en el orden de la interfaz. Un ejercicio
 * que ya no está en el catálogo no tiene grupo y queda afuera: repartirlo en
 * "otros" sería inventarle un músculo.
 */
export function volumenPorGrupo(bloques: BloqueLeido[], catalogo: Catalogo): VolumenDeGrupo[] {
  const por = new Map<string, VolumenDeGrupo>();
  for (const b of bloques) {
    const grupo = grupoDe(catalogo, b.ejercicio);
    if (!grupo) continue;
    const v = por.get(grupo) ?? { grupo, kilos: 0, series: 0 };
    v.kilos = Math.round((v.kilos + kilosDelBloque(b)) * 100) / 100;
    v.series += b.series;
    por.set(grupo, v);
  }
  return [...por.values()].sort((a, b) => ordenDeGrupo(a.grupo) - ordenDeGrupo(b.grupo));
}

/** Una sesión con su día (el del registro, en hora del usuario) y sus bloques crudos. */
/** `copiada`: la anotó «Registrar el día» con lo de la rutina (migración 103); no cuenta para el progreso de fuerza. */
export type SesionConBloques = { id?: string; fecha: string; bloques: unknown; copiada?: boolean };

/** El lunes de la semana de una fecha. La semana del gimnasio empieza el lunes. */
export function lunesDe(fecha: string): string {
  const dia = deISO(fecha).getDay(); // 0 = domingo
  return restarDias(fecha, (dia + 6) % 7);
}

export type Semana = { desde: string; kilos: number; series: number };

/**
 * LAS ÚLTIMAS `semanas` SEMANAS, la más vieja primero y la actual al final,
 * INCLUIDAS LAS VACÍAS: una semana sin gimnasio es un hueco en las barras, no
 * una barra que desaparece y corre a las demás.
 *
 * `grupo` filtra por músculo; `null` es todo, incluidas las series de
 * ejercicios que ya no están en el catálogo.
 */
export function volumenPorSemana(
  sesiones: SesionConBloques[],
  catalogo: Catalogo,
  { hoy, semanas, grupo = null }: { hoy: string; semanas: number; grupo?: string | null }
): Semana[] {
  const actual = lunesDe(hoy);
  const lista: Semana[] = Array.from({ length: semanas }, (_, i) => ({
    desde: restarDias(actual, 7 * (semanas - 1 - i)),
    kilos: 0,
    series: 0,
  }));
  const indice = new Map(lista.map((s, i) => [s.desde, i]));
  for (const s of sesiones) {
    const i = indice.get(lunesDe(s.fecha));
    if (i === undefined) continue;
    for (const b of leerBloques(s.bloques)) {
      if (grupo !== null && grupoDe(catalogo, b.ejercicio) !== grupo) continue;
      lista[i].kilos = Math.round((lista[i].kilos + kilosDelBloque(b)) * 100) / 100;
      lista[i].series += b.series;
    }
  }
  return lista;
}

export type Maximo = {
  ejercicio: string;
  nombre: string;
  /** El número como se escribió: "30" de "30 por mancuerna". */
  peso: number;
  carga: Carga;
  /** Lo que se movió en esa serie. Es lo que se compara. */
  kilos: number;
  /** La PRIMERA vez que se llegó a ese máximo: repetirlo no lo hace más nuevo. */
  fecha: string;
  /** Las repeticiones con ese peso, si se anotaron: las más que se hicieron con él (21/10). */
  reps?: number;
  /** La última vez que se hizo el ejercicio, con o sin peso. Ordena la lista. */
  ultimaVez: string;
};

/**
 * EL PESO MÁXIMO DE CADA EJERCICIO. Se compara por kilos movidos y no por el
 * número escrito: zancadas con barra de 60 y con dos mancuernas de 30 son el
 * mismo máximo, y "60" contra "30" diría lo contrario.
 *
 * En orden de lo último que hiciste: lo que estás entrenando ahora arriba, lo
 * que dejaste hace meses abajo.
 */
export function maximosPorEjercicio(sesiones: SesionConBloques[], catalogo: Catalogo): Maximo[] {
  const ordenadas = [...sesiones].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  const por = new Map<string, Maximo>();
  for (const s of ordenadas) {
    for (const b of leerBloques(s.bloques)) {
      const nombre = catalogo.get(b.ejercicio)?.nombre;
      if (!nombre) continue;
      const previo = por.get(b.ejercicio);
      if (previo) previo.ultimaVez = s.fecha;
      // Con peso corporal no hay número que comparar (ver `llevaNumero`).
      if (!llevaNumero(b.carga)) continue;
      b.pesos.forEach((p, j) => {
        if (p === null) return;
        const kilos = kilosMovidos(p, b.carga);
        const actual = por.get(b.ejercicio);
        const reps = b.reps[j];
        // Estrictamente mayor: el mismo máximo otro día no mueve la fecha.
        if (!actual || kilos > actual.kilos) {
          por.set(b.ejercicio, { ejercicio: b.ejercicio, nombre, peso: p, carga: b.carga, kilos, fecha: s.fecha, ultimaVez: s.fecha, ...(reps !== null && { reps }) });
        } else if (kilos === actual.kilos && reps !== null && reps > (actual.reps ?? 0)) {
          // Con el mismo peso y más repeticiones: el máximo sigue siendo el de antes, con más veces.
          actual.reps = reps;
        }
      });
    }
  }
  return [...por.values()].sort((a, b) =>
    a.ultimaVez !== b.ultimaVez ? (a.ultimaVez < b.ultimaVez ? 1 : -1) : a.nombre.localeCompare(b.nombre)
  );
}

export type GrupoDejado = { grupo: string; ultima: string; semanas: number };

/**
 * DÓNDE NO ESTÁS ENTRENANDO: grupos que aparecieron antes y hace `semanas` o
 * más que no aparecen.
 *
 * SOLO SI EN ESAS SEMANAS SE ANOTARON EJERCICIOS. Si no hay ninguno, no se
 * sabe nada: la persona dejó de usar el selector, no dejó de entrenar, y el
 * aviso sería exactamente el que hace que se apaguen los avisos.
 *
 * Describe, no receta: devuelve el grupo, desde cuándo y cuántas semanas. Las
 * palabras están en `textos.ts`.
 */
export function gruposDejados(
  sesiones: SesionConBloques[],
  catalogo: Catalogo,
  { hoy, semanas }: { hoy: string; semanas: number }
): GrupoDejado[] {
  const desde = restarDias(hoy, semanas * 7);
  const ultima = new Map<string, string>();
  let anotoEnLaVentana = false;
  for (const s of sesiones) {
    for (const b of leerBloques(s.bloques)) {
      const grupo = grupoDe(catalogo, b.ejercicio);
      if (!grupo) continue;
      if (s.fecha > desde) anotoEnLaVentana = true;
      const u = ultima.get(grupo);
      if (!u || s.fecha > u) ultima.set(grupo, s.fecha);
    }
  }
  if (!anotoEnLaVentana) return [];
  return [...ultima]
    .filter(([, f]) => f <= desde)
    .map(([grupo, f]) => ({
      grupo,
      ultima: f,
      semanas: Math.floor(Math.round((deISO(hoy).getTime() - deISO(f).getTime()) / 86400000) / 7),
    }))
    .sort((a, b) => ordenDeGrupo(a.grupo) - ordenDeGrupo(b.grupo));
}

/**
 * LAS FILAS DE `sesiones` como las devuelve Supabase con `logs(fecha)`
 * embebido, pasadas a `SesionConBloques`. El embebido puede venir como objeto
 * o como lista según cómo lo infiera el cliente; una sesión sin día no se usa.
 *
 * Vive acá y no en cada app para que la web y la nativa lean lo mismo.
 */
export function sesionesConFecha(filas: unknown): SesionConBloques[] {
  if (!Array.isArray(filas)) return [];
  return filas.flatMap((s) => {
    if (!s || typeof s !== 'object') return [];
    const x = s as { id?: unknown; bloques?: unknown; logs?: unknown; copiada?: unknown };
    const log = Array.isArray(x.logs) ? x.logs[0] : x.logs;
    const fecha = log && typeof log === 'object' ? (log as { fecha?: unknown }).fecha : undefined;
    if (typeof fecha !== 'string') return [];
    return [{ id: typeof x.id === 'string' ? x.id : undefined, fecha, bloques: x.bloques, ...(x.copiada === true ? { copiada: true } : {}) }];
  });
}

/** Los grupos que aparecen en lo anotado, en el orden de la interfaz: los filtros. */
export function gruposAnotados(sesiones: SesionConBloques[], catalogo: Catalogo): string[] {
  const vistos = new Set<string>();
  for (const s of sesiones) {
    for (const b of leerBloques(s.bloques)) {
      const g = grupoDe(catalogo, b.ejercicio);
      if (g) vistos.add(g);
    }
  }
  return ORDEN_GRUPOS.filter((g) => vistos.has(g));
}

/** La semana que se lee debajo de las barras: la tocada, o la última con algo. */
export function semanaParaLeer(semanas: Semana[], tocada: number | null): number {
  if (tocada !== null && tocada >= 0 && tocada < semanas.length) return tocada;
  return semanas.reduce((ult, s, i) => (s.series > 0 ? i : ult), semanas.length - 1);
}

/** Los días con bloques por revisar (migración 39). */
export function fechasPorRevisar(sesiones: SesionConBloques[]): Set<string> {
  const fechas = new Set<string>();
  for (const s of sesiones) if (leerBloques(s.bloques).some((b) => b.supuesta)) fechas.add(s.fecha);
  return fechas;
}

export type FilaDeMusculo = {
  grupo: string;
  semanas: Semana[];
  /** Ninguna serie en todas las semanas: la fila se dibuja vacía, no se esconde. */
  vacia: boolean;
  /** Si hace `umbral` semanas o más que no aparece: la fila lo dice en voz baja. */
  dejado: GrupoDejado | null;
};

/**
 * LA PANTALLA ENTERA EN FILAS: un músculo por fila, con sus semanas.
 *
 * LOS SEIS MÚSCULOS, SIEMPRE (pedido del 15/9). Antes solo salían los que
 * tenían algo anotado, y con una sola fila no hay contra qué comparar, que es
 * para lo único que sirve la pantalla. La fila vacía ES el dato.
 *
 * `totales` es la suma de las filas por semana: el número de la semana leída
 * y la semana que se lee por omisión. `hayAnotado` distingue "no hiciste
 * nada de esto" de "nunca elegiste un ejercicio", que se dice de otra forma.
 *
 * NO DICE "VOLUMEN". Quien va al gimnasio sabe qué es una serie y no qué es
 * volumen, así que cada fila son barras chicas —una por semana— de cuántas
 * series hiciste de ese músculo. Los kilos son la misma fila en otra unidad.
 *
 * "DÓNDE NO ESTÁS ENTRENANDO" DEJÓ DE SER UNA SECCIÓN: una fila con las barras
 * de la derecha vacías ya lo muestra, y el texto queda como una nota chica al
 * lado del nombre.
 *
 * TODAS LAS FILAS COMPARTEN LA ESCALA (`tope`): con una escala por fila, tres
 * series de core y treinta de pierna dibujarían barras del mismo alto.
 */
export function filasPorMusculo(
  sesiones: SesionConBloques[],
  catalogo: Catalogo,
  { hoy, semanas, umbral }: { hoy: string; semanas: number; umbral: number }
): {
  filas: FilaDeMusculo[];
  totales: Semana[];
  hayAnotado: boolean;
  topeSeries: number;
  topeKilos: number;
} {
  // UNA SOLA PASADA POR LAS SESIONES (16/9). Antes esto llamaba a
  // `volumenPorSemana` una vez por músculo: seis vueltas completas por todas
  // las sesiones, y cada vuelta volvía a leer y validar los bloques de cada
  // una. Con dos años de entrenamientos eran 14 ms por render en una
  // computadora —unos 70 en un teléfono— y se pagaba en CADA render: tocar una
  // barra, cambiar de series a kilos, abrir un grupo.
  //
  // Ahora los bloques se leen UNA vez y se van sumando en la casilla que les
  // toca. El resultado es el mismo; hay un test que compara las dos formas.
  const lunes = Array.from({ length: semanas }, (_, i) => restarDias(lunesDe(hoy), 7 * (semanas - 1 - i)));
  const indice = new Map(lunes.map((d, i) => [d, i]));
  const vacias = (): Semana[] => lunes.map((desde) => ({ desde, kilos: 0, series: 0 }));

  const porGrupo = new Map<string, Semana[]>(ORDEN_GRUPOS.map((g) => [g, vacias()]));
  const totales = vacias();
  // Para "dónde no estás entrenando": la última fecha de cada grupo y si en la
  // ventana se anotó algo. Sale de la misma pasada.
  const ultima = new Map<string, string>();
  const desdeUmbral = restarDias(hoy, umbral * 7);
  let anotoEnLaVentana = false;
  let hayAnotado = false;

  for (const s of sesiones) {
    const semana = indice.get(lunesDe(s.fecha));
    const bloques = leerBloques(s.bloques);
    for (const b of bloques) {
      const grupo = grupoDe(catalogo, b.ejercicio);
      if (!grupo) continue;
      hayAnotado = true;
      if (s.fecha > desdeUmbral) anotoEnLaVentana = true;
      const u = ultima.get(grupo);
      if (!u || s.fecha > u) ultima.set(grupo, s.fecha);
      if (semana === undefined) continue;
      const fila = porGrupo.get(grupo);
      if (!fila) continue;
      const kilos = kilosDelBloque(b);
      fila[semana].series += b.series;
      fila[semana].kilos = Math.round((fila[semana].kilos + kilos) * 100) / 100;
      totales[semana].series += b.series;
      totales[semana].kilos = Math.round((totales[semana].kilos + kilos) * 100) / 100;
    }
  }

  const filas = ORDEN_GRUPOS.map((grupo) => {
    const suyas = porGrupo.get(grupo) as Semana[];
    const u = ultima.get(grupo);
    // Dejado: apareció antes y hace `umbral` semanas o más que no aparece. Y
    // solo si en esas semanas SÍ se anotó algo: a quien dejó de usar el
    // selector no se le avisa que dejó pierna.
    const dejado =
      anotoEnLaVentana && u && u <= desdeUmbral
        ? {
            grupo,
            ultima: u,
            semanas: Math.floor(Math.round((deISO(hoy).getTime() - deISO(u).getTime()) / 86400000) / 7),
          }
        : null;
    return { grupo, semanas: suyas, vacia: suyas.every((x) => x.series === 0), dejado };
  });

  const todas = filas.flatMap((f) => f.semanas);
  return {
    filas,
    totales,
    hayAnotado,
    topeSeries: Math.max(0, ...todas.map((x) => x.series)),
    topeKilos: Math.max(0, ...todas.map((x) => x.kilos)),
  };
}

export type EjercicioDelCatalogo = {
  id: string;
  nombre: string;
  grupo: string;
  orden?: number;
  admite_peso?: boolean;
  cuenta_dots?: boolean;
};

export type MarcaParaMaximo = { ejercicio: string; peso: number; fecha: string; reps?: number };

export type MaximoDeLista = {
  peso: number;
  carga: Carga;
  kilos: number;
  fecha: string;
  /** Las repeticiones con ese peso, si se saben (21/10). */
  reps?: number;
};

export type FilaDeMaximo = { ejercicio: string; nombre: string; maximo: MaximoDeLista | null };

export type GrupoDeMaximos = {
  /** `null` son los tres del DOTS, sueltos y arriba como en el selector. */
  grupo: string | null;
  filas: FilaDeMaximo[];
  /** Cuántos del grupo tienen un máximo. */
  conPeso: number;
};

/**
 * EL PESO MÁXIMO DE TODO EL CATÁLOGO, en el orden del selector.
 *
 * EL PEDIDO (15/9): "solo muestra lo de hoy". No era un error de la cuenta
 * sino del diseño: la lista salía SOLO de los pesos anotados en series, que se
 * guardan desde la migración 36, y no miraba las marcas. Ahora es la misma
 * lista con la que se elige al entrenar —los tres del DOTS arriba y después
 * cada músculo—, con el máximo de cada uno o nada.
 *
 * DOS FUENTES, UNA CUENTA: lo más pesado que se MOVIÓ, en una serie (con su
 * modo: 30 por mancuerna son 60) o en una marca (el peso levantado, no el 1RM
 * estimado, que es una cuenta y no algo que pasó). Si empatan, gana la fecha
 * más vieja: repetirlo no lo hace más nuevo.
 *
 * Quedan afuera los que no admiten peso (plancha): su fila estaría siempre
 * vacía, y ahí el guion no significaría "todavía no".
 */
export function maximosDelCatalogo(
  sesiones: SesionConBloques[],
  marcas: MarcaParaMaximo[],
  catalogo: EjercicioDelCatalogo[]
): GrupoDeMaximos[] {
  const mapa: Catalogo = new Map(catalogo.map((e) => [e.id, { nombre: e.nombre, grupo: e.grupo }]));
  const mejor = new Map<string, MaximoDeLista>();
  const proponer = (ejercicio: string, m: MaximoDeLista) => {
    const actual = mejor.get(ejercicio);
    if (!actual || m.kilos > actual.kilos || (m.kilos === actual.kilos && m.fecha < actual.fecha)) {
      // Empatados, las repeticiones son las más que se hicieron con ese peso, en cualquiera de los dos.
      const reps = actual && m.kilos === actual.kilos ? Math.max(m.reps ?? 0, actual.reps ?? 0) || undefined : m.reps;
      mejor.set(ejercicio, { ...m, ...(reps !== undefined ? { reps } : {}) });
    } else if (m.kilos === actual.kilos && (m.reps ?? 0) > (actual.reps ?? 0)) {
      actual.reps = m.reps;
    }
  };
  for (const m of maximosPorEjercicio(sesiones, mapa)) {
    proponer(m.ejercicio, { peso: m.peso, carga: m.carga, kilos: m.kilos, fecha: m.fecha, ...(m.reps !== undefined && { reps: m.reps }) });
  }
  for (const m of marcas) {
    const peso = Number(m.peso);
    if (!Number.isFinite(peso) || peso <= 0 || typeof m.fecha !== 'string') continue;
    const reps = Number(m.reps);
    proponer(m.ejercicio, { peso, carga: 'total', kilos: peso, fecha: m.fecha, ...(Number.isInteger(reps) && reps > 0 && { reps }) });
  }

  const orden = (a: EjercicioDelCatalogo, b: EjercicioDelCatalogo) =>
    (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre);
  const armar = (grupo: string | null, suyos: EjercicioDelCatalogo[]): GrupoDeMaximos[] => {
    if (suyos.length === 0) return [];
    const filas = [...suyos].sort(orden).map((e) => ({ ejercicio: e.id, nombre: e.nombre, maximo: mejor.get(e.id) ?? null }));
    return [{ grupo, filas, conPeso: filas.filter((f) => f.maximo).length }];
  };
  const conPeso = catalogo.filter((e) => e.admite_peso !== false);
  return [
    ...armar(null, conPeso.filter((e) => e.cuenta_dots)),
    ...GRUPOS_FINOS.flatMap((g) => armar(g, conPeso.filter((e) => e.grupo === g && !e.cuenta_dots))),
  ];
}

/**
 * CUÁNTO SE PINTA UNA CELDA DEL MAPA DE CALOR, de 0 a 1.
 *
 * POR QUÉ UN MAPA DE CALOR Y NO BARRAS. Eran seis músculos por ocho semanas
 * —cuarenta y ocho barras— en una tira de 34 px de alto, todas compartiendo
 * escala. Compartir escala es correcto (es lo único que hace comparables a
 * pecho y piernas) pero a esa altura significa que el músculo que menos
 * entrenás es una astilla de 2 px, indistinguible de cero. Encima el
 * `border-radius` de 4 px se comía la barra entera y la dejaba en una pastilla
 * aplastada.
 *
 * El color escala mucho mejor que la altura en 34 px: lo poco se ve TENUE en
 * vez de invisible. Y la pregunta que esa sección viene a contestar es dónde
 * NO estás entrenando, que en una grilla de color se lee de un vistazo.
 *
 * CERO ES CERO, exactamente. Si "nada" se pintara con el color más claro de la
 * escala, una semana sin entrenar se vería igual que una floja, que es
 * justamente la diferencia que hay que poder ver.
 *
 * Y TODO LO DEMÁS ARRANCA EN UN PISO VISIBLE. Sin piso, una serie sobre un tope
 * de doscientas se pintaría al 0,5%: cero en la práctica. El piso es lo que
 * hace que "poco" y "nada" no se confundan.
 *
 * LA CURVA VA POR DEBAJO DE UNO a propósito (0,6). Los volúmenes por músculo
 * son muy desparejos —piernas multiplica por diez a core— y con una escala
 * lineal cuatro de las seis filas quedarían casi apagadas. Levantar la parte
 * baja es lo que hace legible la grilla sin mentir sobre el orden: si A tiene
 * más que B, A se pinta más que B, siempre.
 */
export const PISO_DE_CELDA = 0.2;

export function intensidadDeCelda(valor: number, tope: number): number {
  if (!Number.isFinite(valor) || !Number.isFinite(tope)) return 0;
  if (valor <= 0 || tope <= 0) return 0;
  const proporcion = Math.min(1, valor / tope);
  return Math.round((PISO_DE_CELDA + (1 - PISO_DE_CELDA) * Math.pow(proporcion, 0.6)) * 1000) / 1000;
}

/**
 * ─────────────────────────────────────────────────────────────────────
 * EL RANGO DE REFERENCIA POR MÚSCULO Y POR SEMANA (25/9)
 * ─────────────────────────────────────────────────────────────────────
 *
 * DE DÓNDE SALE. *"«Series por músculo» no se entiende. Las barras no
 * comunican nada."* Y el diagnóstico estaba adentro del reporte: las barras
 * estaban escaladas contra tu propio máximo, así que una barra llena podía ser
 * 4 series o 40. Sin una referencia, una barra solo dice "más que la otra", y
 * eso ya lo dice el número.
 *
 * LO QUE HACEN LAS APPS QUE SÍ SE ENTIENDEN —Hevy, Strong, Boostcamp— es
 * exactamente esto: series semanales por músculo contra un RANGO, con la franja
 * marcada, para que la barra signifique "por debajo / dentro / por encima".
 *
 * DIEZ A VEINTE, y no es un número inventado: es el rango que la literatura de
 * hipertrofia viene repitiendo desde hace años como el tramo donde casi todo el
 * mundo progresa. No es una prescripción —hay gente que rinde con seis y gente
 * que necesita veinticinco— y por eso la app lo llama REFERENCIA y no meta, y
 * por eso no felicita ni reta a nadie: pinta dónde caés y se calla.
 *
 * LOS KILOS SE FUERON con esto. Sumar kilos por músculo mezcla ejercicios con
 * palancas distintas: una semana con prensa aplasta a todas las demás y a
 * cualquier otro músculo. Ese número no se puede comparar ni contra vos mismo
 * ni contra nada, que es lo que el reporte decía con *"los kilos tampoco"*.
 */
export const SERIES_POR_SEMANA = { minimo: 10, maximo: 20 } as const;

/**
 * HASTA DÓNDE LLEGA LA PISTA. Fijo, y ahí está la gracia: si la escala se
 * estirara con la fila más alta, la franja se movería de lugar en cada pantalla
 * y volvería a no significar nada. Con un tope fijo, la franja está siempre en
 * el mismo lado y la comparación entre músculos es directa.
 *
 * Veinticuatro deja aire arriba del máximo del rango sin achicar tanto la
 * franja como para que deje de leerse.
 */
export const TOPE_DE_PISTA = 24;

export type ComoVa = 'nada' | 'poco' | 'dentro' | 'mucho';

/** Dónde cae una semana respecto del rango. `nada` no es `poco`: es no haber ido. */
export function comoVaElMusculo(series: number): ComoVa {
  if (!Number.isFinite(series) || series <= 0) return 'nada';
  if (series < SERIES_POR_SEMANA.minimo) return 'poco';
  if (series > SERIES_POR_SEMANA.maximo) return 'mucho';
  return 'dentro';
}

/** Qué porción de la pista ocupa un valor, de 0 a 1. Acotado al tope. */
export function porcionDePista(series: number): number {
  if (!Number.isFinite(series) || series <= 0) return 0;
  return Math.min(1, series / TOPE_DE_PISTA);
}
