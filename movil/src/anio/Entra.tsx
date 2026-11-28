import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../Texto';
import { LLEGA } from '../movimiento';
import type { TextStyle } from 'react-native';

/**
 * CÓMO ENTRA CADA COSA EN «MI AÑO», con los nombres de la maqueta (galería 28): `d` es cuándo, en milisegundos desde
 * que llega la lámina. La lámina se monta de nuevo cada vez que llega, así que todo arranca de cero.
 */
export type ComoEntra = 'sube' | 'golpe' | 'aparece' | 'barre' | 'gira' | 'alza' | 'salta' | 'crece';

const DURA: Record<ComoEntra, number> = { sube: 800, golpe: 750, aparece: 600, barre: 900, gira: 900, alza: 900, salta: 550, crece: 1100 };

/** Con «Reducir movimiento», todo quieto desde el principio. Lo pone `MiAnio`. */
export const Quieto = { si: false };

function estilo(como: ComoEntra, v: Animated.Value): Animated.WithAnimatedObject<ViewStyle> {
  const tramo = (entrada: number[], salida: number[]) => v.interpolate({ inputRange: entrada, outputRange: salida });
  switch (como) {
    case 'sube':
      return { opacity: v, transform: [{ translateY: tramo([0, 1], [34, 0]) }] };
    case 'golpe':
      return { opacity: tramo([0, 0.55, 1], [0, 1, 1]), transform: [{ scale: tramo([0, 0.55, 0.76, 1], [2.3, 1.05, 0.95, 1]) }] };
    case 'aparece':
      return { opacity: v };
    case 'barre':
      return { opacity: v, transform: [{ translateX: tramo([0, 1], [-12, 0]) }] };
    case 'gira':
      return {
        opacity: tramo([0, 0.7, 1], [0, 1, 1]),
        transform: [{ perspective: 500 }, { rotateY: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: ['-100deg', '12deg', '0deg'] }) }, { scale: tramo([0, 0.7, 1], [0.6, 1.06, 1]) }],
      };
    case 'alza':
      return { transformOrigin: 'bottom', transform: [{ scaleY: v }] };
    case 'salta':
      return { opacity: tramo([0, 0.7, 1], [0, 1, 1]), transform: [{ scale: tramo([0, 0.7, 1], [0, 1.28, 1]) }] };
    case 'crece':
      return { transformOrigin: 'left', transform: [{ scaleX: v }] };
  }
}

export function E({ como = 'sube', d = 0, style, children }: { como?: ComoEntra; d?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const v = useRef(new Animated.Value(Quieto.si ? 1 : 0)).current;
  useEffect(() => {
    if (Quieto.si) return;
    const a = Animated.timing(v, { toValue: 1, duration: DURA[como], delay: d, easing: LLEGA, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, como, d]);
  return <Animated.View style={[style, estilo(como, v)]}>{children}</Animated.View>;
}

/** El reloj de la lámina, en milisegundos desde que llegó: mueve los números que suben y las escenas. */
export function useReloj(hasta: number): number {
  const [t, setT] = useState(Quieto.si ? 1e6 : 0);
  useEffect(() => {
    if (Quieto.si) return;
    const inicio = Date.now();
    let cuadro = 0;
    const paso = () => {
      const ahora = Date.now() - inicio;
      setT(ahora);
      if (ahora < hasta) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [hasta]);
  return t;
}

export const entre = (x: number) => Math.min(1, Math.max(0, x));
/** La curva de las escenas de la maqueta: lenta, rápida, lenta. */
export const suave = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
/** 412380 → «412.380». */
export const miles = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Un número que sube hasta `n` (como `data-cuenta`), empezando a los `desde` ms. */
export function Cuenta({ n, desde = 450, style, conPuntos = true }: { n: number; desde?: number; style?: StyleProp<TextStyle>; conPuntos?: boolean }) {
  const t = useReloj(desde + 1700);
  const x = entre((t - desde) / 1600);
  const v = n * (1 - Math.pow(1 - x, 4));
  return <Text style={style}>{conPuntos ? miles(v) : String(Math.round(v))}</Text>;
}

const LATE = Easing.bezier(0.37, 0, 0.63, 1);

/** Algo que late (la invitación a tocar, el día que faltaste). */
export function useLatido(veces = -1, retraso = 0) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (Quieto.si) return;
    const ida = Animated.sequence([
      Animated.timing(v, { toValue: 0.35, duration: 900, easing: LATE, useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 900, easing: LATE, useNativeDriver: true }),
    ]);
    const a = Animated.sequence([Animated.delay(retraso), Animated.loop(ida, { iterations: veces })]);
    a.start();
    return () => a.stop();
  }, [v, veces, retraso]);
  return v;
}
