import { fechaDelSello } from '@nucleo/fechas';
import { claveDeDibujo, logroDe } from '@nucleo/logros';
import { DIBUJOS } from '../../movil/src/logros/dibujos';
import { MATERIAL } from '../../movil/src/coloresFijos';

/** La medalla de «Guarda este momento» encima de la foto, abajo a la derecha (galería 40); en el visor, con el día. */
export default function SelloDeLogro({ logro, conDia = false }: { logro: { id: string; ganada: string }; conDia?: boolean }) {
  const l = logroDe(logro.id);
  const dibujo = l ? DIBUJOS[claveDeDibujo(l)] : undefined;
  if (!l || !dibujo) return null;
  return (
    <span className={conDia ? 'sello-logro con-dia' : 'sello-logro'} data-testid="sello-logro">
      <svg viewBox="0 0 64 64" style={{ color: MATERIAL[l.material] }} dangerouslySetInnerHTML={{ __html: dibujo }} />
      {conDia && <span className="sello-dia">{fechaDelSello(logro.ganada)}</span>}
    </span>
  );
}
