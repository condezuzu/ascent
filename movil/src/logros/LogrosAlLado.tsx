import { StyleSheet, View } from 'react-native';
import { T } from '@nucleo/textos';
import Tocable from '../Tocable';
import DiscoDeLogro, { logroDe } from './DiscoDeLogro';

/**
 * TUS TRES MEDALLAS, AL LADO DEL NOMBRE (galería 29; decidido el 3/12: ahí van solo estas tres, y la de rango y las
 * de marca bajan a su fila). Con `alTocar`, abren el muro; las de un amigo solo se ven.
 */
export default function LogrosAlLado({ puestas, tam = 22, alTocar }: { puestas: (string | null)[]; tam?: number; alTocar?: () => void }) {
  const logros = puestas.map((id) => (id ? logroDe(id) : null)).filter((l) => l !== null);
  if (!logros.length) return null;
  const discos = (
    <View style={estilos.fila}>
      {logros.map((l) => (
        <DiscoDeLogro key={l.id} logro={l} tam={tam} />
      ))}
    </View>
  );
  return alTocar ? (
    <Tocable testID="logros-al-lado" onPress={alTocar} hitSlop={8} accessibilityRole="button" accessibilityLabel={T.logros.titulo}>
      {discos}
    </Tocable>
  ) : (
    <View testID="logros-al-lado">{discos}</View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
