import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { supabase } from './supabase';
import { quienSoy } from '@compartido/quienSoy';
import { DIAS_SEMANA, deISO, hoyISO, restarDias } from '@nucleo/fechas';
import { esDiaDeDescanso, type ConfigDescanso } from '@nucleo/descansos';
import { estaBloqueado, textoDeBloqueo } from '@nucleo/pendiente';
import { numeroDeRango, perdidaSinVer, planetaDeDia, rangoDeRacha, subidaDeRango, subidaSinVer } from '@nucleo/rangos';
import { guardarRangoFestejado, leerRangoFestejado } from '@compartido/rangoFestejado';
import { hayPresagio } from '@nucleo/atmosfera';
import { laCuentaYaNoExiste, mensajeDeAuth } from '@nucleo/errores';
import { pedirInicio } from '@compartido/inicio';
import { pasosPrecargados, pedirSesionesDeHoy, precargaLista, tomarPrecarga } from '@compartido/inicioAlArrancar';
import type { Log, Perfil, ResultadoRegistro } from '@nucleo/tipos';
import { T } from '@nucleo/textos';
import { cierreVigente, cronoLindo, duracionLinda, transcurrido } from '@nucleo/sesiones';
import { useSesion, type CierreDeSesion } from '@compartido/useSesion';
import { eventos } from '@compartido/eventos';
import { DIA_CAMBIO, SUBIO_RANGO } from '@compartido/gimnasio';
import { guardarPerfilCache } from '@compartido/cache';
import LogrosAlLado from './logros/LogrosAlLado';
import { LOGROS_PUESTOS, puestasDe } from './logros/usoDeLogros';
import { useRecargarAlVolver } from './irAPestana';
import { useMisMedallas } from '@compartido/misMedallas';
import { CERRO_SOLA } from './VigilanteDeGimnasio';
import Bloque from './Bloque';
import Descanso from './Descanso';
import RachaSalvada from './RachaSalvada';
import SubidaRango from './SubidaRango';
import RegistrarDia from './RegistrarDia';
import { plataforma } from '@plataforma';
import { CLAVE_VIDA_HELADA, CLAVE_VIDA_VISTA, diasDeLaTira, frioDelDia, hastaDondeVisto, modosDeLasVidas, vidasParaAvisar, type VidaHelada } from '@nucleo/impulsos';
import { CLAVE_META_PASOS, META_PASOS_POR_OMISION, leerMeta } from '@nucleo/pasos';
import SugerenciasDeMarca from './SugerenciasDeMarca';
import MarcaEnElMomento from './MarcaEnElMomento';
import CajonDeMarca from './CajonDeMarca';
import { useMarcaEnElMomento } from '@compartido/marcaSugerida';
import { cuentaAtras, restante } from '@compartido/descanso';
import FondoEspacial from './FondoEspacial';
import { mostrando } from './loVisible';
import Avatar from './Avatar';
import DiaListo from './DiaListo';
import InsistirGimnasio, { useInsistirGimnasio } from './InsistirGimnasio';
import { pedirResaltarGimnasio } from './ajustes/Gimnasio';
import GloboPrimeraVez from './GloboPrimeraVez';
import RachaConRotulo from './RachaConRotulo';
import PasosInicio from './PasosInicio';
import Entra from './Entra';
import EnVivoDeInicio from './EnVivoDeInicio';
import { diaDeLaSesion } from '@nucleo/subir';
import { dejarDeEntrenar, invitarAlGrupo } from '@compartido/enVivo';
import { irAPestana } from './irAPestana';
import MantenerParaTerminar from './MantenerParaTerminar';
import { useListaDeHoy } from './useListaDeHoy';
import PesoHoja from './PesoHoja';
import TimbreDePildora from './TimbreDePildora';
import { pasadoDe, queMuestraLaPildora } from '@nucleo/avisoDescanso';
import FilaRutina from './FilaRutina';
import DiaDeLaTira from './DiaDeLaTira';
import EstrellaQueTitila from './EstrellaQueTitila';
import Aparece from './Aparece';
import BurbujasDelGrupo from './BurbujasDelGrupo';
import Tocable from './Tocable';
import FondoOctogonal from './FondoOctogonal';
import PuntoDelDia, { type EstadoDelDia } from './PuntoDelDia';
import { corregirDia } from '@compartido/dia';
import { rutinaParaPreguntar, type PreguntaDeRutina } from './preguntarPorLaRutina';
import VentanaRutina from './VentanaRutina';
import CadaSegundo from './CadaSegundo';
import { useArriba } from './zonaSegura';
import { C, DESHABILITADO, HALO, conAlfa, conTema, luz } from './colores';
import { useTema } from './useTema';
import { Text } from './Texto';
import { L } from './fuentes';
import { Fantasma, R } from './roles';
import Cruce from './Cruce';
import { MS } from './movimiento';
import Surgir from './Surgir';
import GimnasioExplicado from './GimnasioExplicado';
import { fijarExtras } from '@compartido/tarjeta';
import { unidadDeDistancia } from '@nucleo/distancia';

/**
 * INICIO — TANDA 2. La racha, la semana y el botón que registra el día.
 *
 * ES EL BUCLE ENTERO DE LA APP: abrir, ver el número, tocar una vez. Todo lo
 * demás —el motor visual, el cronómetro, las marcas— vive alrededor de esto.
 *
 * DE NUEVO, LO QUE NO HAY ACÁ ES LO QUE IMPORTA: ni una regla de racha, ni un
 * cálculo de qué día es descanso, ni un texto, ni el mensaje del bloqueo de
 * las 20 horas. Todo sale de `nucleo/`, los mismos archivos que usa la web. Lo
 * único propio es cómo se dibuja.
 *
 * EL OBJETO DE RANGO (tanda 4) es el MISMO motor que la web, desde
 * `compartido/motor/`, montado en `FondoEspacial` sobre `expo-gl`. Con él se
 * fue el andamio que nombraba el rango en texto: en web el rango no se nombra
 * nunca (§7), lo dice el objeto, y ahora acá también.
 *
 * LA FOTO Y EL PESO ya están (22/9): la hoja de registrar con cámara y galería
 * (`RegistrarDia`) y la del peso, que es su propia puerta porque pesarse no es
 * haber ido al gimnasio (`PesoHoja`).
 *
 * LA SESIÓN (tanda 3, N1) NO ESTÁ ESCRITA ACÁ: es `useSesion`, el MISMO hook
 * que usa la web, desde `compartido/`. Iniciar, el cronómetro, terminar, el
 * cierre por inactividad y el aviso de "se cerró sola" son una sola lógica
 * para las dos apps. Esta pantalla solo la dibuja. El bloque —contar series,
 * el peso— es N2 y vive en `Bloque.tsx`; el descanso es N3 y vive en
 * `Descanso.tsx`, con el aviso del sistema programado en `compartido/descanso.ts`.
 */

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error'; que: string }
  | {
      tipo: 'listo';
      perfil: Perfil;
      logs: Log[];
      descansos: ConfigDescanso[];
      cubiertos: string[];
      impulsos: { quedan: number; total: number; tope: number } | null;
      /** Si hoy se perdió la racha: el fondo se apaga, igual que en la web. */
      perdida: boolean;
    };

/** El estado de Inicio con sus datos: lo arma `aplicar`, y también el primer dibujo al arrancar. */
function estadoListo(d: {
  perfil: Perfil;
  logs: Log[];
  descansos: ConfigDescanso[];
  impulsos: { vigentes?: string[]; quedan?: number; total?: number; tope?: number } | null;
  perdida: boolean;
}): Estado {
  return {
    tipo: 'listo',
    perfil: d.perfil,
    logs: d.logs,
    descansos: d.descansos,
    cubiertos: Array.isArray(d.impulsos?.vigentes) ? (d.impulsos!.vigentes as string[]) : [],
    impulsos:
      d.impulsos && d.impulsos.quedan !== undefined
        ? { quedan: Number(d.impulsos.quedan), total: Number(d.impulsos.total), tope: Number(d.impulsos.tope ?? d.impulsos.total) }
        : null,
    perdida: d.perdida,
  };
}

/**
 * AL ABRIR LA APP, YA CON LOS DATOS (21/10): la raíz los pidió mientras corría la entrada.
 * Si ya llegaron, Inicio se dibuja con ellos desde el primer cuadro, sin la ruedita.
 */
function estadoAlArrancar(): Estado {
  const p = precargaLista();
  if (p?.inicio.tipo !== 'listo' || !p.inicio.datos.perfil?.username) return { tipo: 'cargando' };
  const x = p.inicio.datos;
  return estadoListo({ perfil: x.perfil!, logs: x.logs, descansos: x.descansos, impulsos: x.impulsos, perdida: !!x.perdida?.perdida });
}

export default function Inicio({
  alSalir,
  alFaltarNombre,
}: {
  alSalir: () => void;
  /** Cuenta nueva sin nombre: la pantalla de elegirlo es de App. */
  alFaltarNombre: () => void;
}) {
  useTema();
  const router = useRouter();
  const arriba = useArriba(64);
  // Dónde está la píldora del descanso, para que su globito salga de ella.
  const [anchoCabecera, setAnchoCabecera] = useState(0);
  const [anchoPildora, setAnchoPildora] = useState(0);
  const [estado, setEstado] = useState<Estado>(estadoAlArrancar);
  // LA RACHA QUE SE ESTÁ VIENDO, para saber si un registro sube de rango: se
  // compara con la que devuelve la base (ver `subidaDeRango`). En una ref
  // porque la leen avisos que llegan de afuera, con la pantalla ya dibujada.
  const rachaVista = useRef<number | null>(null);
  // EL SCROLL, para traer a la vista la pregunta de marca de la serie recién
  // confirmada (ver `MarcaEnElMomento`). Se mide en coordenadas de PANTALLA y
  // no con `measureLayout`, que no se porta igual en la vista web de la nativa y
  // en el teléfono: así lo que se prueba en :8090 es lo que pasa en el iPhone.
  const scroll = useRef<ScrollView>(null);
  const desplazado = useRef(0);
  const { height: altoVentana } = useWindowDimensions();
  // LO QUE SE CORRE PARA MOSTRAR ALGO, VUELVE (23/11). En un teléfono chico la pregunta de la marca y el teclado
  // corrían el + y lo dejaban corrido: el dedo que volvía a su lugar no lo encontraba (en el SE, 5 de 6 series sin
  // contar). Se anota de dónde se salió y se vuelve ahí, salvo que la persona haya movido la pantalla.
  const corrida = useRef<number | null>(null);
  const traerALaVista = useCallback(
    // Por omisión, lo que tapa abajo: la barra de pestañas y un margen para respirar.
    (v: View, techo = altoVentana - 90, tope = Infinity) => {
      v.measureInWindow((_x, y, _w, alto) => {
        const sobra = Math.min(y + alto - techo, tope);
        if (sobra <= 0) return;
        corrida.current ??= desplazado.current;
        scroll.current?.scrollTo({ y: desplazado.current + sobra, animated: true });
      });
    },
    [altoVentana]
  );
  // La pregunta de la marca sale debajo del +: en el SE, mostrarla entera subía el + 173 puntos y en su lugar quedaban
  // los botones de las repes. Sube hasta 24, lo que el + se puede correr sin salir de debajo del dedo; el resto asoma.
  const traerLaPregunta = useCallback((v: View) => traerALaVista(v, undefined, 24), [traerALaVista]);
  const devolver = useCallback(() => {
    const desde = corrida.current;
    corrida.current = null;
    if (desde !== null) scroll.current?.scrollTo({ y: desde, animated: true });
  }, []);
  const teclado = useMemo(() => ({ mostrar: traerALaVista, devolver }), [traerALaVista, devolver]);
  // La hoja de registrar el día (con foto): la misma que la web.
  const [registrarAbierto, setRegistrarAbierto] = useState(false);
  // Con la hoja abierta la racha vista NO se mueve: el día pudo entrar ahí y
  // la hoja seguir abierta esperando la foto (igual que en la web).
  if (estado.tipo === 'listo' && !registrarAbierto) rachaVista.current = estado.perfil.racha_actual;
  // La hoja del peso: su propia puerta, como en la web.
  const [pesoAbierto, setPesoAbierto] = useState(false);
  // Terminar pregunta antes, en el mismo lugar: es el botón más fácil de tocar
  // sin querer, y lo que hace no se deshace.
  const [terminando, setTerminando] = useState(false);
  // Lo mismo desde la pregunta y desde el botón grande (1/12).
  async function terminarEntrenamiento() {
    const c = await sesion.terminar();
    setTerminando(false);
    // TERMINÉ DE VERDAD (no un parpadeo de `corriendo`): dejo de
    // aparecer entrenando y se cortan mis vínculos.
    if (c) void dejarDeEntrenar(supabase).catch(() => undefined);
    // Sin resumen si la base deshizo el día: no hubo
    // entrenamiento, y festejar un toque sin querer es peor.
    if (c && !c.deshizoElDia) {
      setCierre(c);
      setMinutosDeHoy(c.minutos);
      // ¿Otro día que el de la rutina guardada? Se pregunta (16/10).
      void rutinaParaPreguntar(c.bloques).then(setPreguntaRutina);
    }
    cargar();
  }
  const [globoDelMas, setGloboDelMas] = useState(false);
  // El resumen se guarda CON SU DÍA: ver `cierreVigente`. Lo que se dibuja es
  // `cierre`, más abajo, que es el de hoy o nada.
  const [cierreGuardado, setCierreGuardado] = useState<{ de: string; cierre: CierreDeSesion } | null>(null);
  const setCierre = (c: CierreDeSesion | null) => setCierreGuardado(c ? { de: hoyISO(), cierre: c } : null);
  const [preguntaRutina, setPreguntaRutina] = useState<PreguntaDeRutina | null>(null);
  /**
   * EL RESUMEN SE CIERRA, LOS MINUTOS SE QUEDAN (25/9).
   *
   * *"Desapareció «Día registrado · hoy entrenaste X minutos». Me gustaba que
   * apareciera el tiempo."*
   *
   * Antes el resumen y el dato vivían en la misma variable: tocar el resumen
   * para sacarlo del medio —que es lo que uno hace— se llevaba puesto el único
   * lugar donde el número existía. Ahora son dos cosas: `cierre` es la tarjeta
   * que se puede cerrar y esto es cuánto duró el día, que no se cierra porque
   * no es un aviso, es un dato.
   *
   * Y POR ESO SE LEE DEL SERVIDOR, no solo del cierre. Separarlos arreglaba
   * cerrar la tarjeta; no arreglaba cerrar la APP. El número solo existía si
   * esta misma pantalla había visto terminar la sesión, así que volver a abrir
   * Ascent a la noche —o mirarlo desde el otro aparato— dejaba el dato en la
   * nada aunque la sesión estuviera guardada. Ahora `cargar()` lo suma de las
   * sesiones terminadas de hoy, que es donde vive de verdad.
   */
  const [minutosDeHoy, setMinutosDeHoy] = useState<number | null>(null);
  // LA SUBIDA DE RANGO. Los tres caminos que registran un dia terminan
  // aca: el toque, el cronometro, y el dia que entra solo al llegar al
  // gimnasio. Antes no terminaban en ningun lado.
  const [subida, setSubida] = useState<{ antes: number; despues: number } | null>(null);
  // LA SUBIDA QUE NADIE VIO (21/11, bug del dueño): el día entró con la app cerrada —la llegada al gimnasio— o en otro
  // aparato, y al abrir ya se ve el rango nuevo: ninguno de los tres caminos de arriba pasa. Se compara con el último
  // rango que este teléfono festejó (ver `subidaSinVer`). Con la hoja de registrar abierta espera, como la racha vista.
  const idDelPerfil = estado.tipo === 'listo' ? estado.perfil.id : null;
  const rachaDelPerfil = estado.tipo === 'listo' ? estado.perfil.racha_actual : null;
  useEffect(() => {
    if (!idDelPerfil || rachaDelPerfil === null || registrarAbierto) return;
    let vivo = true;
    void leerRangoFestejado(idDelPerfil).then((festejado) => {
      if (!vivo) return;
      const s = subidaSinVer(festejado, rachaDelPerfil);
      // La ceremonia que ya abrió el registro de recién no se pisa. Sin subida, queda anotado el rango que se ve.
      if (s) setSubida((abierta) => abierta ?? s);
      else if (festejado !== numeroDeRango(rachaDelPerfil)) void guardarRangoFestejado(idDelPerfil, numeroDeRango(rachaDelPerfil));
    });
    return () => {
      vivo = false;
    };
  }, [idDelPerfil, rachaDelPerfil, registrarAbierto]);
  // REGISTRO OPTIMISTA, LA MITAD SEGURA (27/9). Al confirmar, el día se marca
  // como listo AL INSTANTE, sin esperar a que `cargar()` vuelva del servidor:
  // guardamos la FECHA marcada, no un booleano, así al pasar la medianoche no
  // ensucia el día siguiente y se auto-corrige. Lo que NO se adelanta —la mitad
  // segura— es el número de la racha (sale de `perfil`, que solo cambia con
  // `cargar()`) y la animación de subida de rango (sale de la respuesta del
  // servidor). Nunca se muestra un número ni un festejo que la base no confirmó.
  const [marcadoOptimista, setMarcadoOptimista] = useState<string | null>(null);
  // La pantalla del descanso se abre desde la píldora, igual que en la web: el
  // + arranca el descanso pero no tapa el bloque.
  const [descansoAbierto, setDescansoAbierto] = useState(false);
  // EL DESCANSO SIN EMPEZAR (21/10): la duración que se ve en la pantalla grande antes de
  // arrancarlo. `null` = no está abierta así.
  const [sinEmpezar, setSinEmpezar] = useState<number | null>(null);
  // LA VENTANA DE LAS VIDAS: los días cubiertos que este aparato todavía no
  // anunció. Misma regla y misma marca que la web (`nucleo/impulsos.ts`).
  const [vidaUsada, setVidaUsada] = useState<{ dias: string[]; quedan: number; total: number; tope: number } | null>(null);
  // LA VIDA CONGELADA EN EL DÍA (19/10): el día que se usa, congelada en la tira; el
  // siguiente se derrite una vez. Lo de "una vez" lo cuida borrar la clave al leerla vieja.
  const [helada, setHelada] = useState<VidaHelada | null>(null);
  useEffect(() => {
    void plataforma.almacenamiento.leer(CLAVE_VIDA_HELADA).then((v) => {
      try {
        const h = v ? (JSON.parse(v) as VidaHelada) : null;
        setHelada(h);
        // Queda en pantalla hasta que se vaya: el deshielo termina en la estrella sola, y
        // soltarla antes devolvía la tira a la semana de calendario en medio del día (20/10).
        if (h && h.dia < hoyISO()) void plataforma.almacenamiento.borrar(CLAVE_VIDA_HELADA);
      } catch {
        setHelada(null);
      }
    });
  }, []);
  const [aviso, setAviso] = useState('');

  // LOS PASOS DE HOY, debajo del número de la racha. No son la racha ni entran
  // en ella (ver `nucleo/pasos.ts`): son el dato que el teléfono ya tiene y que
  // acá se muestra en voz baja. `null` mientras no se sepa —Health sin
  // conectar, sin permiso, sin dato— y ahí el renglón no aparece: un "0 de
  // 10.000" se leería como que hoy no caminaste, y lo que pasó es que no
  // sabemos. La meta es una preferencia del aparato, la misma que el gráfico.
  const [pasosHoy, setPasosHoy] = useState<number | null>(() => pasosPrecargados() ?? null);
  const [metaPasos, setMetaPasos] = useState<number>(META_PASOS_POR_OMISION);
  const [latidoDePasos, setLatidoDePasos] = useState(0);

  // LOS BLOQUES DE LA SESION DE HOY, para poder volver a ABRIR el resumen a un
  // toque (1.2/5.4). Antes el resumen vivia solo en `cierre` —efimero: se perdia
  // al tocar o al recargar—; ahora sale de la base, asi que "ver lo que hiciste
  // hoy" sigue estando aunque cierres la app.
  const [bloquesDeHoy, setBloquesDeHoy] = useState<CierreDeSesion['bloques'] | null>(null);

  // CUÁNTAS VECES SE CARGÓ. No es para mostrar: es lo que hace que las cosas
  // que se piden aparte —hoy las medallas— se enteren de que hay que volver a
  // preguntar.
  const [vueltas, setVueltas] = useState(0);

  /**
   * UNA CARGA QUE FALLA NO BORRA LO QUE YA ESTABA.
   *
   * ERA UN BUG QUE METÍ HOY, y es exactamente el del gimnasio. Al hacer que
   * Inicio recargue al volver, cada vuelta pasó a poder fallar — y fallando
   * ponía la pantalla de error ENCIMA de una pantalla que ya tenía todo.
   * Resultado: sótano sin señal, volvés a Inicio desde el Álbum, y en vez de tu
   * racha y el `+` te encontrás "no hay conexión con el servidor".
   *
   * Lo encontró el barrido corriendo sin red, no usándola.
   *
   * LA PANTALLA DE ERROR ES PARA CUANDO NO HAY NADA QUE MOSTRAR: la primera
   * carga. Si ya hay datos, se queda lo que hay —que es de hace un rato, pero
   * es cierto— y la próxima vuelta vuelve a intentar.
   */
  const fallo = useCallback((que: string) => {
    setEstado((y) => (y.tipo === 'listo' ? y : { tipo: 'error', que }));
  }, []);

  // EL DÍA DE HOY, EN MINUTOS: cuánto duró lo entrenado hoy. Va aparte de
  // `pantalla_inicio` (que no lo trae) y en paralelo, así no suma otra ida y
  // vuelta. `!inner` y no un select suelto: sin eso PostgREST devuelve TODAS
  // las sesiones y la suma saldría de la semana entera en vez del día.
  // `bloques` también: es lo que deja volver a ver el resumen de hoy a un toque (1.2/5.4).
  const pedirDeHoy = useCallback((uid: string) => pedirSesionesDeHoy(supabase, uid), []);

  // EL POST-PROCESADO, COMPARTIDO por el camino rápido (`pantalla_inicio`) y el
  // viejo (por si la migración 43 no corriera): decide cuenta-borrada /
  // sin-nombre, pinta el estado, los minutos de hoy y el aviso de vida.
  const aplicar = useCallback(
    async (
      uid: string,
      d: {
        perfil: Perfil | null;
        logs: Log[];
        descansos: ConfigDescanso[];
        impulsos: { vigentes?: string[]; ultimas?: string[]; quedan?: number; total?: number; tope?: number } | null;
        perdida: boolean;
        deHoy: { inicio: string; fin: string | null; bloques?: CierreDeSesion['bloques'] | null }[];
      }
    ) => {
      if (!d.perfil) {
        // HAY TOKEN PERO NO HAY FILA: se le pregunta al servidor quién es, y solo
        // si CONTESTA que no existe se cierra sesión (sin red reintentar es lo
        // correcto). Ver `laCuentaYaNoExiste`.
        const { error: eQuien } = await supabase.auth.getUser();
        if (laCuentaYaNoExiste(eQuien)) {
          await supabase.auth.signOut({ scope: 'local' });
          return alSalir();
        }
        return fallo(T.general.noSePudo);
      }
      // Cuenta nueva sin nombre: a elegirlo, no Inicio a medias.
      if (!d.perfil.username) return alFaltarNombre();
      // Cuando el servidor ya tiene el día, lo optimista sobra (vuelta 8): borrar hoy
      // desde el calendario dejaba "Día registrado" y el resumen hasta medianoche. Si
      // todavía no lo tiene (sin señal), lo optimista se queda.
      const tieneHoy = d.logs.some((l) => l.fecha === hoyISO());
      if (tieneHoy) setMarcadoOptimista(null);
      else setCierreGuardado(null);

      setEstado(estadoListo({ perfil: d.perfil, logs: d.logs, descansos: d.descansos, impulsos: d.impulsos, perdida: d.perdida }));
      // LA COPIA DEL PERFIL EN EL TELÉFONO (4/10). La web la guardó siempre; acá
      // no la guardaba nadie, y dos cosas de `compartido/` que la leen quedaban
      // muertas sin dar ningún error: el peso recordado por modo (no sabía de
      // quién era el historial) y el descanso elegido en Ajustes (arrancaba
      // siempre en el de fábrica).
      void guardarPerfilCache(d.perfil);
      // Las dos puntas son del SERVIDOR: restarlas no mete el desfasaje de reloj.
      const minutos = d.deHoy.reduce((t, s) => (s.fin ? t + (Date.parse(s.fin) - Date.parse(s.inicio)) / 60000 : t), 0);
      setMinutosDeHoy(minutos >= 1 ? Math.round(minutos) : null);
      // Los bloques de TODAS las sesiones de hoy, en orden: es lo que reabre el
      // resumen, y los minutos ya suman todas (vuelta 7: mostraba una sola). Si hoy
      // no se entreno (dia a mano), no hay y el resumen no se ofrece.
      const todos = d.deHoy
        .filter((s) => Array.isArray(s.bloques) && s.bloques.length > 0)
        .sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio))
        .flatMap((s) => s.bloques ?? []);
      setBloquesDeHoy(todos.length ? todos : null);
      setVueltas((v) => v + 1);
      const ultimas = Array.isArray(d.impulsos?.ultimas) ? (d.impulsos!.ultimas as string[]) : [];
      // Con la racha ya perdida en ese corte no hay aviso: se ve la pérdida (20/10).
      const sinVer = vidasParaAvisar(ultimas, await plataforma.almacenamiento.leer(CLAVE_VIDA_VISTA), d.perfil.perdida_fecha);
      if (sinVer.length > 0) {
        setVidaUsada({ dias: sinVer, quedan: Number(d.impulsos?.quedan ?? 0), total: Number(d.impulsos?.total ?? 0), tope: Number(d.impulsos?.tope ?? d.impulsos?.total ?? 0) });
      }
    },
    [alSalir, alFaltarNombre, fallo]
  );

  const cargar = useCallback(async () => {
    try {
      const yo = await quienSoy(supabase);
      if (yo.estado === 'sin') return alSalir();
      // No se pudo renovar sin señal: queda lo que había en pantalla, o el
      // cartel con Reintentar si todavía no había nada.
      if (yo.estado === 'no-se') return fallo(T.general.noSePudo);
      const uid = yo.uid;

      // UN SOLO PEDIDO (pantalla_inicio, el mismo que la web), en paralelo con
      // los minutos de hoy. Antes eran DOS idas y vuelta encadenadas —
      // verificar_perdida y después cinco consultas—; `pantalla_inicio` trae
      // todo en una, con verificar_perdida adentro y en el orden correcto.
      // LA PRIMERA VEZ, LO QUE PIDIÓ LA RAÍZ MIENTRAS CORRÍA LA ENTRADA (21/10): no se pide otra vez.
      const pre = tomarPrecarga(uid);
      const [inicio, deHoy] = pre
        ? await pre.then((p) => [p.inicio, p.deHoy] as const)
        : await Promise.all([pedirInicio(supabase), pedirDeHoy(uid).then((r) => r.data ?? [])]);
      const dh = deHoy as { inicio: string; fin: string | null; bloques?: CierreDeSesion['bloques'] | null }[];

      if (inicio.tipo === 'listo') {
        const x = inicio.datos;
        return aplicar(uid, {
          perfil: x.perfil,
          logs: x.logs,
          descansos: x.descansos,
          impulsos: x.impulsos,
          perdida: !!x.perdida?.perdida,
          deHoy: dh,
        });
      }
      if (inicio.tipo === 'falla') return fallo(T.general.noSePudo);

      // 'sin-funcion': la migración 43 no corrió. Camino viejo, completo.
      const { data: verificacion } = await supabase.rpc('verificar_perdida');
      const desde = restarDias(hoyISO(), 6);
      const [{ data: perfil, error }, { data: logs }, { data: descansos }, { data: impulsos }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
        supabase.from('logs').select('*').eq('user_id', uid).gte('fecha', desde).order('fecha'),
        supabase.from('descansos').select('desde, dias').order('desde', { ascending: false }),
        supabase.rpc('mis_impulsos'),
      ]);
      if (error) return fallo(mensajeDeAuth(error));
      return aplicar(uid, {
        perfil: (perfil ?? null) as Perfil | null,
        logs: (logs ?? []) as Log[],
        descansos: (descansos ?? []) as ConfigDescanso[],
        impulsos: (impulsos ?? null) as { vigentes?: string[]; ultimas?: string[]; quedan?: number; total?: number; tope?: number } | null,
        perdida: !!(verificacion as { perdida?: boolean } | null)?.perdida,
        deHoy: dh,
      });
    } catch (e) {
      fallo(String((e as Error)?.message ?? e));
    }
  }, [alSalir, aplicar, fallo, pedirDeHoy]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Iniciar una sesión registra el día: cuando la base avisa, se recarga la
  // racha y la semana. Va antes de cualquier `return`: es un hook.
  // Sin el redibujo de cada segundo: los relojes de arriba se tickean solos (`CadaSegundo`).
  const sesion = useSesion((r) => {
    cargar();
    // EMPEZAR LA SESION REGISTRA EL DIA, asi que tambien puede subirte de
    // rango: es el camino mas comun de los tres en un gimnasio.
    if (r) setSubida(subidaDeRango(rachaVista.current, r.racha));
  }, { repintarCadaSegundo: false });
  const deHoy = useListaDeHoy(sesion.estado.bloques, sesion.estado.corriendo);
  // La marca de la serie: la pregunta va en el bloque y la marca nueva, en el cajón sobre la racha.
  const marca = useMarcaEnElMomento(sesion.estado.bloques, sesion.estado.inicio);
  // Un bloque con cronómetro o con minutos solo puede ser cardio.
  const esCardioEnCurso = sesion.estado.bloques.cardioDesde !== undefined || sesion.estado.bloques.minutos !== undefined;
  // LA SESIÓN SE CERRÓ POR FUERA (sola, la salida, otro aparato) con algo abierto: era de
  // esa sesión. Si no, el primer + de la siguiente abría solo el descanso (cacería del 15/10).
  useEffect(() => {
    if (!sesion.estado.descanso) setDescansoAbierto(false);
  }, [sesion.estado.descanso]);
  useEffect(() => {
    if (!sesion.estado.corriendo) setTerminando(false);
  }, [sesion.estado.corriendo]);
  // EL AVISO DE LA VIDA, YA MOSTRADO, NO VUELVE AL TERMINAR (16/10): si un entrenamiento lo
  // tapa después de verse, se suelta. Antes quedaba cargado y reaparecía al cerrar la sesión.
  const vidaMostrada = useRef(false);
  useEffect(() => {
    if (sesion.estado.corriendo && vidaMostrada.current) {
      vidaMostrada.current = false;
      setVidaUsada(null);
    }
  }, [sesion.estado.corriendo]);

  // EL DÍA QUE ENTRÓ SOLO AL LLEGAR AL GIMNASIO (24/9). Ese camino no pasa
  // por `useSesion` —lo registra el vigilante, o el sistema con la app
  // cerrada—, así que sin esto la racha seguía diciendo el número de ayer
  // hasta que alguien recargara la pantalla a mano.
  useEffect(() => eventos.escuchar(DIA_CAMBIO, () => cargar()), [cargar]);

  // LA SUBIDA DEL DIA QUE ENTRO SOLO. Los otros dos caminos la disparan
  // donde termina el toque; este no tenia donde, porque no hay toque — y en
  // el telefono es peor que en la web, porque el dia puede entrar con la
  // app cerrada y este es el unico momento en que se puede decir algo.
  useEffect(
    () =>
      eventos.escuchar(SUBIO_RANGO, (dato) => {
        const r = dato as ResultadoRegistro;
        if (r) setSubida(subidaDeRango(rachaVista.current, r.racha));
      }),
    []
  );

  // Y LA SESIÓN QUE CERRÓ LA SALIDA DEL GIMNASIO: el resumen tiene que
  // aparecer igual que cuando la terminás con el botón. Quien sabe que se
  // cerró es el vigilante, que no dibuja nada; el que sabe dibujarlo es este.
  useEffect(
    () =>
      eventos.escuchar(CERRO_SOLA, (c) => {
        setCierre(c as CierreDeSesion);
        setMinutosDeHoy((c as CierreDeSesion).minutos);
      }),
    []
  );

  // LO QUE SE VE QUEDA ANOTADO PARA EL DIAGNÓSTICO (22/9). De las tres fuentes
  // del bug de las series —pantalla, teléfono, base— esta es la única que no
  // se puede leer después: la caché y la base siguen ahí dentro de un rato,
  // pero lo que decía la pantalla se lo lleva el primer toque. Ver
  // `loVisible.ts`. Es una anotación en un módulo suelto, no un estado: no
  // vuelve a dibujar nada.
  useEffect(() => {
    mostrando({
      corriendo: sesion.estado.corriendo,
      series: sesion.estado.series,
      hechas: sesion.estado.bloques.hechas,
      meta: sesion.estado.bloques.meta,
      ejercicio: sesion.estado.bloques.ejercicio,
    });
  }, [sesion.estado.corriendo, sesion.estado.series, sesion.estado.bloques]);

  // ¿SE INSISTE HOY CON EL PUNTO DEL GIMNASIO? Se pregunta acá arriba y no
  // adentro del cartel porque el globo quieto de más abajo dice lo mismo: los
  // dos juntos serían dos carteles sobre lo mismo en la misma pantalla.
  const cargado = estado.tipo !== 'cargando' && estado.tipo !== 'error' ? estado : null;
  const insistirGimnasio = useInsistirGimnasio(
    cargado !== null,
    !!cargado?.perfil.gimnasio_lat,
    !!cargado?.logs.some((l) => l.fecha === hoyISO()),
    hoyISO()
  );

  // AL VOLVER A INICIO, QUE PIDA SUS DATOS DE NUEVO.
  //
  // ERA UN BUG, y de los que no se ven hasta que se buscan: desde que las
  // pestañas quedan todas montadas (23/9), volver a una NO la recarga. Se le
  // puso este aviso a Ranking, al Álbum y a Stats... y a Inicio no. O sea la
  // pestaña que más se vuelve a abrir era la única que mostraba lo de antes:
  // cargabas una marca en Stats y volvías a una racha, una semana y un DOTS
  // de hace diez minutos. Encontrado en el barrido del 24/9.
  useRecargarAlVolver('inicio', cargar);

  // LOS PASOS DE HOY, PEDIDOS DE NUEVO EN CADA VUELTA. `vueltas` sube con cada
  // `cargar()` —al montar, al volver a la pestaña, cuando el día entra solo—,
  // así que este renglón NO SE QUEDA CONGELADO: cada vez que se vuelve a Inicio
  // se vuelve a preguntar cuántos pasos van, que es justo lo que se pidió.
  // Health puede no estar conectado o no tener dato: ahí `pasosDe` da `null` y
  // el renglón no se dibuja.
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [n, crudo] = await Promise.all([
        plataforma.salud.pasosDe(hoyISO()).catch(() => null),
        plataforma.almacenamiento.leer(CLAVE_META_PASOS).catch(() => null),
      ]);
      if (!vivo) return;
      setPasosHoy(n);
      // Y a la tarjeta de la pantalla bloqueada (build 8).
      fijarExtras({ pasos: n ?? -1 });
      setMetaPasos(leerMeta(crudo));
    })();
    return () => {
      vivo = false;
    };
  }, [vueltas, latidoDePasos]);

  // La distancia del cardio en la tarjeta, en la unidad de la persona (29/10).
  const unidadPeso = cargado?.perfil.unidad_peso;
  useEffect(() => {
    fijarExtras({ unidad: unidadDeDistancia(unidadPeso === 'lb' ? 'lb' : 'kg') });
  }, [unidadPeso]);

  // MIENTRAS SE ENTRENA SE VUELVEN A PEDIR CADA MINUTO (8/10). Ahora el renglón
  // se queda a la vista durante la sesión, y en una hora de gimnasio nadie
  // "vuelve a Inicio": sin esto mostraría los pasos de cuando tocaste Iniciar.
  useEffect(() => {
    if (!sesion.estado.corriendo) return;
    const t = setInterval(() => setLatidoDePasos((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, [sesion.estado.corriendo]);

  // TUS TRES MEDALLAS, para la fila del nombre (6/12; antes eran las de marca). Va acá arriba como los otros hooks,
  // antes de los retornos tempranos. `useMisMedallas` sigue: deja tu percentil, que la base vuelve medallas de fuerza
  // (y tus lugares, si nunca los elegiste); por eso se vuelven a pedir cuando cambia. `vueltas`, al recargar Inicio.
  const medallas = useMisMedallas(supabase, cargado?.perfil.id, cargado?.perfil.sexo, vueltas);
  const [puestas, setPuestas] = useState<(string | null)[]>([]);
  const miId = cargado?.perfil.id;
  useEffect(() => {
    if (!miId) return;
    const pedir = () => void puestasDe(miId).then(setPuestas).catch(() => undefined);
    pedir();
    return eventos.escuchar(LOGROS_PUESTOS, pedir);
  }, [miId, medallas, vueltas]);

  // «INVITAR A UN GRUPO» (29/10): el grupo es de quien entrena, así que primero empieza a entrenar.
  async function invitar(amigo: string) {
    if (!sesion.estado.corriendo) await sesion.empezar();
    return invitarAlGrupo(supabase, amigo);
  }

  if (estado.tipo === 'cargando') {
    return (
      <View style={estilos.centrado} testID="pantalla-inicio">
        <ActivityIndicator color={C.sub} />
      </View>
    );
  }

  if (estado.tipo === 'error') {
    return (
      <View style={estilos.centrado}>
        <Text style={estilos.error}>{estado.que}</Text>
        <Tocable onPress={cargar}>
          <Text style={estilos.enlace}>{T.inicio.reintentar}</Text>
        </Tocable>
      </View>
    );
  }

  const { perfil, logs, descansos, cubiertos, impulsos, perdida } = estado;

  const hoy = hoyISO();
  const cierre = cierreVigente(cierreGuardado, hoy);
  // La pérdida se ve por lo que quedó guardado, no solo por el reporte de esta
  // carga: ver `perdidaSinVer`. El fondo apagado dura hasta que se registra.
  const perdioAyer = perdida || perdidaSinVer(perfil.perdida_fecha, logs.filter((l) => !l.es_descanso).map((l) => l.fecha), hoy);
  // Igual que la web: un día marcado como descanso a mano TAMBIÉN está (bug del
  // 15/9). Contarlo como vacío ofrecía "Registrar día", la base lo rechazaba
  // por repetido y la hoja lo tomaba como hecho: la racha no subía y nadie
  // decía nada.
  const registradoHoy = marcadoOptimista === hoy || logs.some((l) => l.fecha === hoy);

  // LO QUE SE LE PASA AL MOTOR, con las mismas reglas que Inicio de la web
  // (`src/app/page.tsx`): el planeta del día, el lado nocturno los días de
  // descanso, el fantasma de la mejor racha y el presagio de los últimos días.
  const racha = perfil.racha_actual;
  const planeta = planetaDeDia(racha);
  const esDescanso = esDiaDeDescanso(descansos, hoy) && !registradoHoy;
  // EL AVISO SOLO CUANDO FALTA POCO DE VERDAD. A las nueve de la mañana
  // "ultimo tramo" seria una amenaza de doce horas; a las siete de la tarde
  // es un dato. Misma regla que la web.
  const avisoTiempo = !registradoHoy && perfil.racha_actual > 0 && new Date().getHours() >= 19;
  const rangoMejor = rangoDeRacha(perfil.mejor_racha).n;
  const planetaMejor = planetaDeDia(perfil.mejor_racha);
  const fantasma =
    racha < perfil.mejor_racha && (rangoMejor !== numeroDeRango(racha) || planetaMejor !== planeta)
      ? { rango: rangoMejor, planeta: planetaMejor }
      : null;
  // "Sin nada" es la cuenta recién abierta: el espacio antes de que se forme
  // algo. Acá solo se tienen los logs de la semana, y alcanza: con racha 0 y
  // ninguno en siete días, lo que se ve es lo mismo.
  const sinNada = racha === 0 && logs.length === 0;

  // La semana arranca el LUNES y se alinea al calendario, igual que en web:
  // "los últimos siete días" es más exacto y se ve mal, porque las letras
  // salen corridas y eso se lee como un error. Salvo con una vida fresca de antes del
  // lunes (ver `diasDeLaTira`): si no, ese día no aparecía.
  // La misma cuenta arma la semana del aviso de la vida, que puede ser la anterior: lo que
  // no trae la pantalla (los logs son de los últimos siete días) queda `sinDato`.
  const conEstado = (fechas: string[]) =>
    fechas.map((fecha) => {
      const log = logs.find((l) => l.fecha === fecha);
      let estadoDia: EstadoDelDia = 'vacio';
      if (fecha > hoy) estadoDia = 'futuro';
      else if (log && !log.es_descanso) estadoDia = 'lleno';
      else if ((log && log.es_descanso) || esDiaDeDescanso(descansos, fecha)) estadoDia = 'descanso';
      else if (cubiertos.includes(fecha) || vidaUsada?.dias.includes(fecha)) estadoDia = 'cubierto';
      else if (fecha < restarDias(hoy, 6)) estadoDia = 'sinDato';
      return { fecha, estadoDia, esHoy: fecha === hoy };
    });
  const semanaDe = (dia: string) => {
    const lunes = restarDias(dia, (deISO(dia).getDay() + 6) % 7);
    return conEstado(Array.from({ length: 7 }, (_, i) => restarDias(lunes, -i)));
  };
  // La tira: la semana de calendario, salvo que una vida fresca haya caído antes del lunes.
  const semana = conEstado(diasDeLaTira(hoy, [...(vidaUsada?.dias ?? []), ...(helada?.fechas ?? [])]));
  // EL COLOR DEL ARCO del descanso se decide ACÁ, en una línea: hoy, el del rango. Lo usan las
  // dos pantallas grandes (la que corre y la de antes de empezar, 21/10).
  const acentoDelDescanso = C.principal;

  return (
    <View style={estilos.raiz} testID="pantalla-inicio">
      <FondoEspacial
        rango={numeroDeRango(racha)}
        planeta={planeta}
        apagado={perdioAyer && !registradoHoy}
        vacio={sinNada}
        reposo={esDescanso}
        fantasma={fantasma}
        presagio={hayPresagio(racha)}
        esquina="abajo-derecha"
        // Como en la web: Inicio es la única pantalla con atmósfera.
        atmosfera
        lecturaMedia={!sesion.estado.corriendo && !cierre && !registradoHoy}
        textoAbajo={!!cierre || registradoHoy}
      />
    <ScrollView
      ref={scroll}
      contentContainerStyle={[estilos.pantalla, { paddingTop: arriba }]}
      // QUIETA CUANDO EL CONTENIDO ENTRA (3/10). iOS rebota una lista vertical
      // aunque no haya nada que desplazar, y en reposo Inicio entra entera: se
      // movía sin ir a ningún lado. Así solo se desplaza cuando hace falta
      // —entrenando, en pantallas chicas, con el texto agrandado—. `bounces` SE
      // DEJA: cuando sí se desplaza, el rebote es lo que avisa que se llegó al
      // final; sin él parece que la app se trabó.
      alwaysBounceVertical={false}
      scrollEventThrottle={32}
      onScroll={(e) => (desplazado.current = e.nativeEvent.contentOffset.y)}
      onScrollBeginDrag={() => (corrida.current = null)}
      // Con el teclado del peso arriba, el + cuenta al primer toque (antes ese toque solo cerraba el teclado), y la
      // pantalla puede subir lo que haga falta para que el + no quede debajo.
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Entra><View style={estilos.cabecera} onLayout={(e) => setAnchoCabecera(e.nativeEvent.layout.width)}>
        {/* LA CABECERA ES LA PUERTA AL PERFIL, igual que en la web: el avatar
            y el nombre juntos y tocables. Antes el nombre era un texto y no
            llevaba a ningún lado — no porque se hubiera decidido así, sino
            porque no había adónde ir. */}
        {/* POR QUÉ NO SE PODÍA ENTRAR AL PERFIL ENTRENANDO (25/9).
            La fila no se achicaba. Con la sesión corriendo aparecen DOS chips a
            la derecha —el cronómetro y el descanso— y entre el avatar, el
            nombre y las medallas, esta fila necesitaba más ancho del que había:
            se salía por la izquierda de la pantalla y lo que quedaba tocable
            era una franja de pocos píxeles, cuando quedaba alguna. Sin sesión
            hay un solo chip, entra todo, y por eso el perfil se abría bien.
            `flexShrink` es lo que hace que ceda el nombre en vez de la fila. */}
        <Tocable
          style={estilos.yo}
          onPress={() => router.push('/yo')}
          accessibilityRole="button"
          accessibilityLabel={T.nav.yo}
          hitSlop={10}
        >
          <Avatar url={perfil.avatar_url} nombre={perfil.username} tam={28} />
          <Text style={estilos.usuario} numberOfLines={1}>
            {perfil.username}
          </Text>
          {/* LAS MEDALLAS TAMBIÉN ACÁ, y sin tocar: esta fila entera ya es un
              botón que lleva al perfil, y una medalla que se abriera sola
              competiría con ese toque. Se ven; para saber qué son, se entra. */}
          <LogrosAlLado puestas={puestas} tam={16} />
        </Tocable>
        {/* El chip de la sesión, arriba a la derecha como en la web: sin
            sesión la inicia; con sesión, es el reloj. */}
        <Cruce clave={sesion.estado.corriendo && sesion.estado.inicio ? 'reloj' : 'iniciar'} style={estilos.lugarDelChip}>
        {sesion.estado.corriendo && sesion.estado.inicio ? (
          <View style={estilos.sesionViva}>
            <View style={estilos.chip}>
              <View style={estilos.latido} />
              <CadaSegundo>
                {() => (
                  <Text style={estilos.chipTexto}>
                    {cronoLindo(transcurrido(sesion.estado.inicio ?? new Date().toISOString(), sesion.estado.desfasaje))}
                  </Text>
                )}
              </CadaSegundo>
            </View>
            {/* LA PÍLDORA DEL DESCANSO: sin descanso lo arranca; con uno
                andando muestra lo que falta y abre la pantalla grande. */}
            {sesion.estado.descanso ? (
              <CadaSegundo>
                {() => {
                  const fin = sesion.estado.descanso?.fin ?? 0;
                  return (
                    <TimbreDePildora fin={fin || null}>
                    <Tocable
                      testID="pildora-descanso"
                      onLayout={(e) => setAnchoPildora(e.nativeEvent.layout.width)}
                      style={[estilos.chip, restante(fin) === 0 && estilos.chipListo]}
                      onPress={() => setDescansoAbierto(true)}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[estilos.chipTexto, restante(fin) === 0 && estilos.chipTextoListo]}
                        accessibilityLabel={queMuestraLaPildora(fin, Date.now()) === 'pasado' ? `${cuentaAtras(pasadoDe(fin, Date.now()))} ${T.descanso.deMas}` : undefined}
                      >
                        {
                          { cuenta: cuentaAtras(restante(fin)), listo: T.sesion.listo, pasado: `+${cuentaAtras(pasadoDe(fin, Date.now()))}` }[
                            queMuestraLaPildora(fin, Date.now())
                          ]
                        }
                      </Text>
                    </Tocable>
                    </TimbreDePildora>
                  );
                }}
              </CadaSegundo>
            ) : (
              <Tocable
                testID="boton-descansar"
                style={estilos.chip}
                // Lleva a la pantalla grande SIN ARRANCAR (21/10): ahí se eligen los minutos.
                onPress={() => void sesion.duracionDelDescansoSuelto().then(setSinEmpezar)}
                accessibilityRole="button"
              >
                <Text style={estilos.chipPalabra}>{T.sesion.descansar}</Text>
              </Tocable>
            )}
          </View>
        ) : (
          <Tocable
            style={[estilos.chip, sesion.estado.ocupado && estilos.apagado]}
            onPress={() => sesion.empezar()}
            disabled={sesion.estado.ocupado}
            accessibilityRole="button"
          >
            <Text style={estilos.chipPalabra}>{sesion.estado.ocupado ? '…' : T.inicio.iniciarEntrenamiento}</Text>
          </Tocable>
        )}
        </Cruce>
      </View></Entra>
      {/* EL MULTIJUGADOR, ARRIBA DE TODO (28/10): «Iniciar grupo» y quién entrena ahora.
          Entrenando, lo reemplaza la tira del grupo (más abajo). */}
      <BurbujasDelGrupo visible={!sesion.estado.corriendo} alInvitar={invitar} />
      {/* EL GLOBITO DEL DESCANSO (15/10), saliendo de la píldora de arriba a la
          derecha, la primera vez que hay uno andando. Se va con el descanso. */}
      {sesion.estado.corriendo && !!sesion.estado.descanso && anchoCabecera > 0 && anchoPildora > 0 && (
        <GloboPrimeraVez cual="descanso" colaX={anchoCabecera - anchoPildora / 2} alinear="derecha" vistoAlMostrar>
          {T.globos.descanso}
        </GloboPrimeraVez>
      )}

      {/* EL NÚMERO ESTÁ SIEMPRE (25/9). Estuvo escondido durante la sesión
          con el argumento de que "mientras entrenás, Inicio es el
          entrenamiento", y el pedido fue el contrario y es más simple: *"la
          racha desaparece cuando inicio el entrenamiento. Ya pedí que se
          quedara y quedó al revés. El número tiene que estar siempre."*

          Y tiene razón hasta por lo que la app dice de sí misma: la racha es
          LO QUE CUENTA esta app. Esconderla justo en el momento en que estás
          sumándole un día es esconder el marcador mientras metés el gol.

          LA TIRA DE LA SEMANA SÍ SE VA mientras entrenás, y eso se queda como
          estaba: son siete puntos que no cambian en medio de una sesión y que
          empujan el bloque —lo que se toca doce veces— más abajo. */}
      {/* EL DÍA UNO NO ES UN CARTEL (27/9). Antes, con racha 0 y sin días, se
          mostraba "Todavía no hay nada aquí": un boletín de lo que no hiciste.
          Ahora se muestra la pantalla REAL —el 0 con su rótulo, la barra de
          rango 1 y el fondo entero detrás—, y abajo el botón "Registrá tu
          primer día". El día cero no es una versión pobre del día 40: es la
          nube de polvo antes de la estrella, y por eso el fondo del rango 1 va
          a fondo (caos, color, movimiento; ver `FondoEspacial`/shaders). */}
      <Entra orden={1}>
        <View>
          <RachaConRotulo
            racha={perfil.racha_actual}
            compacto={sesion.estado.corriendo}
            derecha={sesion.estado.corriendo && impulsos ? <VidasDeInicio impulsos={impulsos} /> : undefined}
          />
          {sesion.estado.corriendo && <CajonDeMarca marca={marca.actual} alCerrar={marca.descartar} />}
        </View>
      </Entra>

      {/* LOS PASOS DE HOY (5.2). Debajo del número, arriba de la semana, y en
          voz baja: es el dato del teléfono, no la racha. Solo si hay algo que
          decir —Health conectado y con pasos—; si no, ni aparece. */}
      {/* TAMBIÉN MIENTRAS SE ENTRENA (8/10), en un renglón y sin la barra: para
          mucha gente los pasos son parte del entreno, y la barra empujaba el
          bloque —lo que se toca doce veces— más abajo. */}
      {pasosHoy !== null && (
        <Aparece>
          <PasosInicio
            pasos={pasosHoy}
            meta={metaPasos}
            acento={C.principal}
            compacto={sesion.estado.corriendo}
            alCambiarMeta={setMetaPasos}
          />
        </Aparece>
      )}

      {/* LAS VIDAS, ARRIBA DE LOS DÍAS Y COMO ESTRELLAS (21/10, aprobado en la galería): la misma
          estrella del aviso, llena la que queda y en contorno la usada. Sin el rótulo (2/11): VoiceOver
          lo sigue diciendo. Entrenando van al lado del número. */}
      {impulsos && !sesion.estado.corriendo && (
        <Entra orden={2}>
          <Aparece>
            <VidasDeInicio impulsos={impulsos} />
          </Aparece>
        </Entra>
      )}

      {/* LO QUE NO SE USA ENTRENANDO SE VA ENCOGIÉNDOSE, y vuelve igual: se cortaba de golpe. */}
      <Entra orden={3}>
        <Aparece visible={!sesion.estado.corriendo}>
          <View style={[estilos.tira, !!impulsos && estilos.tiraBajoVidas]} testID="tira-inicio">
            {semana.map((d, i) => {
              // Lo que salvó una vida se queda grande: ver `PuntoDelDia`.
              const chico = d.estadoDia !== 'cubierto';
              return (
                <DiaDeLaTira
                  key={d.fecha}
                  indice={i}
                  hoyRegistrado={d.esHoy && d.estadoDia === 'lleno'}
                  rango={numeroDeRango(racha)}
                  letra={DIAS_SEMANA[deISO(d.fecha).getDay()]}
                  tam={chico ? 9 : 26}
                >
                  <PuntoDelDia chico estado={d.estadoDia} esHoy={d.esHoy} frio={d.estadoDia === 'cubierto' ? frioDelDia(helada, d.fecha, hoy) : null} />
                </DiaDeLaTira>
              );
            })}
          </View>
        </Aparece>
      </Entra>

      {/* TU RUTINA (15/10): lo que toca hoy, a un toque. Mientras se entrena, no. */}
      <Entra orden={4}>
        <Aparece visible={!sesion.estado.corriendo}>
          <FilaRutina />
        </Aparece>
      </Entra>

      {/* LOS ESTADOS DE BORDE (24/9), que faltaban enteros en el telefono.
          Los cuatro son de una linea y en voz baja: ninguno pide hacer nada,
          los cuatro dicen QUE ES CIERTO AHORA. */}

      {/* El aviso de tiempo solo aparece cuando falta poco DE VERDAD, no a
          la mañana, y esta redactado hacia adelante: "ultimo tramo para el
          48", nunca "vas a perder la racha". */}
      <Aparece visible={!!(avisoTiempo)}><Text style={estilos.aviso}>{T.inicio.ultimoTramo(perfil.racha_actual + 1)}</Text></Aparece>
      <Aparece visible={!!(perdioAyer)}><Text style={estilos.aviso}>{T.inicio.perdida}</Text></Aparece>
      <Aparece visible={!!(esDescanso)}><Text style={estilos.aviso}>{T.inicio.hoyDescansa}</Text></Aparece>
      {/* EL DIA QUE LA GUARDA DEJO ESPERANDO. Se dice aca y no solo en la
          hoja: podes cerrar la app y volver, y lo que no podes es quedarte
          pensando que perdiste el dia (§11). */}
      <Aparece visible={!!(perfil.dia_pendiente)}><Text style={estilos.aviso}>{T.inicio.diaPendiente}</Text></Aparece>
      {/* MARCA TU GIMNASIO, mientras no este marcado. Se RECUERDA, no se
          insiste: es un globo quieto que lleva a Ajustes, y no aparece
          mientras entrenas — ahi la pantalla es el entrenamiento.

          Y SE CALLA CUANDO HABLA LA TARJETA de abajo, que dice lo mismo con
          mas fuerza porque el dia se acaba de anotar a mano. Dos carteles
          sobre lo mismo en la misma pantalla no son el doble de insistencia:
          son ruido. */}
      {!perfil.gimnasio_lat && !sesion.estado.corriendo && !insistirGimnasio && (
        <Aparece>
          <GimnasioExplicado
            alMarcar={() => {
              irAPestana('ajustes');
              pedirResaltarGimnasio();
            }}
          />
        </Aparece>
      )}

      <Aparece visible={!!(aviso !== '')}><Text style={estilos.aviso}>{aviso}</Text></Aparece>
      <Aparece visible={!!(sesion.estado.aviso !== '')}><Text style={estilos.aviso}>{sesion.estado.aviso}</Text></Aparece>
      {/* ENTRENAR CON OTRO (12/10): avisa que estoy entrenando, publica lo que
          se ve acá y muestra el pedido de quien quiere unirse. De una sola
          mano: no le devuelve nada a la sesión. Ver `EnVivoDeInicio`. */}
      <EnVivoDeInicio
        corriendo={sesion.estado.corriendo}
        ejercicio={sesion.estado.bloques.ejercicio}
        // El cardio no son series: al compañero le llega solo el nombre (cacería del 15/10).
        hechas={esCardioEnCurso ? 0 : sesion.estado.bloques.hechas}
        meta={esCardioEnCurso ? 0 : sesion.estado.bloques.meta}
        descansoFin={sesion.estado.descanso?.fin ?? null}
      />

      {sesion.estado.corriendo && sesion.estado.inicio ? (
        <View style={estilos.sesion}>
          {/* El reloj ya está arriba, en el chip: acá manda el bloque, que es
              lo que se toca doce veces por sesión. */}
          <Surgir demora={MS.bloque} style={estilos.bloqueEntra}>
          <Bloque
            estado={sesion.estado.bloques}
            total={sesion.estado.series}
            unidad={perfil.unidad_peso === 'lb' ? 'lb' : 'kg'}
            sugerido={sesion.estado.sugerido}
            cargaConsultada={sesion.estado.cargaConsultada}
            subida={sesion.estado.subida}
            diaDeSesion={diaDeLaSesion(sesion.estado.inicio)}
            ultimaVez={sesion.estado.bloques.ejercicio ? sesion.ultimaVezDe(sesion.estado.bloques.ejercicio) : null}
            repsUltimaVez={sesion.estado.bloques.ejercicio ? sesion.repsDeLaUltimaVezDe(sesion.estado.bloques.ejercicio) : null}
            pistaDeReps={sesion.estado.bloques.ejercicio ? sesion.pistaDeRepsDe(sesion.estado.bloques.ejercicio) : null}
            alElegirReps={sesion.elegirReps}
            alElegirRir={sesion.elegirRir}
            alElegirDistancia={sesion.elegirDistancia}
            subirPesoDe={sesion.subirPesoDe}
            alReleerRutina={sesion.releerLaRutina}
            globoDelMasVisible={globoDelMas}
            alSumar={sesion.serieHecha}
            alTeclado={teclado}
            alRestar={sesion.deshacerSerie}
            alSiguiente={sesion.bloqueSiguiente}
            alElegirEjercicio={sesion.elegirEjercicio}
            alMudarSeries={sesion.mudarSeries}
            alElegirMeta={sesion.elegirMeta}
            alTocarBloque={sesion.tocarBloque}
            alElegirPeso={sesion.elegirPeso}
            alElegirMinutos={sesion.elegirMinutos}
            alArrancarCardio={sesion.arrancarCardio}
            alCerrarVueltaDeCardio={sesion.cerrarVueltaDeCardio}
            alCorregirPeso={sesion.corregirPesoDeSerie}
            alElegirCarga={sesion.elegirCarga}
            alCorregirCarga={sesion.corregirCargaDeBloque}
            alCorregirEjercicio={sesion.corregirEjercicioDeBloque}
            // EL GLOBITO DEL +, saliendo del + (15/10): antes flotaba arriba y tapaba
            // el ejercicio. Se cierra solo con el primer +; para entonces ya se
            // entendió, y la pregunta de marca —que sale después de un + — nunca lo
            // encuentra abierto. El cardio no tiene +: el globito espera a la fuerza.
            // También se va al ir a terminar: la pregunta sale justo donde él flota.
            globoDelMas={(colaX) => (
              <GloboPrimeraVez cual="series" colaX={colaX} alinear="centro" cerrarCuando={sesion.estado.series > 0 || terminando} alMostrarse={setGloboDelMas}>
                {T.inicio.globoSeries}
              </GloboPrimeraVez>
            )}
            debajoDelMas={
              // "¿Lo guardo como marca?", en el momento de la serie.
              <MarcaEnElMomento
                marca={marca}
                bloques={sesion.estado.bloques}
                unidad={perfil.unidad_peso === 'lb' ? 'lb' : 'kg'}
                principal={C.principal}
                alAparecer={traerLaPregunta}
                alIrse={devolver}
              />
            }
          />
          </Surgir>
          {sesion.estado.porUbicacion && <Aparece><Text style={estilos.nota}>{T.inicio.sesionSola}</Text></Aparece>}

          {terminando ? (
            <>
              <Text style={estilos.pregunta}>
                {T.sesion.terminarPregunta}{' '}
                <Text style={estilos.preguntaFuerte}>
                  {T.sesion.terminarLlevas(
                    sesion.estado.series,
                    duracionLinda(transcurrido(sesion.estado.inicio, sesion.estado.desfasaje))
                  )}
                </Text>
              </Text>
              {/* UNO AL LADO DEL OTRO (5/11, a pedido), como el − y el +. "Seguir" se queda con el
                  sólido y con el centro: el que llegó acá sin querer toca donde ya estaba tocando y no pasa nada. */}
              <View style={estilos.filaTerminar}>
              <Tocable
                style={estilos.terminarAhora}
                disabled={sesion.estado.ocupado}
                onPress={() => void terminarEntrenamiento()}
              >
                <FondoOctogonal relleno={C.superficie} superficie borde={C.bordeOcto} corte={12} />
                <Text style={estilos.terminarAhoraTexto}>{sesion.estado.ocupado ? T.sesion.guardando : T.sesion.terminar}</Text>
              </Tocable>
              <Tocable style={estilos.seguir} onPress={() => setTerminando(false)}>
                <FondoOctogonal relleno={C.claro} luz={C.claro} corte={12} />
                <Text style={estilos.textoSolido}>{T.sesion.seguir}</Text>
              </Tocable>
              </View>
            </>
          ) : (
            <Surgir demora={MS.terminar}>
              {/* SIEMPRE EL QUE SE MANTIENE (9/12, a pedido: «que tenga siempre el mismo efecto»), falte o no algo de
                  la lista. La pregunta de abajo queda para VoiceOver, que no puede mantener. */}
              <MantenerParaTerminar ocupado={sesion.estado.ocupado} prendido={deHoy.completa} alTerminar={terminarEntrenamiento} alPreguntar={() => setTerminando(true)} />
            </Surgir>
          )}
        </View>
      ) : cierre ? (
        // AL TERMINAR, PRIMERO LOS DOS BOTONES Y DESPUÉS EL RESUMEN (25/9).
        //
        // "No aparece dónde agregar el peso de hoy." / "Falta un botón para
        // agregar foto." Estaban — en `DiaListo`— pero justo en el momento en
        // que hacen falta no se dibujaban: al terminar una sesión, esta rama se
        // quedaba con la pantalla y `DiaListo` es la rama de al lado. O sea que
        // el único día en que la app te felicita era el único día sin forma de
        // sumarle la foto.
        //
        // Y EL RESUMEN VA ABAJO Y MÁS CHICO: *"me encanta, pero hacelo más
        // chico y poné arriba los botones de foto y peso"*. Es un premio, no
        // una pantalla: se lee una vez y lo que queda por HACER tiene que estar
        // primero.
        <>
          <DiaListo
            alaFoto={() => setRegistrarAbierto(true)}
            alPeso={() => setPesoAbierto(true)}
            minutos={minutosDeHoy}
          />
          <View style={estilos.resumen}>
            <View style={estilos.resumenCabe}>
              <Text style={estilos.resumenTitulo}>{T.sesion.resumenTitulo}</Text>
              {/* CERRAR ES EXPLICITO (1.2/5.4): una equis, no tocar en cualquier
                  lado. Antes TODA la tarjeta era un Pressable que hacia
                  setCierre(null), y un toque al pasar la borraba sin querer —el
                  bug reportado—. Cerrar algo sin querer no puede ser lo que pasa
                  por defecto. */}
              <Tocable
                onPress={() => setCierre(null)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={T.general.cerrar}
              >
                <Text style={estilos.resumenCerrar}>✕</Text>
              </Tocable>
            </View>
            <View style={estilos.cifras}>
              <View style={estilos.cifra}>
                <Text style={estilos.cifraNumero}>{cierre.minutos}</Text>
                <Text style={estilos.etiqueta}>{T.sesion.resumenMinutos}</Text>
              </View>
              {cierre.series > 0 && (
                <View style={estilos.cifra}>
                  <Text style={estilos.cifraNumero}>{cierre.series}</Text>
                  <Text style={estilos.etiqueta}>{T.sesion.resumenSeries(cierre.series)}</Text>
                </View>
              )}
              {/* LOS PASOS DE LA SESIÓN (3.3): el cardio que metiste en el medio.
                  Solo si Health lo sabe y hubo pasos —0 o "no sé" no se muestran. */}
              {cierre.pasos != null && cierre.pasos > 0 && (
                <View style={estilos.cifra}>
                  <Text style={estilos.cifraNumero}>{cierre.pasos.toLocaleString(T.general.locale)}</Text>
                  <Text style={estilos.etiqueta}>{T.sesion.resumenPasos}</Text>
                </View>
              )}
            </View>
            {cierre.porUbicacion && <Text style={estilos.nota}>{T.sesion.resumenSolo}</Text>}
            <SugerenciasDeMarca bloques={cierre.bloques} unidad={perfil.unidad_peso === 'lb' ? 'lb' : 'kg'} />
          </View>
        </>
      ) : registradoHoy ? (
        // El día ya está —casi siempre lo registró la sesión—: lo que queda es
        // sumarle la foto o el peso. Era un renglón de texto que no parecía un
        // botón; ahora es lo mismo que la web. Ver `DiaListo.tsx`.
        <>
          <Surgir demora={160}>
            <DiaListo
              alaFoto={() => setRegistrarAbierto(true)}
              alPeso={() => setPesoAbierto(true)}
              minutos={minutosDeHoy}
            />
          </Surgir>
          {/* VER LO DE HOY, A UN TOQUE (1.2/5.4). El resumen ya no se borra solo;
              y si lo cerraste con la equis —o recargaste—, esto lo vuelve a
              abrir. Solo si hubo entrenamiento con bloques: un día a mano no
              tiene resumen que mostrar. */}
          {bloquesDeHoy && bloquesDeHoy.length > 0 && (
            <Aparece>
            <Tocable
              onPress={() => {
                const series = bloquesDeHoy.reduce((t, b) => t + (b.series ?? 0), 0);
                setCierre({
                  minutos: minutosDeHoy ?? 0,
                  series,
                  porUbicacion: false,
                  deshizoElDia: false,
                  bloques: bloquesDeHoy,
                });
              }}
              hitSlop={8}
              style={estilos.verResumen}
            >
              <View style={estilos.subrayado}>
                <Text style={estilos.verResumenTexto}>{T.inicio.verResumen}</Text>
              </View>
            </Tocable>
            </Aparece>
          )}
          {/* Y ACÁ SE INSISTE CON EL PUNTO DEL GIMNASIO: pegado al día que se
              acaba de anotar a mano, que es el único momento en que la oferta
              se puede demostrar en vez de explicar. Tres veces como mucho, una
              por día; la regla está en `nucleo/insistirGimnasio.ts`. */}
          {insistirGimnasio && (
            <Aparece>
            <InsistirGimnasio
              alMarcar={() => {
                irAPestana('ajustes');
                pedirResaltarGimnasio();
              }}
            />
            </Aparece>
          )}
        </>
      ) : (
        // ABAJO, SOBRE EL PLANETA (2/11): el botón se apoya en el horizonte, y arriba queda el cielo.
        <Entra orden={5} style={estilos.alFondo}>
          <Tocable style={estilos.solido} hundir={0.97} onPress={() => setRegistrarAbierto(true)}>
            <FondoOctogonal relleno={C.claro} luz={C.claro} />
            <Text style={estilos.textoSolido}>{sinNada ? T.inicio.registrarPrimerDia : T.inicio.registrarDia}</Text>
          </Tocable>
          {/* PEGADO AL PRINCIPAL, como en la web: el peso NO pasa por registrar
              el día —pesarse no es haber ido al gimnasio— pero tiene que poder
              anotarse cualquier día, entrenes o no. */}
          <Fantasma texto={T.peso.anotarPeso} alTocar={() => setPesoAbierto(true)} />
        </Entra>
      )}

      <PesoHoja
        visible={pesoAbierto}
        unidad={perfil.unidad_peso === 'lb' ? 'lb' : 'kg'}
        alCerrar={() => setPesoAbierto(false)}
        alGuardar={cargar}
      />

      <RegistrarDia
        visible={registrarAbierto}
        racha={perfil.racha_actual}
        // El día de hoy, sea de gimnasio o de descanso, como en la web. Con el
        // filtro de "no descanso", un día marcado 'Descansé' abría la hoja como
        // si no existiera: decía "Registrar día" en vez de "Sumar al día".
        logId={logs.find((l) => l.fecha === hoy)?.id ?? null}
        visibilidadDefault={perfil.visibilidad_default}
        alCerrar={() => setRegistrarAbierto(false)}
        alConfirmar={(r) => {
          setRegistrarAbierto(false);
          setMarcadoOptimista(hoy); // el día se marca YA; el número y el rango esperan al servidor
          cargar();
          if (r) setSubida(subidaDeRango(rachaVista.current, r.racha));
        }}
      />

      {/* No sale con una sesión andando, igual que en la web: aparece al
          terminarla. Contestar la ventana en medio de una serie no es el
          momento. */}
      {/* SUBISTE DE RANGO. Va antes que cualquier otra ventana: si el mismo
          dia se salvo la racha y ademas se subio de rango, lo que hay que
          contar es el rango. */}
      {subida && (
        <SubidaRango
          rangoAntes={subida.antes}
          rangoDespues={subida.despues}
          planeta={planeta}
          racha={perfil.racha_actual}
          alCerrar={() => {
            // Vista: no vuelve a salir al abrir la app.
            void guardarRangoFestejado(perfil.id, subida.despues);
            setSubida(null);
          }}
        />
      )}

      {preguntaRutina && <VentanaRutina pregunta={preguntaRutina} alCerrar={() => setPreguntaRutina(null)} />}

      {vidaUsada && !sesion.estado.corriendo && (
        <RachaSalvada
          dias={vidaUsada.dias}
          quedan={vidaUsada.quedan}
          total={vidaUsada.total}
          tope={vidaUsada.tope}
          semana={semanaDe(vidaUsada.dias[vidaUsada.dias.length - 1])}
          rango={numeroDeRango(racha)}
          alUsada={() => {
            const h = { fechas: vidaUsada.dias, dia: hoyISO() };
            setHelada(h);
            void plataforma.almacenamiento.guardar(CLAVE_VIDA_HELADA, JSON.stringify(h));
          }}
          // "FUI, CORREGÍ EL DÍA" (18/10): el mismo registro que "Fui" en Corregir días, para
          // cada día del aviso. La vida no se devuelve aparte: un día con "Fui" ya no la
          // cuenta como usada (migración 84), y devolverla además sería sumar una de más.
          alCorregir={async () => {
            for (const fecha of vidaUsada.dias) {
              const r = await corregirDia(supabase, perfil.id, fecha, 'fui');
              if (r.error) return false;
            }
            await cargar();
            return true;
          }}
          alGuardar={async () => {
            // Devolver y volver a evaluar la pérdida van juntos en la base.
            const { data, error } = await supabase.rpc('devolver_impulsos', { p_fechas: vidaUsada.dias });
            if (error || !data) return false;
            await cargar();
            return true;
          }}
          // MOSTRARLA ES LO QUE ANOTA (16/10, a pedido): antes anotaba "Entendido", y
          // escondida por un entrenamiento en marcha volvía al terminar.
          alMostrar={() => {
            vidaMostrada.current = true;
            const dias = vidaUsada.dias;
            void (async () => {
              const hasta = hastaDondeVisto(dias, await plataforma.almacenamiento.leer(CLAVE_VIDA_VISTA));
              if (hasta) await plataforma.almacenamiento.guardar(CLAVE_VIDA_VISTA, hasta);
            })();
          }}
          alCerrar={() => {
            vidaMostrada.current = false;
            setVidaUsada(null);
          }}
        />
      )}

      {sinEmpezar !== null && !sesion.estado.descanso && (
        <Descanso
          visible
          vivo={{ fin: 0, duracion: sinEmpezar }}
          acento={acentoDelDescanso}
          sinEmpezar={{
            alElegir: setSinEmpezar,
            alEmpezar: () => {
              const elegida = sinEmpezar;
              setSinEmpezar(null);
              setDescansoAbierto(true);
              void sesion.descansarSuelto(elegida);
            },
          }}
          alReiniciar={() => {}}
          alSaltar={() => setSinEmpezar(null)}
          alOcultar={() => setSinEmpezar(null)}
          alSumar={() => {
            setSinEmpezar(null);
            void sesion.serieHecha();
          }}
        />
      )}

      {sesion.estado.descanso && (
        <Descanso
          visible={descansoAbierto}
          vivo={sesion.estado.descanso}
          acento={acentoDelDescanso}
          alReiniciar={sesion.reiniciarDescanso}
          alSaltar={() => {
            setDescansoAbierto(false);
            sesion.cerrarDescanso();
          }}
          alOcultar={() => setDescansoAbierto(false)}
          alSumar={sesion.serieHecha}
        />
      )}
    </ScrollView>
    </View>
  );
}

/** Las vidas, las mismas al lado del número entrenando y abajo de él en reposo. */
function VidasDeInicio({ impulsos }: { impulsos: Parameters<typeof modosDeLasVidas>[0] }) {
  useTema();
  return (
    <View style={estilos.impulsos} testID="vidas-inicio" accessible accessibilityLabel={T.impulso.titulo}>
      {modosDeLasVidas(impulsos).map((modo, i) => (
        <EstrellaQueTitila key={i} indice={i} modo={modo} tam={18} />
      ))}
    </View>
  );
}

const estilos = conTema(() => StyleSheet.create({
  // Transparente: el fondo lo dibuja `FondoRaiz`, detrás de todas las
  // pestañas. Un color acá lo taparía.
  raiz: { flex: 1 },
  // Transparente: detrás está el fondo, que ya pinta el color de base.
  pantalla: { flexGrow: 1, padding: 24, paddingTop: 64, paddingBottom: 44 },
  centrado: { flex: 1, backgroundColor: C.fondo, alignItems: 'center', justifyContent: 'center', gap: 16 },
  // FLEXIBLE Y CON MINIMO: cede el nombre, nunca la fila entera. Ver el
  // comentario de la cabecera.
  yo: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, minWidth: 96 },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  usuario: { color: C.tinta, fontSize: 16, fontWeight: '600', letterSpacing: -0.1, flexShrink: 1 },
  etiqueta: { ...R.etiqueta },
  racha: { color: C.claro, fontSize: 92, fontWeight: '300', lineHeight: 100, fontFamily: L.racha, letterSpacing: -2 },

  // El renglón de pasos: tabular para que el número no baile, tenue y con aire
  // arriba (bajo el número de la racha) y abajo (antes de la semana).
  pasos: { color: C.apagado, fontSize: 13, marginTop: 14, fontFamily: L.dato },

  // De lado a lado, puntos sueltos a la altura del día más grande que pueda haber.
  tira: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 26, marginTop: 26 },
  // Pegada a las vidas, como en el aviso: se leen juntas.
  tiraBajoVidas: { marginTop: 14 },
  alFondo: { marginTop: 'auto' },
  // Pegado a «Ver lista» y «Editar la rutina» (5/11, a pedido). El que baja con el globo del + a la vista es «Editar la rutina».
  filaTerminar: { flexDirection: 'row', gap: 8, marginTop: 18 },
  terminarAhora: { width: 116, paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  terminarAhoraTexto: { color: C.tinta, fontSize: 15 },
  seguir: { flex: 1, paddingVertical: 15, alignItems: 'center' },

  impulsos: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20 },
  impulsosCompactas: { marginTop: 0 },

  // El fondo lo dibuja `FondoOctogonal`, con las esquinas cortadas (21/10).
  solido: {
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 22,
  },
  apagado: { opacity: DESHABILITADO },
  textoSolido: { color: C.fondo, fontSize: 15, fontWeight: '600' },
  // `vacio` ya era el punto apagado de la tira de la semana: este es otro.
  sinNada: { marginTop: 26, marginBottom: 10, gap: 6 },
  vacioTitulo: { color: C.tinta, fontSize: 20, fontWeight: '300' },
  vacioPie: { color: C.sub, fontSize: 14, lineHeight: 20 },
  aviso: { color: C.sub, fontSize: 13, marginTop: 20, textAlign: 'center', lineHeight: 19, alignSelf: 'center', backgroundColor: C.placa, borderRadius: 999, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 4 },
  error: { color: C.error, fontSize: 13, textAlign: 'center' },
  enlace: { color: C.sobreMotor, fontSize: 13, ...HALO },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: C.bordeChip,
    backgroundColor: conAlfa(C.negro, 0.28),
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
    minHeight: 36,
  },
  chipTexto: { color: C.claro, fontSize: 13, fontFamily: L.dato },
  chipPalabra: { color: C.claro, fontSize: 13, fontWeight: '500' },
  latido: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.claro, ...luz(C.claro, 0.9, 3) },
  // No se achica: los dos chips son numeros y un numero cortado no se lee.
  sesionViva: { flexDirection: 'row', gap: 8, flexShrink: 0 },
  lugarDelChip: { flexShrink: 0 },
  chipListo: { backgroundColor: C.claro, borderColor: C.claro, ...luz(C.claro, 0.4, 6) },
  chipTextoListo: { color: C.fondo },

  sesion: { marginTop: 16 },
  // Por encima de lo que viene después: el globito del + flota debajo del + y no puede quedar tapado.
  bloqueEntra: { zIndex: 2, elevation: 2 },
  crono: { color: C.tinta, fontSize: 44, fontWeight: '300', fontFamily: L.dato, marginTop: 4 },
  nota: { ...R.nota, marginTop: 8  },
  pregunta: { color: C.sub, fontSize: 14, lineHeight: 20, marginTop: 24 },
  preguntaFuerte: { color: C.tinta, fontWeight: '600' },

  // MAS CHICO QUE ANTES (25/9): era marginTop 34 y 22 de alto con el numero
  // en 40. Es un premio, se lee una vez, y arriba de el va lo que queda por
  // hacer.
  resumen: {
    marginTop: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderColor: C.linea,
  },
  resumenCabe: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  resumenTitulo: { color: C.tinta, fontSize: 14, fontWeight: '500' },
  resumenCerrar: { color: C.sub, fontSize: 16, paddingHorizontal: 4 },
  cifras: { flexDirection: 'row', gap: 28, marginTop: 8 },
  cifra: { alignItems: 'flex-start' },
  cifraNumero: { color: C.claro, fontSize: 26, fontWeight: '300', fontFamily: L.dato, letterSpacing: -1 },
  // "Ver lo que hiciste hoy": tenue, debajo de los botones de foto/peso.
  verResumen: { paddingVertical: 10, marginTop: 2, alignSelf: 'flex-start' },
  verResumenTexto: { color: C.sobreMotor, fontSize: 13, ...HALO },
  subrayado: { paddingBottom: 3, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: conAlfa(C.sobreMotor, 0.45), backgroundColor: C.placa },
}));
