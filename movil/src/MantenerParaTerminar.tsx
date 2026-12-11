import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { plataforma } from '@plataforma';
import { T } from '@nucleo/textos';
import { C, conTema } from './colores';
import FondoOctogonal from './FondoOctogonal';
import { LLEGA, SE_VA, sinMovimiento } from './movimiento';
import { Text } from './Texto';
import Tocable from './Tocable';
import { useTema } from './useTema';

/** Cuánto hay que mantener, y cuánto sigue el texto después de soltar: con el dedo encima no se lee. */
const MANTENER_MS = 1000;
const QUEDA_MS = 1500;
const LUZ = 60;

/**
 * «TERMINAR ENTRENAMIENTO» (galería 35, D + B, elegido el 30/11), siempre desde el 9/12. Crece cuando aparece.
 * Al tocarlo dice «Mantén para terminar» y se llena; soltado antes de tiempo no pasa nada y el texto sigue un momento.
 * Completo, termina con un destello. Con VoiceOver, que no puede mantener, hace la pregunta de siempre.
 */
export default function MantenerParaTerminar({ ocupado, prendido, alTerminar, alPreguntar }: { ocupado: boolean; prendido: boolean; alTerminar: () => Promise<void>; alPreguntar: () => void }) {
  useTema();
  const [avisa, setAvisa] = useState(false);
  const [ancho, setAncho] = useState(0);
  const [crece, lleno, cambio, luz, prende] = useRef([0, 0, 0, 0, prendido ? 1 : 0].map((x) => new Animated.Value(x))).current;
  const quieto = useRef(false);
  const listo = useRef(false);
  const relojes = useRef<{ fin?: ReturnType<typeof setTimeout>; aviso?: ReturnType<typeof setTimeout>; cierre?: ReturnType<typeof setTimeout> }>({});

  useEffect(() => {
    let vivo = true;
    void sinMovimiento().then((si) => {
      if (!vivo) return;
      quieto.current = si;
      if (si) return crece.setValue(1);
      Animated.timing(crece, { toValue: 1, duration: 700, easing: LLEGA, useNativeDriver: true }).start();
    });
    const r = relojes.current;
    return () => {
      vivo = false;
      [r.fin, r.aviso, r.cierre].forEach((x) => clearTimeout(x));
    };
  }, [crece]);

  useEffect(() => {
    Animated.timing(prende, { toValue: prendido ? 1 : 0, duration: quieto.current ? 1 : 600, easing: LLEGA, useNativeDriver: true }).start();
  }, [prendido, prende]);

  const textoA = (v: number) => Animated.timing(cambio, { toValue: v, duration: quieto.current ? 1 : 180, easing: LLEGA, useNativeDriver: true }).start();

  function apretar() {
    if (ocupado || listo.current) return;
    clearTimeout(relojes.current.aviso);
    setAvisa(true);
    textoA(1);
    plataforma.haptica.pulso();
    lleno.setValue(0);
    // El llenado muestra cuánto falta: va también con «Reducir movimiento».
    Animated.timing(lleno, { toValue: 1, duration: MANTENER_MS, easing: (x) => x, useNativeDriver: true }).start();
    relojes.current.fin = setTimeout(() => {
      listo.current = true;
      // Vuelve el texto de abajo, que ahora dice «Guardando…»: con poca señal el cierre tarda (5/12).
      textoA(0);
      plataforma.haptica.pulso();
      if (!quieto.current) Animated.timing(luz, { toValue: 1, duration: 900, easing: LLEGA, useNativeDriver: true }).start();
      // El destello se ve antes de que la pantalla pase al resumen.
      relojes.current.cierre = setTimeout(() => {
        // Si no se pudo terminar, el botón sigue en pantalla y tiene que volver a servir.
        void alTerminar().finally(() => {
          listo.current = false;
          luz.setValue(0);
          lleno.setValue(0);
          setAvisa(false);
          textoA(0);
        });
      }, quieto.current ? 0 : 320);
    }, MANTENER_MS);
  }

  function soltar() {
    clearTimeout(relojes.current.fin);
    // Sin mirar `avisa`: en un toque muy corto el estado todavía no cambió y el llenado quedaba completo.
    if (listo.current) return;
    Animated.timing(lleno, { toValue: 0, duration: 240, easing: SE_VA, useNativeDriver: true }).start();
    clearTimeout(relojes.current.aviso);
    relojes.current.aviso = setTimeout(() => {
      setAvisa(false);
      textoA(0);
    }, QUEDA_MS);
  }

  return (
    <Animated.View
      style={[estilos.caja, { opacity: crece.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scaleX: crece.interpolate({ inputRange: [0, 1], outputRange: [0.32, 1] }) }, { scaleY: crece.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }]}
    >
      <Animated.View
        pointerEvents="none"
        style={[estilos.luz, { opacity: luz.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }), transform: [{ scale: luz.interpolate({ inputRange: [0, 1], outputRange: [0.3, 18] }) }] }]}
      >
        <Svg width={LUZ} height={LUZ}>
          <Defs>
            <RadialGradient id="luz-terminar" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={C.tinta} stopOpacity={0.9} />
              <Stop offset="0.35" stopColor={C.claro} stopOpacity={0.6} />
              <Stop offset="1" stopColor={C.claro} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={LUZ / 2} cy={LUZ / 2} r={LUZ / 2} fill="url(#luz-terminar)" />
        </Svg>
      </Animated.View>
      <Tocable
        testID="terminar-grande"
        style={estilos.boton}
        onPressIn={apretar}
        onPressOut={soltar}
        // Más que lo que hay que mantener: si no, el sistema podría soltarlo antes.
        pressRetentionOffset={40}
        accessibilityRole="button"
        accessibilityLabel={T.sesion.terminarEntrenamiento}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && alPreguntar()}
        onAccessibilityTap={alPreguntar}
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      >
        <FondoOctogonal relleno={C.superficie} superficie borde={C.bordeOcto} corte={12} />
        {/* SE PRENDE CON LA RUTINA DE HOY HECHA (11/12, a pedido); hasta entonces, apagado. */}
        <Animated.View testID="terminar-prendido" pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: prende }]}>
          <FondoOctogonal relleno={C.claro} luz={C.claro} corte={12} />
        </Animated.View>
        {/* DE BORDE A BORDE, CON LAS ESQUINAS CORTADAS (5/12, «los lados no se llenan»): un octágono quieto que se
            destapa de izquierda a derecha. La ventana avanza y su contenido retrocede lo mismo. */}
        {ancho > 0 && (
          <Animated.View testID="terminar-lleno" pointerEvents="none" style={[estilos.ventana, { transform: [{ translateX: lleno.interpolate({ inputRange: [0, 1], outputRange: [-ancho, 0] }) }] }]}>
            <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: lleno.interpolate({ inputRange: [0, 1], outputRange: [ancho, 0] }) }] }]}>
              <FondoOctogonal relleno={C.lineaFuerte} corte={12} />
            </Animated.View>
          </Animated.View>
        )}
        <View style={estilos.textos}>
          <Animated.View style={{ opacity: cambio.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
            <Text style={[estilos.texto, prendido && estilos.textoPrendido]}>{ocupado ? T.sesion.guardando : T.sesion.terminarEntrenamiento}</Text>
          </Animated.View>
          <Animated.View style={[estilos.encima, { opacity: cambio }]} testID={avisa ? 'terminar-avisa' : undefined}>
            <Text style={[estilos.texto, prendido && estilos.textoPrendido]}>{T.sesion.mantenParaTerminar}</Text>
          </Animated.View>
        </View>
      </Tocable>
    </Animated.View>
  );
}

const estilos = conTema(() => StyleSheet.create({
  caja: { marginTop: 16 },
  luz: { position: 'absolute', left: '50%', top: '50%', width: LUZ, height: LUZ, marginLeft: -LUZ / 2, marginTop: -LUZ / 2 },
  // Chico y al medio (11/12, a pedido: «está muy grande»).
  boton: { minHeight: 46, paddingHorizontal: 30, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  ventana: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  textos: { alignItems: 'center', justifyContent: 'center' },
  encima: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  texto: { color: C.tinta, fontSize: 15, fontWeight: '600' },
  textoPrendido: { color: C.fondo },
}));
