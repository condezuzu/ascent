// Avisos entre partes de la app que no se conocen entre sí.
//
// NO tiene implementación por plataforma, y esa es la gracia: antes esto
// viajaba por `window.dispatchEvent`, que en Expo no existe. Un emisor en
// memoria hace exactamente lo mismo —los oyentes viven en el mismo proceso—,
// así que en vez de un puerto con dos implementaciones el problema desaparece.
//
// Vive igual en `plataforma/` porque el motivo de que exista es la migración.

// El aviso puede traer un dato o no traer nada. Casi todos no traen —"la
// sesión cambió, andá a mirar"—, pero el de "no se pudo guardar" necesita
// decir QUÉ, y sin esto había que dejar el mensaje en una variable suelta al
// lado del bus, que es un bus peor escrito en dos lugares.
type Oyente = (dato?: unknown) => void;

const oyentes = new Map<string, Set<Oyente>>();

export type Eventos = {
  emitir(nombre: string, dato?: unknown): void;
  /** Devuelve la función para dejar de escuchar. */
  escuchar(nombre: string, fn: Oyente): () => void;
};

/** Se agregó un ejercicio propio: quien tenga el catálogo cargado, lo vuelve a pedir. */
export const EJERCICIOS_CAMBIO = 'ascent:ejercicios-cambio';

/** Se guardó, activó o borró una rutina: el renglón de Inicio ("Hoy: …") se vuelve a armar. */
export const RUTINA_CAMBIO = 'ascent:rutina-cambio';
// La lista de hoy cambió solo en el teléfono («Solo hoy», 1/12). Aparte de `RUTINA_CAMBIO`: ese hace pedir las rutinas
// de nuevo a la base, y acá no hay nada nuevo que traer.
export const LISTA_DE_HOY_CAMBIO = 'ascent:lista-de-hoy-cambio';

export const eventos: Eventos = {
  emitir(nombre, dato) {
    // La garantía es: **los que estaban escuchando cuando se emitió reciben el
    // aviso**, pase lo que pase con las suscripciones mientras corre. Por eso
    // se recorre una copia.
    //
    // Sin ella el comportamiento depende de un detalle de `Set`: borrar un
    // elemento que la iteración todavía no visitó hace que no se visite, así
    // que un oyente podría dejar sin aviso a otro según el orden en que se
    // suscribieron. Con la copia, el orden no cambia nada.
    for (const fn of [...(oyentes.get(nombre) ?? [])]) fn(dato);
  },

  escuchar(nombre, fn) {
    const suyos = oyentes.get(nombre) ?? new Set<Oyente>();
    suyos.add(fn);
    oyentes.set(nombre, suyos);
    return () => {
      suyos.delete(fn);
      if (suyos.size === 0) oyentes.delete(nombre);
    };
  },
};
