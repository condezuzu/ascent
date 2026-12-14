import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { plataforma } from '@plataforma';
import { eventos } from '@compartido/eventos';
import { subirFotoDelDia } from '@compartido/foto';
import { DIA_CAMBIO } from '@compartido/gimnasio';
import { miId } from '@compartido/quienSoy';
import { leerViva } from '@compartido/sesionViva';
import { hoyISO } from '@nucleo/fechas';
import { fotoCompartida, selloAlAzar } from '@nucleo/foto';
import { T } from '@nucleo/textos';
import type { Visibilidad } from '@nucleo/tipos';
import { ANIO_MIRAR, entradaTermino } from '../anio/novedadDelAnio';
import { AVISO_LIBRE, avisoLibre, ocuparAviso, soltarAviso } from '../avisoArriba';
import { useCartelVisible } from '../cartelVisible';
import { C, conAlfa, conTema } from '../colores';
import FondoOctogonal from '../FondoOctogonal';
import { prepararFoto, prepararMiniatura } from '../foto';
import { LLEGA, SE_VA, sinMovimiento } from '../movimiento';
import { supabase } from '../supabase';
import { Text } from '../Texto';
import Tocable from '../Tocable';
import { useTema } from '../useTema';
import DiscoDeLogro, { logroDe, textosDe } from './DiscoDeLogro';
import { logrosSinAviso, marcarAvisados, mostrarATodos } from './usoDeLogros';

/** Cuánto queda a la vista la línea de tiempo, sin contar cómo baja y cómo sube (galería 40). */
const QUEDA_MS = 6400;
const MARGEN = 14;
// Las curvas de la galería: se pasan un poco y vuelven.
const BAJA = Easing.bezier(0.2, 0.9, 0.25, 1.12);
const GIRA = Easing.bezier(0.2, 0.9, 0.3, 1.3);

type Fase = 'normal' | 'camara' | 'guardando' | 'guardada' | 'fallo';
type Foto = { uri: string; ancho: number; alto: number; sello: number };

/**
 * EL AVISO DEL LOGRO (galería 40, la B, 13/12): al ganar una medalla baja de arriba con la medalla a la izquierda,
 * «Felicidades» y su nombre. «Guarda este momento» abre la cámara y la foto va al álbum con la medalla; «Mostrar a
 * todos» la pone primera de tus tres. Si ganaste varias, bajan de a una.
 *
 * La base dice cuáles faltan avisar (`logros.avisada`, 110). Se marca al irse o al tocar un botón: si un pedido de
 * amistad lo tapa antes, vuelve la próxima vez.
 */
export default function AvisoDeLogro({ enInicio }: { enInicio: boolean }) {
  useTema();
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cartel = useCartelVisible();
  const [cola, setCola] = useState<string[]>([]);
  const [fase, setFase] = useState<Fase>('normal');
  const [mostrada, setMostrada] = useState<'no' | 'si' | 'fallo'>('no');
  const [alto, setAlto] = useState(160);
  const [baja, disco, brillo, tiempo] = useRef([0, 0, 0, 1].map((x) => new Animated.Value(x))).current;
  const quieto = useRef(false);
  const foto = useRef<Foto | null>(null);
  const mostrando = useRef(false);
  // Aparte de `mostrando`: soltar el lugar solo si de verdad se tomó. Con una sola marca, el efecto de abajo podía
  // correr mientras se preguntaba a la base, apagarla, y después nadie soltaba el lugar (13/12, lo cazó la prueba).
  const ocupando = useRef(false);
  const ahora = useRef({ enInicio, cartel: !!cartel });
  ahora.current = { enInicio, cartel: !!cartel };
  const id = cola[0] ?? null;
  const idActual = useRef(id);
  idActual.current = id;
  const logro = id ? logroDe(id) : null;

  const mirar = useCallback(async () => {
    const puede = () => ahora.current.enInicio && !ahora.current.cartel && entradaTermino() && !leerViva().inicio && avisoLibre();
    if (mostrando.current || !puede()) return;
    mostrando.current = true;
    // Las que esta versión no sabe dibujar esperan a una que sí.
    const ids = (await logrosSinAviso().catch(() => [] as string[])).filter((x) => logroDe(x));
    // Mientras se preguntaba pudo empezar un entrenamiento, llegar un pedido o bajar otro aviso.
    if (!ids.length || !puede()) {
      mostrando.current = false;
      return;
    }
    ocupando.current = true;
    ocuparAviso('logro');
    setCola(ids);
  }, []);

  useEffect(() => {
    if (enInicio && !cartel) void mirar();
  }, [enInicio, cartel, mirar]);
  useEffect(() => {
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const dejar = [
      eventos.escuchar(ANIO_MIRAR, () => void mirar()),
      eventos.escuchar(AVISO_LIBRE, () => void mirar()),
      // Al anotar el día se ganan muchas; la hoja de registrar todavía se está cerrando.
      eventos.escuchar(DIA_CAMBIO, () => {
        clearTimeout(reloj);
        reloj = setTimeout(() => void mirar(), 1500);
      }),
      plataforma.ciclo.alCambiar((si) => {
        if (si) void mirar();
      }),
    ];
    return () => {
      clearTimeout(reloj);
      dejar.forEach((f) => f());
    };
  }, [mirar]);

  useEffect(() => {
    if (cola.length || !ocupando.current) return;
    ocupando.current = false;
    mostrando.current = false;
    soltarAviso('logro');
  }, [cola]);

  const marcar = useCallback(() => {
    if (idActual.current) void marcarAvisados([idActual.current]).catch(() => undefined);
  }, []);

  const irse = useCallback(() => {
    tiempo.stopAnimation();
    marcar();
    Animated.timing(baja, { toValue: 0, duration: quieto.current ? 1 : 420, easing: SE_VA, useNativeDriver: true, isInteraction: false }).start(() => {
      setFase('normal');
      setMostrada('no');
      foto.current = null;
      setCola((c) => c.slice(1));
    });
  }, [baja, tiempo, marcar]);

  const correrTiempo = useCallback(
    (demora: number) => {
      tiempo.setValue(1);
      // Ninguna cuenta como interacción: si no, las otras pestañas esperaban 6,4 s para montarse (lo cazó entrar-con-todo).
      Animated.timing(tiempo, { toValue: 0, duration: QUEDA_MS, delay: demora, easing: (x) => x, useNativeDriver: true, isInteraction: false }).start(({ finished }) => {
        if (finished) irse();
      });
    },
    [tiempo, irse]
  );

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    [baja, disco, brillo].forEach((v) => v.setValue(0));
    tiempo.setValue(1);
    void sinMovimiento().then((q) => {
      if (!vivo) return;
      quieto.current = q;
      const d = (ms: number) => (q ? 1 : ms);
      Animated.parallel([
        Animated.timing(baja, { toValue: 1, duration: d(620), easing: BAJA, useNativeDriver: true, isInteraction: false }),
        Animated.timing(disco, { toValue: 1, duration: d(700), delay: q ? 0 : 220, easing: GIRA, useNativeDriver: true, isInteraction: false }),
        Animated.timing(brillo, { toValue: 1, duration: d(900), delay: q ? 0 : 750, easing: LLEGA, useNativeDriver: true, isInteraction: false }),
      ]).start();
      correrTiempo(q ? 0 : 800);
    });
    return () => {
      vivo = false;
    };
  }, [id, baja, disco, brillo, tiempo, correrTiempo]);

  // Un pedido de amistad baja al mismo lugar: este se va sin marcarse, y vuelve la próxima vez.
  useEffect(() => {
    if (!id || !cartel || fase !== 'normal') return;
    tiempo.stopAnimation();
    setMostrada('no');
    setCola([]);
  }, [id, cartel, fase, tiempo]);

  const subir = useCallback(async () => {
    const f = foto.current;
    const cual = idActual.current;
    if (!f || !cual) return;
    setFase('guardando');
    tiempo.stopAnimation();
    const fallo = () => {
      setFase('fallo');
      correrTiempo(0);
    };
    const lista = await prepararFoto(f.uri, f.ancho, f.alto);
    if (!lista.ok) return fallo();
    const miniatura = await prepararMiniatura(f.uri, f.ancho, f.alto);
    const uid = await miId(supabase);
    if (!uid) return fallo();
    const dia = hoyISO();
    const [perfil, log] = await Promise.all([
      supabase.from('profiles').select('visibilidad_default').eq('id', uid).maybeSingle(),
      supabase.from('logs').select('id').eq('user_id', uid).eq('fecha', dia).maybeSingle(),
    ]);
    const vis = (perfil.data as { visibilidad_default: Visibilidad } | null)?.visibilidad_default;
    const r = await subirFotoDelDia(supabase, {
      datos: lista.datos,
      miniatura,
      dia,
      logId: (log.data as { id: string } | null)?.id ?? null,
      visible: fotoCompartida(null, vis),
      subioRango: false,
      sello: f.sello,
      logro: cual,
    });
    if (r !== 'ok') return fallo();
    setFase('guardada');
    setTimeout(irse, 1800);
  }, [tiempo, correrTiempo, irse]);

  async function guardar() {
    tiempo.stopAnimation();
    marcar();
    setFase('camara');
    const seguir = () => {
      setFase('normal');
      correrTiempo(0);
    };
    try {
      const permiso = await ImagePicker.requestCameraPermissionsAsync();
      if (!permiso.granted) return seguir();
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
      const a = r.canceled ? null : r.assets?.[0];
      if (!a) return seguir();
      // El mismo nombre en cada intento: reintentar es subir LA MISMA foto (ver `subirFotoDelDia`).
      foto.current = { uri: a.uri, ancho: a.width, alto: a.height, sello: selloAlAzar() };
      await subir();
    } catch {
      setFase('fallo');
      correrTiempo(0);
    }
  }

  async function mostrar() {
    const cual = idActual.current;
    if (!cual) return;
    marcar();
    setMostrada((await mostrarATodos(cual).catch(() => false)) ? 'si' : 'fallo');
  }

  if (!id || !logro) return null;
  const { nombre } = textosDe(logro);
  const ancho = width - MARGEN * 2;
  return (
    <Animated.View
      testID="aviso-logro"
      onLayout={(e) => setAlto(e.nativeEvent.layout.height)}
      style={[estilos.caja, { top: top + 6, width: ancho, transform: [{ translateY: baja.interpolate({ inputRange: [0, 1], outputRange: [-(alto + top + 70), 0] }) }] }]}
    >
      <View style={estilos.dentro}>
        <FondoOctogonal relleno={C.hoja} borde={C.claro} corte={11} />
        <View style={estilos.arriba}>
          <Animated.View
            style={{
              opacity: disco,
              transform: [{ scale: disco.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }, { rotate: disco.interpolate({ inputRange: [0, 1], outputRange: ['-40deg', '0deg'] }) }],
            }}
          >
            <DiscoDeLogro logro={logro} tam={58} />
          </Animated.View>
          <View style={estilos.textos}>
            <Text style={estilos.etiqueta}>{T.logros.aviso.etiqueta}</Text>
            <Text testID="aviso-logro-nombre" style={estilos.nombre}>
              {nombre}
            </Text>
          </View>
        </View>
        <View style={estilos.botones}>
          {fase === 'normal' || fase === 'camara' ? (
            <>
              <Tocable testID="aviso-logro-guardar" hundir={0.96} style={estilos.guardar} onPress={() => void guardar()} disabled={fase === 'camara'} accessibilityRole="button">
                <Text style={estilos.guardarTexto}>{T.logros.aviso.guardar}</Text>
              </Tocable>
              {mostrada === 'si' ? (
                <Text testID="aviso-logro-mostrada" style={estilos.hecho}>
                  {T.logros.aviso.mostrada}
                </Text>
              ) : (
                <Tocable testID="aviso-logro-mostrar" onPress={() => void mostrar()} accessibilityRole="button">
                  <Text style={estilos.todos}>{mostrada === 'fallo' ? T.logros.noSePudo : T.logros.aviso.mostrar}</Text>
                </Tocable>
              )}
            </>
          ) : fase === 'fallo' ? (
            <>
              <Text style={estilos.estado}>{T.logros.aviso.noSeGuardo}</Text>
              <Tocable testID="aviso-logro-reintentar" onPress={() => void subir()} accessibilityRole="button">
                <Text style={estilos.todos}>{T.logros.aviso.reintentar}</Text>
              </Tocable>
            </>
          ) : (
            <Text testID="aviso-logro-estado" style={estilos.estado}>
              {fase === 'guardando' ? T.logros.aviso.guardando : T.logros.aviso.guardada}
            </Text>
          )}
        </View>
        <View style={estilos.brilloCaja} pointerEvents="none">
          <Animated.View style={[estilos.brillo, { transform: [{ translateX: brillo.interpolate({ inputRange: [0, 1], outputRange: [-130, ancho + 40] }) }, { skewX: '-18deg' }] }]}>
            <LinearGradient colors={[conAlfa(C.tinta, 0), conAlfa(C.tinta, 0.18), conAlfa(C.tinta, 0)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
          {(fase === 'normal' || fase === 'fallo') && <Animated.View style={[estilos.tiempo, { transform: [{ scaleX: tiempo }] }]} />}
        </View>
      </View>
    </Animated.View>
  );
}

const estilos = conTema(() => StyleSheet.create({
  caja: { position: 'absolute', left: MARGEN },
  dentro: { paddingTop: 14, paddingBottom: 14, paddingLeft: 14, paddingRight: 16 },
  arriba: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  textos: { flex: 1 },
  etiqueta: { color: C.claro, fontSize: 11, letterSpacing: 2.4, textTransform: 'uppercase' },
  nombre: { color: C.tinta, fontSize: 19, fontWeight: '500', marginTop: 2 },
  // En un teléfono angosto, «Mostrar a todos» baja abajo del botón.
  botones: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 8, marginTop: 13, minHeight: 36 },
  guardar: { borderWidth: 1, borderColor: C.tinta, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 16 },
  guardarTexto: { color: C.tinta, fontSize: 14 },
  todos: { color: C.sub, fontSize: 14 },
  hecho: { color: C.claro, fontSize: 14 },
  estado: { color: C.sub, fontSize: 14 },
  brilloCaja: { position: 'absolute', left: 11, right: 11, top: 0, bottom: 0, overflow: 'hidden' },
  brillo: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 120 },
  tiempo: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: C.claro, transformOrigin: 'left' },
}));
