import { useEffect, useRef, useState, type ReactNode } from 'react';
import { nombreDeGrupo } from '@nucleo/ejercicios';
import { eventos, EJERCICIOS_CAMBIO, LISTA_DE_HOY_CAMBIO, RUTINA_CAMBIO } from '@compartido/eventos';
import { Animated, Keyboard, Platform, StyleSheet, View, type GestureResponderEvent, Pressable } from 'react-native';
import { cambiarEnLaLista, metaDeRutina, type EjercicioDelDia } from '@nucleo/rutinas';
import { guardarSoloHoy } from '@compartido/rutinas';
import { supabase } from './supabase';
import { metaAMano, metaCumplida, pildorasDeMeta, type EstadoBloques } from '@nucleo/bloques';
import type { Ejercicio } from '@nucleo/tipos';
import { pesoCorto, type Unidad } from '@nucleo/peso';
import { OPCIONES_DE_LA_PREGUNTA, cargaVigente, hayQuePreguntar, kilosMovidos, llevaNumero, muestraTotal, type Carga } from '@nucleo/carga';
import { disponible } from '@nucleo/esquema';
import { T } from '@nucleo/textos';
import { leerAnotarPeso } from '@compartido/anotarPeso';
import { leerMostrarUltimaVez, MOSTRAR_ULTIMA_VEZ_CAMBIO } from '@compartido/mostrarUltimaVez';
import { leerRegistrarReps, REGISTRAR_REPS_CAMBIO } from '@compartido/registrarReps';
import { leerRegistrarRir, REGISTRAR_RIR_CAMBIO } from '@compartido/registrarRir';
import type { MarcaConReps } from '@nucleo/rutina';
import { ponerNombres } from '@compartido/enCurso';
import { useVersionDelEsquema } from '@compartido/esquema';
import SelectorEjercicio from './SelectorEjercicio';
import ListaDeBloques from './ListaDeBloques';
import GloboPrimeraVez from './GloboPrimeraVez';
import CampoPeso from './CampoPeso';
import CampoReps from './CampoReps';
import CampoDistancia from './CampoDistancia';
import Aparece from './Aparece';
import Surgir from './Surgir';
import Tocable from './Tocable';
import FondoOctogonal from './FondoOctogonal';

// Los botones grandes del bloque: el mismo fondo tenue de siempre, y el corte de las esquinas.
const FONDO_BOTON = C.superficie;
const CORTE = 12;
import { unidadDeDistancia } from '@nucleo/distancia';

// Con lo que arranca una vuelta de cardio si no se tocaron los minutos.
const MINUTOS_DE_ARRANQUE = 20;
import EtiquetaDeCarga from './EtiquetaDeCarga';
import { esPropio, nombreVisible } from '@nucleo/propios';
import { C, conAlfa, DESHABILITADO, HALO, conTema, luz } from './colores';
import { useTema } from './useTema';
import { leerRecordados, marcarSubida } from '@compartido/pesosRecordados';
import { claveDeSubida, loQueSePuedeSubir, type Subida } from '@nucleo/subir';
import { pasoDelCampo } from '@nucleo/campoPeso';
import { fechaCorta, fechaLinda, hoyISO } from '@nucleo/fechas';
import { RIR_MAXIMO } from '@nucleo/bloques';
import { cronoLindo } from '@nucleo/sesiones';
import { cierraElBloque, cuentaLaSerie, horaDelToque, TOQUE_REPETIDO_MS } from './toques';
import { Text, TextInput } from './Texto';
import { L } from './fuentes';
import { Fantasma, R } from './roles';
import { irAPestana } from './irAPestana';
import { pedirEntrenamiento } from './abrirEntrenamiento';
import { useListaDeHoy } from './useListaDeHoy';
import Tic from './Tic';
import { DESPLAZA, LLEGA } from './movimiento';
import Svg, { Line } from 'react-native-svg';

/**
 * QUÉ ESTÁS HACIENDO, CUÁNTAS TE PROPUSISTE, CUÁNTAS VAN — en nativo.
 *
 * LAS REGLAS NO ESTÁN ACÁ. Qué pasa al sumar, al cerrar el bloque, al cambiar
 * de ejercicio con series contadas, el peso vigente, el modo del peso y la
 * pregunta de la primera vez: todo eso es `nucleo/bloques.ts`, `nucleo/carga.ts`
 * y `useSesion` (compartido), lo mismo que usa `src/components/Bloque.tsx`.
 * Esto es el dibujo, con las mismas decisiones de la web:
 *
 * - El `+` es enorme: es el botón más tocado, con una mano y transpirado.
 * - Llegar a la meta NO cierra nada: el botón grande pasa a "Terminar serie" y
 *   sumar otra queda abajo, porque pasarse de la meta es normal.
 * - Cambiar de ejercicio con series sin cerrar pregunta de cuál eran.
 * - Sin la migración de cada cosa (peso 36, modo 38), el campo no aparece.
 */
/** «3 series · 12, 12, 14 kg, un lado por vez», con las palabras del resumen del día. */
/**
 * LA ÚLTIMA VEZ, EN UNA LÍNEA (20/10): cuántas series hubo en esa sesión, el peso de la primera
 * (si se anotó) y, si esa sesión tuvo marca, sus repeticiones con su peso.
 */
function detalleDeLaUltimaVez(u: { series: number; pesos: (number | null)[]; carga?: string }, unidad: Unidad, reps?: MarcaConReps | null) {
  const carga = (u.carga ?? 'total') as Parameters<typeof T.resumen.pesosDeSeries>[2];
  const primera = u.pesos[0];
  let t = T.resumen.series(u.series);
  if (typeof primera === 'number' && primera > 0) t += T.sesion.laPrimeraCon(T.resumen.pesosDeSeries(pesoCorto(primera, unidad), unidad, carga));
  if (reps) t += T.sesion.conRepeticiones(reps.reps, `${pesoCorto(reps.peso, unidad)} ${unidad}`);
  return t;
}

/** El RIR como se lee: el 4 es «4 o más». */
function etiquetaRir(n: number) {
  return n >= RIR_MAXIMO ? T.sesion.rirCuatroOMas : String(n);
}

/** Cada serie de la última vez en un renglón: «40 kg × 10 · RIR 2», con lo que haya anotado. */
function seriesDeLaUltimaVez(u: { series: number; pesos: (number | null)[]; pesosPorSerie?: (number | null)[]; reps?: (number | null)[]; rir?: (number | null)[] }, unidad: Unidad) {
  return Array.from({ length: u.series }, (_, i) => {
    const p = (u.pesosPorSerie ?? u.pesos)[i];
    const r = u.reps?.[i];
    const rir = u.rir?.[i];
    const peso = typeof p === 'number' && p > 0 ? `${pesoCorto(p, unidad)} ${unidad}` : '';
    const reps = typeof r === 'number' ? `× ${r}` : '';
    const base = [peso, reps].filter(Boolean).join(' ') || '—';
    return typeof rir === 'number' ? `${base} · ${T.sesion.rirElegido(etiquetaRir(rir))}` : base;
  });
}

export default function Bloque({
  estado,
  total,
  unidad,
  sugerido,
  cargaConsultada,
  subida,
  diaDeSesion,
  ultimaVez,
  repsUltimaVez,
  pistaDeReps,
  alElegirReps,
  alElegirRir,
  alElegirDistancia,
  subirPesoDe,
  alReleerRutina,
  globoDelMasVisible = false,
  alSumar,
  alTeclado,
  debajoDelMas,
  globoDelMas,
  alRestar,
  alSiguiente,
  alElegirEjercicio,
  alMudarSeries,
  alElegirMeta,
  alTocarBloque,
  alElegirPeso,
  alElegirMinutos,
  alArrancarCardio,
  alCerrarVueltaDeCardio,
  alCorregirPeso,
  alElegirCarga,
  alCorregirCarga,
  alCorregirEjercicio,
}: {
  estado: EstadoBloques;
  total: number;
  unidad: Unidad;
  /** El ejercicio/peso del bloque son una SUGERENCIA de la rutina, sin confirmar. */
  sugerido?: boolean;
  cargaConsultada: string | null;
  /** El peso propuesto salió de una marca de "la próxima, más" (ver `nucleo/subir.ts`). */
  subida?: { ejercicio: string; series: number; antes: number; ahora: number } | null;
  /** El día de la sesión (no el del reloj): es el día de las marcas. Ver `diaDeLaSesion`. */
  diaDeSesion?: string;
  /** La última vez que se hizo este ejercicio (19/10): se muestra debajo del nombre. */
  ultimaVez?: { fecha: string; series: number; pesos: (number | null)[]; carga?: string } | null;
  /** La marca guardada en la última sesión de este ejercicio, con sus repeticiones (20/10). */
  repsUltimaVez?: MarcaConReps | null;
  /** Las repeticiones de la última vez para la serie que viene: la pista del cuadradito (21/10). */
  pistaDeReps?: number | null;
  /** Las repeticiones de la próxima serie, a cada tecla. Sin esto no hay cuadradito. */
  alElegirReps?: (n: number | null) => void;
  /** El RIR de la serie que viene (12/11). Sin esto, el botón no aparece. */
  alElegirRir?: (n: number) => void;
  /** Los kilómetros de la vuelta de cardio, a cada tecla (21/10). */
  alElegirDistancia?: (km: number | null) => void;
  /** Si hoy conviene subir el peso de ese ejercicio y a cuánto (la regla de la sección de Moss, 21/11). */
  subirPesoDe?: (id: string, grupo: string | null) => { peso: number; siguiente: number } | null;
  /** La rutina cambió con la sesión andando: que la sesión la relea (21/11). */
  alReleerRutina?: () => Promise<void>;
  /** El globo de la primera vez del + está a la vista: flota sin correr nada, y lo de abajo le deja lugar. */
  globoDelMasVisible?: boolean;
  alSumar: (opciones?: { sinDescanso?: boolean }) => void;
  /** Con el teclado arriba, la pantalla trae el + encima (`mostrar`) y al irse vuelve (`devolver`). */
  alTeclado?: { mostrar: (vista: View, techo: number) => void; devolver: () => void };
  /** La pregunta de marca de la serie recién confirmada: pegada al `+` (ver la web). */
  debajoDelMas?: ReactNode;
  /** El globito de la primera vez, saliendo del + (15/10): recibe dónde está el centro del +. */
  globoDelMas?: (colaX: number) => ReactNode;
  alRestar: () => void;
  alSiguiente: () => void;
  alElegirEjercicio: (id: string | null, meta?: number) => void | Promise<void>;
  alMudarSeries: (id: string | null, cargaQueSeVeia?: Carga) => void;
  alElegirMeta: (meta: number) => void;
  alTocarBloque: (indice: number, delta: number | 'quitar') => void;
  alElegirPeso: (kg: number | null) => void;
  /** Los minutos del cardio (14/10). */
  alElegirMinutos?: (m: number | null) => void;
  /** El cronómetro del cardio (15/10): arrancarlo, y cerrar la vuelta con lo que corrió. */
  alArrancarCardio?: () => void;
  alCerrarVueltaDeCardio?: () => void;
  alCorregirPeso: (indice: number, serie: number, kg: number | null) => void;
  alElegirCarga: (c: Carga) => void;
  alCorregirCarga: (indice: number, c: Carga) => void;
  alCorregirEjercicio: (indice: number, id: string, cargaQueSeVeia?: Carga) => void;
}) {
  useTema();
  const [anchoBotones, setAnchoBotones] = useState(0);
  const [ejercicios, setEjercicios] = useState<Ejercicio[]>([]);
  const [eligiendo, setEligiendo] = useState(false);
  const [lista, setLista] = useState(false);
  // La rutina cambiada en medio del entrenamiento —en la hoja de acá o en Stats— la relee la sesión, una vez.
  const releer = useRef(alReleerRutina);
  releer.current = alReleerRutina;
  useEffect(() => {
    const dejar = [RUTINA_CAMBIO, LISTA_DE_HOY_CAMBIO].map((e) => eventos.escuchar(e, () => void releer.current?.()));
    return () => dejar.forEach((f) => f());
  }, []);
  const deHoy = useListaDeHoy(estado, true);
  const [pausa, setPausa] = useState(false);
  // EL + ARRIBA DEL TECLADO (23/11): en un teléfono chico el teclado del peso lo tapaba entero y el dedo que iba al +
  // tocaba el teclado. iOS avisa antes de mostrarlo, con dónde empieza.
  const pesoSinConfirmar = useRef<(() => void) | null>(null);
  const filaDelMas = useRef<View>(null);
  const teclado = useRef(alTeclado);
  teclado.current = alTeclado;
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const sale = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      if (filaDelMas.current) teclado.current?.mostrar(filaDelMas.current, e.endCoordinates.screenY - 12);
    });
    const entra = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => teclado.current?.devolver());
    return () => {
      sale.remove();
      entra.remove();
    };
  }, []);
  const [aDonde, setADonde] = useState<string | null | undefined>(undefined);
  const [prefierePeso, setPrefierePeso] = useState(true);
  const [verUltimaVez, setVerUltimaVez] = useState(false);
  useEffect(() => {
    void leerMostrarUltimaVez().then(setVerUltimaVez);
    return eventos.escuchar(MOSTRAR_ULTIMA_VEZ_CAMBIO, (si) => setVerUltimaVez(si === true));
  }, []);
  const [registrarReps, setRegistrarReps] = useState(false);
  useEffect(() => {
    void leerRegistrarReps().then(setRegistrarReps);
    return eventos.escuchar(REGISTRAR_REPS_CAMBIO, (si) => setRegistrarReps(si === true));
  }, []);
  const version = useVersionDelEsquema();
  const anotarPeso = prefierePeso && disponible('pesoPorSerie', version);
  // Sin la migración 94 la base las tiraría: el cuadradito no aparece.
  const conReps = registrarReps && !!alElegirReps && disponible('repsPorSerie', version);
  // EL RIR (12/11): un botón al lado de las metas, apagado de entrada, y solo con la 102.
  const [registrarRir, setRegistrarRir] = useState(false);
  useEffect(() => {
    void leerRegistrarRir().then(setRegistrarRir);
    return eventos.escuchar(REGISTRAR_RIR_CAMBIO, (si) => setRegistrarRir(si === true));
  }, []);
  const conRir = registrarRir && !!alElegirRir && disponible('rirPorSerie', version);
  const [rirAbierto, setRirAbierto] = useState(false);
  const [ultimaAbierta, setUltimaAbierta] = useState(false);
  // Otro ejercicio cierra lo que estaba abierto.
  useEffect(() => {
    setRirAbierto(false);
    setUltimaAbierta(false);
  }, [estado.ejercicio]);
  // Sin la migración 95 la base la tiraría: el campo no aparece.
  const conDistancia = disponible('distanciaYObjetivo', version);
  const conCarga = anotarPeso && disponible('cargaDelPeso', version);

  useEffect(() => {
    leerAnotarPeso().then(setPrefierePeso);
  }, []);

  // El catálogo se pide una vez y no bloquea nada: sin él el contador anda
  // igual, con "sin ejercicio".
  // Y SE VUELVE A PEDIR al agregar un ejercicio propio: si no, el recién creado
  // se vería con su id en lugar del nombre.
  const [versionCatalogo, setVersionCatalogo] = useState(0);
  useEffect(() => eventos.escuchar(EJERCICIOS_CAMBIO, () => setVersionCatalogo((v) => v + 1)), []);
  useEffect(() => {
    let vivo = true;
    supabase
      .from('ejercicios')
      .select('*')
      .order('orden')
      .then(({ data }) => {
        if (vivo && data) setEjercicios(data as Ejercicio[]);
      });
    return () => {
      vivo = false;
    };
  }, [versionCatalogo]);

  // FANTASMA: el ejercicio/peso vienen sugeridos por la rutina y todavía no se
  // confirmaron (nadie contó una serie). Se muestra distinto —tenue, punteado y
  // con una etiqueta— para que la diferencia con lo confirmado sea obvia de un
  // vistazo: si se viera igual, un toque de más registraría una serie no hecha.
  const esFantasma = !!sugerido && estado.hechas === 0 && !!estado.ejercicio;
  const actual = ejercicios.find((e) => e.id === estado.ejercicio) ?? null;
  const nombreDe = (id: string | null) => (id ? nombreVisible(id, ejercicios.find((e) => e.id === id)?.nombre) : T.sesion.sinEjercicio);
  // EL CARDIO (14/10): se anota en minutos. Una vuelta ya es "cumplida": no hay
  // meta de series, y no arranca un descanso.
  const esTiempo = actual?.mide === 'tiempo';
  const minutos = estado.minutos ?? MINUTOS_DE_ARRANQUE;
  const cumplida = esTiempo ? estado.hechas >= 1 : metaCumplida(estado);
  const sumar = (e?: GestureResponderEvent) => {
    if (!cuentaLaSerie(horaDelToque(e))) return;
    if (!esTiempo) {
      // El + ya no espera a que se cierre el teclado: el peso a medio escribir se confirma antes de contar.
      pesoSinConfirmar.current?.();
      alSumar();
      Keyboard.dismiss();
      return;
    }
    if (estado.minutos === undefined) alElegirMinutos?.(minutos);
    alSumar({ sinDescanso: true });
  };
  const cerrarBloque = (e?: GestureResponderEvent) => {
    if (!cierraElBloque(horaDelToque(e))) return;
    pesoSinConfirmar.current?.();
    Keyboard.dismiss();
    alSiguiente();
    setLista(true);
    // El + del bloque que sigue queda apagado ese segundo: es el que cae debajo del dedo.
    setPausa(true);
    setTimeout(() => setPausa(false), TOQUE_REPETIDO_MS);
  };
  // EL CRONÓMETRO DEL CARDIO (15/10): mientras corre, el tiempo sale de restar
  // contra cuándo arrancó (como el de la sesión), y esto solo repinta.
  const corriendoCardio = esTiempo && estado.cardioDesde !== undefined;
  // El − con la cinta andando la apaga sin anotar (la cinta elegida arranca sola y
  // no había otra forma); parada no hace nada (ver `restarSerie`).
  const menosApagado = corriendoCardio ? false : estado.hechas === 0 || (esTiempo && estado.minutos !== undefined);
  const [, repintarCardio] = useState(0);
  useEffect(() => {
    if (!corriendoCardio) return;
    const t = setInterval(() => repintarCardio((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [corriendoCardio]);
  const segundosDeCardio = corriendoCardio ? Math.max(0, Math.floor((Date.now() - (estado.cardioDesde ?? 0)) / 1000)) : 0;
  // Elegir un cardio de la lista YA arranca el cronómetro: es lo que se va a hacer.
  // Después de que el cambio de ejercicio terminó: si no, su marca de "ahora" pisaba en la cola la de la cinta.
  // `mide` viene solo con uno recién creado, que el catálogo de acá todavía no tiene.
  const elegir = async (id: string | null, mide?: 'series' | 'tiempo', meta?: number) => {
    await alElegirEjercicio(id, meta);
    if (id && (ejercicios.find((e) => e.id === id)?.mide ?? mide) === 'tiempo') alArrancarCardio?.();
  };
  // CAMBIAR DESDE EL BLOQUE EL QUE TOCABA DE LA LISTA (14/12, del gimnasio: «se reemplaza, pero también se añade el mismo
  // al final»): el nuevo toma su lugar en la lista de hoy, como «Cambiar»; la lista lo seguía esperando y el bloque lo
  // volvía a proponer al final. Elegir otro que ya está en la lista es cambiar el orden, no reemplazar.
  const reemplazarEnLaLista = (viejo: string | null, id: string | null, mide?: 'series' | 'tiempo') => {
    const lista = [...deHoy.hechos, ...deHoy.pendientes];
    if (!viejo || !id || !lista.some((e) => e.ejercicio === viejo) || lista.some((e) => e.ejercicio === id) || estado.cerrados.some((b) => b.ejercicio === viejo)) return;
    void guardarSoloHoy(cambiarEnLaLista(lista, viejo, id, (ejercicios.find((e) => e.id === id)?.mide ?? mide) === 'tiempo'), { sale: viejo, entra: id });
  };
  // «HACER AHORA», desde la lista: cambiar de ejercicio ya cierra lo contado, y lo hace antes de salir a la red.
  // Cerrando primero con «Terminar serie» se esperaba a la red: sin señal, saltaba de ejercicio con una serie ya contada.
  const hacerAhora = (e: EjercicioDelDia) => void elegir(e.ejercicio, undefined, e.minutos === undefined ? metaDeRutina(e.series) : undefined);
  const principalDeCardio = corriendoCardio
    ? { texto: T.sesion.cardioListo, accion: () => alCerrarVueltaDeCardio?.() }
    : estado.hechas > 0
      ? { texto: T.sesion.cardioOtraVuelta, accion: () => alArrancarCardio?.() }
      : { texto: T.sesion.cardioArrancar, accion: () => alArrancarCardio?.() };
  // Las series a mano: `null` cerrado, texto mientras se escribe.
  const [metaEscrita, setMetaEscrita] = useState<string | null>(null);
  const usarMetaEscrita = () => {
    const n = metaAMano(metaEscrita ?? '');
    if (n === null) return;
    alElegirMeta(n);
    setMetaEscrita(null);
  };
  const cargaVista = cargaVigente(estado.carga, actual?.carga);
  const esCorporal = !llevaNumero(cargaVista);
  const admitePeso = !!estado.ejercicio && actual?.admite_peso !== false;
  const preguntar =
    conCarga &&
    admitePeso &&
    hayQuePreguntar({ ambigua: actual?.carga_ambigua, cargaDelBloque: estado.carga, yaSeConsulto: cargaConsultada === estado.ejercicio });

  // "LA PRÓXIMA, MÁS" (10/10). Se ofrece al llegar a la meta con el mismo peso
  // en todas las series; `nucleo/subir.ts` dice cuándo. La marca que se
  // muestra prendida es la de HOY para ese peso: la de otro día ya se usó para
  // proponer el de hoy.
  const conSubir = conCarga && disponible('subirPeso', version);
  const oferta = conSubir && admitePeso ? loQueSePuedeSubir(estado, cargaVista) : null;
  const [marca, setMarca] = useState<Subida | null>(null);
  useEffect(() => {
    let vivo = true;
    setMarca(null);
    if (estado.ejercicio) {
      const id = estado.ejercicio;
      void leerRecordados().then((r) => {
        if (!vivo) return;
        setMarca(r.subidas[claveDeSubida(id, cargaVista)] ?? null);
      });
    }
    return () => {
      vivo = false;
    };
  }, [estado.ejercicio, cargaVista]);
  const dia = diaDeSesion ?? hoyISO();
  // YA PUEDES SUBIR (21/11, a pedido): antes de la primera serie y mientras el peso no haya subido, el peso parpadea y
  // arriba queda «↑ Puedes subir a …» hasta que se cuenta una serie. Era un globo de 4 s que se perdía. La regla es la de
  // la sección de Moss (`subirHoy`), así las dos dicen lo mismo.
  const subirPeso = estado.ejercicio && subirPesoDe ? subirPesoDe(estado.ejercicio, actual?.grupo ?? null) : null;
  const parpadea = !!subirPeso && anotarPeso && !esCorporal && estado.hechas === 0 && (estado.peso ?? 0) <= subirPeso.peso;
  const marcada = !!oferta && !!marca && marca.dia === dia && marca.peso === oferta.peso && marca.carga === cargaVista;
  function ponerMarca(s: Subida | null) {
    if (!estado.ejercicio) return;
    setMarca(s);
    void marcarSubida(supabase, estado.ejercicio, cargaVista, s);
  }
  // Una serie más con el mismo peso después de marcar: la marca dice cuántas fueron.
  const seriesDeLaOferta = oferta?.series;
  useEffect(() => {
    if (marcada && oferta && marca && marca.series !== oferta.series) ponerMarca({ ...marca, series: oferta.series });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seriesDeLaOferta, marcada]);
  const enUnidad = (kg: number) => `${pesoCorto(kg, unidad)} ${unidad}`;
  const deUnaMarca = !!subida && subida.ejercicio === estado.ejercicio && estado.peso === subida.ahora;

  // CÓMO SE LLAMA CADA EJERCICIO, PARA LA PANTALLA BLOQUEADA (25/9).
  //
  // Esta pantalla es la única que tiene el catálogo cargado, así que es la
  // única que puede decir "Press de banca" en vez de `press_banca`. Deja los
  // nombres anotados y quien enciende la cuenta del descanso los lee.
  //
  // SOLO LOS NOMBRES. La serie y la meta NO se anotan desde acá: salían de este
  // efecto con un "más uno" y la tarjeta dijo "serie 4 de 3" una semana. Ver
  // `compartido/enCurso.ts`.
  useEffect(() => {
    ponerNombres(ejercicios);
  }, [ejercicios]);


  return (
    <View style={estilos.bloque}>
      <View style={estilos.fila}>
        {/* LO SUGERIDO SE VE (propuesta E): la línea punteada se vuelve firme con la primera serie. La
            etiqueta y la nota se fueron; VoiceOver las sigue diciendo. */}
        <Tocable
          style={[estilos.ejercicio, esFantasma && estilos.ejercicioSugerido]}
          onPress={() => setEligiendo(true)}
          accessibilityRole="button"
          accessibilityHint={esFantasma ? `${T.sesion.sugerido}. ${T.sesion.sugeridoNota}` : undefined}
          testID={esFantasma ? 'ejercicio-sugerido' : 'ejercicio-elegido'}
        >
          <Text
            style={[estilos.ejercicioTexto, !estado.ejercicio && estilos.apagadoTexto, esFantasma && estilos.fantasmaTexto]}
            numberOfLines={1}
          >
            {actual
              ? <>{actual.nombre}<Text style={estilos.ejercicioGrupo}> · {nombreDeGrupo(actual.grupo).toLowerCase()}</Text></>
              : estado.ejercicio && esPropio(estado.ejercicio)
                ? T.ejercicios.propioAjeno
                : T.sesion.sinEjercicio}
          </Text>
          {esFantasma && (
            <Svg width="100%" height={2} style={estilos.rayas} pointerEvents="none" testID="linea-punteada">
              <Line x1={0} y1={1} x2="100%" y2={1} stroke={C.lineaFuerte} strokeWidth={1} strokeDasharray="4 5" />
            </Svg>
          )}
        </Tocable>
        {/* LA ÚLTIMA VEZ (12/11, galería 21): un botón con la fecha; lo de antes se ve solo al tocarlo.
            Solo con «Mostrar la última vez» prendido en Ajustes. VoiceOver dice el renglón entero. */}
        {verUltimaVez && !!estado.ejercicio && !!ultimaVez && ultimaVez.series > 0 && (
          <Surgir style={estilos.alMedio}>
          <Tocable
            testID="ultima-vez"
            style={estilos.chip}
            onPress={() => setUltimaAbierta((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={T.sesion.ultimaVez(fechaLinda(ultimaVez.fecha), detalleDeLaUltimaVez(ultimaVez, unidad, repsUltimaVez))}
            accessibilityState={{ expanded: ultimaAbierta }}
          >
            <Text style={estilos.chipTexto}>↺ {fechaCorta(ultimaVez.fecha)}</Text>
          </Tocable>
          </Surgir>
        )}
      </View>
      {/* Flota: no empuja nada de lo que hay abajo. */}
      <View style={estilos.ancla}>
        {/* LOS GLOBOS BAJAN DESDE LO QUE LOS ABRIÓ (11/12, «microanimaciones»), como los de la primera vez. */}
        {ultimaAbierta && verUltimaVez && !!ultimaVez && (
          <Surgir desde={-DESPLAZA} style={StyleSheet.absoluteFill}>
          <Tocable testID="ultima-vez-abierta" style={[estilos.globo, estilos.globoUltima]} onPress={() => setUltimaAbierta(false)}>
            <Text style={estilos.globoTitulo}>{fechaLinda(ultimaVez.fecha)}</Text>
            {seriesDeLaUltimaVez(ultimaVez, unidad).map((l, i) => (
              <Text key={i} style={estilos.globoSerie}>{l}</Text>
            ))}
          </Tocable>
          </Surgir>
        )}
      </View>


      {corriendoCardio && (
        <Surgir>
        <View testID="cronometro-cardio" style={estilos.cardio}>
          <Text style={estilos.cardioReloj}>{cronoLindo(segundosDeCardio)}</Text>
          <Text style={estilos.cardioNota}>{T.sesion.cardioCorriendo}</Text>
        </View>
        </Surgir>
      )}

      {/* UN CRONÓMETRO, NO UN TIMER (21/10, a pedido): antes de arrancar se veía «20 min» con
          − y +, que se leía como una cuenta para atrás. Ahora el reloj está en 0:00 y los minutos
          de la rutina, si los hay, son la meta. Se corrigen recién después de la vuelta. */}
      {esTiempo && !corriendoCardio && estado.hechas === 0 && (
        <Surgir>
        <View testID="cronometro-cardio-quieto" style={estilos.cardio}>
          <Text style={[estilos.cardioReloj, estilos.cardioQuieto]}>{cronoLindo(0)}</Text>
          <Text style={estilos.cardioNota}>{estado.minutos ? T.sesion.cardioMeta(estado.minutos) : T.sesion.cardioCuentaArriba}</Text>
        </View>
        </Surgir>
      )}

      {esTiempo && !corriendoCardio && estado.hechas > 0 && (
        <Surgir>
        <View testID="minutos-de-cardio" style={estilos.minutos} accessibilityLabel={T.sesion.minutosDeCardio}>
          <Tocable hitSlop={10} style={estilos.minutosPaso} onPress={() => alElegirMinutos?.(Math.max(1, Math.ceil(minutos / 5) * 5 - 5))} accessibilityLabel="−5">
            <Text style={estilos.minutosPasoTexto}>−</Text>
          </Tocable>
          <Text style={estilos.minutosTexto}>{T.rutina.minutos(minutos)}</Text>
          <Tocable hitSlop={10} style={estilos.minutosPaso} onPress={() => alElegirMinutos?.(Math.floor(minutos / 5) * 5 + 5)} accessibilityLabel="+5">
            <Text style={estilos.minutosPasoTexto}>+</Text>
          </Tocable>
        </View>
        </Surgir>
      )}
      {/* LA DISTANCIA DE LA VUELTA (21/10), con la migración 95. */}
      {esTiempo && !corriendoCardio && estado.hechas > 0 && conDistancia && alElegirDistancia && (
        <Aparece>
          <View style={estilos.distancia}>
            <Text style={estilos.distanciaEtiqueta}>{T.sesion.distancia}</Text>
            <CampoDistancia km={estado.distancia} unidad={unidadDeDistancia(unidad)} alCambiar={alElegirDistancia} />
          </View>
        </Aparece>
      )}

      {/* UNA SOLA CUENTA DEL BLOQUE (19/9): los puntitos, y el total chico al lado. Del 2/11 al 5/11 fue un
          número enorme («Cifras»); pidió volver a esto: el número sobresalía demasiado. Una sola lectura, que
          dos de lo mismo hicieron creer que se perdían series. El "1 de 3" queda para el lector de pantalla. */}
      {!esTiempo && (
        <View style={estilos.cuenta} accessibilityLiveRegion="polite">
          <View style={estilos.puntos} testID="cuenta-de-series" accessible accessibilityRole="image" accessibilityLabel={T.sesion.deMeta(estado.hechas, estado.meta)}>
            {Array.from({ length: Math.max(estado.meta, estado.hechas) }).map((_, i) => (
              <PuntoDeSerie key={i} lleno={i < estado.hechas} extra={i >= estado.meta} />
            ))}
          </View>
          <Tic valor={total}>
            <Text style={estilos.cuentaTotal}>{T.sesion.totalHoy(total)}</Text>
          </Tic>
        </View>
      )}

      {!esTiempo && (
      <View style={estilos.metas} accessibilityLabel={T.sesion.cuantasVasAHacer}>
        {pildorasDeMeta(estado.meta).map((m) => (
          <Tocable
            key={m}
            style={[estilos.meta, estado.meta === m && estilos.metaPrendida]}
            onPress={() => alElegirMeta(m)}
            // Como en Interruptor: la vista web solo lee `aria-selected`.
            aria-selected={estado.meta === m}
          >
            <Text style={[estilos.metaTexto, estado.meta === m && estilos.metaTextoPrendido]}>×{m}</Text>
          </Tocable>
        ))}
        <Tocable
          testID="meta-a-mano"
          style={[estilos.meta, metaEscrita !== null && estilos.metaPrendida]}
          onPress={() => setMetaEscrita(metaEscrita === null ? '' : null)}
          accessibilityLabel={T.sesion.seriesAMano}
          accessibilityRole="button"
        >
          <Text style={[estilos.metaTexto, metaEscrita !== null && estilos.metaTextoPrendido]}>+</Text>
        </Tocable>
        {conRir && (
          <Tocable
            testID="boton-rir"
            style={[estilos.chip, estilos.chipRir, estado.rirAhora !== undefined && estilos.chipPrendido]}
            onPress={() => setRirAbierto((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={T.sesion.rirTitulo}
            accessibilityState={{ expanded: rirAbierto }}
          >
            <Text style={[estilos.chipTexto, estado.rirAhora !== undefined && estilos.chipTextoPrendido]}>
              {estado.rirAhora !== undefined ? T.sesion.rirElegido(etiquetaRir(estado.rirAhora)) : T.sesion.rirBoton}
            </Text>
          </Tocable>
        )}
      </View>
      )}
      {/* «Rep. en Reserva»: flota debajo de las metas y no empuja nada. */}
      <View style={estilos.ancla}>
        {rirAbierto && conRir && alElegirRir && (
          <Surgir desde={-DESPLAZA} style={StyleSheet.absoluteFill}>
          <View testID="rir-abierto" style={[estilos.globo, estilos.globoRir]}>
            <Text style={estilos.globoTitulo}>{T.sesion.rirTitulo}</Text>
            <View style={estilos.rirFila}>
              {Array.from({ length: RIR_MAXIMO + 1 }, (_, n) => (
                <Tocable
                  key={n}
                  testID={`rir-${n}`}
                  style={[estilos.rirOpcion, estado.rirAhora === n && estilos.rirOpcionPrendida]}
                  onPress={() => {
                    alElegirRir(n);
                    setRirAbierto(false);
                  }}
                  accessibilityState={{ selected: estado.rirAhora === n }}
                >
                  <Text style={[estilos.rirOpcionTexto, estado.rirAhora === n && estilos.rirOpcionTextoPrendido]}>{etiquetaRir(n)}</Text>
                </Tocable>
              ))}
            </View>
          </View>
          </Surgir>
        )}
      </View>
      {!esTiempo && metaEscrita !== null && (
        <Aparece testID="meta-a-mano-fila">
        <View style={estilos.metaAMano}>
          <TextInput
            testID="meta-a-mano-campo"
            style={estilos.metaAManoCampo}
            value={metaEscrita}
            onChangeText={setMetaEscrita}
            placeholder={T.sesion.seriesAManoEjemplo}
            placeholderTextColor={C.apagado}
            keyboardType="number-pad"
            autoFocus
            maxLength={2}
            onSubmitEditing={usarMetaEscrita}
          />
          <Tocable
            testID="meta-a-mano-usar"
            style={[estilos.metaUsar, metaAMano(metaEscrita) !== null && estilos.metaUsarLista]}
            disabled={metaAMano(metaEscrita) === null}
            onPress={usarMetaEscrita}
          >
            <Text style={[estilos.metaTexto, metaAMano(metaEscrita) !== null && estilos.metaTextoPrendido]}>{T.descanso.aManoUsar}</Text>
          </Tocable>
        </View>
        </Aparece>
      )}

      {(anotarPeso || conReps) && admitePeso && (
        <View style={[estilos.peso, esFantasma && estilos.fantasmaPeso]}>
          {/* PESO CORPORAL (6.2): el peso es tu cuerpo, no hay número que anotar.
              Se esconde el campo pero se DEJA la etiqueta, para poder volver a un
              peso si algún día lo hacés con lastre. */}
          {anotarPeso && !esCorporal && <CampoPeso kg={estado.peso} unidad={unidad} alCambiar={alElegirPeso} parpadea={parpadea} alTeclear={(c) => (pesoSinConfirmar.current = c)} />}
          {conReps && alElegirReps && <CampoReps reps={estado.repsAhora} pista={pistaDeReps} alCambiar={alElegirReps} />}
          {conCarga && !preguntar && (
            <EtiquetaDeCarga carga={cargaVista} ejercicio={estado.ejercicio} alElegir={alElegirCarga} />
          )}
          {conCarga && !preguntar && !esCorporal && !!estado.peso && muestraTotal(cargaVista) && (
            <Text style={estilos.total}>
              {T.sesion.enTotal(pesoCorto(kilosMovidos(estado.peso, cargaVista), unidad), unidad)}
            </Text>
          )}
        </View>
      )}

      {/* PUEDES SUBIR (galería 21): un globo liviano DEBAJO del peso, en el hueco antes del +, que no mueve nada; tocarlo
          pone el peso. Arriba tapaba las series (×2 ×3 ×4) ahora que se queda hasta la primera serie. */}
      <View style={estilos.ancla}>
        {/* Con el RIR abierto se corre: su globo cae en el mismo lugar. */}
        {parpadea && subirPeso && !rirAbierto && (
          <Surgir desde={-DESPLAZA} style={StyleSheet.absoluteFill}>
          <Tocable testID="globito-subir" style={[estilos.globo, estilos.globoSubir]} onPress={() => alElegirPeso(subirPeso.siguiente)} accessibilityRole="button">
            <Text style={estilos.globoSubirTexto}>↑ {T.sesion.puedesSubirA(pesoCorto(subirPeso.siguiente, unidad), unidad)}</Text>
          </Tocable>
          </Surgir>
        )}
      </View>
      {/* La primera vez que parpadea, qué quiere decir: debajo del globito, sin correr nada. */}
      {parpadea && (
        <GloboPrimeraVez cual="subir" colaX={80} subir={-30} cerrarCuando={estado.hechas > 0}>
          {T.globos.subir}
        </GloboPrimeraVez>
      )}

      {deUnaMarca && subida && (
        <Aparece>
          <Text testID="subida-nota" style={estilos.subidaNota}>
            {T.sesion.subidaNota(subida.series, enUnidad(subida.antes), enUnidad(subida.ahora))}
          </Text>
        </Aparece>
      )}

      {/* CON QUÉ LO HACÉS, la primera vez. No bloquea: el + anda igual. */}
      {preguntar && actual && (
        <Aparece>
        <View style={estilos.pregunta}>
          <Text style={estilos.preguntaTexto}>{T.sesion.conQueLoHaces(actual.nombre)}</Text>
          <View style={estilos.opciones}>
            {OPCIONES_DE_LA_PREGUNTA.map((c) => (
              <Tocable key={c} style={estilos.opcion} onPress={() => alElegirCarga(c)}>
                <Text style={estilos.opcionTexto}>{T.sesion.respuestaCarga[c as 'par' | 'total' | 'una']}</Text>
              </Tocable>
            ))}
          </View>
          <Text style={estilos.nota}>{T.sesion.conQueNota}</Text>
        </View>
        </Aparece>
      )}

      {/* ¿DE CUÁL ERAN? Se cambió de ejercicio con series sin cerrar. */}
      {aDonde !== undefined && (
        <Aparece>
        <View style={estilos.pregunta}>
          <Text style={estilos.preguntaTexto}>{T.sesion.deCual(estado.hechas)}</Text>
          <View style={estilos.opciones}>
            <Tocable
              style={estilos.opcion}
              onPress={() => {
                elegir(aDonde);
                setADonde(undefined);
              }}
            >
              <Text style={estilos.opcionTexto} numberOfLines={1}>{T.sesion.eranDe(nombreDe(estado.ejercicio))}</Text>
            </Tocable>
            <Tocable
              style={estilos.opcion}
              onPress={() => {
                alMudarSeries(aDonde, conCarga ? cargaVista : undefined);
                // Las series eran del nuevo: el de la lista no se hizo, se cambió.
                reemplazarEnLaLista(estado.ejercicio, aDonde);
                setADonde(undefined);
              }}
            >
              <Text style={estilos.opcionTexto} numberOfLines={1}>{T.sesion.eranDe(nombreDe(aDonde))}</Text>
            </Tocable>
          </View>
        </View>
        </Aparece>
      )}

      {/* El cardio no tiene meta de series: solo el total. */}
      {esTiempo && (
        <View style={estilos.cuentaDeCardio} accessibilityLiveRegion="polite">
          <Tic valor={total}>
            <Text style={estilos.cuentaTotal}>{T.sesion.totalHoy(total)}</Text>
          </Tic>
        </View>
      )}

      {/* EL − AL LADO DEL +, DEL MISMO ALTO (25/9).
          *"En vez de un + grande, un + y un −. Bajar series hoy es muy
          tosco."* Y lo era: sacar una serie estaba en un renglón de texto de
          catorce puntos, abajo de todo, mientras sumarla era un botón de media
          pantalla. Contar mal para abajo pasa igual de seguido que contar mal
          para arriba —tocaste dos veces, sumaste la del calentamiento— y la
          app lo trataba como un caso raro.

          EL + SIGUE MANDANDO: se lleva lo que sobra, y va sólido (2/11). Son dos gestos
          muy distintos en frecuencia —doce sumas contra una resta— y hacerlos
          del mismo tamaño sería pedirle a la mano que apunte doce veces.

          Y EL − SE APAGA EN CERO en vez de desaparecer: un botón que aparece y
          se va mueve el + de lugar justo cuando se está tocando. */}
      {/* El cardio no tiene meta: su botón es el del cronómetro (Arrancar, Listo, Otra vuelta). */}
      {/* LO ÚLTIMO DE LA LISTA, CON SU META (5/12): el grande es el de mantener, en Inicio; cerrar el bloque va de enlace, abajo. */}
      {cumplida && !esTiempo && deHoy.completa ? null : cumplida && !esTiempo ? (
        <View ref={filaDelMas} style={estilos.filaBotones}>
          <Tocable
            style={[estilos.mas, estilos.menos, menosApagado && estilos.menosApagado]}
            onPress={alRestar}
            disabled={menosApagado}
            accessibilityLabel={T.inicio.sacarSerie}
            accessibilityRole="button"
          >
            <FondoOctogonal relleno={FONDO_BOTON} superficie borde={C.bordeOcto} corte={CORTE} />
            <Text style={[estilos.masTexto, menosApagado && estilos.apagadoTexto]}>−</Text>
          </Tocable>
          <Tocable style={[estilos.mas, estilos.masCerrar]} onPress={cerrarBloque}>
            <FondoOctogonal relleno={C.claro} luz={C.claro} corte={CORTE} />
            {/* El + se vuelve «Terminar serie»: el botón queda y la palabra entra. */}
            <Surgir>
              <Text style={estilos.cerrarTexto}>{T.sesion.terminarSerie}</Text>
            </Surgir>
          </Tocable>
        </View>
      ) : (
        <View ref={filaDelMas} style={estilos.filaBotones} onLayout={(e) => setAnchoBotones(e.nativeEvent.layout.width)}>
          <Tocable
            style={[estilos.mas, estilos.menos, menosApagado && estilos.menosApagado]}
            onPress={alRestar}
            disabled={menosApagado}
            accessibilityLabel={T.inicio.sacarSerie}
            accessibilityRole="button"
          >
            <FondoOctogonal relleno={FONDO_BOTON} superficie borde={C.bordeOcto} corte={CORTE} />
            <Text style={[estilos.masTexto, menosApagado && estilos.apagadoTexto]}>−</Text>
          </Tocable>
          <MasQuePulsa
            testID={esTiempo ? 'cardio-principal' : undefined}
            style={[estilos.mas, estilos.masAncho, esTiempo && estilos.masCerrar, pausa && estilos.masEnPausa]}
            pulsa={!esTiempo}
            onPress={esTiempo ? principalDeCardio.accion : sumar}
            accessibilityLabel={esTiempo ? principalDeCardio.texto : T.inicio.sumarSerie}
          >
            <FondoOctogonal relleno={C.claro} luz={C.claro} corte={CORTE} />
            <Text style={esTiempo ? estilos.cerrarTexto : estilos.masSolidoTexto}>{esTiempo ? principalDeCardio.texto : '+'}</Text>
          </MasQuePulsa>
        </View>
      )}

      {/* El − tiene su ancho y el + lo que sobra, con 8 de hueco: el centro del + sale de ahí. */}
      {!cumplida && !esTiempo && globoDelMas && anchoBotones > 0 && globoDelMas(ANCHO_MENOS + 8 + (anchoBotones - ANCHO_MENOS - 8) / 2)}

      {debajoDelMas}

      {oferta && (
        <Aparece>
        <Tocable
          testID="la-proxima-mas"
          style={[estilos.subir, marcada && estilos.subirPrendido]}
          onPress={() =>
            ponerMarca(marcada ? null : { carga: cargaVista, peso: oferta.peso, series: oferta.series, dia })
          }
          accessibilityRole="button"
          accessibilityState={{ selected: marcada }}
        >
          <Text style={[estilos.subirTexto, marcada && estilos.subirTextoPrendido]}>
            {marcada ? T.sesion.proximaMasMarcada(enUnidad(pasoDelCampo(oferta.peso, unidad, 1) ?? oferta.peso)) : T.sesion.proximaMas}
          </Text>
        </Tocable>
        </Aparece>
      )}

      {esTiempo && !corriendoCardio && estado.hechas > 0 && (
        <Surgir>
        <Fantasma
          testID="cardio-terminar"
          texto={T.sesion.cardioTerminar}
          alTocar={() => {
            alSiguiente();
            setLista(true);
          }}
        />
        </Surgir>
      )}
      {/* Quien se olvidó del cronómetro anota los minutos a mano. */}
      {esTiempo && !corriendoCardio && estado.hechas === 0 && (
        <Surgir><Fantasma testID="cardio-sin-cronometro" texto={T.sesion.cardioSinCronometro} alTocar={sumar} /></Surgir>
      )}
      {/* Una segunda vuelta de cardio en el mismo bloque no suma minutos: se corrigen arriba. */}
      {cumplida && !esTiempo && deHoy.completa && <Aparece><Fantasma texto={T.sesion.terminarSerie} alTocar={cerrarBloque} /></Aparece>}
      {cumplida && !esTiempo && (
        <Aparece><Fantasma texto={T.sesion.sumarOtra} alTocar={sumar} /></Aparece>
      )}
      {/* LA LISTA DE HOY (22/11, a pedido): siempre a mano, también antes de la primera serie; adentro está lo hecho, lo
          que sigue y «Editar este día». */}
      <Fantasma testID="lista-de-hoy" texto={T.sesion.verLista} dato={deHoy.total > 0 ? T.sesion.listaAvance(deHoy.total - deHoy.pendientes.length, deHoy.total) : undefined} alTocar={() => setLista(true)} estilo={globoDelMasVisible ? estilos.bajoElGlobo : undefined} />

      <SelectorEjercicio
        visible={eligiendo}
        ejercicios={ejercicios}
        valor={estado.ejercicio}
        alElegir={(id, mide) => {
          // Entre un cardio y uno de fuerza no se pregunta "¿de cuál eran?": la cinta no
          // son series de press (cacería del 15/10). Se cierra el bloque y se sigue.
          const esCardio = (x: string | null) => ejercicios.find((e) => e.id === x)?.mide === 'tiempo';
          if (estado.hechas > 0 && id !== estado.ejercicio && (esCardio(id) || mide === 'tiempo') === esCardio(estado.ejercicio)) setADonde(id);
          else {
            void elegir(id, mide);
            if (estado.hechas === 0) reemplazarEnLaLista(estado.ejercicio, id, mide);
          }
        }}
        alCerrar={() => setEligiendo(false)}
      />
      <ListaDeBloques
        visible={lista}
        estado={estado}
        ejercicios={ejercicios}
        unidad={unidad}
        anotarPeso={anotarPeso}
        conCarga={conCarga}
        alCorregirPeso={alCorregirPeso}
        alCorregirCarga={alCorregirCarga}
        alCorregirEjercicio={alCorregirEjercicio}
        alTocar={alTocarBloque}
        alHacerAhora={hacerAhora}
        alArmarRutina={() => {
          setLista(false);
          irAPestana('stats');
          pedirEntrenamiento();
        }}
        alCerrar={() => setLista(false)}
      />
    </View>
  );
}

const CURVA_SALE = LLEGA;
const ANCHO_MENOS = 66;

/**
 * EL PUNTO DE UNA SERIE (15/10, aprobada en la galería): el que se acaba de llenar
 * se llena desde el centro en 0,26 s. Los que ya estaban llenos al montar, no: es
 * la serie que se suma, no la pantalla que aparece.
 */
function PuntoDeSerie({ lleno, extra }: { lleno: boolean; extra: boolean }) {
  useTema();
  const relleno = useRef(new Animated.Value(lleno ? 1 : 0)).current;
  const antes = useRef(lleno);
  useEffect(() => {
    if (lleno === antes.current) return;
    antes.current = lleno;
    if (!lleno) return relleno.setValue(0);
    Animated.timing(relleno, { toValue: 1, duration: 260, easing: CURVA_SALE, useNativeDriver: true }).start();
  }, [lleno, relleno]);
  return (
    <View testID={lleno ? 'punto-lleno' : 'punto-vacio'} style={[estilos.punto, lleno && estilos.puntoBorde, extra && estilos.puntoExtra]}>
      <Animated.View style={[estilos.puntoRelleno, { transform: [{ scale: relleno }] }]} />
    </View>
  );
}

const PressableAnimado = Animated.createAnimatedComponent(Pressable);

/** EL + QUE SE HUNDE Y SE ILUMINA al tocarlo (15/10): 0,3 s, nada más. */
function MasQuePulsa({
  pulsa,
  onPress,
  style,
  children,
  testID,
  accessibilityLabel,
}: {
  pulsa: boolean;
  onPress: (e: GestureResponderEvent) => void;
  style: React.ComponentProps<typeof Pressable>['style'];
  children: ReactNode;
  testID?: string;
  accessibilityLabel: string;
}) {
  useTema();
  const pulso = useRef(new Animated.Value(0)).current;
  const escala = pulso.interpolate({ inputRange: [0, 1], outputRange: [1, 0.965] });
  return (
    <PressableAnimado
      testID={testID}
      style={[style as object, { transform: [{ scale: escala }] }]}
      onPress={(e) => {
        if (pulsa) {
          pulso.setValue(0);
          Animated.sequence([
            Animated.timing(pulso, { toValue: 1, duration: 100, easing: LLEGA, useNativeDriver: true }),
            Animated.timing(pulso, { toValue: 0, duration: 220, easing: CURVA_SALE, useNativeDriver: true }),
          ]).start();
        }
        onPress(e);
      }}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
    >
      {pulsa && <Animated.View pointerEvents="none" style={[estilos.luzDelMas, { opacity: pulso }]} />}
      {children}
    </PressableAnimado>
  );
}

const estilos = conTema(() => StyleSheet.create({
  // Una capa más arriba que lo que viene después ("Terminar"): el globito del + flota
  // debajo del + y tiene que quedar encima, no tapado.
  bloque: { marginTop: 22, zIndex: 2, elevation: 2 },
  fila: { flexDirection: 'row', alignItems: 'center' },
  ejercicio: { flex: 1, borderBottomWidth: 1, borderBottomColor: C.lineaFuerte, paddingVertical: 10 },
  ejercicioTexto: { color: C.tinta, fontSize: 17, fontWeight: '500', letterSpacing: -0.15 },
  ejercicioGrupo: { color: C.sub, fontWeight: '400' },
  apagadoTexto: { color: C.apagado },
  // FANTASMA (sugerido sin confirmar): tenue y en cursiva, distinto del confirmado.
  fantasmaTexto: { color: C.sub, fontStyle: 'italic' },
  fantasmaPeso: { opacity: DESHABILITADO },
  // La línea de abajo se apaga y la dibujan las rayas: en iOS, un borde punteado de un solo lado no se dibuja.
  ejercicioSugerido: { borderBottomColor: 'transparent' },
  rayas: { position: 'absolute', left: 0, right: 0, bottom: -1 },
  sugeridoNota: { color: C.apagado, fontSize: 12, lineHeight: 16, marginTop: 6 },
  // LAS SERIES QUE SE VAN A HACER, SIN CAJA (2/11, «Cifras»): subrayada la elegida. Con 44 de alto para el dedo.
  metas: { flexDirection: 'row', gap: 14, marginTop: 8 },
  meta: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: 'transparent' },
  metaPrendida: { borderBottomColor: C.claro },
  metaTexto: { color: C.sub, fontSize: 14, fontFamily: L.dato },
  metaTextoPrendido: { color: C.tinta },
  metaAMano: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 10 },
  metaAManoCampo: { color: C.tinta, fontSize: 16, minWidth: 150, borderBottomWidth: 1, borderBottomColor: C.lineaFuerte, paddingVertical: 6, textAlign: 'center', fontFamily: L.dato },
  metaUsar: { minWidth: 76, paddingHorizontal: 18, paddingVertical: 9, alignItems: 'center', borderWidth: 1, borderColor: C.bordeMeta, borderRadius: 999 },
  metaUsarLista: { borderColor: C.claro, backgroundColor: C.fondoMeta },
  peso: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, marginTop: 12 },
  minutos: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 12 },
  cardio: { alignItems: 'center', marginTop: 14, gap: 4 },
  cardioReloj: { color: C.tinta, fontSize: 56, fontWeight: '200', fontFamily: L.dato },
  cardioNota: { color: C.sub, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', fontWeight: '500' },
  // Quieto en 0:00 hasta que se arranca: el mismo reloj, más tenue.
  cardioQuieto: { color: C.sub },
  distancia: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 10 },
  distanciaEtiqueta: { ...R.etiqueta },
  minutosPaso: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.lineaFuerte, alignItems: 'center', justifyContent: 'center' },
  minutosPasoTexto: { color: C.tinta, fontSize: 22, fontWeight: '300' },
  minutosTexto: { color: C.tinta, fontSize: 22, fontFamily: L.dato, minWidth: 90, textAlign: 'center' },
  total: { width: '100%', color: C.sub, fontSize: 11.5, marginTop: -2, paddingLeft: 44, fontFamily: L.dato },
  pregunta: { borderWidth: 1, borderColor: C.lineaFuerte, borderRadius: 2, padding: 12, marginTop: 12 },
  preguntaTexto: { color: C.sub, fontSize: 13, marginBottom: 10 },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcion: {
    flexGrow: 1,
    borderWidth: 1,
    borderColor: C.linea,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  opcionTexto: { color: C.claro, fontSize: 13 },
  nota: { color: C.apagado, fontSize: 12, marginTop: 8 },
  luzDelMas: { ...StyleSheet.absoluteFillObject, backgroundColor: conAlfa(C.negro, 0.14) },
  cuenta: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16, marginTop: 18 },
  puntos: { flexDirection: 'row', justifyContent: 'center', gap: 10, flexWrap: 'wrap', flexShrink: 1 },
  punto: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: C.bordeSerie },
  puntoBorde: { borderColor: C.claro },
  puntoRelleno: { ...StyleSheet.absoluteFillObject, borderRadius: 8, backgroundColor: C.claro, ...luz(C.claro, 0.42, 4) },
  // Las que pasan la meta: más chicas, para que la meta se siga leyendo.
  puntoExtra: { width: 11, height: 11, borderRadius: 6, marginTop: 2.5 },
  cuentaDeCardio: { flexDirection: 'row', justifyContent: 'center', marginTop: 22 },
  cuentaTotal: { color: C.sub, fontSize: 11.5, fontFamily: L.dato },
  // La fila de los dos botones: el − angosto y el + con todo lo que sobra.
  filaBotones: { flexDirection: 'row', gap: 8, marginTop: 18 },
  // A LA MITAD (26/9), de 150 a 75 y el signo de 56 a 28.
  //
  // La regla original era "el + ocupa media pantalla: se toca con una mano,
  // transpirado, sin apuntar", y para UN botón solo estaba bien. Dejó de
  // estarlo cuando entró el − al lado: ahora son dos bloques de 150 que entre
  // los dos se comían la pantalla del ejercicio, y el resto —el peso, las
  // series hechas, la lista— quedaba arriba de todo peleando por lugar.
  //
  // 75 NO ES CHICO: el mínimo que pide Apple para un blanco de toque son 44
  // puntos, así que sigue siendo casi el doble. Lo que se pierde es el "sin
  // apuntar", y eso lo compensa el ancho: el + se lleva tres cuartos de la
  // fila, o sea que el blanco real sigue teniendo el tamaño de una mano.
  // El fondo y el borde los dibuja `FondoOctogonal`: esquinas cortadas en diagonal (21/10).
  mas: {
    marginTop: 18,
    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  masTexto: { color: C.claro, fontSize: 28, fontWeight: '200' },
  masSolidoTexto: { color: C.fondo, fontSize: 30, fontWeight: '300' },
  masCerrar: { flex: 1, marginTop: 0 },
  masEnPausa: { opacity: DESHABILITADO },
  // Angosto contra todo lo que sobra: doce sumas contra una resta.
  menos: { width: ANCHO_MENOS, marginTop: 0 },
  menosApagado: { opacity: 0.35 },
  masAncho: { flex: 1, marginTop: 0 },
  cerrarTexto: { color: C.fondo, fontSize: 18, fontWeight: '600' },
  // "La próxima, más": un contorno, no un sólido. No compite con el `+`, que
  // es lo que se toca doce veces; este se toca una.
  subir: {
    alignSelf: 'center',
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.lineaFuerte,
  },
  subirPrendido: { borderColor: C.sub },
  subirTexto: { color: C.sub, fontSize: 14 },
  subirTextoPrendido: { color: C.tinta },
  subidaNota: { color: C.sub, fontSize: 13, marginTop: 8 },
  // EL RIR, LA ÚLTIMA VEZ Y LA SUGERENCIA (12/11): píldoras y globos que flotan sin empujar nada.
  chip: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.linea, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginLeft: 8 },
  chipRir: { marginLeft: 'auto' },
  chipPrendido: { borderColor: C.claro },
  chipTexto: { color: C.sub, fontSize: 12, fontFamily: L.dato },
  chipTextoPrendido: { color: C.tinta },
  ancla: { height: 0, zIndex: 20, elevation: 20 },
  alMedio: { alignSelf: 'center' },
  globo: { position: 'absolute', backgroundColor: C.globo, borderWidth: 1, borderColor: C.bordeGlobo, borderRadius: 2, padding: 12 },
  globoUltima: { top: 6, right: 0, minWidth: 180, gap: 4 },
  globoRir: { top: 6, left: 0, right: 0, gap: 8 },
  globoSubir: { top: 0, left: 0, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 12 },
  globoTitulo: { color: C.sub, fontSize: 12, textAlign: 'center' },
  globoSerie: { color: C.tinta, fontSize: 14, fontFamily: L.dato },
  globoSubirTexto: { color: C.tinta, fontSize: 13 },
  bajoElGlobo: { marginTop: 40 },
  rirFila: { flexDirection: 'row', gap: 6 },
  rirOpcion: { flex: 1, borderWidth: 1, borderColor: C.linea, borderRadius: 999, paddingVertical: 8, alignItems: 'center' },
  rirOpcionPrendida: { backgroundColor: C.claro, borderColor: C.claro },
  rirOpcionTexto: { color: C.tinta, fontSize: 15, fontFamily: L.dato },
  rirOpcionTextoPrendido: { color: C.negro },
}));
