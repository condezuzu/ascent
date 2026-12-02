import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { CAJA, LINEAS, PUNTOS } from '@compartido/medallas';
import { T } from '@nucleo/textos';
import { C, conTema } from '../colores';
import FondoOctogonal from '../FondoOctogonal';
import { L } from '../fuentes';
import { sinMovimiento } from '../movimiento';
import { Text } from '../Texto';
import { useTema } from '../useTema';
import { Cuenta } from './Entra';

/** Va de 0 a 1 parejo y vuelve a empezar. Con «Reducir movimiento» se queda en `quieto`. */
export function useVueltas(ms: number, quieto = 0.5): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let vivo = true;
    let a: Animated.CompositeAnimation | null = null;
    void sinMovimiento().then((si) => {
      if (!vivo) return;
      if (si) return v.setValue(quieto);
      a = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
      a.start();
    });
    return () => {
      vivo = false;
      a?.stop();
    };
  }, [v, ms, quieto]);
  return v;
}

/** La figura de las medallas de la app, sin zona encendida: la cabeza, con la luz del rango. */
export function Constelacion({ tam }: { tam: number }) {
  useTema();
  return (
    <Svg width={tam} height={tam} viewBox={`0 0 ${CAJA} ${CAJA}`}>
      {LINEAS.map(([a, b]) => (
        <Line key={`${a}-${b}`} x1={PUNTOS[a][0]} y1={PUNTOS[a][1]} x2={PUNTOS[b][0]} y2={PUNTOS[b][1]} stroke={C.tinta} strokeOpacity={0.4} strokeWidth={0.45} strokeLinecap="round" />
      ))}
      {PUNTOS.slice(0, 16).map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r={i === 0 ? 1.1 : 0.75} fill={i === 0 ? C.claro : C.tinta} />
      ))}
    </Svg>
  );
}

/** Las tres rayitas de arriba de una lámina, que se llenan una atrás de la otra. */
function Tramos({ v }: { v: Animated.Value }) {
  useTema();
  return (
    <View style={estilos.tramos}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={estilos.tramo}>
          <Animated.View
            style={[estilos.lleno, { transform: [{ scaleX: v.interpolate({ inputRange: [0, i / 3, (i + 1) / 3, 1].filter((x, k, t) => k === 0 || x > t[k - 1]), outputRange: i === 0 ? [0, 1, 1] : i === 1 ? [0, 0, 1, 1] : [0, 0, 1] }) }] }]}
          />
        </View>
      ))}
    </View>
  );
}

function Marco({ atras = false }: { atras?: boolean }) {
  useTema();
  return (
    <Svg style={StyleSheet.absoluteFill} width={58} height={98}>
      <Rect x={0.5} y={0.5} width={57} height={97} rx={8} fill={C.fondo} stroke={C.lineaFuerte} strokeOpacity={atras ? 0.6 : 1} />
    </Svg>
  );
}

/** Dos láminas de «Mi año»: la de adelante flota. */
export function MiniLaminas({ anio }: { anio: number }) {
  useTema();
  const flota = useVueltas(5000, 0);
  const tramos = useVueltas(6000);
  return (
    <View style={estilos.mini}>
      <View style={[estilos.lamina, estilos.atras]}>
        <Marco atras />
      </View>
      <Animated.View testID="novedad-anio-lamina" style={[estilos.lamina, { transform: [{ translateY: flota.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -4, 0] }) }, { rotate: '5deg' }] }]}>
        <Marco />
        <Tramos v={tramos} />
        <View style={estilos.figura}>
          <Constelacion tam={44} />
        </View>
        <Text style={estilos.anio}>{anio}</Text>
      </Animated.View>
    </View>
  );
}

function Cuadro({ children }: { children: ReactNode }) {
  useTema();
  return (
    <View style={estilos.cuadro}>
      <FondoOctogonal relleno={C.fondo} borde={C.lineaFuerte} corte={10} />
      {children}
    </View>
  );
}

/** Dónde tocar: el punto blanco aparece, se aprieta y se va. */
function Dedo({ v, style }: { v: Animated.Value; style: object }) {
  useTema();
  return (
    <Animated.View
      style={[
        estilos.dedo,
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 0.35, 0.45, 0.6, 0.7, 1], outputRange: [0, 0, 1, 1, 0, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 0.45, 0.53, 0.6, 1], outputRange: [1.4, 1.4, 0.8, 1.1, 1.1] }) }],
        },
      ]}
    />
  );
}

/** QUÉ ES: tus días de verdad, y una fila que se va llenando. */
export function DibujoQueEs({ dias }: { dias: number }) {
  useTema();
  const v = useVueltas(4000, 0.7);
  return (
    <Cuadro>
      <Cuenta n={dias} desde={300} style={estilos.numero} />
      <View style={estilos.dias}>
        {Array.from({ length: 10 }, (_, i) => (
          <View key={i} style={estilos.diaVacio}>
            <Animated.View style={[estilos.dia, { opacity: v.interpolate({ inputRange: [0, 0.06 + i * 0.05, 0.1 + i * 0.05, 0.85, 1], outputRange: [0, 0, 1, 1, 0] }) }]} />
          </View>
        ))}
      </View>
    </Cuadro>
  );
}

/** DÓNDE ESTÁ: un teléfono con la tarjeta arriba, que late. */
export function DibujoDonde() {
  useTema();
  const v = useVueltas(2400, 0.5);
  return (
    <Cuadro>
      <Svg style={StyleSheet.absoluteFill} width={84} height={84}>
        <Rect x={24} y={9} width={36} height={66} rx={6} fill="none" stroke={C.sub} strokeOpacity={0.6} />
        <Rect x={29} y={14} width={12} height={2} fill={C.sub} fillOpacity={0.6} />
        {[40, 47, 54].map((y, i) => (
          <Rect key={y} x={29} y={y} width={[22, 16, 20][i]} height={2} fill={C.sub} fillOpacity={0.4} />
        ))}
        <Rect x={28.5} y={20.5} width={27} height={14} fill="none" stroke={C.claro} />
      </Svg>
      <Animated.View style={[estilos.tarjetita, { opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] }) }]} />
      <Dedo v={v} style={estilos.dedoDonde} />
    </Cuadro>
  );
}

/** CÓMO SE VE: las láminas pasan al tocar a la derecha. */
export function DibujoComo() {
  useTema();
  const v = useVueltas(4800, 0.15);
  const pagina = (i: number) => v.interpolate({ inputRange: [0, i / 3, i / 3 + 0.01, (i + 1) / 3 - 0.01, (i + 1) / 3, 1.01].filter((x, k, t) => k === 0 || x > t[k - 1]), outputRange: i === 0 ? [0, 1, 1, 0, 0] : [0, 0, 1, 1, 0, 0], extrapolate: 'clamp' });
  return (
    <Cuadro>
      <Svg style={StyleSheet.absoluteFill} width={84} height={84}>
        <Rect x={22} y={8} width={40} height={68} rx={6} fill="none" stroke={C.sub} strokeOpacity={0.6} />
      </Svg>
      <View style={estilos.pantallita}>
        <Tramos v={v} />
        {T.anio.novedadPaginas.map((t, i) => (
          <Animated.View key={t} style={[estilos.pagina, { opacity: pagina(i) }]}>
            <Text style={estilos.paginaTexto}>{t}</Text>
          </Animated.View>
        ))}
      </View>
      <Dedo v={v} style={estilos.dedoComo} />
    </Cuadro>
  );
}

const estilos = conTema(() => StyleSheet.create({
  mini: { width: 74, height: 104 },
  lamina: { position: 'absolute', top: 2, left: 12, width: 58, height: 98 },
  atras: { transform: [{ translateX: -9 }, { translateY: 4 }, { rotate: '-9deg' }] },
  tramos: { position: 'absolute', top: 5, left: 5, right: 5, flexDirection: 'row', gap: 2 },
  tramo: { flex: 1, height: 1.5, backgroundColor: C.linea },
  lleno: { height: 1.5, backgroundColor: C.tinta, transformOrigin: 'left' },
  figura: { position: 'absolute', left: 7, top: 13 },
  anio: { position: 'absolute', left: 6, bottom: 7, color: C.tinta, fontFamily: L.racha, fontWeight: '200', fontSize: 22, lineHeight: 26 },
  cuadro: { width: 84, height: 84 },
  numero: { position: 'absolute', left: 12, top: 14, color: C.tinta, fontFamily: L.racha, fontWeight: '200', fontSize: 34, lineHeight: 40 },
  dias: { position: 'absolute', left: 12, right: 12, bottom: 16, flexDirection: 'row', gap: 2 },
  diaVacio: { flex: 1, height: 5, backgroundColor: C.linea },
  dia: { flex: 1, backgroundColor: C.claro },
  tarjetita: { position: 'absolute', left: 28, top: 20, width: 28, height: 15, backgroundColor: C.claro },
  dedo: { position: 'absolute', width: 12, height: 12, borderRadius: 999, backgroundColor: C.tinta },
  dedoDonde: { left: 44, top: 24 },
  pantallita: { position: 'absolute', left: 22, top: 8, width: 40, height: 68 },
  pagina: { position: 'absolute', left: 0, right: 0, top: 24 },
  paginaTexto: { textAlign: 'center', color: C.tinta, fontFamily: L.racha, fontWeight: '300', fontSize: 13, lineHeight: 18 },
  dedoComo: { right: 16, top: 46 },
}));
