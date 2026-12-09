import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, type StyleProp, type TextStyle } from 'react-native';
import { hayQueContar, valorContado } from '@nucleo/contar';
import { Text } from './Texto';
import { L } from './fuentes';
import { MS } from './movimiento';
import { ContextoLlegada } from './Entra';

/**
 * UN NÚMERO QUE VIAJA hasta su valor nuevo en vez de reemplazarse. El mismo
 * que la web (`components/NumeroQueCuenta.tsx`), con las mismas dos reglas y
 * la misma cuenta (`nucleo/contar.ts`).
 *
 * 1. **La primera vez no se anima.** Si al abrir la app la racha contara de 0
 *    a 47, estaría contando una historia falsa: no subiste 47 hoy. Solo se
 *    anima cuando el número cambia con la pantalla a la vista.
 * 2. **Cifra tabular.** Sin ancho fijo por dígito el número se sacude mientras
 *    cuenta, que se ve peor que no animarlo. Acá lo pone `fontVariant`, que en
 *    la web es `tabular-nums`.
 *
 * CON "REDUCIR MOVIMIENTO" SALTA DIRECTO: contar es movimiento, y el ajuste
 * del sistema existe para quien eso le hace mal. En web es una media query; en
 * iOS es `AccessibilityInfo`, que además avisa si se cambia con la app
 * abierta.
 *
 * SIN `Animated`: lo que cambia no es una propiedad de estilo sino el TEXTO, y
 * eso `Animated` no lo interpola. Es un `requestAnimationFrame` como en la web.
 */
export default function NumeroQueCuenta({
  valor,
  ms = MS.cuenta,
  style,
  desdeCero,
  testID,
}: {
  valor: number;
  ms?: number;
  style?: StyleProp<TextStyle>;
  /** Al aparecer cuenta desde cero, en vez de arrancar puesto: una pantalla que entra, no un número que cambia. */
  desdeCero?: boolean;
  testID?: string;
}) {
  const [mostrado, setMostrado] = useState(desdeCero ? 0 : valor);
  const [quieto, setQuieto] = useState(false);
  // Lo que está EN PANTALLA, que no siempre es el valor anterior: si el número
  // cambia de nuevo a mitad de una cuenta —47 y enseguida 48—, la cuenta nueva
  // tiene que salir de donde quedó la vieja.
  const enPantalla = useRef(valor);
  enPantalla.current = mostrado;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setQuieto).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setQuieto);
    return () => sub.remove();
  }, []);

  // `desdeCero` VUELVE A CONTAR AL LLEGAR tocando la barra, como las rayas de los meses (8/12): la pestaña se monta
  // detrás desde que abre la app, y la cuenta de cuando se montaba pasaba sin que nadie la viera.
  const llegada = useContext(ContextoLlegada);
  const llegadaAntes = useRef(llegada);
  const [vuelta, setVuelta] = useState(0);
  useLayoutEffect(() => {
    if (llegada === llegadaAntes.current) return;
    llegadaAntes.current = llegada;
    if (!desdeCero || !llegada) return;
    enPantalla.current = 0;
    setMostrado(0);
    setVuelta((v) => v + 1);
  }, [llegada, desdeCero]);

  useEffect(() => {
    const desde = enPantalla.current;
    // Cuándo se cuenta y qué número va en cada instante vive en
    // `nucleo/contar.ts`, probado con números. Acá queda solo el reloj.
    if (!hayQueContar(desde, valor, quieto)) {
      setMostrado(valor);
      return;
    }
    let vivo = true;
    const t0 = Date.now();
    const paso = () => {
      if (!vivo) return;
      const t = (Date.now() - t0) / ms;
      setMostrado(valorContado(desde, valor, t));
      if (t < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
    return () => {
      vivo = false;
    };
  }, [valor, ms, quieto, vuelta]);

  return (
    <Text testID={testID} style={[{ fontFamily: L.dato }, style]} allowFontScaling={false}>
      {mostrado}
    </Text>
  );
}
