import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { fechaDelSello } from '@nucleo/fechas';
import { logroDe } from '@nucleo/logros';
import { conAlfa } from '../colores';
import { FIJO } from '../coloresFijos';
import { L } from '../fuentes';
import { Text } from '../Texto';
import DiscoDeLogro from './DiscoDeLogro';

/**
 * LA MEDALLA ENCIMA DE LA FOTO (galería 40): abajo a la derecha, con el día que se ganó. En la grilla va solo el disco.
 * Se dibuja, no se graba en la imagen: grabarla pedía una librería nativa nueva, o sea un build.
 */
export default function SelloDeLogro({ logro, tam, conDia = false, style }: { logro: { id: string; ganada: string }; tam: number; conDia?: boolean; style?: StyleProp<ViewStyle> }) {
  const l = logroDe(logro.id);
  if (!l) return null;
  return (
    <View testID="sello-logro" style={[estilos.sello, style]} pointerEvents="none">
      <DiscoDeLogro logro={l} tam={tam} />
      {conDia && <Text style={estilos.dia}>{fechaDelSello(logro.ganada)}</Text>}
    </View>
  );
}

// Sobre una foto: blanco con sombra, sin el color del rango.
const estilos = StyleSheet.create({
  sello: { position: 'absolute', alignItems: 'flex-end', gap: 6 },
  dia: { fontFamily: L.dato, fontSize: 12, letterSpacing: 0.5, color: FIJO.tinta, textShadowColor: conAlfa(FIJO.negro, 0.7), textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
});
