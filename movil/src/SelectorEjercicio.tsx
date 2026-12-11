import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { Ejercicio } from '@nucleo/tipos';
import { GRUPOS_PROPIOS, ORDEN_ZONAS, buscarEjercicios, gruposDeZona, nombreDeGrupo, sinAcentos, zonaDeGrupo, type Zona } from '@nucleo/ejercicios';
import { disponible } from '@nucleo/esquema';
import { useVersionDelEsquema } from '@compartido/esquema';
import { crearEjercicio } from '@compartido/ejerciciosPropios';
import { yaEsta } from '@nucleo/yaEsta';
import { T } from '@nucleo/textos';
import Hoja from './Hoja';
import { nuevaEnCadaApertura } from './hojaNueva';
import { C, DESHABILITADO, conTema } from './colores';
import { useTema } from './useTema';
import { supabase } from './supabase';
import { leerRecordados, recordadosAlDia, type Recordados } from '@compartido/pesosRecordados';
import { leerPerfilCache } from '@compartido/cache';
import { claveDeEtiqueta } from '@nucleo/carga';
import { pesoEnLaLista } from '@nucleo/peso';
import GloboPrimeraVez from './GloboPrimeraVez';
import { Text, TextInput } from './Texto';
import { L } from './fuentes';
import { R } from './roles';
import Tocable from './Tocable';
import AnimacionDeEjercicio, { useAnimaciones, usePaso, type Cuadros } from './AnimacionDeEjercicio';
import { LLEGA, sinMovimiento } from './movimiento';

/**
 * ELEGIR ENTRE CIEN EJERCICIOS, NAVEGANDO. El mismo árbol que la web
 * (`nucleo/ejercicios.ts`): los tres del DOTS arriba, después zona y músculo,
 * y ahí la lista corta. Una zona con un solo músculo no pregunta dos veces.
 */
/**
 * UN RENGLÓN DE LA LISTA. AFUERA DEL SELECTOR, y no es prolijidad (4/10):
 * definido adentro era un componente NUEVO en cada dibujado, así que React
 * desmontaba y volvía a montar todos los renglones cada vez. Con una sesión
 * corriendo la pantalla se redibuja una vez por segundo: un toque que empezaba
 * en un renglón y terminaba en su reemplazo se perdía. Lo cazó la batería, que
 * no podía tocar "Press de banca" durante un minuto.
 */
function Fila({ texto, extra, elegido, onPress }: { texto: string; extra?: string; elegido?: boolean; onPress: () => void }) {
  useTema();
  return (
    <Tocable style={estilos.fila} onPress={onPress} accessibilityRole="button">
      <Text style={[estilos.filaTexto, elegido && estilos.elegido]} numberOfLines={1}>{texto}</Text>
      {extra !== undefined && <Text style={estilos.extra}>{extra}</Text>}
    </Tocable>
  );
}

const CHICA = 48;
const GRANDE = 190;
const ALTO_PERSIANA = GRANDE + 14;
const ALTO_FILA = 58;

/**
 * UN EJERCICIO, CON SU ANIMACIÓN CHICA (9/12, la «3 + 1» de la galería 39). El nombre se elige de un toque, como
 * siempre; la chica se toca y se abre grande debajo, como una persiana, con «Usar». Sin ventana encima: «si sale el
 * pop-up siento que es medio molesto». Un propio no tiene dibujo: queda solo el nombre.
 */
function FilaEjercicio({
  ejercicio,
  extra,
  elegido,
  cuadros,
  esperando,
  paso,
  abierta,
  alAbrir,
  alElegir,
  alAbrirse,
}: {
  ejercicio: Ejercicio;
  extra?: string;
  elegido?: boolean;
  cuadros?: Cuadros;
  esperando: boolean;
  paso: Animated.Value;
  abierta: boolean;
  alAbrir: () => void;
  alElegir: () => void;
  alAbrirse: (y: number) => void;
}) {
  useTema();
  return (
    <>
      <View style={[estilos.filaConDibujo, abierta && estilos.filaAbierta]}>
        {cuadros ? (
          <Tocable testID={`ver-${ejercicio.id}`} style={[estilos.chica, abierta && estilos.oculta]} onPress={alAbrir} accessibilityRole="button" accessibilityLabel={T.ejercicios.comoSeHace}>
            <AnimacionDeEjercicio cuadros={cuadros} paso={paso} lado={CHICA} />
          </Tocable>
        ) : (
          esperando && <View style={estilos.chica} />
        )}
        <Tocable style={estilos.filaNombre} onPress={alElegir} accessibilityRole="button">
          <Text style={[estilos.filaTexto, (elegido || abierta) && estilos.elegido]} numberOfLines={1}>{ejercicio.nombre}</Text>
          {extra !== undefined && <Text style={estilos.extra}>{extra}</Text>}
        </Tocable>
      </View>
      {cuadros && <Persiana abierta={abierta} cuadros={cuadros} paso={paso} alUsar={alElegir} alAbrirse={alAbrirse} />}
    </>
  );
}

function Persiana({ abierta, cuadros, paso, alUsar, alAbrirse }: { abierta: boolean; cuadros: Cuadros; paso: Animated.Value; alUsar: () => void; alAbrirse: (y: number) => void }) {
  useTema();
  const [alto] = useState(() => new Animated.Value(0));
  const y = useRef(0);
  // La grande se monta al abrir y se desmonta cuando terminó de cerrarse: montadas todas serían 3 dibujos más por fila.
  const [montada, setMontada] = useState(false);
  useEffect(() => {
    if (abierta) setMontada(true);
    let vivo = true;
    void sinMovimiento().then((quieto) => {
      if (!vivo) return;
      Animated.timing(alto, { toValue: abierta ? 1 : 0, duration: quieto ? 1 : abierta ? 320 : 220, easing: LLEGA, useNativeDriver: false }).start(({ finished }) => {
        if (finished && vivo && !abierta) setMontada(false);
        // Ya abierta del todo: antes, la hoja todavía no tiene lugar para correrse hasta abajo.
        if (finished && vivo && abierta) alAbrirse(y.current);
      });
    });
    return () => {
      vivo = false;
    };
  }, [abierta, alto]);
  if (!montada) return null;
  return (
    <Animated.View testID={abierta ? 'persiana-ejercicio' : undefined} onLayout={(e) => (y.current = e.nativeEvent.layout.y)} style={[estilos.persiana, { height: alto.interpolate({ inputRange: [0, 1], outputRange: [0, ALTO_PERSIANA] }) }]}>
      <View style={estilos.persianaAdentro}>
        <AnimacionDeEjercicio cuadros={cuadros} paso={paso} lado={GRANDE} />
        <Tocable testID="usar-ejercicio" style={estilos.usar} onPress={alUsar} accessibilityRole="button">
          <Text style={estilos.usarTexto}>{T.ejercicios.usar}</Text>
        </Tocable>
      </View>
    </Animated.View>
  );
}

function SelectorEjercicio({
  visible,
  ejercicios,
  valor,
  alElegir,
  alCerrar,
}: {
  visible: boolean;
  ejercicios: Ejercicio[];
  valor: string | null;
  /** `mide` viaja solo con uno recién creado: el catálogo de quien abrió esto todavía no lo tiene. */
  alElegir: (id: string | null, mide?: 'series' | 'tiempo') => void;
  alCerrar: () => void;
}) {
  useTema();
  const actual = ejercicios.find((e) => e.id === valor) ?? null;
  const [zona, setZona] = useState<Zona | null>(null);
  const [grupo, setGrupo] = useState<string | null>(null);
  // LA LUPA Y EL "+" (14/10): buscar por nombre, ver los parecidos, y agregar el que no está.
  const [busqueda, setBusqueda] = useState('');
  const [creando, setCreando] = useState<{ nombre: string; grupo: string | null } | null>(null);
  const [creandoError, setCreandoError] = useState('');
  // Si la hoja sigue abierta cuando contesta `crearEjercicio` (ver `crear`).
  const abierta = useRef(visible);
  abierta.current = visible;
  useEffect(
    () => () => {
      abierta.current = false;
    },
    []
  );
  const conPropios = disponible('ejerciciosPropios', useVersionDelEsquema());

  // LO MÁS PESADO DE LA ÚLTIMA VEZ, al lado de cada nombre (10/10). Primero lo
  // que el teléfono ya tiene guardado —aparece en el acto, también sin señal— y
  // después lo de la base, por si se entrenó en otro aparato.
  const [ultimos, setUltimos] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    const poner = async (r: Recordados) => {
      const unidad = (await leerPerfilCache())?.unidad_peso ?? 'kg';
      if (!vivo) return;
      setUltimos(
        Object.fromEntries(
          Object.entries(r.maximos).map(([id, m]) => [id, T.resumen.pesoEnLista(pesoEnLaLista(m.peso, unidad), claveDeEtiqueta(m.carga, id))])
        )
      );
    };
    void leerRecordados().then(poner).then(() => recordadosAlDia(supabase)).then(poner).catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [visible]);

  // Abre donde está lo que ya tenías: pasar de press inclinado a declinado no
  // obliga a bajar todo el árbol.
  useEffect(() => {
    if (!visible) return;
    setZona(actual && !actual.cuenta_dots ? zonaDeGrupo(actual.grupo) : null);
    setGrupo(actual && !actual.cuenta_dots ? actual.grupo : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const grupos = [...new Set(ejercicios.map((e) => e.grupo))];
  const delDots = ejercicios.filter((e) => e.cuenta_dots);

  function elegir(id: string | null, mide?: 'series' | 'tiempo') {
    setBusqueda('');
    setAbierto(null);
    setCreando(null);
    alElegir(id, mide);
    alCerrar();
  }

  // ¿YA ESTÁ? (15/10): el que significa lo mismo aunque se llame distinto. Se avisa
  // y se ofrece; si igual se quiere crear, "Crear igual".
  const parecido = creando && creando.nombre.trim().length >= 2 ? yaEsta(creando.nombre, ejercicios) : null;

  async function crear() {
    if (!creando?.grupo || creando.nombre.trim().length < 2) return;
    setCreandoError('');
    const id = await crearEjercicio(supabase, creando.nombre.trim(), creando.grupo);
    // Con la hoja ya cerrada no se elige nada (vuelta 8): el alElegir viejo guardaba la
    // rutina como estaba al tocar Crear y borraba lo editado después. El propio queda creado.
    if (!abierta.current) return;
    if (!id) return setCreandoError(T.general.noSePudo);
    // La misma regla que la base (crear_ejercicio): el cardio se mide en minutos.
    elegir(id, creando.grupo === 'cardio' ? 'tiempo' : 'series');
  }

  const hallados = buscarEjercicios(ejercicios, busqueda, 12, (g) => T.ejercicios.grupos[g] ?? g);
  // Con uno que ya se llama así, no se ofrece crear otro igual.
  const hayIgual = hallados.coinciden.some((e) => sinAcentos(e.nombre) === sinAcentos(busqueda));

  // Las animaciones de lo que está a la vista, y la que está abierta (una sola a la vez).
  const delGrupo = grupo ? ejercicios.filter((e) => e.grupo === grupo) : [];
  const aLaVista = grupo ? delGrupo : zona || creando ? [] : busqueda.trim() !== '' ? [...hallados.coinciden, ...hallados.parecidos] : delDots;
  const { dibujos, esperando } = useAnimaciones(aLaVista.map((e) => e.grupo));
  const paso = usePaso(visible);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [verEntero, setVerEntero] = useState<{ y: number; alto: number } | null>(null);
  const fila = (e: Ejercicio) => (
    <FilaEjercicio
      key={e.id}
      ejercicio={e}
      extra={ultimos[e.id]}
      elegido={e.id === valor}
      cuadros={dibujos[e.id]}
      esperando={esperando(e.grupo)}
      paso={paso}
      abierta={abierto === e.id}
      alAbrir={() => setAbierto(abierto === e.id ? null : e.id)}
      alElegir={() => elegir(e.id)}
      alAbrirse={(y) => setVerEntero({ y: y - ALTO_FILA, alto: ALTO_FILA + ALTO_PERSIANA })}
    />
  );

  function abrirZona(z: Zona) {
    const suyos = gruposDeZona(z, grupos);
    setZona(z);
    setGrupo(suyos.length === 1 ? suyos[0] : null);
  }

  function volver() {
    if (grupo && zona && gruposDeZona(zona, grupos).length > 1) setGrupo(null);
    else {
      setZona(null);
      setGrupo(null);
    }
  }

  const titulo = grupo ? nombreDeGrupo(grupo) : zona ? T.ejercicios[zona] : T.sesion.queEstasHaciendo;


  return (
    <Hoja visible={visible} alCerrar={alCerrar} verEntero={verEntero}>
      <View style={estilos.cabecera}>
        {zona && (
          <Tocable onPress={volver} style={estilos.volver} accessibilityLabel={T.general.volver}>
            <Text style={estilos.volverTexto}>←</Text>
          </Tocable>
        )}
        <Text style={estilos.titulo}>{titulo}</Text>
      </View>

      {!zona && !creando && (
        <View style={estilos.buscador}>
          <Text style={estilos.lupa}>⌕</Text>
          <TextInput
            testID="buscar-ejercicio"
            style={estilos.buscar}
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder={T.ejercicios.buscar}
            placeholderTextColor={C.apagado}
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
      )}
      {/* EL GLOBITO DE LA PRIMERA VEZ, saliendo del buscador (15/10): acá es donde se
          trabaron tres personas. Se da por visto apenas aparece: se va con la hoja. */}
      {visible && !zona && !creando && (
        <GloboPrimeraVez cual="elegir" colaX={68} subir={6} vistoAlMostrar cerrarCuando={busqueda.length > 0}>
          {T.globos.elegir}
        </GloboPrimeraVez>
      )}

      {creando && (
        <View testID="crear-ejercicio">
          <View style={estilos.buscador}>
          <TextInput
            style={estilos.buscar}
            value={creando.nombre}
            onChangeText={(nombre) => setCreando({ ...creando, nombre })}
            placeholder={T.ejercicios.nombreDelPropio}
            placeholderTextColor={C.apagado}
            maxLength={40}
          />
          </View>
          <Text style={estilos.rotulo}>{T.ejercicios.queMusculo}</Text>
          <View style={estilos.chips}>
            {GRUPOS_PROPIOS.map((g) => (
              <Tocable key={g} style={[estilos.chip, creando.grupo === g && estilos.chipElegido]} onPress={() => setCreando({ ...creando, grupo: g })}>
                <Text style={[estilos.chipTexto, creando.grupo === g && estilos.elegido]}>{T.ejercicios.grupos[g] ?? g}</Text>
              </Tocable>
            ))}
          </View>
          {creando.grupo === 'cardio' && <Text style={estilos.nota}>{T.ejercicios.seMideEnMinutos}</Text>}
          {!!creandoError && <Text style={estilos.nota}>{creandoError}</Text>}
          {parecido && (
            <View testID="ya-esta">
              <Text style={estilos.yaEsta}>{T.ejercicios.yaEsta(parecido.nombre)}</Text>
              <Tocable testID="ya-esta-usar" style={estilos.crear} onPress={() => elegir(parecido.id)}>
                <Text style={estilos.crearTexto}>{T.ejercicios.usarEse}</Text>
              </Tocable>
            </View>
          )}
          <Tocable
            testID="crear-ejercicio-listo"
            style={[parecido ? estilos.crearIgual : estilos.crear, (!creando.grupo || creando.nombre.trim().length < 2) && estilos.apagado]}
            onPress={() => void crear()}
            disabled={!creando.grupo || creando.nombre.trim().length < 2}
          >
            <Text style={parecido ? estilos.crearIgualTexto : estilos.crearTexto}>{parecido ? T.ejercicios.crearIgual : T.ejercicios.crear}</Text>
          </Tocable>
        </View>
      )}

      {!zona && !creando && busqueda.trim() !== '' && (
        <>
          {hallados.coinciden.map(fila)}
          {hallados.coinciden.length === 0 && <Text style={estilos.nota}>{T.ejercicios.nadaConEseNombre}</Text>}
          {/* Antes de los parecidos y no al final: debajo de doce quedaba fuera de la pantalla. */}
          {conPropios && !hayIgual && <Fila texto={T.ejercicios.agregarPropio(busqueda.trim())} onPress={() => setCreando({ nombre: busqueda.trim(), grupo: null })} />}
          {hallados.parecidos.length > 0 && <Text style={estilos.rotulo}>{T.ejercicios.parecidos}</Text>}
          {hallados.parecidos.map(fila)}
        </>
      )}

      {!zona && !creando && busqueda.trim() === '' && (
        <>
          <Fila texto={T.sesion.sinEjercicio} onPress={() => elegir(null)} />
          <Text style={estilos.rotulo}>{T.marca.cuentanDots}</Text>
          {delDots.map(fila)}
          <View style={estilos.separa} />
          {ORDEN_ZONAS.filter((z) => gruposDeZona(z, grupos).length > 0).map((z) => (
            <Fila key={z} texto={T.ejercicios[z]} extra="›" onPress={() => abrirZona(z)} />
          ))}
          {conPropios && <Fila texto={T.ejercicios.nuevoPropio} onPress={() => setCreando({ nombre: '', grupo: null })} />}
        </>
      )}

      {zona && !grupo &&
        gruposDeZona(zona, grupos).map((g) => (
          <Fila
            key={g}
            texto={nombreDeGrupo(g)}
            extra={String(ejercicios.filter((e) => e.grupo === g).length)}
            onPress={() => setGrupo(g)}
          />
        ))}

      {/* Los del DOTS aparecen ARRIBA (arriba de todo) Y TAMBIÉN acá, dentro de
          su grupo: press de banca en pecho, sentadilla en piernas, peso muerto
          en espalda. Su `orden` bajo (10/20/30) los deja primeros del grupo.
          Antes se filtraban con `!e.cuenta_dots` y faltaban donde uno los busca. */}
      {delGrupo.map(fila)}

      <Tocable
        style={estilos.cancelar}
        onPress={() => {
          setBusqueda('');
          setCreando(null);
          alCerrar();
        }}
      >
        <Text style={estilos.cancelarTexto}>{T.general.cancelar}</Text>
      </Tocable>
    </Hoja>
  );
}

export default nuevaEnCadaApertura(SelectorEjercicio, (p) => p.visible);

const estilos = conTema(() => StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  volver: { minWidth: 36, minHeight: 36, justifyContent: 'center' },
  volverTexto: { color: C.sub, fontSize: 20 },
  titulo: { color: C.tinta, fontSize: 20, fontWeight: '500' },
  rotulo: { ...R.etiqueta, marginTop: 14, marginBottom: 2  },
  separa: { height: 14 },
  fila: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: C.linea,
  },
  filaConDibujo: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: C.linea },
  filaAbierta: { borderBottomColor: 'transparent' },
  filaNombre: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: ALTO_FILA },
  // Un poco hacia la izquierda: el dibujo tiene aire propio y así el nombre no queda lejos del borde.
  chica: { width: CHICA, height: CHICA, marginLeft: -6 },
  oculta: { opacity: 0 },
  persiana: { overflow: 'hidden', borderBottomWidth: 1, borderBottomColor: C.linea },
  persianaAdentro: { height: ALTO_PERSIANA, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginLeft: -8 },
  usar: { borderWidth: 1.5, borderColor: C.tinta, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 20 },
  usarTexto: { color: C.tinta, fontSize: 15 },
  // `flexShrink`: con el peso al lado, un nombre largo se corta él y no empuja el número afuera.
  filaTexto: { color: C.sub, fontSize: 16, flexShrink: 1, paddingRight: 12 },
  elegido: { color: C.tinta, fontWeight: '600' },
  // Más claro que el nombre: el peso es lo que se viene a leer (10/10).
  extra: { color: C.tinta, fontSize: 15, fontFamily: L.dato },
  cancelar: { paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  buscador: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: C.lineaFuerte, borderRadius: 999, paddingHorizontal: 12, marginBottom: 8 },
  lupa: { color: C.sub, fontSize: 18 },
  buscar: { flex: 1, color: C.tinta, fontSize: 16, paddingVertical: 10 },
  nota: { color: C.apagado, fontSize: 13, marginVertical: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 6 },
  chip: { borderWidth: 1, borderColor: C.lineaFuerte, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  chipElegido: { borderColor: C.tinta },
  chipTexto: { color: C.sub, fontSize: 14 },
  crear: { alignSelf: 'flex-start', borderWidth: 1, borderColor: C.tinta, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18, marginTop: 12 },
  crearTexto: { color: C.tinta, fontSize: 15 },
  yaEsta: { color: C.tinta, fontSize: 14, marginTop: 14 },
  crearIgual: { alignSelf: 'flex-start', paddingVertical: 10, marginTop: 6 },
  crearIgualTexto: { color: C.sub, fontSize: 14 },
  apagado: { opacity: DESHABILITADO },
  cancelarTexto: { color: C.sub, fontSize: 14 },
}));
