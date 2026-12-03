import type { Cliente } from '@cliente';
import type { Log, LogDeAmigo, Perfil, UsuarioPublico } from '@nucleo/tipos';
import { hoyISO, restarDias } from '@nucleo/fechas';
import { firmarConMiniaturas } from '@compartido/album';
import {
  medallasDe,
  medallasDePercentiles,
  topeHistorico,
  type Medalla,
  type PercentilDeEjercicio,
} from '@nucleo/medallas';
import { disponible } from '@nucleo/esquema';
import { rutinaPorDia, type DiaDeRutina } from '@nucleo/rutina';
import { tablaDeLogsDeAmigos, versionDelEsquema } from '@compartido/esquema';
import type { MiFuerza } from '@nucleo/tipos';

/**
 * LO QUE DIBUJA TU PERFIL, en dos tandas.
 *
 * POR QUÉ ESTÁ ACÁ Y NO EN LA PANTALLA (22/9). Eran sesenta líneas de consultas
 * escritas adentro de `app/yo/page.tsx`, y la app nativa necesitaba las mismas.
 * Copiarlas habría sido tener dos veces la regla de qué fotos se muestran y
 * cuántas, que es justo la clase de cosa que se corrige en un lado.
 *
 * DOS TANDAS Y NO OCHO CONSULTAS EN FILA. Antes la pantalla se dibujaba con la
 * primera respuesta y el planeta, las fotos y los amigos iban apareciendo de a
 * uno. Todo lo que puede ir junto va junto; la segunda tanda existe solo porque
 * necesita los ids que trae la primera.
 *
 * LAS FOTOS SON LAS QUE VEN TUS AMIGOS, y nada más: las mismas nueve que ve un
 * amigo entrando a tu perfil. Todas las fotos y cuáles se comparten se manejan
 * en el Álbum, que es otra pantalla y otra pregunta.
 */

/** Cuántas fotos se muestran en un perfil, el propio y el de un amigo. */
export const FOTOS_VISIBLES = 9;

export type FotoDePerfil = {
  id: string;
  url: string;
  miniatura?: string;
  /** La fecha solo si la foto cuelga de un día: una suelta no tiene cuándo. */
  fecha: string | null;
};

export type DatosDePerfil = {
  perfil: Perfil;
  fotos: FotoDePerfil[];
  amigos: UsuarioPublico[];
  /** Las medallas por marca, para el costado del nombre. */
  medallas: Medalla[];
};

export type PesoCompartido = { fecha: string; valor: number; de: 'moss' | 'ascent' };

/**
 * TUS PESOS, TAMBIÉN LOS DE MOSS (2/12, pedido del dueño por la sesión de Moss). Con la cuenta vinculada,
 * `moss.pesos_compartidos` junta los de las dos apps, uno por día (el mismo día, el de Ascent); sin vínculo da `[]`
 * y quedan los de acá. En kilos y por fecha. `null`: no se pudo leer. Los de Moss no se corrigen desde Ascent.
 */
export async function pesosConMoss(supabase: Cliente, uid: string): Promise<PesoCompartido[] | null> {
  const [juntos, propios] = await Promise.all([
    (supabase as unknown as { schema: (nombre: string) => Pick<Cliente, 'rpc'> }).schema('moss').rpc('pesos_compartidos', { desde: '2000-01-01', app: 'ascent' }),
    supabase.from('weights').select('fecha, valor').eq('user_id', uid).order('fecha'),
  ]);
  const deLasDos = !juntos.error && Array.isArray(juntos.data) ? (juntos.data as { fecha: string; kg: number; de: 'moss' | 'ascent' }[]) : [];
  if (deLasDos.length) return deLasDos.map((p) => ({ fecha: p.fecha, valor: Number(p.kg), de: p.de }));
  if (propios.error) return null;
  return ((propios.data ?? []) as { fecha: string; valor: number }[]).map((w) => ({ fecha: w.fecha, valor: Number(w.valor), de: 'ascent' }));
}

/**
 * TUS MEDALLAS POR MARCA. Se piden aparte de `cargarMiPerfil` porque la web las
 * necesita sin el resto —su pantalla de perfil tiene sus propias consultas— y
 * copiar la regla de qué se gana en dos lados es la clase de cosa que después
 * se corrige en uno solo.
 *
 * TRES DATOS Y NINGUNO ES NUEVO: tus mejores marcas (`mi_fuerza`, la misma que
 * usa Stats), tu peso corporal más reciente y tu sexo. La tabla de estándares
 * es por sexo y por peso corporal; sin esos dos el percentil no existe y
 * `medallasDe` devuelve una lista vacía, que es lo honesto.
 *
 * EL PESO ES EL MÁS RECIENTE DE `pesosConMoss`: con Moss vinculado, también el
 * de Moss, como el DOTS (migración 105). Va en kilos, que es como está la tabla
 * de estándares.
 *
 * NO SIRVE PARA UN AMIGO, y no por olvido: el peso corporal de otra persona no
 * se ve nunca, ni entre amigos (§16.7). Las medallas de un amigo tienen que
 * salir calculadas del lado del servidor; ver `migracion-46-medallas.sql`.
 */
export async function cargarMisMedallas(
  supabase: Cliente,
  uid: string,
  sexo: string | null
): Promise<Medalla[]> {
  const [{ data: f }, pesos, guardadas] = await Promise.all([
    supabase.rpc('mi_fuerza'),
    pesosConMoss(supabase, uid),
    supabase.from('medallas').select('ejercicio, percentil').eq('user_id', uid),
  ]);
  const marcas = ((f as MiFuerza | null)?.marcas ?? []).map((m) => ({ ejercicio: m.ejercicio, kg: m.kg }));
  const peso = pesos?.at(-1)?.valor ?? null;
  const hoy = medallasDe(sexo, peso, marcas);

  // EL MÁXIMO HISTÓRICO. El cálculo de arriba corre siempre y de cero, con el
  // peso corporal y el sexo de hoy; lo que se muestra y se guarda es el mayor
  // entre eso y lo que dio alguna vez. Así el percentil sigue al día y la
  // medalla no baja nunca, que es lo que se pidió el 25/9. Ver `topeHistorico`.
  //
  // SI NO SE PUDO LEER LO GUARDADO, NO SE ESCRIBE NADA. Sin las filas viejas
  // el máximo no es un máximo: es el valor de hoy, y guardarlo podría BAJAR un
  // récord por una consulta que falló. Se muestra lo de hoy y en la próxima
  // vuelta, con la base a mano, se arregla solo.
  if (guardadas.error) return hoy;

  const viejas = (guardadas.data ?? []) as PercentilDeEjercicio[];
  const mias = medallasDePercentiles(topeHistorico(hoy, viejas));
  void guardarParaAmigos(supabase, uid, mias);
  return mias;
}

/**
 * DEJA TUS MEDALLAS ESCRITAS PARA QUE LAS VEAN TUS AMIGOS.
 *
 * El percentil se calcula con tu mejor marca, tu peso corporal y tu sexo, y las
 * tres las tiene el dueño y solo el dueño: **el peso corporal de otra persona
 * no se ve nunca, ni entre amigos** (§16.7). Así que un amigo no puede
 * calcularlo ni queriendo, y lo que lee es este número ya derivado.
 *
 * SE REESCRIBE CADA VEZ QUE SE CALCULA, y por eso no hace falta ningún gancho
 * en "anotar peso" ni en "cambiar el sexo": cambiás cualquiera de las dos
 * cosas, abrís tu perfil o Inicio, y la fila queda al día. Es también lo que la
 * vuelve auto-reparable — un número que se escribió mal se corrige solo la
 * próxima vez.
 *
 * LO QUE SE ESCRIBE ES EL MÁXIMO HISTÓRICO y no el número de hoy: quien llama
 * ya hizo la cuenta con `topeHistorico`. Por eso esta fila solo puede subir, y
 * por eso un amigo nunca ve bajar una medalla porque el dueño engordó tres
 * kilos. Ver la cabecera de `nucleo/medallas.ts`.
 *
 * NO SE ESPERA NI SE AVISA SI FALLA. Es un espejo para otros, no un dato de
 * esta pantalla: que no se haya podido escribir no tiene que frenar ni ensuciar
 * lo que estás mirando, y la próxima vez se vuelve a intentar sola. Mientras la
 * migración 46 no esté corrida, la tabla no existe y esto falla callado — que
 * es exactamente el estado de hoy.
 */
async function guardarParaAmigos(supabase: Cliente, uid: string, mias: Medalla[]): Promise<void> {
  try {
    if (mias.length === 0) return;
    await supabase.from('medallas').upsert(
      mias.map((m) => ({ user_id: uid, ejercicio: m.ejercicio, percentil: m.percentil, actualizado: new Date().toISOString() })),
      { onConflict: 'user_id,ejercicio' }
    );
  } catch {
    // Ver arriba: falla callado a propósito.
  }
}

/**
 * LAS MEDALLAS DE UN AMIGO, leídas de lo que él dejó escrito.
 *
 * VIENE EL PERCENTIL CRUDO Y EL RESTO SE DERIVA ACÁ, con las mismas reglas que
 * las tuyas (`medallasDe` no sirve: necesita marcas, peso y sexo). Guardar
 * además el material sería guardar la misma verdad dos veces y poder
 * contradecirse.
 *
 * SE PREGUNTA PRIMERO SI LA FUNCIÓN ESTÁ. Sin la migración 46 no existe, y
 * llamarla igual sería un error en la consola de todo el que abra el perfil de
 * un amigo antes de que la base esté al día. Con la versión en mano, el camino
 * viejo es no mostrar medallas, que es exactamente lo que se ve hoy.
 */
export async function cargarMedallasDeAmigo(supabase: Cliente, uid: string): Promise<Medalla[]> {
  if (!disponible('medallasDeAmigo', await versionDelEsquema(supabase))) return [];
  const { data } = await supabase.rpc('medallas_de', { p_user: uid });
  const filas = (data ?? []) as { ejercicio: string; percentil: number }[];
  return medallasDePercentiles(filas);
}

/**
 * LAS MEDALLAS DE VARIOS AMIGOS, EN UNA SOLA CONSULTA.
 *
 * El ranking mostraba una medalla por fila y las traía con UNA consulta POR
 * amigo, en paralelo: con diez amigos son diez idas al servidor para pintar una
 * lista. Esto las trae todas juntas con `medallas_de_muchos` (migración 52) y
 * devuelve un mapa `id → medallas` listo para la fila.
 *
 * MISMA SEGURIDAD QUE LA DE A UNA: la función es `security invoker` y la RLS de
 * `medallas` ya deja leer solo las propias y las de los amigos, así que pedir
 * por un ajeno no devuelve nada aunque su id vaya en la lista.
 *
 * SIN LA MIGRACIÓN devuelve un mapa vacío, igual que la de a una devolvía []:
 * el ranking se dibuja sin medallas, que es lo que se ve hoy.
 */
export async function cargarMedallasDeMuchos(
  supabase: Cliente,
  uids: string[]
): Promise<Record<string, Medalla[]>> {
  if (uids.length === 0) return {};
  if (!disponible('medallasDeMuchos', await versionDelEsquema(supabase))) return {};
  const { data } = await supabase.rpc('medallas_de_muchos', { p_users: uids });
  const filas = (data ?? []) as { user_id: string; ejercicio: string; percentil: number }[];
  // Agrupar por usuario y derivar las medallas de cada uno con la misma regla.
  const porUsuario = new Map<string, { ejercicio: string; percentil: number }[]>();
  for (const f of filas) {
    const lista = porUsuario.get(f.user_id) ?? [];
    lista.push({ ejercicio: f.ejercicio, percentil: f.percentil });
    porUsuario.set(f.user_id, lista);
  }
  const salida: Record<string, Medalla[]> = {};
  for (const [id, lista] of porUsuario) salida[id] = medallasDePercentiles(lista);
  return salida;
}

/**
 * LOS AMIGOS DE UN AMIGO (migración 78), para su perfil. `null` = no se pudo o
 * la base no la tiene: la sección no se dibuja.
 */
export async function cargarAmigosDe(supabase: Cliente, quien: string): Promise<UsuarioPublico[] | null> {
  if (!disponible('amigosDeAmigos', await versionDelEsquema(supabase).catch(() => null))) return null;
  const { data: ids, error } = await supabase.rpc('amigos_de', { p_quien: quien });
  if (error || !Array.isArray(ids)) return null;
  if (ids.length === 0) return [];
  const { data, error: e2 } = await supabase.from('usuarios_publicos').select('*').in('id', ids as string[]);
  if (e2) return null;
  return ((data ?? []) as UsuarioPublico[]).sort((a, b) => b.racha_actual - a.racha_actual || a.username.localeCompare(b.username));
}

// LO ÚLTIMO QUE SE VIO DE TU PERFIL, para abrirlo al instante la próxima vez
// (14/10): esperar dos idas a la base con una ruedita era el "lag" de tocar tu foto.
let miPerfilEnMemoria: DatosDePerfil | null = null;
export function ultimoMiPerfil(): DatosDePerfil | null {
  return miPerfilEnMemoria;
}
export function olvidarMiPerfil(): void {
  miPerfilEnMemoria = null;
}

export async function cargarMiPerfil(supabase: Cliente, uid: string): Promise<DatosDePerfil | null> {
  const d = await traerMiPerfil(supabase, uid);
  if (d) miPerfilEnMemoria = d;
  return d;
}

async function traerMiPerfil(supabase: Cliente, uid: string): Promise<DatosDePerfil | null> {
  const [{ data: p }, { data: fs }, { data: rel }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', uid).single(),
    supabase
      .from('photos')
      .select('id, storage_path, log_id, creado')
      .eq('user_id', uid)
      .eq('visibilidad', 'amigos')
      .order('creado', { ascending: false })
      .limit(FOTOS_VISIBLES),
    supabase.from('friendships').select('*').eq('estado', 'aceptada'),
  ]);
  // `null` es "no se pudo", que la pantalla dibuja distinto de "no hay nada":
  // un perfil vacío y un perfil que no cargó se ven igual y no son lo mismo.
  if (!p) return null;

  const lista = (fs ?? []) as { id: string; storage_path: string; log_id: string | null }[];
  const logIds = lista.map((f) => f.log_id).filter(Boolean) as string[];
  const rutas = lista.map((f) => f.storage_path);
  const ids = ((rel ?? []) as { solicitante: string; destinatario: string }[]).map((r) =>
    r.solicitante === uid ? r.destinatario : r.solicitante
  );

  const [logsFotos, { enteras: firmadas, minis: chicas }, us, medallas] = await Promise.all([
    logIds.length ? supabase.from('logs').select('id, fecha').in('id', logIds).then((r) => r.data ?? []) : [],
    firmarConMiniaturas(supabase, rutas),
    ids.length
      ? supabase.from('usuarios_publicos').select('*').in('id', ids).then((r) => (r.data ?? []) as UsuarioPublico[])
      : [],
    // Van en la SEGUNDA tanda y no en la primera porque necesitan el sexo, que
    // viene en el perfil. Al lado de las fotos y los amigos no cuestan tiempo:
    // todo lo que puede ir junto va junto.
    cargarMisMedallas(supabase, uid, (p as Perfil).sexo),
  ]);

  const cuando = new Map((logsFotos as { id: string; fecha: string }[]).map((l) => [l.id, l.fecha]));
  return {
    perfil: p as Perfil,
    fotos: lista.map((f, i) => ({
      id: f.id,
      url: firmadas[i] ?? '',
      miniatura: chicas[i] ?? undefined,
      fecha: f.log_id ? (cuando.get(f.log_id) ?? null) : null,
    })),
    amigos: (us as UsuarioPublico[]).sort((a, b) => (a.username ?? '').localeCompare(b.username ?? '')),
    medallas,
  };
}

/** Cuántos días de la semana de un amigo se ven en su perfil. */
export const DIAS_VISIBLES = 7;

export type PerfilDeAmigo = {
  usuario: UsuarioPublico;
  /** `true` solo si la amistad está aceptada: sin eso no se ve nada suyo. */
  esAmigo: boolean;
  /** El pedido que le mandé YO y todavía no contestó. */
  pedidoPendiente: boolean;
  /** El que me mandó ÉL: el id de la fila, que es con lo que se acepta. */
  pedidoRecibido: string | null;
  /** Su última semana. Vacío si no es amigo. */
  logs: LogDeAmigo[];
  fotos: FotoDePerfil[];
  /** Sus medallas por marca. Vacío si no es amigo, o si falta la migración 46. */
  medallas: Medalla[];
};

/**
 * EL PERFIL DE OTRO, con lo que la base deja ver.
 *
 * NO ES UN ESPEJO DEL PROPIO, y la diferencia es de privacidad, no de dibujo:
 * de un amigo NO se ven sus días de descanso —son configuración suya, y la
 * semana se dibuja sin ellos— ni su peso ni su correo. Lo que se ve es lo que
 * la RLS deja leer a un amigo aceptado, y por eso `esAmigo` decide si se
 * consulta: pedir lo demás sin la amistad sería pedirle a la base que diga que
 * no, once veces.
 */
/**
 * NO PODER PREGUNTAR NO ES "NO EXISTE" (4/10). Las dos primeras consultas
 * miraban solo `data`: sin señal, el perfil de un amigo decía "Este usuario no
 * existe", o lo mostraba como si no fuera tu amigo, con el botón de agregar.
 * `null` sigue siendo "no existe"; esto es "no se sabe".
 */
export const NO_SE_PUDO = 'no-se-pudo' as const;

/**
 * LA RUTINA DE UN AMIGO: qué hace cada día de la semana, con los nombres ya
 * puestos. Vacío si la escondió, si no entrenó en cuatro semanas, o si la base
 * todavía no tiene la migración 64 — las tres se ven igual a propósito: la
 * sección no aparece y nadie se entera de que alguien la apagó.
 */
/**
 * SU RUTINA, Y POR QUÉ ESTÁ VACÍA SI LO ESTÁ (12/10). Vacía podía ser "la
 * escondió" o "no anotó nada", y las dos se veían igual: nada. Quien entraba
 * pensaba que estaba roto. Ahora, si NO la escondió y no hay datos, se dice;
 * si la escondió, sigue sin dibujarse nada.
 */
export async function cargarSuRutina(supabase: Cliente, otro: string): Promise<{ dias: DiaDeRutina[]; sinDatos: boolean }> {
  const dias = await cargarRutinaDeAmigo(supabase, otro);
  if (dias.length > 0) return { dias, sinDatos: false };
  if (!disponible('entrenarConOtro', await versionDelEsquema(supabase).catch(() => null))) return { dias, sinDatos: false };
  const { data, error } = await supabase.rpc('me_muestra_su_rutina', { p_quien: otro });
  return { dias, sinDatos: !error && data === true };
}

export async function cargarRutinaDeAmigo(supabase: Cliente, otro: string): Promise<DiaDeRutina[]> {
  if (!disponible('rutinaDeAmigo', await versionDelEsquema(supabase).catch(() => null))) return [];
  const [{ data: filas }, { data: catalogo }] = await Promise.all([
    supabase.rpc('rutina_de_amigo', { p_quien: otro }),
    supabase.from('ejercicios').select('id, nombre'),
  ]);
  const nombre = new Map(((catalogo ?? []) as { id: string; nombre: string }[]).map((e) => [e.id, e.nombre]));
  const sesiones = ((filas ?? []) as { fecha: string; bloques: { ejercicio: string; series: number | null }[] | null }[]).map((f) => ({
    fecha: f.fecha,
    bloques: f.bloques ?? [],
  }));
  return rutinaPorDia(sesiones).map((d) => ({
    dia: d.dia,
    ejercicios: d.ejercicios.map((e) => ({ ejercicio: nombre.get(e.ejercicio) ?? e.ejercicio, series: e.series })),
  }));
}

export async function cargarPerfilDeAmigo(
  supabase: Cliente,
  yo: string,
  otro: string
): Promise<PerfilDeAmigo | null | typeof NO_SE_PUDO> {
  // QUIÉN ES, SI SON AMIGOS Y DE DÓNDE SE LEEN SUS DÍAS, A LA VEZ (20/10): iban en fila, y
  // medido en la vista de la nativa eran tres idas y vueltas antes de pedir las fotos.
  const [{ data: u, error: errUsuario }, { data: rel, error: errRelacion }, deAmigos] = await Promise.all([
    supabase.from('usuarios_publicos').select('*').eq('id', otro).maybeSingle(),
    supabase
      .from('friendships')
      .select('*')
      .or(`and(solicitante.eq.${yo},destinatario.eq.${otro}),and(solicitante.eq.${otro},destinatario.eq.${yo})`)
      .maybeSingle(),
    tablaDeLogsDeAmigos(supabase),
  ]);
  if (errUsuario) return NO_SE_PUDO;
  if (!u) return null;
  if (errRelacion) return NO_SE_PUDO;
  const esAmigo = rel?.estado === 'aceptada';
  const base = {
    usuario: u as UsuarioPublico,
    esAmigo,
    // DE QUIÉN ES EL PEDIDO. Sin mirar quién lo mandó, el perfil de alguien que
    // te había pedido amistad decía "Pedido de amistad enviado", y no había
    // cómo aceptarlo desde ahí.
    pedidoPendiente: rel?.estado === 'pendiente' && rel.solicitante === yo,
    pedidoRecibido: rel?.estado === 'pendiente' && rel.solicitante === otro ? (rel.id as string) : null,
    logs: [] as LogDeAmigo[],
    fotos: [] as FotoDePerfil[],
    medallas: [] as Medalla[],
  };
  if (!esAmigo) return base;

  const desde = restarDias(hoyISO(), DIAS_VISIBLES - 1);
  const [{ data: ls }, { data: fs }, medallas] = await Promise.all([
    supabase.from(deAmigos).select('id, user_id, fecha, es_descanso, planeta_del_dia, racha_del_dia').eq('user_id', otro).gte('fecha', desde).order('fecha'),
    supabase
      .from('photos')
      .select('id, storage_path, log_id, creado')
      .eq('user_id', otro)
      .order('creado', { ascending: false })
      .limit(FOTOS_VISIBLES),
    // Las suyas, del número que él dejó escrito: su peso corporal no se ve
    // nunca, ni entre amigos, así que calcularlas acá es imposible.
    cargarMedallasDeAmigo(supabase, otro),
  ]);

  const lista = (fs ?? []) as { id: string; storage_path: string; log_id: string | null }[];
  const logIds = lista.map((f) => f.log_id).filter(Boolean) as string[];
  const rutas = lista.map((f) => f.storage_path);
  const [logsFotos, { enteras: firmadas, minis: chicas }] = await Promise.all([
    logIds.length ? supabase.from(deAmigos).select('id, fecha').in('id', logIds).then((r) => r.data ?? []) : [],
    firmarConMiniaturas(supabase, rutas),
  ]);
  const cuando = new Map((logsFotos as { id: string; fecha: string }[]).map((l) => [l.id, l.fecha]));

  return {
    ...base,
    medallas,
    logs: (ls ?? []) as LogDeAmigo[],
    fotos: lista.map((f, i) => ({
      id: f.id,
      url: firmadas[i] ?? '',
      miniatura: chicas[i] ?? undefined,
      fecha: f.log_id ? (cuando.get(f.log_id) ?? null) : null,
    })),
  };
}
