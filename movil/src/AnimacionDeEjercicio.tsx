import { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { Asset } from 'expo-asset';
import { SvgXml } from 'react-native-svg';
import { C, MUSCULOS } from './colores';
import { sinMovimiento } from './movimiento';

/**
 * CÓMO SE HACE CADA EJERCICIO (9/12, la «3 + 1» de la galería 39): tres cuadros que van y vuelven.
 *
 * Un archivo por grupo, como asset y no adentro del código: una OTA no los vuelve a bajar si no cambiaron, y el
 * código no carga 5 MB. Salen de `_tmp-ejercicios/ejercicios.json` (los hace el chat de modelos), partidos por el
 * grupo que el ejercicio tiene en `schema.sql`.
 */
const ARCHIVOS: Record<string, number> = {
  pecho: require('../assets/animaciones/pecho.xml'),
  espalda: require('../assets/animaciones/espalda.xml'),
  hombros: require('../assets/animaciones/hombros.xml'),
  biceps: require('../assets/animaciones/biceps.xml'),
  triceps: require('../assets/animaciones/triceps.xml'),
  cuadriceps: require('../assets/animaciones/cuadriceps.xml'),
  isquiotibiales: require('../assets/animaciones/isquiotibiales.xml'),
  gluteos: require('../assets/animaciones/gluteos.xml'),
  aductores: require('../assets/animaciones/aductores.xml'),
  gemelos: require('../assets/animaciones/gemelos.xml'),
  core: require('../assets/animaciones/core.xml'),
  cardio: require('../assets/animaciones/cardio.xml'),
};

export type Cuadros = string[];
const leidos = new Map<string, Promise<Record<string, Cuadros>>>();

async function leer(modulo: number) {
  const asset = Asset.fromModule(modulo);
  if (Platform.OS === 'web') return (await fetch(asset.uri)).text();
  await asset.downloadAsync();
  // Se pide acá y no arriba: en la vista web este módulo no existe.
  const FS = await import('expo-file-system/legacy');
  return FS.readAsStringAsync(asset.localUri ?? asset.uri);
}

// react-native-svg no lee clases: cada músculo lleva su color, y el que no trabaja (m0) se queda con el de la figura.
const pintar = (svg: string) =>
  svg.replace(/ class="m([0-3])"/g, (_, n: '0' | '1' | '2' | '3') => (n === '0' ? '' : ` fill="${MUSCULOS[`m${n}`]}"`));

function partir(xml: string) {
  const r: Record<string, Cuadros> = {};
  const ejercicio = /<ejercicio id="([^"]+)">([\s\S]*?)<\/ejercicio>/g;
  for (let m = ejercicio.exec(xml); m; m = ejercicio.exec(xml)) {
    const cuadros = m[2].match(/<svg[\s\S]*?<\/svg>/g);
    if (cuadros?.length === 3) r[m[1]] = cuadros.map(pintar);
  }
  return r;
}

function deGrupo(grupo: string): Promise<Record<string, Cuadros>> {
  let p = leidos.get(grupo);
  if (!p) {
    // Si no se pudo leer, la próxima apertura vuelve a probar.
    p = leer(ARCHIVOS[grupo]).then(partir).catch(() => {
      leidos.delete(grupo);
      return {};
    });
    leidos.set(grupo, p);
  }
  return p;
}

/** Los dibujos de los grupos a la vista, y qué grupos ya se leyeron (mientras tanto, el lugar queda guardado). */
export function useAnimaciones(grupos: string[]) {
  const [dibujos, setDibujos] = useState<Record<string, Cuadros>>({});
  const [leidosYa, setLeidosYa] = useState<string[]>([]);
  const clave = [...new Set(grupos.filter((g) => g in ARCHIVOS))].sort().join(',');
  useEffect(() => {
    if (!clave) return;
    let vivo = true;
    const lista = clave.split(',');
    void Promise.all(lista.map(deGrupo)).then((r) => {
      if (!vivo) return;
      setDibujos((a) => Object.assign({}, a, ...r));
      setLeidosYa((a) => [...new Set([...a, ...lista])]);
    });
    return () => {
      vivo = false;
    };
  }, [clave]);
  return { dibujos, esperando: (grupo: string) => grupo in ARCHIVOS && !leidosYa.includes(grupo) };
}

const IDA = [0, 1, 2, 1];

/** Un solo reloj para todas: ida y vuelta a tres cuadros por segundo. Con «Reducir movimiento», quietas en el del medio. */
export function usePaso(activo: boolean) {
  const [paso] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    let reloj: ReturnType<typeof setInterval> | undefined;
    void sinMovimiento().then((quieto) => {
      if (!vivo) return;
      if (quieto) return paso.setValue(1);
      let i = 0;
      reloj = setInterval(() => paso.setValue(IDA[++i % IDA.length]), 333);
    });
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, [activo, paso]);
  return paso;
}

export default function AnimacionDeEjercicio({ cuadros, paso, lado }: { cuadros: Cuadros; paso: Animated.Value; lado: number }) {
  return (
    <View style={{ width: lado, height: lado }} pointerEvents="none">
      {/* Los tres montados y uno a la vista: cambiar el `xml` lo volvería a leer en cada cuadro. */}
      {cuadros.map((xml, k) => (
        <Animated.View
          key={k}
          style={[StyleSheet.absoluteFill, { opacity: paso.interpolate({ inputRange: [k - 0.5, k, k + 0.5], outputRange: [0, 1, 0], extrapolate: 'clamp' }) }]}
        >
          <SvgXml xml={xml} width={lado} height={lado} color={C.tinta} />
        </Animated.View>
      ))}
    </View>
  );
}
