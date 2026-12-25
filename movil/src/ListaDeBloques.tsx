import { useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import type { EstadoBloques } from '@nucleo/bloques';
import type { Ejercicio } from '@nucleo/tipos';
import type { Unidad } from '@nucleo/peso';
import { cargaVigente, llevaNumero, type Carga } from '@nucleo/carga';
import { useEnVuelo } from '@compartido/useEnVuelo';
import { T } from '@nucleo/textos';
import { nombreVisible } from '@nucleo/propios';
import { agregarEjercicio, cambiarEnLaLista, semanaVacia, type EjercicioDelDia } from '@nucleo/rutinas';
import { guardarListaEnLaRutina, guardarSoloHoy } from '@compartido/rutinas';
import { supabase } from './supabase';
import { useListaDeHoy } from './useListaDeHoy';
import FilasArrastrables from './FilasArrastrables';
import Interruptor from './Interruptor';
import Hoja from './Hoja';
import { nuevaEnCadaApertura } from './hojaNueva';
import CampoPeso from './CampoPeso';
import EtiquetaDeCarga from './EtiquetaDeCarga';
import SelectorEjercicio from './SelectorEjercicio';
import { C, conTema } from './colores';
import { useTema } from './useTema';
import { Text } from './Texto';
import { L } from './fuentes';
import { Fantasma, R } from './roles';
import Tocable from './Tocable';
import FondoOctogonal from './FondoOctogonal';

// Todas las filas miden lo mismo: así el arrastre sabe sobre cuál está el dedo.
const ALTO_FILA = 48;

/**
 * LA LISTA DE HOY (22/11, a pedido; antes «Ver lista»): lo hecho y cómo corregirlo, y lo que sigue de la rutina de hoy.
 * Lo hecho es la misma hoja que la web: cada bloque cerrado con su − y su +, quitarlo pregunta, y los pesos de cada
 * serie se corrigen de a uno. El bloque en curso se ve pero sus series se tocan afuera.
 *
 * LO QUE SIGUE SE CAMBIA ACÁ MISMO (G1 de la galería 35, elegida el 30/11; antes «Editar este día» abría otro editor):
 * ⋯ en cada uno, y se arrastra solo desde los puntos. Cada cambio se guarda en el momento y vale SOLO HOY: no se pierde
 * si la app se cierra, y la sesión ya lo sigue. El interruptor, que aparece al cambiar algo, lo pasa a la rutina al
 * tocar «Listo». Las series y los otros días se editan en Stats.
 *
 * Y el ejercicio de un bloque cerrado se corrige tocando su nombre (18/9): las
 * series y sus pesos se quedan, cambia de qué fueron. El selector va ADENTRO
 * de esta hoja: en iOS un modal solo se presenta encima de otro si está dentro
 * de su contenido.
 */
function ListaDeBloques({
  visible,
  estado,
  ejercicios,
  unidad,
  anotarPeso,
  conCarga,
  alCorregirPeso,
  alCorregirCarga,
  alCorregirEjercicio,
  alTocar,
  alHacerAhora,
  alArmarRutina,
  alCerrar,
}: {
  visible: boolean;
  estado: EstadoBloques;
  ejercicios: Ejercicio[];
  unidad: Unidad;
  anotarPeso: boolean;
  conCarga: boolean;
  alCorregirPeso: (indice: number, serie: number, kg: number | null) => void;
  alCorregirCarga: (indice: number, c: Carga) => void;
  alCorregirEjercicio: (indice: number, id: string, cargaQueSeVeia?: Carga) => void;
  alTocar: (indice: number, delta: number | 'quitar') => void;
  /** Pasar a ese ejercicio: si hay uno empezado, lo cierra. */
  alHacerAhora: (e: EjercicioDelDia) => void;
  /** Sin rutina activa no hay nada que cambiar acá: lleva a armarla. */
  alArmarRutina: () => void;
  alCerrar: () => void;
}) {
  useTema();
  // El bloque que está por quitarse, POR IDENTIDAD (su id) y no por índice: el
  // índice se corre si la lista cambia entre "✕" y "Sí". `i:<n>` es el respaldo
  // para bloques de una caché vieja sin id.
  const [porQuitar, setPorQuitar] = useState<string | null>(null);
  const claveDe = (b: { id?: string }, i: number) => b.id ?? 'i:' + i;
  // Quitar POR IDENTIDAD, con traba. Dos motivos, el mismo arreglo:
  //  - doble-tap en "Sí": sin traba, quitaba el bloque y después un vecino,
  //    porque la lista ya se había corrido y el índice apuntaba a otro (A6);
  //  - la lista cambia debajo (otro cierre, una recarga de la base) entre "✕" y
  //    "Sí": el índice guardado quedaba stale y borraba el bloque equivocado.
  // Se resuelve el índice ACTUAL desde el id al momento de quitar; si el bloque
  // ya no está, no se borra nada. La clave de la traba es el id, así el repetido
  // se ignora pero quitar dos bloques distintos seguidos NO se pisa.
  // LO TECLEADO SIN CONFIRMAR NO SE PIERDE AL CERRAR (4/10). El campo confirma
  // cuando pierde el foco, y tocar "Listo" o el fondo no se lo saca: la hoja se
  // desmontaba con el número nuevo a la vista y la serie quedaba con el viejo.
  const sinConfirmar = useRef<(() => void) | null>(null);
  const { conRutina, total, pendientes: loQueSigue, hechos } = useListaDeHoy(estado, visible);
  const [abierta, setAbierta] = useState<string | null>(null);
  // Qué se está eligiendo: uno para agregar, o el que reemplaza a `cambia`.
  const [eligiendo, setEligiendo] = useState<{ cambia: string | null } | null>(null);
  const [cambio, setCambio] = useState<{ cuantos: number; aviso: string; antes: EjercicioDelDia[] | null }>({ cuantos: 0, aviso: '', antes: null });
  const [paraSiempre, setParaSiempre] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  // Con `hechos` adelante: el bloque propone lo que viene después de lo último que se hizo.
  async function aplicar(nuevos: EjercicioDelDia[], aviso: string) {
    setAbierta(null);
    setError('');
    if (!(await guardarSoloHoy([...hechos, ...nuevos]))) return setError(T.general.noSePudo);
    setCambio((c) => ({ cuantos: c.cuantos + 1, aviso, antes: loQueSigue }));
  }
  async function deshacer() {
    if (!cambio.antes) return;
    setError('');
    if (!(await guardarSoloHoy([...hechos, ...cambio.antes]))) return setError(T.general.noSePudo);
    if (cambio.cuantos <= 1) setParaSiempre(false);
    setCambio((c) => ({ cuantos: Math.max(0, c.cuantos - 1), aviso: '', antes: null }));
  }

  /**
   * CERRAR, por «Listo», por el fondo o por «Hacer ahora». Con el interruptor prendido, primero va a la rutina; si no
   * se pudo (o la red no contesta), la hoja queda abierta y lo dice: para hoy ya estaba guardado. El interruptor se
   * apaga solo, así el próximo «Listo» cierra.
   */
  async function cerrar(pendientes: EjercicioDelDia[] = loQueSigue): Promise<boolean> {
    if (guardando) return false;
    sinConfirmar.current?.();
    sinConfirmar.current = null;
    if (paraSiempre && cambio.cuantos > 0) {
      setGuardando(true);
      const ok = await guardarListaEnLaRutina(supabase, hechos, pendientes);
      setGuardando(false);
      if (!ok) {
        setParaSiempre(false);
        setError(T.sesion.listaNoParaSiempre);
        return false;
      }
    }
    alCerrar();
    return true;
  }
  async function hacerAhora(e: EjercicioDelDia) {
    const nuevos = [e, ...loQueSigue.filter((x) => x !== e)];
    setAbierta(null);
    setError('');
    if (!(await guardarSoloHoy([...hechos, ...nuevos]))) return setError(T.general.noSePudo);
    if (await cerrar(nuevos)) alHacerAhora(e);
  }

  const quitar = useEnVuelo(
    (clave: string) => {
      const idx = clave.startsWith('i:')
        ? Number(clave.slice(2))
        : estado.cerrados.findIndex((b) => b.id === clave);
      if (idx < 0 || idx >= estado.cerrados.length) return setPorQuitar(null);
      alTocar(idx, 'quitar');
      setPorQuitar(null);
    },
    { clave: (c) => c }
  );
  // El bloque cuyo ejercicio se está corrigiendo: abre el selector.
  const [cambiando, setCambiando] = useState<number | null>(null);
  // LO RECIÉN HECHO, EN EL MEDIO (27/11, a pedido): «Terminar serie» abre esta lista, y con varios bloques el que se
  // acababa de cerrar quedaba abajo, fuera de la vista. Es el bloque en curso si ya tiene series; si no, el último cerrado.
  const [reciente, setReciente] = useState<{ y: number; alto: number } | null>(null);
  const medirReciente = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    setReciente((r) => (r && r.y === y && r.alto === height ? r : { y, alto: height }));
  };
  const ultimoCerrado = estado.hechas > 0 ? -1 : estado.cerrados.length - 1;
  // Mientras se arrastra un ejercicio para ordenarlo, la hoja no se desplaza.
  const [arrastrando, setArrastrando] = useState(false);
  const del = (id: string | null) => ejercicios.find((e) => e.id === id);
  const nombre = (id: string | null) => (id ? nombreVisible(id, del(id)?.nombre) : T.sesion.sinEjercicio);
  const admitePeso = (id: string | null) => id !== null && del(id)?.admite_peso !== false;
  const nada = estado.cerrados.length === 0 && estado.hechas === 0;

  const pesos = (indice: number, ejercicio: string | null, series: number, lista: (number | null)[] | undefined, carga: Carga | undefined) => {
    if (!anotarPeso || series <= 0 || !admitePeso(ejercicio)) return null;
    // CON PESO CORPORAL NO HAY NÚMERO: no se ofrece un campo por serie, y la
    // etiqueta queda siempre, que es por donde se vuelve a un peso.
    const vista = cargaVigente(carga, del(ejercicio)?.carga);
    const conNumero = llevaNumero(vista);
    return (
      <View style={estilos.pesos}>
        {conNumero &&
          Array.from({ length: series }, (_, s) => (
            <CampoPeso
              key={s}
              compacto
              kg={lista?.[s]}
              unidad={unidad}
              etiqueta={T.sesion.pesoDeSerie(s + 1)}
              alCambiar={(kg) => alCorregirPeso(indice, s, kg)}
              alTeclear={(confirmar) => {
                sinConfirmar.current = confirmar;
              }}
            />
          ))}
        {conCarga && (lista || !conNumero) && (
          <EtiquetaDeCarga chica carga={vista} ejercicio={ejercicio} alElegir={(c) => alCorregirCarga(indice, c)} />
        )}
      </View>
    );
  };

  const indiceAbierta = loQueSigue.findIndex((e) => e.ejercicio === abierta);
  const mover = (desde: number, hasta: number) => {
    const nuevos = [...loQueSigue];
    const [movido] = nuevos.splice(desde, 1);
    nuevos.splice(hasta, 0, movido);
    void aplicar(nuevos, T.sesion.listaMoviste(nombre(movido.ejercicio)));
  };
  const elegido = (id: string | null, mide?: 'series' | 'tiempo') => {
    const cambia = eligiendo?.cambia ?? null;
    setEligiendo(null);
    // Uno que ya está en el día no se repite: por su id, hecho uno quedaban hechos los dos. Tampoco uno ya hecho en
    // esta sesión fuera de la lista (14/12): entraba como hecho y el cambiado desaparecía de lo que sigue.
    const hechoAfuera = estado.cerrados.some((b) => b.ejercicio === id) || (estado.hechas > 0 && estado.ejercicio === id);
    if (!id || hechoAfuera || [...hechos, ...loQueSigue].some((e) => e.ejercicio === id)) return;
    const comoTiempo = (del(id)?.mide ?? mide) === 'tiempo';
    if (!cambia) return void aplicar([...loQueSigue, agregarEjercicio(semanaVacia(), 0, id, comoTiempo)[0].ejercicios[0]], T.sesion.listaAgregaste(nombre(id)));
    void aplicar(cambiarEnLaLista(loQueSigue, cambia, id, comoTiempo), T.sesion.listaCambiaste(nombre(cambia)));
  };
  const opcion = (testID: string, texto: string, tocar: () => void, baja = false) => (
    <Tocable testID={testID} style={estilos.opcionDeFila} onPress={tocar} accessibilityRole="button">
      <FondoOctogonal relleno={C.superficie} superficie borde={C.bordeOcto} corte={8} />
      <Text style={[estilos.botonTexto, baja && { color: C.error }]}>{texto}</Text>
    </Tocable>
  );

  return (
    <Hoja
      visible={visible}
      alCerrar={() => void cerrar()}
      desplazable={!arrastrando}
      alMedio={cambio.cuantos > 0 ? null : reciente}
      pie={
        <View style={estilos.pie}>
          {!!error && <Text testID="lista-error" style={estilos.error}>{error}</Text>}
          {!!cambio.antes && (
            <View testID="lista-cambio" style={estilos.cambio}>
              <Text style={estilos.cambioTexto} numberOfLines={1}>{cambio.aviso}</Text>
              <Tocable testID="lista-deshacer" hitSlop={10} style={estilos.deshacer} onPress={() => void deshacer()} accessibilityRole="button">
                <Text style={estilos.deshacerTexto}>{T.sesion.deshacer}</Text>
              </Tocable>
            </View>
          )}
          {cambio.cuantos > 0 && (
            <View testID="lista-para-siempre" style={estilos.siempre}>
              <View style={{ flex: 1 }}>
                <Text style={estilos.siempreTexto}>{T.sesion.listaParaSiempre(new Date().getDay())}</Text>
                <Text style={estilos.siempreNota}>{paraSiempre ? T.sesion.listaEnLaRutina : T.sesion.listaSoloHoy}</Text>
              </View>
              <Interruptor value={paraSiempre} onValueChange={setParaSiempre} accessibilityLabel={T.sesion.listaParaSiempre(new Date().getDay())} />
            </View>
          )}
          <Tocable testID="lista-listo" style={estilos.listo} disabled={guardando} onPress={() => void cerrar()}>
            <FondoOctogonal relleno={C.claro} luz={C.claro} />
            <Text style={estilos.listoTexto}>{guardando ? T.sesion.guardando : T.sesion.listo}</Text>
          </Tocable>
        </View>
      }
    >
      <Text style={estilos.titulo}>{T.sesion.listaTitulo}</Text>

      <Text style={estilos.seccion}>{T.sesion.listaHecho}</Text>
      {nada ? (
        <Text style={estilos.vacio}>{T.sesion.listaVacia}</Text>
      ) : (
        <>
          {estado.cerrados.map((b, i) => {
            const clave = claveDe(b, i);
            return (
            // POR SU ID, NO POR EL LUGAR (4/10). Con el lugar, quitar el bloque
            // de arriba le dejaba a la fila de abajo los campos del anterior:
            // un peso a medio teclear se anotaba en OTRO bloque.
            <View key={clave} style={estilos.fila} {...(i === ultimoCerrado ? { testID: 'lista-reciente', onLayout: medirReciente } : null)}>
              <View style={estilos.filaArriba}>
                <View style={estilos.izquierda}>
                  <View style={[estilos.punto, estilos.puntoHecho]} />
                  <Tocable
                    style={{ flexShrink: 1 }}
                    onPress={() => setCambiando(i)}
                    accessibilityRole="button"
                    accessibilityLabel={T.sesion.listaCambiarEjercicio(nombre(b.ejercicio))}
                    hitSlop={8}
                  >
                    <Text style={[estilos.nombre, estilos.tocable]}>{nombre(b.ejercicio)}</Text>
                  </Tocable>
                </View>
                {porQuitar === clave ? (
                  <View style={estilos.controles}>
                    <Text style={estilos.pregunta}>{T.sesion.listaQuitarPregunta}</Text>
                    <Tocable style={estilos.boton} onPress={() => quitar(clave)}>
                      <Text style={estilos.botonTexto}>{T.album.si}</Text>
                    </Tocable>
                    <Tocable style={estilos.boton} onPress={() => setPorQuitar(null)}>
                      <Text style={estilos.botonTexto}>{T.album.no}</Text>
                    </Tocable>
                  </View>
                ) : (
                  <View style={estilos.controles}>
                    <Tocable style={estilos.paso} onPress={() => alTocar(i, -1)} disabled={b.series === 0} accessibilityLabel={T.inicio.sacarSerie}>
                      <Text style={estilos.pasoTexto}>−</Text>
                    </Tocable>
                    <Text style={estilos.cuantas}>{b.series}</Text>
                    <Tocable style={estilos.paso} onPress={() => alTocar(i, 1)} accessibilityLabel={T.inicio.sumarSerie}>
                      <Text style={estilos.pasoTexto}>+</Text>
                    </Tocable>
                    <Tocable style={estilos.paso} onPress={() => setPorQuitar(clave)} accessibilityLabel={T.sesion.listaQuitar}>
                      <Text style={estilos.quitar}>✕</Text>
                    </Tocable>
                  </View>
                )}
              </View>
              {pesos(i, b.ejercicio, b.series, b.pesos, b.carga)}
            </View>
            );
          })}

          {estado.hechas > 0 && (
            <View style={estilos.fila} testID="lista-reciente" onLayout={medirReciente}>
              <View style={estilos.filaArriba}>
                <View style={estilos.izquierda}>
                  <View style={[estilos.punto, estilos.puntoEnCurso]} />
                  <Text style={estilos.nombre}>{nombre(estado.ejercicio)}</Text>
                </View>
                <View style={estilos.controles}>
                  <Text style={estilos.cuantas}>{estado.hechas}</Text>
                  <Text style={estilos.rotulo}>{T.sesion.listaAhora}</Text>
                </View>
              </View>
              {pesos(-1, estado.ejercicio, estado.hechas, estado.pesos, estado.carga)}
            </View>
          )}
        </>
      )}

      {/* LO QUE SIGUE. El que ya está cargado en el bloque lleva el punto prendido. */}
      <Text style={estilos.seccion}>{T.sesion.listaSigue}</Text>
      <View testID="lo-que-sigue">
        {loQueSigue.length === 0 ? (
          <Text style={estilos.vacio}>{total === 0 ? T.sesion.listaSinRutina : T.sesion.listaNadaMas}</Text>
        ) : (
          <FilasArrastrables
            testID="lista-filas"
            filas={loQueSigue}
            llave={(e, i) => `${e.ejercicio}-${i}`}
            nombre={(e) => nombre(e.ejercicio)}
            alto={ALTO_FILA}
            abierta={indiceAbierta < 0 ? null : indiceAbierta}
            alCerrarPanel={() => setAbierta(null)}
            alMover={mover}
            alArrastrar={setArrastrando}
            dibujar={(e) => (
              <View style={estilos.filaSigue}>
                <View style={[estilos.punto, e.ejercicio === estado.ejercicio && estilos.puntoAhora]} />
                <Text style={[estilos.nombre, estilos.porVenir]} numberOfLines={1}>{nombre(e.ejercicio)}</Text>
                <Text style={estilos.cuanto}>{e.minutos !== undefined ? T.rutina.minutos(e.minutos) : e.reps ? `${e.series} × ${e.reps}` : T.rutina.series(e.series)}</Text>
                <Tocable
                  testID={`lista-opciones-${e.ejercicio}`}
                  style={estilos.mas}
                  onPress={() => setAbierta((a) => (a === e.ejercicio ? null : e.ejercicio))}
                  accessibilityRole="button"
                  accessibilityLabel={T.sesion.listaOpciones(nombre(e.ejercicio))}
                  accessibilityState={{ expanded: abierta === e.ejercicio }}
                >
                  <Text style={estilos.masTexto}>⋯</Text>
                </Tocable>
              </View>
            )}
            panel={(e) => (
              <View testID="lista-panel" style={estilos.panel}>
                {opcion('lista-ahora', T.sesion.listaHacerAhora, () => void hacerAhora(e))}
                {opcion('lista-al-final', T.sesion.listaAlFinal, () => void aplicar([...loQueSigue.filter((x) => x !== e), e], T.sesion.listaMoviste(nombre(e.ejercicio))))}
                {opcion('lista-cambiar', T.sesion.listaCambiar, () => setEligiendo({ cambia: e.ejercicio }))}
                {opcion('lista-sacar', T.sesion.listaSacar, () => void aplicar(loQueSigue.filter((x) => x !== e), T.sesion.listaSacaste(nombre(e.ejercicio))), true)}
              </View>
            )}
          />
        )}
      </View>
      {conRutina ? (
        <Tocable testID="lista-agregar" style={estilos.agregar} onPress={() => setEligiendo({ cambia: null })} accessibilityRole="button">
          <Text style={estilos.agregarTexto}>{T.sesion.listaAgregar}</Text>
        </Tocable>
      ) : (
        <Fantasma testID="lista-armar" texto={T.rutina.armarSemana} alTocar={alArmarRutina} enHoja alinear="flex-start" />
      )}
      {eligiendo && <SelectorEjercicio visible ejercicios={ejercicios} valor={eligiendo.cambia} alElegir={elegido} alCerrar={() => setEligiendo(null)} />}

      {cambiando !== null && estado.cerrados[cambiando] && (
        <SelectorEjercicio
          visible
          ejercicios={ejercicios}
          valor={estado.cerrados[cambiando].ejercicio}
          alElegir={(id) => {
            const b = estado.cerrados[cambiando];
            // El modo que se veía viaja con las series: los números se
            // escribieron leyendo esa etiqueta.
            const vista = conCarga && b.pesos ? cargaVigente(b.carga, del(b.ejercicio)?.carga) : undefined;
            if (!id) return;
            alCorregirEjercicio(cambiando, id, vista);
            // Uno hecho de la lista corregido por uno de afuera (14/12): es cambiarlo, como «eran de» en el bloque. Si
            // no, el corregido volvía a lo que sigue y el bloque lo proponía al final.
            const lista = [...hechos, ...loQueSigue];
            const otraVez = estado.cerrados.some((x, k) => k !== cambiando && x.ejercicio === b.ejercicio) || (estado.hechas > 0 && estado.ejercicio === b.ejercicio);
            if (b.ejercicio && !otraVez && lista.some((e) => e.ejercicio === b.ejercicio) && !lista.some((e) => e.ejercicio === id))
              void guardarSoloHoy(cambiarEnLaLista(lista, b.ejercicio, id, del(id)?.mide === 'tiempo'), { sale: b.ejercicio, entra: id });
          }}
          alCerrar={() => setCambiando(null)}
        />
      )}
    </Hoja>
  );
}

export default nuevaEnCadaApertura(ListaDeBloques, (p) => p.visible);

const estilos = conTema(() => StyleSheet.create({
  // Una línea punteada debajo: "esto se toca" sin parecer un enlace.
  tocable: { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: C.sub },
  titulo: { color: C.tinta, fontSize: 20, fontWeight: '500', marginBottom: 4 },
  seccion: { ...R.etiqueta, marginTop: 18, marginBottom: 2 },
  // LA COLUMNA DE PUNTOS: lleno lo hecho, prendido lo que se está haciendo, en aro lo que sigue (el cargado en el
  // bloque, con el aro del color del rango).
  izquierda: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  punto: { width: 7, height: 7, borderRadius: 3.5, borderWidth: 1, borderColor: C.lineaFuerte },
  puntoHecho: { backgroundColor: C.sub, borderColor: C.sub },
  puntoEnCurso: { backgroundColor: C.claro, borderColor: C.claro },
  puntoAhora: { borderColor: C.claro },
  porVenir: { flex: 1, color: C.sub },
  cuanto: { color: C.sub, fontSize: 13, fontFamily: L.dato },
  vacio: { color: C.sub, fontSize: 14, marginVertical: 12 },
  fila: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.linea },
  filaArriba: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  nombre: { color: C.tinta, fontSize: 15, flexShrink: 1 },
  controles: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  paso: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  pasoTexto: { color: C.sub, fontSize: 20 },
  quitar: { color: C.apagado, fontSize: 14 },
  cuantas: { color: C.tinta, fontSize: 16, minWidth: 22, textAlign: 'center', fontFamily: L.dato },
  rotulo: { ...R.etiqueta, marginLeft: 8  },
  pregunta: { color: C.sub, fontSize: 13, marginRight: 6 },
  boton: { minHeight: 40, paddingHorizontal: 10, justifyContent: 'center' },
  botonTexto: { color: C.tinta, fontSize: 14 },
  // Debajo del nombre, no del punto.
  pesos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, marginTop: 6, marginLeft: 15 },
  filaSigue: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: C.linea },
  mas: { width: 44, height: ALTO_FILA, alignItems: 'center', justifyContent: 'center' },
  masTexto: { color: C.sub, fontSize: 20 },
  panel: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 10 },
  opcionDeFila: { flexGrow: 1, flexBasis: '45%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  agregar: { alignSelf: 'flex-start', marginTop: 12, borderWidth: 1, borderColor: C.lineaFuerte, borderRadius: 999, minHeight: 40, paddingHorizontal: 14, justifyContent: 'center' },
  agregarTexto: { color: C.tinta, fontSize: 14 },
  pie: { gap: 10 },
  error: { color: C.error, fontSize: 13 },
  cambio: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: C.lineaFuerte, borderRadius: 2, paddingHorizontal: 12 },
  cambioTexto: { flex: 1, color: C.sub, fontSize: 13.5 },
  deshacer: { minHeight: 44, justifyContent: 'center' },
  deshacerTexto: { color: C.claro, fontSize: 14, fontWeight: '500' },
  siempre: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  siempreTexto: { color: C.tinta, fontSize: 14.5 },
  siempreNota: { color: C.sub, fontSize: 12.5, marginTop: 1 },
  listo: { paddingVertical: 14, alignItems: 'center' },
  listoTexto: { color: C.fondo, fontSize: 15, fontWeight: '600' },
}));
