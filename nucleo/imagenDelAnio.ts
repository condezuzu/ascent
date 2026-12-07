/**
 * LA IMAGEN PARA COMPARTIR «MI AÑO» (5/12: «que mande la última captura»). La app manda los textos ya armados —los
 * mismos de la lámina de cierre, en su idioma— y la web solo los dibuja: así hay una sola fuente para cada número.
 */
export type ImagenDelAnio = {
  rango: number;
  planeta: string | null;
  kicker: string;
  porciento: number;
  dias: string;
  deLos: string;
  celdas: { titulo: string; valor: string; pie: string; palabra?: boolean }[];
  /** Ids de la base (`2026-pierna`, `racha-60`), las de más valor primero. */
  medallas: string[];
  /** De quién es (7/12: «así cuando lo compartís sabes quién es»): su usuario y la URL pública de su foto. */
  nombre: string;
  foto: string | null;
};

export function enlaceDeImagenDelAnio(sitio: string, d: ImagenDelAnio): string {
  return `${sitio}/compartir/anio?d=${encodeURIComponent(JSON.stringify(d))}`;
}

const texto = (x: unknown, max = 48) => (typeof x === 'string' ? x.slice(0, max) : '');

/** Lo que llega por la URL, recortado: cualquiera puede llamar a la ruta con lo que quiera. */
export function leerImagenDelAnio(param: string | null): ImagenDelAnio | null {
  let x: Partial<Record<keyof ImagenDelAnio, unknown>>;
  try {
    x = JSON.parse(param ?? '');
  } catch {
    return null;
  }
  if (!x || typeof x !== 'object') return null;
  const celdas = Array.isArray(x.celdas) ? x.celdas.slice(0, 6) : [];
  return {
    rango: Math.min(7, Math.max(1, Math.round(Number(x.rango) || 1))),
    planeta: typeof x.planeta === 'string' ? x.planeta.slice(0, 20) : null,
    kicker: texto(x.kicker, 24),
    porciento: Math.min(100, Math.max(0, Number(x.porciento) || 0)),
    dias: texto(x.dias, 8),
    deLos: texto(x.deLos, 60),
    celdas: celdas.map((c: Record<string, unknown>) => ({ titulo: texto(c?.titulo, 24), valor: texto(c?.valor, 16), pie: texto(c?.pie, 32), palabra: !!c?.palabra })),
    medallas: (Array.isArray(x.medallas) ? x.medallas : []).filter((m): m is string => typeof m === 'string').slice(0, 5),
    nombre: texto(x.nombre, 30),
    foto: typeof x.foto === 'string' ? x.foto.slice(0, 300) : null,
  };
}

/**
 * LAS MEDALLAS PRENDIDAS (5/12: «con el bastoncito, un lazo rojo, como las de los militares, en las esquinas, medio
 * inclinadas, que no se balanceen»). Las mismas en la lámina de cierre y en la imagen. `x`: del borde de su lado al
 * centro; `alto`: cuánto sube desde abajo; `giro` en grados. La primera, la de más valor, en la esquina de la derecha.
 */
export const PRENDIDAS = [
  { lado: 'derecha', x: 32, alto: 0, giro: 9 },
  { lado: 'izquierda', x: 32, alto: 0, giro: -8 },
  { lado: 'derecha', x: 86, alto: 12, giro: -4 },
  { lado: 'izquierda', x: 86, alto: 10, giro: 6 },
  { lado: 'derecha', x: 140, alto: 3, giro: 3 },
] as const;

/** Las medidas de una prendida a escala 1: la cinta arriba y el disco abajo, del mismo ancho. */
export const PRENDIDA = { ancho: 56, cinta: 46, disco: 56 } as const;

/** La cinta, en `0 0 56 46`: el bastoncito, el lazo con sus rayas y la argolla de la que cuelga el disco. */
export function cintaDeMedalla(c: { lazo: string; raya: string; metal: string }): string {
  // El lazo termina en punta (15,33 → 28,40 → 41,33): cada raya baja hasta ese borde.
  const fondo = (x: number) => 33 + (x <= 28 ? x - 15 : 41 - x) * (7 / 13);
  const raya = (a: number, b: number, color: string) =>
    `<polygon points="${a},5 ${b},5 ${b},${fondo(b)}${a < 28 && b > 28 ? ' 28,40' : ''} ${a},${fondo(a)}" fill="${color}"/>`;
  return [
    `<polygon points="15,5 41,5 41,33 28,40 15,33" fill="${c.lazo}"/>`,
    raya(17.4, 19, c.raya),
    raya(37, 38.6, c.raya),
    raya(26.4, 29.6, c.metal),
    // El pliegue de abajo y la sombra del bastoncito.
    `<polygon points="15,28 41,28 41,33 28,40 15,33" fill="#000" fill-opacity="0.2"/>`,
    `<rect x="15" y="5" width="26" height="3" fill="#000" fill-opacity="0.28"/>`,
    `<rect x="11" y="1" width="34" height="5" rx="2.5" fill="${c.metal}"/>`,
    `<rect x="13.5" y="2" width="29" height="1.3" rx="0.65" fill="#fff" fill-opacity="0.5"/>`,
    `<circle cx="28" cy="42.6" r="2.7" fill="none" stroke="${c.metal}" stroke-width="1.6"/>`,
  ].join('');
}

/** Un destello de cuatro puntas arriba a la derecha del disco, en `0 0 64 64`. */
export const DESTELLO = '<path d="M49 9 L50.6 14.4 L56 16 L50.6 17.6 L49 23 L47.4 17.6 L42 16 L47.4 14.4 Z" fill="#fff"/>';

/** El brillo quieto de la imagen, en `0 0 64 64` sobre el disco: una franja de luz y un destello. */
export const BRILLO_DE_MEDALLA = [
  '<defs><clipPath id="d"><circle cx="32" cy="32" r="29.5"/></clipPath>',
  '<linearGradient id="f" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>',
  '<g clip-path="url(#d)"><rect x="12" y="-12" width="13" height="88" fill="url(#f)" transform="rotate(28 32 32)"/></g>',
  DESTELLO,
].join('');
