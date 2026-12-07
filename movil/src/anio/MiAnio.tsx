import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Platform, Pressable, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from '@nucleo/textos';
import { paletaDe } from '@nucleo/paletas';
import { numeroDeRango } from '@nucleo/reglas';
import { SITIO } from '@nucleo/enlace';
import { enlaceDeImagenDelAnio } from '@nucleo/imagenDelAnio';
import { plataforma } from '@plataforma';
import { DEL_ANIO as K } from '../coloresFijos';
import { conAlfa } from '../colores';
import { Text } from '../Texto';
import Tocable from '../Tocable';
import { LLEGA, sinMovimiento } from '../movimiento';
import { cuerpoDeEntrada } from '../cuerposDeEntrada';
import { Quieto, useLatido } from './Entra';
import FondoOctogonal from '../FondoOctogonal';
import { celdasDelCierre, laminasDe, medallasParaCompartir, planetaDel4 } from './LaminasDelAnio';
import { claveAnioAbierto, traerMiAnio, type MiAnio as Datos } from './datosDelAnio';

/**
 * «MI AÑO» (galería 28): las láminas del resumen, una atrás de la otra. Tocar a la derecha pasa, a la izquierda
 * vuelve; mantener apretado pausa. Cada lámina toma el color de su rango y mueve el cuerpo y la luz del fondo.
 */
export default function MiAnio({ antes, alCerrar }: { antes: boolean; alCerrar: () => void }) {
  const [estado, setEstado] = useState<'cargando' | 'sin' | 'error' | Datos>('cargando');
  const cargar = useCallback(() => {
    setEstado('cargando');
    Promise.all([traerMiAnio(antes), sinMovimiento()])
      .then(([d, quieto]) => {
        Quieto.si = quieto;
        setEstado(d ?? 'sin');
        // Abierto de verdad (no el adelanto de Diagnóstico): el aviso de Inicio ya no sale.
        if (d && !antes) void plataforma.almacenamiento.guardar(claveAnioAbierto(d.uid, d.resumen.periodo.anio), '1').catch(() => {});
      })
      .catch(() => setEstado('error'));
  }, [antes]);
  useEffect(cargar, [cargar]);

  if (typeof estado !== 'string') return <Pase datos={estado} alCerrar={alCerrar} />;
  return (
    <View style={estilos.fondo} testID="mi-anio-sin">
      {estado === 'cargando' ? (
        <ActivityIndicator color={K.tinta} />
      ) : (
        <>
          <Text style={estilos.aviso}>{estado === 'sin' ? T.anio.sinResumen : T.anio.noCargo}</Text>
          <Tocable onPress={estado === 'error' ? cargar : alCerrar} style={estilos.botonAviso}>
            <Text style={estilos.botonAvisoTexto}>{estado === 'error' ? T.inicio.reintentar : T.anio.cerrar}</Text>
          </Tocable>
        </>
      )}
      <Cerrar alCerrar={alCerrar} />
    </View>
  );
}

function Cerrar({ alCerrar, testID = 'mi-anio-cerrar' }: { alCerrar: () => void; testID?: string }) {
  const arriba = useSafeAreaInsets().top;
  return (
    <Tocable testID={testID} accessibilityLabel={T.anio.cerrar} onPress={alCerrar} hitSlop={12} style={[estilos.cerrar, { top: arriba + 30 }]}>
      <Svg width={14} height={14} viewBox="0 0 14 14">
        <Path d="M2 2 12 12M12 2 2 12" stroke={conAlfa(K.tinta, 0.8)} strokeWidth={1.6} strokeLinecap="round" />
      </Svg>
    </Tocable>
  );
}

// Unas estrellas en una baldosa de 210: corriéndose una baldosa entera, el cielo no salta al repetirse.
const ESTRELLAS: [number, number, number, number][] = [
  [22, 34, 1.2, 0.85], [131, 88, 1, 0.6], [77, 152, 1, 0.47], [168, 20, 1.4, 0.68], [190, 170, 1, 0.38], [48, 110, 1, 0.3],
];
const BALDOSA = 210;

function Cielo({ ancho, alto }: { ancho: number; alto: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (Quieto.si) return;
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 60000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [v]);
  const cols = Math.ceil(ancho / BALDOSA) + 2;
  const filas = Math.ceil(alto / BALDOSA) + 2;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: -BALDOSA,
        top: -BALDOSA,
        transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, -BALDOSA] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, BALDOSA] }) }],
      }}
    >
      <Svg width={cols * BALDOSA} height={filas * BALDOSA}>
        {Array.from({ length: cols * filas }, (_, i) =>
          ESTRELLAS.map(([x, y, r, o], k) => <Circle key={`${i}-${k}`} cx={(i % cols) * BALDOSA + x} cy={Math.floor(i / cols) * BALDOSA + y} r={r} fill={K.blanco} opacity={o} />),
        )}
      </Svg>
    </Animated.View>
  );
}

function Pase({ datos, alCerrar }: { datos: Datos; alCerrar: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  // Las posiciones de la maqueta son de un teléfono de 340 de ancho.
  const k = W / 340;
  const laminas = useMemo(() => laminasDe(datos), [datos]);
  const [actual, setActual] = useState(0);
  const [vuelta, setVuelta] = useState(0);
  const [rango, setRango] = useState(laminas[0].rango);
  const lamina = laminas[actual];
  const pal = paletaDe(rango, rango === 4 ? planetaDel4(datos.racha) : null);

  // El cuerpo y la luz viajan a su lugar de cada lámina.
  const cuerpo = useRef(new Animated.ValueXY({ x: lamina.cuerpo[0] * k, y: lamina.cuerpo[1] * k })).current;
  const escalaCuerpo = useRef(new Animated.Value(lamina.cuerpo[2])).current;
  const luz = useRef(new Animated.ValueXY({ x: lamina.luz[0] * k, y: lamina.luz[1] * k })).current;
  const escalaLuz = useRef(new Animated.Value(lamina.luz[2])).current;
  const barra = useRef(new Animated.Value(0)).current;
  const destello = useRef(new Animated.Value(0)).current;
  const flota = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (Quieto.si) return;
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(flota, { toValue: 1, duration: 5500, easing: Easing.bezier(0.42, 0, 0.58, 1), useNativeDriver: true }),
        Animated.timing(flota, { toValue: 0, duration: 5500, easing: Easing.bezier(0.42, 0, 0.58, 1), useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [flota]);

  const corriendo = useRef<Animated.CompositeAnimation | null>(null);
  const pausado = useRef(false);
  const avanzar = useCallback(
    (desde: number) => {
      corriendo.current?.stop();
      const ms = laminas[actual].ms;
      if (!ms || Quieto.si) return;
      corriendo.current = Animated.timing(barra, { toValue: 1, duration: ms * (1 - desde), easing: Easing.linear, useNativeDriver: false });
      corriendo.current.start(({ finished }) => {
        if (finished && actual < laminas.length - 1) setActual(actual + 1);
      });
    },
    [actual, barra, laminas],
  );

  useEffect(() => {
    const l = laminas[actual];
    const dura = Quieto.si ? 0 : 1500;
    Animated.parallel([
      Animated.timing(cuerpo, { toValue: { x: l.cuerpo[0] * k, y: l.cuerpo[1] * k }, duration: dura, easing: LLEGA, useNativeDriver: true }),
      Animated.timing(escalaCuerpo, { toValue: l.cuerpo[2], duration: dura, easing: LLEGA, useNativeDriver: true }),
      Animated.timing(luz, { toValue: { x: l.luz[0] * k, y: l.luz[1] * k }, duration: dura, easing: LLEGA, useNativeDriver: true }),
      Animated.timing(escalaLuz, { toValue: l.luz[2], duration: dura, easing: LLEGA, useNativeDriver: true }),
    ]).start();
    setRango(l.rango);
    barra.setValue(l.ms ? 0 : 1);
    pausado.current = false;
    avanzar(0);
    return () => corriendo.current?.stop();
  }, [actual, vuelta]); // eslint-disable-line react-hooks/exhaustive-deps

  // La racha cambia el cuerpo al cruzar cada rango, con un destello.
  const ponerRango = useCallback(
    (r: number) =>
      setRango((antes) => {
        if (antes !== r && !Quieto.si) {
          destello.setValue(0);
          Animated.timing(destello, { toValue: 1, duration: 600, useNativeDriver: true }).start();
        }
        return r;
      }),
    [destello],
  );

  const ir = (n: number) => {
    const destino = Math.max(0, Math.min(laminas.length - 1, n));
    if (destino === actual) setVuelta((v) => v + 1);
    else setActual(destino);
  };

  // Tocar pasa; mantener apretado pausa, y al soltar sigue sin pasar.
  const apretado = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mantuvo = useRef(false);
  const alApretar = () => {
    mantuvo.current = false;
    apretado.current = setTimeout(() => {
      mantuvo.current = true;
      pausado.current = true;
      corriendo.current?.stop();
    }, 220);
  };
  const alSoltar = () => {
    if (apretado.current) clearTimeout(apretado.current);
    if (mantuvo.current && pausado.current) {
      pausado.current = false;
      barra.stopAnimation((v) => avanzar(v));
    }
  };
  // La lámina deja de correr hasta el próximo toque (la lista de medallas, al desplazarla).
  const pausar = () => {
    pausado.current = true;
    corriendo.current?.stop();
  };
  const alTocar = (x: number) => {
    if (mantuvo.current) return;
    if (x < W * 0.32) ir(actual - 1);
    else if (actual < laminas.length - 1) ir(actual + 1);
  };

  const r = datos.resumen;
  const [compartiendo, setCompartiendo] = useState(false);
  const compartir = () => {
    pausar();
    setCompartiendo(true);
  };
  // La imagen se pide al abrir (7/12): la web tarda varios segundos en dibujarla y, si se pedía al tocar Compartir, no
  // pasaba nada en pantalla mientras tanto. Cuando llegás al cierre, ya está.
  useEffect(() => {
    if (Platform.OS !== 'web') void imagenDe(enlaceDelAnio(datos), datos.resumen.periodo.anio);
  }, [datos]);

  const Contenido = lamina.Contenido;
  const TAM = 460 * k;
  const LUZ = 520 * k;
  return (
    <View style={estilos.fondo} testID="mi-anio">
      <Cielo ancho={W} alto={H} />
      <Animated.View
        pointerEvents="none"
        style={[estilos.centro, { width: LUZ, height: LUZ, marginLeft: -LUZ / 2, marginTop: -LUZ / 2, transform: [...luz.getTranslateTransform(), { scale: escalaLuz }] }]}
      >
        <Svg width={LUZ} height={LUZ}>
          <Defs>
            <RadialGradient id="luz" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={pal.principal} stopOpacity={0.42} />
              <Stop offset="0.55" stopColor={pal.apagado} stopOpacity={0.14} />
              <Stop offset="1" stopColor={pal.apagado} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={LUZ / 2} cy={LUZ / 2} r={LUZ / 2} fill="url(#luz)" />
        </Svg>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        testID="mi-anio-cuerpo"
        style={[estilos.centro, { width: TAM, height: TAM, marginLeft: -TAM / 2, marginTop: -TAM / 2, transform: [...cuerpo.getTranslateTransform(), { scale: escalaCuerpo }] }]}
      >
        <Animated.View
          style={{
            flex: 1,
            transform: [{ translateY: flota.interpolate({ inputRange: [0, 1], outputRange: [0, -9] }) }, { scale: flota.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }) }],
          }}
        >
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <CuerpoDelRango key={n} n={n} visible={n === rango} opacidad={lamina.cuerpo[3]} planeta={planetaDel4(datos.racha)} />
          ))}
        </Animated.View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: destello.interpolate({ inputRange: [0, 0.22, 1], outputRange: [0, 0.75, 0] }) }]}>
        <Svg width={W} height={H}>
          <Defs>
            <RadialGradient id="destello" cx="50%" cy="30%" r="62%">
              <Stop offset="0" stopColor={K.blanco} stopOpacity={1} />
              <Stop offset="0.48" stopColor={pal.claro} stopOpacity={0.6} />
              <Stop offset="1" stopColor={pal.claro} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={W / 2} cy={H * 0.3} r={Math.max(W, H)} fill="url(#destello)" />
        </Svg>
      </Animated.View>
      <Pressable style={StyleSheet.absoluteFill} onPressIn={alApretar} onPressOut={alSoltar} onPress={(ev) => alTocar(ev.nativeEvent.pageX)} testID="mi-anio-tocar">
        <View key={`${actual}-${vuelta}`} style={[StyleSheet.absoluteFill, { paddingTop: ins.top + 78, paddingBottom: ins.bottom }]} testID={`anio-${lamina.id}`}>
          <View style={{ flex: 1 }}>
            <Contenido d={datos} pal={pal} ponerRango={ponerRango} alCompartir={compartir} alDeNuevo={() => (actual === 0 ? setVuelta((v) => v + 1) : setActual(0))} pausar={pausar} />
          </View>
        </View>
      </Pressable>
      <View pointerEvents="none" style={[estilos.arriba, { top: ins.top + 12 }]}>
        <View style={estilos.tramos}>
          {laminas.map((l, i) => (
            <View key={l.id} style={estilos.tramo}>
              <Animated.View
                style={[
                  estilos.tramoLleno,
                  i === actual
                    ? { transform: [{ scaleX: barra }] }
                    : { transform: [{ scaleX: i < actual ? 1 : 0 }] },
                ]}
              />
            </View>
          ))}
        </View>
        <View style={estilos.marca}>
          <Text style={estilos.marcaTexto}>{T.anio.marca}</Text>
          <Text style={[estilos.marcaTexto, { marginRight: 30 }]}>{r.periodo.anio}</Text>
        </View>
      </View>
      <Cerrar alCerrar={alCerrar} />
      {compartiendo && <HojaDeCompartir datos={datos} pal={pal} alCerrar={() => setCompartiendo(false)} />}
    </View>
  );
}

/**
 * LA HOJA DE COMPARTIR (7/12, galería 37: «como Spotify»): sube con la imagen tal como se va a mandar y un botón que
 * abre el menú del teléfono. Si llegás antes de que la web termine de dibujarla, la tarjeta late y dice «Preparando…».
 */
function HojaDeCompartir({ datos, pal, alCerrar }: { datos: Datos; pal: ReturnType<typeof paletaDe>; alCerrar: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const anio = datos.resumen.periodo.anio;
  const enlace = useMemo(() => enlaceDelAnio(datos), [datos]);
  // En la vista web no hay archivos: se muestra el enlace.
  const [imagen, setImagen] = useState<string | null>(Platform.OS === 'web' ? enlace : null);
  const [cargada, setCargada] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void imagenDe(enlace, anio)
      .then((i) => i ?? imagenDe(enlace, anio, true))
      .then(setImagen);
  }, [enlace, anio]);
  const sube = useRef(new Animated.Value(Quieto.si ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(sube, { toValue: 1, duration: 450, easing: LLEGA, useNativeDriver: true }).start();
  }, [sube]);
  const latido = useLatido();
  // 9 × 16, lo más grande que entre entre la cruz de arriba y el botón de abajo.
  const alto = Math.min(H - ins.top - ins.bottom - 190, ((W - 76) * 16) / 9);
  const ancho = (alto * 9) / 16;
  const lista = !!imagen && cargada;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, estilos.velo, { opacity: sube }]} testID="anio-hoja">
      <Animated.View
        style={[estilos.hoja, { paddingTop: ins.top + 64, paddingBottom: ins.bottom + 26, transform: [{ translateY: sube.interpolate({ inputRange: [0, 1], outputRange: [70, 0] }) }] }]}
      >
        <Animated.View style={[estilos.tarjeta, { width: ancho, height: alto, opacity: lista ? 1 : latido }]}>
          {imagen && <Image testID="anio-hoja-imagen" source={{ uri: imagen }} style={{ width: ancho, height: alto }} onLoad={() => setCargada(true)} />}
        </Animated.View>
        <Tocable testID="anio-hoja-compartir" disabled={!lista} onPress={() => void compartirElAnio(datos).catch(() => {})} style={[estilos.solido, { width: ancho, opacity: lista ? 1 : 0.45 }]}>
          <FondoOctogonal relleno={pal.claro} corte={10} />
          <Text style={estilos.solidoTexto}>{lista ? T.anio.compartir : T.anio.preparando}</Text>
        </Tocable>
      </Animated.View>
      <Cerrar alCerrar={alCerrar} testID="anio-hoja-cerrar" />
    </Animated.View>
  );
}

/**
 * LA IMAGEN DE TU AÑO (5/12: «que mande la última captura»). La dibuja la web —el cierre, con tus medallas colgadas del
 * marco— y se manda junto al texto. Sin señal, el texto solo, como antes.
 */
async function compartirElAnio(d: Datos) {
  const r = d.resumen;
  const message = T.anio.mensaje(r.periodo.anio, r.dias.fue, r.kilos ? Math.round(r.kilos.total / 1000) : null, r.horas?.total ?? null);
  const enlace = enlaceDelAnio(d);
  // En la vista web no hay archivos: va el enlace de la imagen.
  if (Platform.OS === 'web') return Share.share({ url: enlace, message });
  // Si la que se pidió al abrir falló, se intenta otra vez.
  const imagen = (await imagenDe(enlace, r.periodo.anio)) ?? (await imagenDe(enlace, r.periodo.anio, true));
  return Share.share(imagen ? { url: imagen, message } : { message });
}

function enlaceDelAnio(d: Datos): string {
  const r = d.resumen;
  const rango = numeroDeRango(d.racha);
  return enlaceDeImagenDelAnio(SITIO, {
    rango,
    planeta: rango === 4 ? planetaDel4(d.racha) : null,
    kicker: T.anio.tuAnio(r.periodo.anio),
    porciento: r.dias.porciento,
    dias: String(r.dias.fue),
    deLos: T.anio.diasDeLosQueTocaban(r.dias.tocaban),
    celdas: celdasDelCierre(d),
    medallas: medallasParaCompartir(d),
    nombre: d.username,
    foto: d.avatarUrl,
  });
}

let pedida: { enlace: string; imagen: Promise<string | null> } | null = null;
/** La misma imagen se baja una vez: la que se pidió al abrir es la que se comparte. */
function imagenDe(enlace: string, anio: number, otraVez = false): Promise<string | null> {
  if (otraVez || pedida?.enlace !== enlace) pedida = { enlace, imagen: bajarImagen(enlace, anio).catch(() => null) };
  return pedida.imagen;
}

async function bajarImagen(enlace: string, anio: number): Promise<string> {
  const FS = await import('expo-file-system/legacy');
  // Va codificado porque es una URI (lleva espacio y ñ). Si el teléfono no lo acepta, el nombre de antes: mejor que sin imagen.
  const bajar = (nombre: string) => FS.downloadAsync(enlace, `${FS.cacheDirectory}${encodeURIComponent(nombre)}`);
  const bajada = await bajar(T.anio.archivo(anio)).catch(() => bajar(`mi-anio-${anio}.png`));
  if (bajada.status !== 200) throw new Error(`la imagen dio ${bajada.status}`);
  return bajada.uri;
}

function CuerpoDelRango({ n, visible, opacidad, planeta }: { n: number; visible: boolean; opacidad: number; planeta: string }) {
  const v = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: visible ? 1 : 0, duration: Quieto.si ? 0 : 700, easing: LLEGA, useNativeDriver: true }).start();
  }, [v, visible]);
  const c = cuerpoDeEntrada(n, n === 4 ? planeta : null);
  if (!c) return null;
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, opacidad] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) }] },
      ]}
    >
      {/* Los del medio son oscuros: la versión aclarada, como en la maqueta. */}
      <Image source={n === 3 || n === 4 ? c.brillo : c.foto} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: K.cielo, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  centro: { position: 'absolute', left: '50%', top: '50%' },
  arriba: { position: 'absolute', left: 14, right: 14 },
  tramos: { flexDirection: 'row', gap: 3 },
  tramo: { flex: 1, height: 2, borderRadius: 2, overflow: 'hidden', backgroundColor: conAlfa(K.blanco, 0.22) },
  tramoLleno: { flex: 1, backgroundColor: K.blanco, transformOrigin: 'left' },
  marca: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  marcaTexto: { fontSize: 10, letterSpacing: 2.4, textTransform: 'uppercase', color: conAlfa(K.tinta, 0.72) },
  cerrar: { position: 'absolute', right: 14, padding: 6 },
  velo: { backgroundColor: conAlfa(K.cielo, 0.97) },
  hoja: { flex: 1, alignItems: 'center', gap: 22 },
  tarjeta: { borderRadius: 2, overflow: 'hidden', backgroundColor: conAlfa(K.blanco, 0.07) },
  solido: { paddingVertical: 14, alignItems: 'center' },
  solidoTexto: { fontSize: 15, fontWeight: '600', color: K.cielo },
  aviso: { color: K.tinta, fontSize: 15, textAlign: 'center', paddingHorizontal: 32, lineHeight: 21 },
  botonAviso: { marginTop: 18, paddingHorizontal: 18, paddingVertical: 10, borderWidth: 1, borderColor: conAlfa(K.blanco, 0.3), borderRadius: 999 },
  botonAvisoTexto: { color: K.tinta, fontSize: 14 },
});
