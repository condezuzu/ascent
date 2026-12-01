import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { plataforma } from '@plataforma';
import { eventos } from '@compartido/eventos';
import { leerViva } from '@compartido/sesionViva';
import { hoyISO } from '@nucleo/fechas';
import { tocaElAviso } from '@nucleo/resumenDelAnio';
import { T } from '@nucleo/textos';
import { useCartelVisible } from '../cartelVisible';
import { C, conAlfa, conTema } from '../colores';
import { DEL_ANIO } from '../coloresFijos';
import FondoOctogonal from '../FondoOctogonal';
import { irAPestana } from '../irAPestana';
import { LLEGA, SE_VA, sinMovimiento } from '../movimiento';
import { Text } from '../Texto';
import Tocable from '../Tocable';
import { useTema } from '../useTema';
import { claveAnioAbierto } from './datosDelAnio';
import { Constelacion } from './DibujosDeNovedad';
import { ANIO_ENCENDER, ANIO_MIRAR, ANIO_PORTAL, claveAvisoDelAnio, entradaTermino, novedadDelAnio, type Portal } from './novedadDelAnio';

/** Cuánto queda a la vista, sin contar cómo entra y cómo se va. */
const QUEDA_MS = 3500;
const MARGEN = 14;

/**
 * El botón «Mi año» se agranda hasta ser la pantalla y su color se apaga en el cielo del resumen: cuando la pantalla
 * cambia, ya es del mismo negro. Con el color hasta el final, saltaba de golpe de lila a negro (1/12).
 */
function PortalDelAnio() {
  useTema();
  const router = useRouter();
  const { height: alto } = useWindowDimensions();
  const [desde, setDesde] = useState<Portal | null>(null);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const dejar = eventos.escuchar(ANIO_PORTAL, (dato) => {
      const p = dato as Portal;
      const ir = () => router.push(p.antes ? '/mi-anio?antes=1' : '/mi-anio');
      void sinMovimiento().then((quieto) => {
        if (quieto || !(p.w > 0 && p.h > 0)) return ir();
        v.setValue(0);
        setDesde(p);
        Animated.timing(v, { toValue: 1, duration: 620, easing: SE_VA, useNativeDriver: true }).start(ir);
        // Ya tapado por «Mi año», que entra con un fundido.
        clearTimeout(reloj);
        reloj = setTimeout(() => setDesde(null), 1500);
      });
    });
    return () => {
      dejar();
      clearTimeout(reloj);
    };
  }, [router, v]);
  if (!desde) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', left: desde.x, top: desde.y, width: desde.w, height: desde.h, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, (alto * 2.6) / desde.h] }) }] }}
    >
      <FondoOctogonal relleno={C.claro} corte={10} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: v.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 0, 1, 1] }) }]}>
        <FondoOctogonal relleno={DEL_ANIO.cielo} corte={10} />
      </Animated.View>
    </Animated.View>
  );
}

/**
 * EL AVISO DEL RESUMEN, ARRIBA DE INICIO (galería 33, 28/11): se despliega desde un punto, queda 3,5 s con una línea que
 * muestra cuánto le queda y se vuelve a cerrar. Tocarlo lleva a Ajustes, con la tarjeta encendida.
 *
 * Una vez por día durante los 15 días, hasta que se abre «Mi año». Nunca arriba de la entrada, de un pedido de amistad
 * o de un entrenamiento: espera, y sin contar como visto.
 */
export default function AvisoDelAnio({ enInicio }: { enInicio: boolean }) {
  useTema();
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const ancho = width - MARGEN * 2;
  const cartel = useCartelVisible();
  const [visible, setVisible] = useState(false);
  const mostrando = useRef(false);
  const adelantoPendiente = useRef(false);
  const [punto, rollo, icono, texto, brillo, tiempo, sale] = useRef([0, 0, 0, 0, 0, 1, 1].map((x) => new Animated.Value(x))).current;
  const corriendo = useRef<Animated.CompositeAnimation | null>(null);
  const ahora = useRef({ enInicio, cartel: !!cartel });
  ahora.current = { enInicio, cartel: !!cartel };

  const mirar = useCallback(async () => {
    const puede = () => !mostrando.current && ahora.current.enInicio && !ahora.current.cartel && entradaTermino() && !leerViva().inicio;
    if (!puede()) return;
    const n = await novedadDelAnio().catch(() => null);
    if (!n) return;
    const clave = claveAvisoDelAnio(n.uid);
    if (n.antes) {
      // El adelanto: solo cuando se lo pide, y no deja nada anotado.
      if (!adelantoPendiente.current) return;
    } else {
      const [abierto, ultimo] = await Promise.all([
        plataforma.almacenamiento.leer(claveAnioAbierto(n.uid, n.anio)).catch(() => null),
        plataforma.almacenamiento.leer(clave).catch(() => null),
      ]);
      if (!tocaElAviso(hoyISO(), !!abierto, ultimo)) return;
    }
    // Mientras se preguntaba pudo empezar un entrenamiento, llegar un pedido o cambiar de pestaña.
    if (!puede()) return;
    mostrando.current = true;
    adelantoPendiente.current = false;
    if (!n.antes) void plataforma.almacenamiento.guardar(clave, hoyISO()).catch(() => undefined);
    setVisible(true);
  }, []);

  useEffect(() => {
    if (enInicio && !cartel) void mirar();
  }, [enInicio, cartel, mirar]);
  useEffect(() => {
    const alMirar = eventos.escuchar(ANIO_MIRAR, (dato) => {
      if ((dato as { adelanto?: boolean } | undefined)?.adelanto) adelantoPendiente.current = true;
      void mirar();
    });
    const alVolver = plataforma.ciclo.alCambiar((si) => {
      if (si) void mirar();
    });
    return () => {
      alMirar();
      alVolver();
    };
  }, [mirar]);

  const cerrar = useCallback(() => {
    corriendo.current = null;
    mostrando.current = false;
    setVisible(false);
  }, []);

  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    [punto, rollo, icono, texto, brillo].forEach((x) => x.setValue(0));
    tiempo.setValue(1);
    sale.setValue(1);
    void sinMovimiento().then((quieto) => {
      if (!vivo) return;
      const va = (v: Animated.Value, toValue: number, duration: number, delay = 0, easing = LLEGA) =>
        Animated.timing(v, { toValue, duration: quieto ? 1 : duration, delay: quieto ? 0 : delay, easing, useNativeDriver: true });
      corriendo.current = Animated.sequence([
        Animated.delay(600),
        Animated.parallel([
          va(punto, 1, 300),
          va(rollo, 1, 650, 180),
          va(icono, 1, 420, 260),
          va(texto, 1, 480, 420),
          Animated.sequence([
            Animated.delay(830),
            Animated.parallel([va(brillo, 1, 900, 70), Animated.timing(tiempo, { toValue: 0, duration: QUEDA_MS, easing: (x) => x, useNativeDriver: true })]),
          ]),
        ]),
        Animated.parallel([va(rollo, 0, 420, 0, SE_VA), va(texto, 0, 200, 0, SE_VA), va(punto, 0, 420, 0, SE_VA)]),
      ]);
      corriendo.current.start(({ finished }) => {
        if (finished && vivo) cerrar();
      });
    });
    return () => {
      vivo = false;
      corriendo.current?.stop();
    };
  }, [visible, punto, rollo, icono, texto, brillo, tiempo, sale, cerrar]);

  // Si aparece un pedido, empieza un entrenamiento o se cambia de pestaña, no se queda encima.
  useEffect(() => {
    if (visible && (!enInicio || cartel)) cerrar();
  }, [visible, enInicio, cartel, cerrar]);

  function tocar() {
    corriendo.current?.stop();
    Animated.timing(sale, { toValue: 0, duration: 260, easing: SE_VA, useNativeDriver: true }).start(() => {
      cerrar();
      irAPestana('ajustes');
      eventos.emitir(ANIO_ENCENDER);
    });
  }

  return (
    <>
      <PortalDelAnio />
      {visible && (
        <Animated.View
          testID="aviso-anio"
          style={[estilos.caja, { top: top + 6, width: ancho, opacity: sale, transform: [{ scale: sale.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }]}
          pointerEvents="box-none"
        >
          {/* El punto del que sale; se apaga apenas empieza a desplegarse. */}
          <Animated.View style={[estilos.punto, { opacity: rollo.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1, 0, 0] }), transform: [{ scale: punto }] }]} pointerEvents="none" />
          {/* Se ve la parte que las dos capas comparten: una entra desde la izquierda y la otra la compensa. */}
          <Animated.View style={[estilos.rollo, { transform: [{ translateX: rollo.interpolate({ inputRange: [0, 1], outputRange: [-ancho, 0] }) }] }]}>
            <Animated.View style={{ transform: [{ translateX: rollo.interpolate({ inputRange: [0, 1], outputRange: [ancho, 0] }) }] }}>
              <Tocable hundir={0.96} style={estilos.dentro} onPress={tocar} accessibilityRole="button" accessibilityLabel={T.anio.aviso}>
                <FondoOctogonal relleno={C.hoja} borde={C.claro} corte={11} />
                <Animated.View style={[estilos.icono, { opacity: icono, transform: [{ scale: icono.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
                  <Constelacion tam={26} />
                </Animated.View>
                <Animated.View style={[estilos.texto, { opacity: texto, transform: [{ translateX: texto.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }] }]}>
                  <Text style={estilos.etiqueta}>{T.anio.novedad}</Text>
                  <Text style={estilos.frase}>{T.anio.aviso}</Text>
                </Animated.View>
                <Text style={estilos.flecha}>›</Text>
                <View style={estilos.brilloCaja} pointerEvents="none">
                  <Animated.View style={[estilos.brillo, { transform: [{ translateX: brillo.interpolate({ inputRange: [0, 1], outputRange: [-130, ancho + 40] }) }, { skewX: '-18deg' }] }]}>
                    <LinearGradient colors={[conAlfa(DEL_ANIO.blanco, 0), conAlfa(DEL_ANIO.blanco, 0.2), conAlfa(DEL_ANIO.blanco, 0)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                  </Animated.View>
                  <Animated.View style={[estilos.tiempo, { transform: [{ scaleX: tiempo }] }]} />
                </View>
              </Tocable>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      )}
    </>
  );
}

const estilos = conTema(() => StyleSheet.create({
  caja: { position: 'absolute', left: MARGEN },
  punto: { position: 'absolute', left: 10, top: '50%', width: 10, height: 10, marginTop: -5, borderRadius: 999, backgroundColor: C.claro },
  rollo: { overflow: 'hidden' },
  dentro: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 12, paddingLeft: 12, paddingRight: 16 },
  icono: { width: 36, height: 36, borderRadius: 999, borderWidth: 1, borderColor: C.lineaFuerte, alignItems: 'center', justifyContent: 'center' },
  texto: { flex: 1 },
  etiqueta: { color: C.claro, fontSize: 11, letterSpacing: 2.4, textTransform: 'uppercase' },
  frase: { color: C.tinta, fontSize: 14, lineHeight: 19, fontWeight: '500', marginTop: 2 },
  flecha: { color: C.sub, fontSize: 22 },
  brilloCaja: { position: 'absolute', left: 11, right: 11, top: 0, bottom: 0, overflow: 'hidden' },
  brillo: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 120 },
  tiempo: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: C.claro, transformOrigin: 'left' },
}));
