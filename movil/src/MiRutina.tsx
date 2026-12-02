import { useCallback, useEffect, useRef, useState } from 'react';
import { eventos, EJERCICIOS_CAMBIO, RUTINA_CAMBIO } from '@compartido/eventos';
import { Animated, StyleSheet, View } from 'react-native';
import type { Ejercicio } from '@nucleo/tipos';
import {
  agregarEjercicio,
  cambiarCantidad,
  hayAlgo,
  marcarDescanso,
  pegarDia,
  nombreNuevo,
  quitarEjercicio,
  semanaVacia,
  moverEjercicio,
  siguienteObjetivo,
  ORDEN_SEMANA,
  type DiaDeSemana,
  type Rutina,
} from '@nucleo/rutinas';
import { T } from '@nucleo/textos';
import { disponible } from '@nucleo/esquema';
import { useVersionDelEsquema } from '@compartido/esquema';
import { nombreVisible } from '@nucleo/propios';
import { miId } from '@compartido/quienSoy';
import { precargarRutina, rutinaPrecargada } from '@compartido/rutinaPrecargada';
import {
  activarRutina,
  borrarRutina,
  cargarMisRutinas,
  cargarRutinaParaVer,
  guardarRutina,
  hayRutinasGuardadas,
  type CatalogoDeRutina,
} from '@compartido/rutinas';
import { supabase } from './supabase';
import RutinaPlegada from './RutinaPlegada';
import FilasArrastrables from './FilasArrastrables';
import SelectorEjercicio from './SelectorEjercicio';
import { C, conTema } from './colores';
import { useTema } from './useTema';
import Aparece from './Aparece';
import GloboPrimeraVez from './GloboPrimeraVez';
import { copiarDiaAlPortapapeles, useDiaCopiado } from './portapapelesDeDia';
import { Text, TextInput, TextoAnimado } from './Texto';
import Surgir from './Surgir';
import { LLEGA, sinMovimiento } from './movimiento';
import { L } from './fuentes';
import { Fantasma, R } from './roles';
import Tocable from './Tocable';

/**
 * TU RUTINA, EN STATS (14/10). Se mira, se edita, se copia y se pega antes de ir
 * al gimnasio: la rutina deja de armarse solo entrenando.
 *
 * Varias rutinas guardadas y una activa. Con la base anterior a la 75 se ve la
 * deducida del historial, sin editar.
 *
 * CADA CAMBIO SE GUARDA EN EL ACTO y, si la base no contesta, se vuelve atrás y
 * se dice: es una pantalla para planificar, no para el subsuelo.
 */
/** Los nombres, grupos y cómo se mide cada ejercicio, para dibujar la rutina. */
function catalogoDe(filas: Ejercicio[]): CatalogoDeRutina {
  return new Map((filas as (Ejercicio & { mide?: string | null })[]).map((e) => [e.id, { nombre: e.nombre, grupo: e.grupo ?? null, mide: e.mide === 'tiempo' ? 'tiempo' : 'series' }]));
}

export default function MiRutina({
  visible,
  alArrastrar,
  abrirHoy = false,
  soloElDia = false,
}: {
  visible: boolean;
  /** Para que la pantalla apague su scroll mientras se arrastra un ejercicio. */
  alArrastrar?: (si: boolean) => void;
  abrirHoy?: boolean;
  /**
   * UN DÍA SOLO, PARA EDITARLO EN MEDIO DEL ENTRENAMIENTO (22/11, a pedido): los siete días arriba para elegir (abre
   * en hoy) y, abajo, los ejercicios de ese día de la rutina activa. Sin las otras rutinas, el nombre ni copiar y pegar.
   */
  soloElDia?: boolean;
}) {
  useTema();
  // El chip de las repeticiones objetivo, con la migración 95.
  const conObjetivo = disponible('distanciaYObjetivo', useVersionDelEsquema());
  // Dónde está el nombre del entrenamiento, para que el globito de la rutina salga de él.
  const [nombreEn, setNombreEn] = useState({ x: 0, ancho: 0 });
  // CON LO QUE YA PIDIÓ STATS (21/10): se dibuja de una, sin aparecer de golpe después.
  const [guardadas, setGuardadas] = useState<boolean | null>(() => rutinaPrecargada()?.hay ?? null);
  const [rutinas, setRutinas] = useState<Rutina[]>(() => rutinaPrecargada()?.mias ?? []);
  const [deducida, setDeducida] = useState<DiaDeSemana[] | null>(() => rutinaPrecargada()?.deducida ?? null);
  const [sel, setSel] = useState<string | null>(() => {
    const mias = rutinaPrecargada()?.mias;
    return (mias?.find((r) => r.activa) ?? mias?.[0])?.id ?? null;
  });
  const [editando, setEditando] = useState(false);
  const [diaSolo, setDiaSolo] = useState(() => new Date().getDay());
  const [catalogo, setCatalogo] = useState<CatalogoDeRutina>(() => catalogoDe(rutinaPrecargada()?.ejercicios ?? []));
  const [lista, setLista] = useState<Ejercicio[]>(() => rutinaPrecargada()?.ejercicios ?? []);
  const [eligiendoPara, setEligiendoPara] = useState<number | null>(null);
  // COPIAR UN DÍA (16/10): se copia y se pega en otro, de esta rutina o de otra (ver `portapapelesDeDia`).
  const copiado = useDiaCopiado();
  const [recienCopiado, setRecienCopiado] = useState<{ rutina: string; dia: number } | null>(null);
  const [preguntaPegar, setPreguntaPegar] = useState<number | null>(null);
  const [preguntaBorrar, setPreguntaBorrar] = useState(false);
  const [noCargo, setNoCargo] = useState(() => {
    const p = rutinaPrecargada();
    return !!p && p.hay && !p.mias;
  });
  // El día con ejercicios que se va a pasar a descanso: se pregunta antes de sacarlos.
  const [preguntaDescanso, setPreguntaDescanso] = useState<number | null>(null);
  const [error, setError] = useState('');

  // EL CATÁLOGO, APARTE (cacería del 15/10): un ejercicio propio nuevo solo necesita
  // su nombre. Volver a traer las rutinas por eso pisaba lo que se acababa de tocar.
  const cargarCatalogo = useCallback(async () => {
    const { data: ejercicios } = await supabase.from('ejercicios').select('*');
    const filas = (ejercicios ?? []) as Ejercicio[];
    setLista(filas);
    setCatalogo(catalogoDe(filas));
  }, []);
  // Cuántos cambios se hicieron: una lectura que salió antes de un toque no lo pisa al llegar.
  const ediciones = useRef(0);
  const creando = useRef(false);

  // Lo mismo que pide Stats antes (`precargarRutina`): si ya está en camino, es ese pedido.
  const cargar = useCallback(async () => {
    const n = ediciones.current;
    const p = await precargarRutina(supabase);
    if (!p) return;
    const mias = p.mias;
    if (mias && ediciones.current === n) {
      setRutinas(mias);
      setSel((s) => (s && mias.some((r) => r.id === s) ? s : (mias.find((r) => r.activa) ?? mias[0])?.id ?? null));
    }
    if (p.deducida) setDeducida(p.deducida);
    setLista(p.ejercicios);
    setCatalogo(catalogoDe(p.ejercicios));
    // RECIÉN AHORA (cacería del 15/10): antes de traer la lista se mostraba "Todavía no hay
    // rutina" con "Armar una de cero" a quien sí tenía, y sin señal quedaba así.
    setNoCargo(p.hay && !mias);
    setGuardadas(p.hay);
  }, []);

  useEffect(() => {
    if (visible) void cargar();
  }, [visible, cargar]);
  // Un ejercicio propio recién agregado tiene que verse con su nombre.
  useEffect(() => eventos.escuchar(EJERCICIOS_CAMBIO, () => void cargarCatalogo()), [cargarCatalogo]);
  // LO QUE SE GUARDA EN OTRO LADO (6/11, bug del gimnasio): «Crear rutina nueva» al terminar
  // guarda con esta pantalla montada atrás, y seguía la lista vieja. Lo que guarda esta misma ya
  // está en pantalla: pedirlo de nuevo pisaría lo recién tocado (cacería del 15/10).
  const propias = useRef(0);
  async function propia<R>(guardar: () => Promise<R>): Promise<R> {
    propias.current++;
    try {
      return await guardar();
    } finally {
      propias.current--;
    }
  }
  useEffect(() => eventos.escuchar(RUTINA_CAMBIO, () => {
    if (propias.current === 0) void cargar();
  }), [cargar]);

  // «EDITAR ESTE DÍA» ES SIEMPRE DE LA ACTIVA (30/11), la que lee la lista: sin ninguna activa abría la primera
  // guardada, que podía ser la copiada de un amigo, y lo que se tocaba ahí no cambiaba la lista.
  const actual = (soloElDia ? rutinas.find((r) => r.activa) : rutinas.find((r) => r.id === sel)) ?? null;

  // EL NOMBRE SE GUARDA TAMBIÉN CON "LISTO" (cacería del 15/10): con el teclado abierto,
  // el campo se desmontaba sin su fin de edición y el nombre nuevo se perdía.
  // Con el id de SU rutina: tocar otra, o crear una, le ponía este nombre a esa (cacería del 15/10).
  const nombreTipeado = useRef<{ id: string; texto: string } | null>(null);
  function guardarNombre() {
    const t = nombreTipeado.current;
    nombreTipeado.current = null;
    const r = t ? rutinas.find((x) => x.id === t.id) : undefined;
    const n = t?.texto.trim();
    if (r && n && n !== r.nombre) void cambiar({ ...r, nombre: n });
  }
  // Y AL SALIR (vuelta 8): Volver o deslizar con el teclado abierto desmonta el campo sin
  // su fin de edición, y lo tipeado se perdía. La última versión, con las rutinas de ahora.
  const guardarAlSalir = useRef(guardarNombre);
  guardarAlSalir.current = guardarNombre;
  useEffect(() => () => guardarAlSalir.current(), []);

  /** Cambia la rutina en pantalla y la guarda; si no se guardó, vuelve atrás. */
  async function cambiar(nueva: Rutina) {
    ediciones.current++;
    const antes = rutinas;
    setRutinas((rs) => rs.map((r) => (r.id === nueva.id ? nueva : r)));
    setError('');
    const id = await propia(() => guardarRutina(supabase, nueva));
    if (!id) {
      setRutinas(antes);
      setError(T.general.noSePudo);
    }
  }

  async function crear(dias: DiaDeSemana[]) {
    // Un segundo toque con la base sin contestar creaba otra igual (vuelta 7 de la cacería).
    if (creando.current) return;
    creando.current = true;
    try {
      setError('');
      const nombre = nombreNuevo(rutinas.map((r) => r.nombre), T.rutina.nombreBase);
      const id = await propia(() => guardarRutina(supabase, { id: null, nombre, dias }));
      if (!id) return setError(T.general.noSePudo);
      await cargar();
      setSel(id);
      setEditando(true);
    } finally {
      creando.current = false;
    }
  }

  async function activar(id: string) {
    setError('');
    if (!(await propia(() => activarRutina(supabase, id, rutinas.find((r) => r.id === id)?.dias)))) return setError(T.general.noSePudo);
    setRutinas((rs) => rs.map((r) => ({ ...r, activa: r.id === id })));
    void cargarMisRutinas(supabase);
  }

  async function borrar(id: string) {
    setPreguntaBorrar(false);
    setError('');
    if (!(await propia(() => borrarRutina(supabase, id)))) return setError(T.general.noSePudo);
    setEditando(false);
    setSel(null);
    await cargar();
  }

  function pegar(hasta: number, modo: 'reemplazar' | 'agregar') {
    if (!actual || !copiado) return;
    setPreguntaPegar(null);
    setRecienCopiado(null);
    void cambiar({ ...actual, dias: pegarDia(actual.dias, hasta, copiado.dia, modo) });
  }

  // Al abrir un día, con o sin editar: copiarlo, y pegar acá lo copiado.
  function accionesDeCopia(d: number) {
    if (!actual) return null;
    const dia = actual.dias[d];
    const esteRecien = recienCopiado?.rutina === actual.id && recienCopiado.dia === d;
    return (
      <View>
        <View style={estilos.acciones}>
          {(dia.ejercicios.length > 0 || dia.descanso) && (
            <Tocable
              testID={`rutina-copiar-dia-${d}`}
              style={[estilos.chico, esteRecien && estilos.chicoActivo]}
              onPress={() => {
                copiarDiaAlPortapapeles(dia, T.rutina.origenDia(T.fechas.diasLargos[d], actual.nombre));
                setRecienCopiado({ rutina: actual.id, dia: d });
                setPreguntaPegar(null);
              }}
            >
              <Text style={estilos.chicoTexto}>{T.rutina.copiarEsteDia}</Text>
            </Tocable>
          )}
          {copiado && !esteRecien && (
            <Tocable
              testID={`rutina-pegar-${d}`}
              style={estilos.chico}
              onPress={() => (dia.ejercicios.length > 0 ? setPreguntaPegar(d) : pegar(d, 'reemplazar'))}
            >
              <Text style={estilos.chicoTexto} numberOfLines={1}>
                {T.rutina.pegarDia(copiado.origen)}
              </Text>
            </Tocable>
          )}
        </View>
        <Aparece visible={!!(esteRecien)}><Text style={estilos.nota}>{T.rutina.diaCopiado}</Text></Aparece>
        {preguntaPegar === d && (
          <Aparece>
          <View style={estilos.pregunta}>
            <Text style={estilos.nota}>{T.rutina.yaTieneEjercicios(T.fechas.diasLargos[d])}</Text>
            <View style={estilos.acciones}>
              <Tocable testID={`rutina-pegar-reemplazar-${d}`} style={estilos.chico} onPress={() => pegar(d, 'reemplazar')}>
                <Text style={estilos.chicoTexto}>{T.rutina.reemplazar}</Text>
              </Tocable>
              <Tocable style={estilos.chico} onPress={() => pegar(d, 'agregar')}>
                <Text style={estilos.chicoTexto}>{T.rutina.agregarAlFinal}</Text>
              </Tocable>
              <Tocable style={estilos.chico} onPress={() => setPreguntaPegar(null)}>
                <Text style={estilos.chicoTexto}>{T.rutina.cancelar}</Text>
              </Tocable>
            </View>
          </View>
          </Aparece>
        )}
      </View>
    );
  }

  // Lo que va adentro de un día abierto mientras se edita.
  function editorDelDia(d: number) {
    if (!actual) return null;
    const dia = actual.dias[d];
    const con = (dias: DiaDeSemana[]) => void cambiar({ ...actual, dias });
    return (
      <View style={estilos.editor}>
        <FilasArrastrables
          testID={`rutina-filas-${d}`}
          filas={dia.ejercicios}
          llave={(e, i) => `${e.ejercicio}-${i}`}
          alto={ALTO_FILA}
          alMover={(desde, hasta) => con(moverEjercicio(actual.dias, d, desde, hasta))}
          alArrastrar={alArrastrar}
          dibujar={(e, i) => (
          <View style={estilos.filaEditable}>
            <Text style={estilos.ejercicio} numberOfLines={1}>
              {nombreVisible(e.ejercicio, catalogo.get(e.ejercicio)?.nombre)}
            </Text>
            <Tocable hitSlop={8} onPress={() => con(cambiarCantidad(actual.dias, d, i, -1))} accessibilityLabel={T.rutina.menos}>
              <Text style={estilos.paso}>−</Text>
            </Tocable>
            <Text style={estilos.cantidad}>{e.minutos !== undefined ? T.rutina.minutos(e.minutos) : T.rutina.series(e.series)}</Text>
            <Tocable hitSlop={8} onPress={() => con(cambiarCantidad(actual.dias, d, i, 1))} accessibilityLabel={T.rutina.mas}>
              <Text style={estilos.paso}>+</Text>
            </Tocable>
            {/* LAS REPETICIONES OBJETIVO (21/10, migración 95): contra esto mira el aviso de subir el peso. */}
            {e.minutos === undefined && conObjetivo && (
              <Tocable testID={`rutina-objetivo-${d}-${i}`} hitSlop={6} onPress={() => con(siguienteObjetivo(actual.dias, d, i))} accessibilityLabel={T.rutina.objetivo(e.reps)}>
                <Text style={[estilos.objetivo, e.reps === undefined && estilos.objetivoVacio]}>{e.reps ? `×${e.reps}` : '×–'}</Text>
              </Tocable>
            )}
            <Tocable hitSlop={8} onPress={() => con(quitarEjercicio(actual.dias, d, i))} accessibilityLabel={T.rutina.quitar}>
              <Text style={estilos.quitar}>✕</Text>
            </Tocable>
          </View>
          )}
        />
        <View style={estilos.acciones}>
          {!dia.descanso && (
            <Tocable testID={`rutina-agregar-${d}`} style={estilos.chico} onPress={() => setEligiendoPara(d)}>
              <Text style={estilos.chicoTexto}>{T.rutina.agregarEjercicio}</Text>
            </Tocable>
          )}
          <Tocable
            testID={`rutina-descanso-${d}`}
            style={[estilos.chico, dia.descanso && estilos.chicoActivo]}
            onPress={() => (!dia.descanso && dia.ejercicios.length > 0 ? setPreguntaDescanso(d) : con(marcarDescanso(actual.dias, d, !dia.descanso)))}
          >
            <Text style={estilos.chicoTexto}>{T.rutina.diaDeDescanso}</Text>
          </Tocable>
        </View>
        {!soloElDia && accionesDeCopia(d)}
        {preguntaDescanso === d && (
          <Aparece>
          <View style={estilos.pregunta}>
            <Text style={estilos.nota}>{T.rutina.descansoPregunta(T.fechas.diasLargos[d])}</Text>
            <View style={estilos.acciones}>
              <Tocable
                testID={`rutina-descanso-si-${d}`}
                style={estilos.chico}
                onPress={() => {
                  setPreguntaDescanso(null);
                  con(marcarDescanso(actual.dias, d, true));
                }}
              >
                <Text style={estilos.chicoTexto}>{T.rutina.diaDeDescanso}</Text>
              </Tocable>
              <Tocable style={estilos.chico} onPress={() => setPreguntaDescanso(null)}>
                <Text style={estilos.chicoTexto}>{T.rutina.cancelar}</Text>
              </Tocable>
            </View>
          </View>
          </Aparece>
        )}
      </View>
    );
  }

  // El día solo: las píldoras de la semana (el punto marca hoy) y el editor de siempre para el elegido.
  function elDiaSolo() {
    const hoy = new Date().getDay();
    return (
      <View testID="editar-este-dia">
        <View style={estilos.acciones}>
          {ORDEN_SEMANA.map((d) => (
            <Tocable
              key={d}
              testID={`dia-solo-${d}`}
              style={[estilos.chip, d === diaSolo && estilos.chipElegido]}
              onPress={() => setDiaSolo(d)}
              accessibilityRole="button"
              accessibilityState={{ selected: d === diaSolo }}
              accessibilityLabel={T.fechas.diasLargos[d]}
            >
              {d === hoy && <View style={estilos.puntoActiva} />}
              <Text style={[estilos.chipTexto, d === diaSolo && estilos.chipTextoElegido]}>{T.fechas.diasCortos[d]}</Text>
            </Tocable>
          ))}
        </View>
        <Text testID="dia-solo-nombre" style={estilos.diaSolo}>{T.fechas.diasLargos[diaSolo]}</Text>
        {actual ? (
          editorDelDia(diaSolo)
        ) : guardadas ? (
          <View style={estilos.acciones}>
            <Tocable testID="rutina-armar" style={estilos.chico} onPress={() => void crear(semanaVacia())}>
              <Text style={estilos.chicoTexto}>{T.rutina.armarNueva}</Text>
            </Tocable>
          </View>
        ) : (
          <Text style={estilos.nota}>{T.rutina.vacia}</Text>
        )}
      </View>
    );
  }

  if (guardadas === null) return null;
  if (noCargo) {
    return (
      <View testID="mi-rutina">
        <Text style={estilos.seccion}>{T.rutina.titulo}</Text>
        <Text style={estilos.nota}>{T.inicio.noCargo}</Text>
        <Tocable testID="rutina-reintentar" style={estilos.chico} onPress={() => void cargar()}>
          <Text style={estilos.chicoTexto}>{T.inicio.reintentar}</Text>
        </Tocable>
      </View>
    );
  }

  return (
    <View testID="mi-rutina">
      {!soloElDia && <TituloQueLlega />}

      {!soloElDia && guardadas && rutinas.length > 0 && (
        <Surgir demora={90}>
        <View style={estilos.acciones}>
          {rutinas.map((r) => (
            <Tocable
              key={r.id}
              testID="rutina-elegir"
              style={[estilos.chip, r.id === sel && estilos.chipElegido]}
              onPress={() => {
                if (editando) guardarNombre();
                setSel(r.id);
                setEditando(false);
              }}
            >
              {/* LA ACTIVA LLEVA UN PUNTO ADELANTE (15/10): el " ·" pegado atrás del nombre se leía como un error. */}
              {r.activa && <View testID="rutina-activa-punto" style={estilos.puntoActiva} />}
              <Text style={[estilos.chipTexto, r.id === sel && estilos.chipTextoElegido]}>{r.nombre}</Text>
            </Tocable>
          ))}
          {rutinas.length < 10 && (
            <Tocable
              testID="rutina-nueva"
              style={estilos.chip}
              onPress={() => {
                if (editando) guardarNombre();
                void crear(semanaVacia());
              }}
            >
              <Text style={estilos.chipTexto}>{T.rutina.nueva}</Text>
            </Tocable>
          )}
        </View>
        </Surgir>
      )}

      {soloElDia ? (
        elDiaSolo()
      ) : actual ? (
        <>
          <Surgir demora={150}>
          <View style={estilos.barra}>
            {editando ? (
              <TextInput
                style={estilos.nombre}
                onLayout={(e) => setNombreEn({ x: e.nativeEvent.layout.x, ancho: e.nativeEvent.layout.width })}
                defaultValue={actual.nombre}
                maxLength={40}
                onChangeText={(texto) => (nombreTipeado.current = { id: actual.id, texto })}
                onEndEditing={guardarNombre}
              />
            ) : (
              <Text style={estilos.estado}>{actual.activa ? T.rutina.activa : ''}</Text>
            )}
            {!actual.activa && !editando && (
              <Tocable testID="rutina-usar" style={estilos.chico} onPress={() => void activar(actual.id)}>
                <Text style={estilos.chicoTexto}>{T.rutina.usarEsta}</Text>
              </Tocable>
            )}
            <Fantasma
              testID="rutina-editar"
              texto={editando ? T.rutina.listo : T.rutina.editar}
              alTocar={() => {
                if (editando) guardarNombre();
                setEditando(!editando);
              }}
            />
          </View>
          </Surgir>
          {/* EL GLOBITO DE LA RUTINA (15/10), saliendo del nombre del entrenamiento
              ("Entrenamiento 1" por defecto), la primera vez que se edita. */}
          {editando && nombreEn.ancho > 0 && (
            <GloboPrimeraVez cual="rutina" colaX={nombreEn.x + nombreEn.ancho * 0.75} alinear="centro" vistoAlMostrar>
              {T.globos.rutina}
            </GloboPrimeraVez>
          )}
          <RutinaPlegada
            dias={actual.dias}
            catalogo={catalogo}
            // Fuera de editar, la lista del día sola (19/10): copiar y pegar quedan en Editar.
            abajoDelDia={editando ? editorDelDia : undefined}
            // Se abre el de hoy. Si hoy no hay nada, el próximo que tenga algo: con hoy vacío, la
            // rutina quedaba sin un ejercicio a la vista (20/10).
            abiertoAlEmpezar={abrirHoy ? diaParaAbrir(actual.dias) : undefined}
            llega
            testID="rutina-guardada"
          />
          {editando && (
            <View style={estilos.pregunta}>
              {preguntaBorrar ? (
                <>
                  <Text style={estilos.nota}>{T.rutina.borrarPregunta(actual.nombre)}</Text>
                  <View style={estilos.acciones}>
                    <Tocable style={estilos.chico} onPress={() => void borrar(actual.id)}>
                      <Text style={[estilos.chicoTexto, { color: C.error }]}>{T.rutina.borrar}</Text>
                    </Tocable>
                    <Tocable style={estilos.chico} onPress={() => setPreguntaBorrar(false)}>
                      <Text style={estilos.chicoTexto}>{T.rutina.cancelar}</Text>
                    </Tocable>
                  </View>
                </>
              ) : (
                <Tocable onPress={() => setPreguntaBorrar(true)}>
                  <Text style={estilos.borrar}>{T.rutina.borrar}</Text>
                </Tocable>
              )}
            </View>
          )}
        </>
      ) : deducida && hayAlgo(deducida) ? (
        <>
          <Text style={estilos.nota}>{T.rutina.deducida}</Text>
          <RutinaPlegada dias={deducida} catalogo={catalogo} soloConAlgo abiertos testID="rutina-deducida" />
          {guardadas && (
            <View style={estilos.acciones}>
              <Tocable testID="rutina-guardar-deducida" style={estilos.chico} onPress={() => void crear(deducida)}>
                <Text style={estilos.chicoTexto}>{T.rutina.guardarDeducida}</Text>
              </Tocable>
              <Tocable style={estilos.chico} onPress={() => void crear(semanaVacia())}>
                <Text style={estilos.chicoTexto}>{T.rutina.armarNueva}</Text>
              </Tocable>
            </View>
          )}
        </>
      ) : (
        <>
          <Text style={estilos.nota}>{T.rutina.vacia}</Text>
          {guardadas && (
            <View style={estilos.acciones}>
              <Tocable testID="rutina-armar" style={estilos.chico} onPress={() => void crear(semanaVacia())}>
                <Text style={estilos.chicoTexto}>{T.rutina.armarNueva}</Text>
              </Tocable>
            </View>
          )}
        </>
      )}
      {!!error && <Text style={estilos.error}>{error}</Text>}

      <SelectorEjercicio
        visible={eligiendoPara !== null}
        ejercicios={lista}
        valor={null}
        alElegir={(id, mide) => {
          const d = eligiendoPara;
          setEligiendoPara(null);
          if (!id || d === null || !actual) return;
          // El catálogo primero; uno recién creado todavía no está y trae cómo se mide.
          void cambiar({ ...actual, dias: agregarEjercicio(actual.dias, d, id, (catalogo.get(id)?.mide ?? mide) === 'tiempo') });
        }}
        alCerrar={() => setEligiendoPara(null)}
      />
    </View>
  );
}

// Todas las filas del editor miden lo mismo: así el arrastre sabe sobre cuál está el dedo.
const ALTO_FILA = 44;

function diaParaAbrir(dias: DiaDeSemana[]) {
  const hoy = new Date().getDay();
  for (let i = 0; i < 7; i++) {
    const d = (hoy + i) % 7;
    if (dias[d]?.ejercicios.length) return d;
  }
  return hoy;
}

/** El título entra abriéndose (2/11): las letras se juntan hasta su lugar. */
function TituloQueLlega() {
  useTema();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let vivo = true;
    void sinMovimiento().then((quieto) => {
      if (!vivo) return;
      if (quieto) return t.setValue(1);
      // Por JS: el espacio entre letras no va por el motor nativo.
      Animated.timing(t, { toValue: 1, duration: 620, easing: LLEGA, useNativeDriver: false }).start();
    });
    return () => {
      vivo = false;
    };
  }, [t]);
  return <TextoAnimado style={[estilos.seccion, { opacity: t, letterSpacing: t.interpolate({ inputRange: [0, 1], outputRange: [4.4, 2] }) }]}>{T.rutina.titulo}</TextoAnimado>;
}

const estilos = conTema(() => StyleSheet.create({
  seccion: { ...R.etiqueta, marginTop: 34, marginBottom: 10  },
  nota: { ...R.nota, marginBottom: 8  },
  error: { color: C.error, fontSize: 13, marginTop: 8 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: C.lineaFuerte, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  puntoActiva: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.claro },
  chipElegido: { borderColor: C.tinta },
  chipTexto: { color: C.sub, fontSize: 13 },
  chipTextoElegido: { color: C.tinta },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, marginBottom: 4 },
  estado: { flex: 1, color: C.apagado, fontSize: 12 },
  nombre: { flex: 1, color: C.tinta, fontSize: 15, borderBottomWidth: 1, borderBottomColor: C.lineaFuerte, paddingVertical: 4 },
  chico: { borderWidth: 1, borderColor: C.lineaFuerte, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10 },
  chicoActivo: { borderColor: C.tinta },
  chicoTexto: { color: C.tinta, fontSize: 13 },
  editor: { paddingBottom: 12 },
  diaSolo: { ...R.etiqueta, marginTop: 10, marginBottom: 2 },
  filaEditable: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  ejercicio: { flex: 1, color: C.sub, fontSize: 14 },
  cantidad: { color: C.tinta, fontSize: 13, minWidth: 58, textAlign: 'center', fontFamily: L.dato },
  objetivo: { color: C.tinta, fontSize: 13, minWidth: 30, textAlign: 'center', fontFamily: L.dato },
  objetivoVacio: { color: C.apagado },
  paso: { color: C.tinta, fontSize: 18, width: 20, textAlign: 'center' },
  quitar: { color: C.apagado, fontSize: 14, width: 20, textAlign: 'center' },
  pregunta: { marginTop: 8 },
  borrar: { color: C.apagado, fontSize: 13, marginTop: 10 },
}));
