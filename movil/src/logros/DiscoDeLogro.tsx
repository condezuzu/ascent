import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { DEL_ANIO, DE_VIDA, type Logro } from '@nucleo/logros';
import { T } from '@nucleo/textos';
import { MATERIAL } from '../coloresFijos';
import { DIBUJOS } from './dibujos';

type Texto = { nombre: string; como: string };
/** El nombre y el cómo de una medalla. */
export const textosDe = (l: Logro): Texto =>
  (l.familia === 'delAnio' ? (T.logros.delAnio as Record<string, Texto>) : (T.logros.deVida as Record<string, Texto>))[l.id];

/** La medalla de un id de la base (`racha-60`, `2026-asistencia-80`), o `null` si no está en el catálogo. */
export function logroDe(idBase: string): Logro | null {
  const delAnio = /^\d{4}-(.+)$/.exec(idBase);
  return (delAnio ? DEL_ANIO.find((l) => l.id === delAnio[1]) : DE_VIDA.find((l) => l.id === idBase)) ?? null;
}

/** EL DISCO DE UNA MEDALLA, con el dibujo del chat de modelos en el color de su material. */
export default function DiscoDeLogro({ logro, tam, apagado = false }: { logro: Logro; tam: number; apagado?: boolean }) {
  const dibujo = DIBUJOS[logro.familia === 'delAnio' ? `anio:${logro.id}` : logro.id];
  return (
    <View style={[{ width: tam, height: tam }, apagado && estilos.apagado]} pointerEvents="none">
      {!!dibujo && (
        <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${dibujo}</svg>`} width={tam} height={tam} color={MATERIAL[logro.material]} />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  // La que no tienes se ve, apagada: el nombre de abajo no baja con ella (va en otro color).
  apagado: { opacity: 0.32 },
});
