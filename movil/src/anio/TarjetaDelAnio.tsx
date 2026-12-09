import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { eventos } from '@compartido/eventos';
import { T } from '@nucleo/textos';
import Aparece from '../Aparece';
import { C, conAlfa, conTema } from '../colores';
import { DEL_ANIO } from '../coloresFijos';
import FondoOctogonal from '../FondoOctogonal';
import { L } from '../fuentes';
import Hoja from '../Hoja';
import { useRecargarAlVolver } from '../irAPestana';
import { MS, SE_VA } from '../movimiento';
import { Fantasma } from '../roles';
import { Text } from '../Texto';
import Tocable from '../Tocable';
import { useTema } from '../useTema';
import { DibujoComo, DibujoDonde, DibujoQueEs, MiniLaminas, useVueltas } from './DibujosDeNovedad';
import { ANIO_ENCENDER, ANIO_MIRAR, ANIO_PORTAL, novedadConocida, novedadDelAnio, type NovedadDelAnio } from './novedadDelAnio';

const CORTE = 14;
/** El lado de la luz del borde. */
const LUZ = 26;

/** Una luz que recorre el borde del octágono en seis segundos. */
function LuzDelBorde({ w, h }: { w: number; h: number }) {
  useTema();
  const v = useVueltas(6000, 0.1);
  const k = CORTE;
  const puntos = [[k, 0], [w - k, 0], [w, k], [w, h - k], [w - k, h], [k, h], [0, h - k], [0, k], [k, 0]];
  const largos = puntos.slice(1).map(([x, y], i) => Math.hypot(x - puntos[i][0], y - puntos[i][1]));
  const total = largos.reduce((a, b) => a + b, 0);
  let va = 0;
  const inputRange = [0, ...largos.map((l) => (va += l) / total)];
  inputRange[inputRange.length - 1] = 1;
  const en = (c: 0 | 1) => v.interpolate({ inputRange, outputRange: puntos.map((p) => p[c] - LUZ / 2) });
  return (
    <Animated.View testID="novedad-anio-luz" pointerEvents="none" style={[estilos.luz, { transform: [{ translateX: en(0) }, { translateY: en(1) }] }]}>
      <Svg width={LUZ} height={LUZ}>
        <Defs>
          <RadialGradient id="luz-novedad" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={C.tinta} stopOpacity={0.9} />
            <Stop offset="0.18" stopColor={C.claro} stopOpacity={0.45} />
            <Stop offset="1" stopColor={C.claro} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={LUZ / 2} cy={LUZ / 2} r={LUZ / 2} fill="url(#luz-novedad)" />
      </Svg>
    </Animated.View>
  );
}

/** «Mi año», con un brillo que lo cruza. El brillo no llega a las esquinas cortadas. */
function BotonMiAnio({ alTocar, testID }: { alTocar: (en: View) => void; testID: string }) {
  useTema();
  const v = useVueltas(3400, 0);
  const caja = useRef<View>(null);
  return (
    <View ref={caja} collapsable={false}>
      <Tocable testID={testID} style={estilos.boton} onPress={() => caja.current && alTocar(caja.current)}>
        <FondoOctogonal relleno={C.claro} luz={C.claro} corte={10} />
        <View style={estilos.brilloCaja} pointerEvents="none">
          <Animated.View style={[estilos.brillo, { transform: [{ translateX: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [-70, -70, 340] }) }, { skewX: '-18deg' }] }]}>
            <LinearGradient colors={[conAlfa(DEL_ANIO.blanco, 0), conAlfa(DEL_ANIO.blanco, 0.6), conAlfa(DEL_ANIO.blanco, 0)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
        <Text style={estilos.botonTexto}>{T.anio.miAnio}</Text>
      </Tocable>
    </View>
  );
}

function Etiqueta({ texto }: { texto: string }) {
  useTema();
  const v = useVueltas(2200, 0);
  return (
    <View style={estilos.etiqueta}>
      <View>
        <View style={estilos.punto} />
        <Animated.View
          style={[estilos.late, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 3.4] }) }] }]}
        />
      </View>
      <Text style={estilos.etiquetaTexto}>{texto}</Text>
    </View>
  );
}

/**
 * LA NOVEDAD DEL RESUMEN DEL AÑO, ARRIBA EN AJUSTES (galería 30, dibujada por el chat de modelos). Sale los mismos 15
 * días que «Mi año», y solo si hay un resumen. «Qué es» lo explica en tres pasos.
 */
export default function TarjetaDelAnio({ alEncender }: { alEncender: () => void }) {
  useTema();
  const [novedad, setNovedad] = useState<NovedadDelAnio | null>(novedadConocida);
  const [hoja, setHoja] = useState(false);
  const [tam, setTam] = useState<{ w: number; h: number } | null>(null);
  const encendida = useRef(new Animated.Value(0)).current;
  const boton = useRef<View>(null);

  // Con un error de red queda como estaba: ni aparece ni desaparece sola.
  const mirar = useCallback(() => void novedadDelAnio().then(setNovedad).catch(() => undefined), []);
  useEffect(() => {
    mirar();
    return eventos.escuchar(ANIO_MIRAR, mirar);
  }, [mirar]);
  useRecargarAlVolver('ajustes', mirar);

  // Se llegó tocando el aviso: se enciende dos veces, para que se vea dónde estaba.
  const arriba = useRef(alEncender);
  arriba.current = alEncender;
  useEffect(
    () =>
      eventos.escuchar(ANIO_ENCENDER, () => {
        arriba.current();
        encendida.setValue(0);
        const pulso = Animated.sequence([
          Animated.timing(encendida, { toValue: 1, duration: 550, easing: SE_VA, useNativeDriver: true }),
          Animated.timing(encendida, { toValue: 0, duration: 550, easing: SE_VA, useNativeDriver: true }),
        ]);
        Animated.sequence([Animated.delay(320), Animated.loop(pulso, { iterations: 2 })]).start();
      }),
    [encendida]
  );

  if (!novedad) return null;
  const { anio, dias } = novedad;
  const abrir = (en: View) =>
    en.measureInWindow((x, y, w, h) => {
      setHoja(false);
      // Desde la hoja, el botón que se agranda es el de la tarjeta: la hoja es otra ventana y lo taparía.
      if (en === boton.current || !boton.current) return eventos.emitir(ANIO_PORTAL, { x, y, w, h });
      boton.current.measureInWindow((bx, by, bw, bh) => setTimeout(() => eventos.emitir(ANIO_PORTAL, { x: bx, y: by, w: bw, h: bh }), MS.sale));
    });

  return (
    <Aparece>
      <View testID="novedad-anio" style={estilos.tarjeta} onLayout={(e) => setTam({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: encendida }]} pointerEvents="none">
          <FondoOctogonal relleno={C.hoja} borde={C.claro} luz={C.claro} corte={CORTE} />
        </Animated.View>
        <FondoOctogonal relleno={C.hoja} borde={C.lineaFuerte} corte={CORTE} />
        {tam && <LuzDelBorde w={tam.w} h={tam.h} />}
        <Tocable testID="novedad-anio-ver" hundir={0.985} style={estilos.dentro} onPress={() => setHoja(true)} accessibilityRole="button" accessibilityLabel={`${T.anio.novedad}: ${T.anio.tuAnioEnAscent}. ${T.anio.queEs}`}>
          <View style={estilos.fila}>
            <Etiqueta texto={T.anio.novedad} />
            <Text style={estilos.fecha}>{T.anio.novedadFecha}</Text>
          </View>
          <View style={estilos.cuerpo}>
            <View style={estilos.texto}>
              <Text style={estilos.titulo}>{T.anio.tuAnioEnAscent}</Text>
              <Text style={estilos.bajada}>{T.anio.novedadBajada(anio)}</Text>
            </View>
            <MiniLaminas anio={anio} />
          </View>
          <View style={estilos.acciones}>
            <View ref={boton} collapsable={false}>
              <BotonMiAnio testID="novedad-anio-abrir" alTocar={() => boton.current && abrir(boton.current)} />
            </View>
            <Text style={estilos.ver}>{T.anio.queEs} ›</Text>
          </View>
        </Tocable>
      </View>

      <Hoja visible={hoja} alCerrar={() => setHoja(false)}>
        <View testID="novedad-anio-hoja">
          <Etiqueta texto={`${T.anio.novedad} · ${T.anio.novedadDesde}`} />
          <Text style={estilos.tituloHoja}>{T.anio.tuAnioEnAscent}</Text>
          <Text style={estilos.bajada}>{T.anio.novedadBajada(anio)}</Text>
          <View style={estilos.pasos}>
            {T.anio.novedadPasos(anio).map((p, i) => (
              <View key={p.que} style={estilos.paso}>
                {i === 0 ? <DibujoQueEs dias={dias} /> : i === 1 ? <DibujoDonde /> : <DibujoComo />}
                <View style={estilos.texto}>
                  <Text style={estilos.pasoTitulo}>{p.que}</Text>
                  <Text style={estilos.bajada}>{p.texto}</Text>
                </View>
              </View>
            ))}
          </View>
          <BotonMiAnio testID="novedad-anio-abrir-hoja" alTocar={abrir} />
          <Fantasma texto={T.anio.ahoraNo} alTocar={() => setHoja(false)} enHoja estilo={estilos.ahoraNo} />
        </View>
      </Hoja>
    </Aparece>
  );
}

const estilos = conTema(() => StyleSheet.create({
  tarjeta: { marginTop: 14, marginBottom: 24 },
  luz: { position: 'absolute', left: 0, top: 0, width: LUZ, height: LUZ },
  dentro: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16 },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  etiqueta: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  punto: { width: 6, height: 6, borderRadius: 999, backgroundColor: C.claro },
  late: { position: 'absolute', width: 6, height: 6, borderRadius: 999, borderWidth: 1, borderColor: C.claro },
  etiquetaTexto: { color: C.claro, fontSize: 11, letterSpacing: 2.6, textTransform: 'uppercase', fontWeight: '500' },
  fecha: { color: C.sub, fontSize: 12, fontFamily: L.dato },
  cuerpo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 },
  texto: { flex: 1 },
  titulo: { color: C.tinta, fontFamily: L.racha, fontWeight: '300', fontSize: 25, lineHeight: 29 },
  bajada: { color: C.sub, fontSize: 13.5, lineHeight: 19, marginTop: 5 },
  acciones: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14 },
  boton: { minHeight: 46, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  botonTexto: { color: C.fondo, fontSize: 15, fontWeight: '600' },
  brilloCaja: { position: 'absolute', left: 10, right: 10, top: 0, bottom: 0, overflow: 'hidden' },
  brillo: { position: 'absolute', top: 0, bottom: 0, width: 54 },
  ver: { color: C.sub, fontSize: 13.5 },
  tituloHoja: { color: C.tinta, fontFamily: L.racha, fontWeight: '300', fontSize: 34, lineHeight: 38, marginTop: 10 },
  pasos: { gap: 16, marginTop: 20, marginBottom: 22 },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pasoTitulo: { color: C.tinta, fontSize: 15, fontWeight: '500' },
  ahoraNo: { marginTop: 12 },
}));
