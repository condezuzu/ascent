import MuroDeLogros from '../src/logros/MuroDeLogros';
import DesenfoqueDeVuelta from '../src/DesenfoqueDeVuelta';

/** `/medallas` — el muro de medallas (galería 29), apilado: se entra desde tu perfil, se elige y se vuelve. */
export default function Pantalla() {
  return (
    <DesenfoqueDeVuelta>
      <MuroDeLogros />
    </DesenfoqueDeVuelta>
  );
}
