/**
 * LAS HOJAS DE ANOTAR EL PESO Y LA FOTO (20/10, a pedido): colores fijos, que no se tiñen
 * con el rango. Los mismos de la galería.
 */
export const FIJO = {
  tinta: '#e8ecf6',
  sub: '#8a93a8',
  crema: '#c4c2ba',
  negro: '#05060a',
  borde: '#626b80',
  regla: '#0b0d13',
  linea: '#1d2230',
  raya: '#2a3040',
  error: '#e8705f',
  apretado: '#11141d',
  // Un botón que no se puede tocar. Más bajo y su texto pierde el piso de 4,5:1.
  deshabilitado: 0.85,
} as const;

/**
 * EL RESUMEN DEL AÑO (galería 28): un cielo negro fijo, y cada lámina toma el color de su rango (`paletaDe`). Los
 * metales del podio del favorito, los de la maqueta.
 */
export const DEL_ANIO = {
  cielo: '#03040a',
  tinta: '#eef1f8',
  sub: '#b3bacb',
  tenue: '#8a93a8',
  blanco: '#ffffff',
  negro: '#000000',
  oro: '#F2C230',
  plata: '#C9CED8',
  bronce: '#E08A3C',
  // La cinta de las medallas prendidas del cierre (5/12: «un lazo rojo, como las de los militares»).
  lazo: '#B3242C',
  rayaDelLazo: '#F1E3C2',
} as const;

/** LOS MATERIALES DE LAS MEDALLAS (galería 29): el color de cada disco, el de la maqueta; no siguen al rango. */
export const MATERIAL = { luna: '#C9CED8', planeta: '#6FA3F5', estrella: '#F2C230', galaxia: '#B58BFF', origen: '#6EE7CF' } as const;
