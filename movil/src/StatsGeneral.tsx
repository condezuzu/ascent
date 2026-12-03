import type React from 'react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { subioLoDeLaSesion } from '@compartido/antesDePreguntar';
import { Pressable, StyleSheet, View, Animated } from 'react-native';
import { supabase } from './supabase';
import { T } from '@nucleo/textos';
import { deISO, fechaLinda, hoyISO, MESES, restarDias } from '@nucleo/fechas';
import { aKilos, conComa, deKilos, limites, type Unidad } from '@nucleo/peso';
import { RANGOS, rangoDeRacha } from '@nucleo/rangos';
import { paletaDe } from '@nucleo/paletas';
import { duracionLinda, type ResumenSesiones } from '@nucleo/sesiones';
import { disponible } from '@nucleo/esquema';
import { useVersionDelEsquema } from '@compartido/esquema';
import { agruparPorDia, etiquetaDeDia, type DiaConSesiones } from '@nucleo/dias';
import type { Log } from '@nucleo/tipos';
import { plataforma } from '@plataforma';
import { CLAVE_META_PASOS, contraLaMeta, leerMeta, promedioDeLaSemana } from '@nucleo/pasos';
import { CLAVE_OBJETIVO_PESO, leerObjetivo } from '@nucleo/pesoObjetivo';
import { C, conTema, luz } from './colores';
import { useTema } from './useTema';
import GraficoPeso from './GraficoPeso';
import GraficoPasos from './GraficoPasos';
import Insignia from './Insignia';
import SeccionFuerza from './SeccionFuerza';
import PesoHoja from './PesoHoja';
import ListaDePesos from './ListaDePesos';
import ObjetivoDePeso from './ObjetivoDePeso';
import { useRecargarAlVolver } from './irAPestana';
import EstrellaQueTitila from './EstrellaQueTitila';
import { modosDeLasVidas } from '@nucleo/impulsos';
import { Text, TextInput } from './Texto';
import { L } from './fuentes';
import { Fantasma, Seccion, R } from './roles';
import Aparece from './Aparece';
import { LLEGA, MS, sinMovimiento } from './movimiento';
import Relleno from './Relleno';
import VidasDelMes from './VidasDelMes';
import Candado from './Candado';
import PesoSinDatos from './PesoSinDatos';

/**
 * STATS → GENERAL, lo que va además de los cuatro números. Las mismas
 * secciones y en el mismo orden que la web (`src/app/stats/page.tsx`), con
 * las cuentas del núcleo.
 *
 * EL GRÁFICO DEL PESO Y LAS INSIGNIAS DE LA ESCALERA, iguales a la web desde
 * el 18/9 (`GraficoPeso` e `Insignia`, con la cuenta y los dibujos
 * compartidos).
 *
 * LA FUERZA, también desde el 18/9, entre el peso y la escalera como en la
 * web (`SeccionFuerza`). El aviso de estancamiento va arriba de todo y lo pone
 * `Stats`.
 *
 * LOS PASOS (23/9) son lo único de esta pantalla que NO está en la web, y no
 * por falta de ganas: ningún navegador ve los pasos del teléfono. Van pegados
 * al peso porque son el otro gráfico de la misma clase —una tendencia diaria
 * del cuerpo, no del entrenamiento— y comparten la cuenta
 * (`nucleo/tendencia.ts`). Sin Health o sin permiso, la sección no existe:
 * no se muestra un hueco explicando lo que falta.
 */

export type Vidas = { quedan: number; total: number; tope?: number; vuelve: string | null; falta: number | null };
export type PesoAnotado = { fecha: string; valor: number; de?: 'moss' | 'ascent' };

export function LineaDeVidas({ vidas, logs, usadas: cubiertos }: { vidas: Vidas; logs: Log[]; usadas: string[] }) {
  useTema();
  // Con la 79 vuelven todas juntas; antes, de a una (y el texto dice cada cosa).
  const juntas = disponible('vidasDeUna', useVersionDelEsquema());
  const usadas = Math.max(0, vidas.total - vidas.quedan);
  // Se dejó de leer, pero VoiceOver lo sigue diciendo: es lo que la demostración cuenta sin palabras.
  const explicacion = [
    `${vidas.quedan} de ${vidas.total}.`,
    juntas ? T.impulso.notaJuntas : T.impulso.nota,
    vidas.vuelve ? (juntas ? T.impulso.vuelvenJuntas(fechaLinda(vidas.vuelve), usadas) : T.impulso.vuelve(fechaLinda(vidas.vuelve))) : '',
    vidas.falta !== null && vidas.falta > 0 ? T.impulso.seGanaEn(vidas.falta) : '',
  ].filter(Boolean).join(' ');
  return (
    <View style={estilos.vidas}>
      <Text style={estilos.et}>{T.impulso.titulo}</Text>
      <VidasDelMes
        vidas={vidas}
        fui={new Set(logs.filter((l) => !l.es_descanso).map((l) => l.fecha))}
        descansos={new Set(logs.filter((l) => l.es_descanso).map((l) => l.fecha))}
        usadas={new Set(cubiertos)}
        explicacion={explicacion}
      />
    </View>
  );
}

export default function StatsGeneral({
  logs,
  racha,
  rango,
  planeta,
  unidad,
  pesos,
  sexo,
  alta,
  alCambiar,
  calendario,
  anoAbierto = false,
}: {
  logs: Log[];
  racha: number;
  rango: number;
  planeta: string | null;
  unidad: Unidad;
  sexo: string | null;
  pesos: PesoAnotado[];
  alta?: string | null;
  alCambiar: () => void;
  /** El calendario del mes, para corregir días: se abre con el botón de debajo del año. */
  calendario?: React.ReactNode;
  /** El año entero, semana por semana: se abre tocando los meses, arriba (2/11, «Cifras»). */
  anoAbierto?: boolean;
}) {
  useTema();
  const [calendarioAbierto, setCalendarioAbierto] = useState(false);
  const [pesoAbierto, setPesoAbierto] = useState(false);
  const hoy = hoyISO();
  const pal = paletaDe(rango, planeta);

  // LOS PASOS DE APPLE HEALTH. `null` mientras no se sabe y también cuando no
  // hay —sin Health, sin permiso, en un iPad—, que para esta pantalla es lo
  // mismo: no se dibuja nada.
  //
  // UN AÑO, y no la ventana elegida: el botón "Todo" tiene que poder mostrar
  // todo sin volver a preguntarle a Health, y una consulta con los cubos por
  // día cuesta lo mismo por 30 que por 365 (ver `pasosPorDia`). Cambiar de
  // ventana es recortar una serie que ya está en memoria.
  const [pasos, setPasos] = useState<{ fecha: string; valor: number }[] | null>(null);
  const [metaPasos, setMetaPasos] = useState(leerMeta(null));
  const [objetivoPeso, setObjetivoPeso] = useState<number | null>(null);

  // LOS PASOS SON SU PROPIO SEGMENTO, CON SU PROPIA CARGA (27/9).
  //
  // El bug: los pasos solo se actualizaban al cerrar y abrir la app. Salían de
  // un efecto de montaje, y como Stats se queda montada al cambiar de pestaña
  // (ver `irAPestana`), ese efecto no volvía a correr nunca. HealthKit no avisa
  // cuando cambian los pasos, así que hay que volver a preguntarle: se hace al
  // ENTRAR a Stats, sin recargar el resto —es una consulta barata y aparte, y
  // lo ya mostrado no parpadea—. La `generación` descarta una respuesta vieja
  // que llegue tarde y pise a una nueva (dos entradas rápidas a la pestaña).
  const genPasos = useRef(0);
  const cargarPasos = useCallback(() => {
    const g = ++genPasos.current;
    plataforma.salud
      .pasosPorDia(365)
      .then((r) => {
        if (g === genPasos.current) setPasos(r);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let vivo = true;
    plataforma.almacenamiento
      .leer(CLAVE_META_PASOS)
      .then((m) => {
        if (vivo) setMetaPasos(leerMeta(m));
      })
      .catch(() => {});
    plataforma.almacenamiento
      .leer(CLAVE_OBJETIVO_PESO)
      .then((o) => {
        if (vivo) setObjetivoPeso(leerObjetivo(o));
      })
      .catch(() => {});
    cargarPasos();
    return () => {
      vivo = false;
    };
  }, [cargarPasos]);

  // Y otra vez al volver a Stats: es lo que faltaba para que los pasos del día
  // se actualicen sin cerrar la app.
  useRecargarAlVolver('stats', cargarPasos);

  // EL AÑO: 26 semanas, una columna por semana, de domingo a sábado. La misma
  // cuenta que la web.
  const entrenados = new Set(logs.filter((l) => !l.es_descanso).map((l) => l.fecha));
  const descansos = new Set(logs.filter((l) => l.es_descanso).map((l) => l.fecha));
  const finSemana = restarDias(hoy, deISO(hoy).getDay() - 6);
  const semanas: { fecha: string; clase: 'si' | 'descanso' | 'futuro' | '' }[][] = [];
  for (let i = 26 * 7 - 1; i >= 0; i--) {
    const f = restarDias(finSemana, i);
    const clase = f > hoy ? 'futuro' : entrenados.has(f) ? 'si' : descansos.has(f) ? 'descanso' : '';
    const col = Math.floor((26 * 7 - 1 - i) / 7);
    (semanas[col] ??= []).push({ fecha: f, clase });
  }

  const rangoActual = rangoDeRacha(racha);
  const ultimoEntrenado = [...entrenados].sort().pop();

  return (
    <View>
      <Aparece visible={anoAbierto}>
        <Seccion>{T.stats.elAno}</Seccion>
        <View style={[estilos.tarjeta, estilos.mapa]} testID="el-ano">
          {semanas.map((s, i) => (
            <ColumnaDelAno key={i} indice={i}>
              {s.map((c) => (
                <View
                  key={c.fecha}
                  style={[
                    estilos.celdaAno,
                    c.clase === 'si' && { backgroundColor: pal.claro },
                    // Hoy, o el último día entrenado: emite.
                    c.fecha === ultimoEntrenado && luz(pal.claro, 0.6, 3.5),
                    c.clase === 'descanso' && { backgroundColor: pal.principal, opacity: 0.25 },
                    c.clase === 'futuro' && { backgroundColor: 'transparent' },
                  ]}
                />
              ))}
            </ColumnaDelAno>
          ))}
        </View>
      </Aparece>

      {/* CORREGIR DÍAS (15/10): un botón que se ve como botón y abre el calendario del mes acá mismo. */}
      {calendario && (
        <>
          <Fantasma testID="corregir-dias" texto={T.calendario.corregirDias} alinear="flex-start" alTocar={() => setCalendarioAbierto((v) => !v)} accesibilidad={{ expanded: calendarioAbierto }} />
          {calendarioAbierto && calendario}
        </>
      )}

      <Sesiones />

      {/* Los tres casos de la web: con dos pesos o más, la tendencia; con uno,
          el número solo —decirle "anota tu peso" a quien acaba de anotarlo
          parece un error—; sin ninguno, la invitación. */}
      <Seccion derecha={<Candado />}>{pesos.length >= 2 ? T.stats.pesoTendencia : T.stats.peso}</Seccion>
      {pesos.length >= 2 && <GraficoPeso pesos={pesos} unidad={unidad} claro={pal.claro} objetivo={objetivoPeso} />}
      {pesos.length === 1 && (
        <Text style={estilos.pesoSolo}>
          {conComa(deKilos(pesos[0].valor, unidad).toFixed(1))}
          <Text style={estilos.unidad}> {unidad}</Text>
        </Text>
      )}
      {pesos.length < 2 && <PesoSinDatos conUno={pesos.length === 1} />}
      {/* La pantalla de anotar el peso (20/10) es una hoja: la misma que se abre desde Inicio. */}
      <Fantasma testID="abrir-anotar-peso" texto={T.peso.anotarPeso} alinear="flex-start" alTocar={() => setPesoAbierto(true)} />
      <PesoHoja visible={pesoAbierto} unidad={unidad} alCerrar={() => setPesoAbierto(false)} alGuardar={alCambiar} />
      {/* EL OBJETIVO DE PESO, arriba de la lista: un número al que llegar. De él
          sale el color de cada cambio (acercarse/alejarse) y el momento de haber
          llegado. Solo con al menos un peso anotado —sin peso no hay contra qué
          compararse—. Ver `ObjetivoDePeso` y `nucleo/pesoObjetivo.ts`. */}
      {pesos.length >= 1 && (
        <ObjetivoDePeso
          objetivo={objetivoPeso}
          unidad={unidad}
          pesoActual={pesos.length ? pesos[pesos.length - 1].valor : null}
          recientes={pesos}
          alCambiar={setObjetivoPeso}
        />
      )}
      {/* Solo los de Ascent: se corrigen y se borran por día en `weights`, y los de Moss son de Moss (2/12). */}
      <ListaDePesos pesos={pesos.filter((p) => p.de !== 'moss')} unidad={unidad} objetivo={objetivoPeso} alCambiar={alCambiar} />

      {/* LOS PASOS, si el teléfono los tiene. Con menos de dos días no hay
          tendencia que dibujar y no se pone nada: un gráfico de un punto es
          una mancha con un rótulo. */}
      {pasos && pasos.length >= 2 && (
        <>
          <Seccion>{T.stats.pasosTendencia}</Seccion>
          <PromedioDePasos pasos={pasos} meta={metaPasos} />
          <GraficoPasos pasos={pasos} claro={pal.claro} meta={metaPasos} alCambiarMeta={setMetaPasos} />
        </>
      )}

      {/* La fuerza convive con la racha, no la reemplaza (§16.1): va después
          del peso y antes de la escalera, que es el cierre de la pantalla. El
          peso corporal va en KILOS, que es como está la tabla de estándares. */}
      <SeccionFuerza
        unidad={unidad}
        sexo={sexo}
        pesoCorporal={pesos.length > 0 ? pesos[pesos.length - 1].valor : null}
        claro={pal.claro}
      />

      <Seccion>{T.stats.laEscalera}</Seccion>
      <View style={estilos.tarjeta}>
        {RANGOS.map((r) => {
          const pasado = rangoActual.n > r.n;
          const esActual = rangoActual.n === r.n;
          return (
            <View key={r.n} style={[estilos.filaRango, r.n < RANGOS.length && estilos.filaRangoLinea]}>
              <View style={!esActual && !pasado && { opacity: 0.45 }}>
                <Insignia rango={r.n} />
              </View>
              <Text style={[estilos.nombreRango, pasado && { color: C.sub }, !esActual && !pasado && { color: C.apagado }]}>{r.nombre}</Text>
              {esActual ? (
                <Text style={[estilos.actual, { color: pal.claro }]}>{T.stats.acaEstas}</Text>
              ) : (
                <Text style={estilos.dias}>{T.stats.diaN(r.desde === 0 ? 1 : r.desde)}</Text>
              )}
            </View>
          );
        })}
      </View>
      {alta && <Text testID="stats-descargaste" style={estilos.descargaste}>{T.stats.descargaste(deISO(alta).getDate(), MESES[deISO(alta).getMonth()], deISO(alta).getFullYear())}</Text>}
    </View>
  );
}

/** Las duraciones de las sesiones. Pide lo suyo, como `SeccionSesiones` de la web. */
function Sesiones() {
  useTema();
  const [r, setR] = useState<ResumenSesiones | null>(null);
  const [dias, setDias] = useState<DiaConSesiones[]>([]);

  const cargar = useCallback(async () => {
    // Con series de la sesión sin subir no se pregunta: queda lo que había.
    if (!(await subioLoDeLaSesion(supabase))) return;
    const { data, error } = await supabase.rpc('resumen_sesiones');
    // Si no se pudo preguntar queda lo que había: una recarga sin señal no
    // vacía la sección.
    if (error) return;
    setR(data as ResumenSesiones | null);
    const { data: filas } = await supabase
      .from('sesiones')
      .select('inicio, fin, estado, series, logs(fecha)')
      .order('inicio', { ascending: false })
      .limit(40);
    if (filas) setDias(agruparPorDia(filas).slice(0, 7));
  }, []);

  // Se pedía una sola vez (4/10): la sesión de hoy no aparecía en Stats hasta
  // desmontar la sección. Ahora también al volver, como los pasos.
  useEffect(() => {
    cargar();
  }, [cargar]);
  useRecargarAlVolver('stats', cargar);

  if (!r || (r.validas === 0 && r.abandonadas === 0 && r.cortas === 0)) return null;

  const fuera: string[] = [];
  if (r.abandonadas > 0) fuera.push(T.stats.sinDuracion_(r.abandonadas));
  if (r.cortas > 0) fuera.push(T.stats.masCortas(r.cortas));
  const techo = Math.max(1, ...dias.map((d) => d.segundos));

  return (
    <View>
      <Seccion>{T.stats.sesiones}</Seccion>
      {r.validas > 0 ? (
        <View style={estilos.dosNumeros}>
          <View style={estilos.numero}>
            <Text style={estilos.valor}>{duracionLinda(r.promedio_segundos ?? 0)}</Text>
            <Text style={estilos.etiqueta}>{T.stats.promedio}</Text>
          </View>
          <View style={estilos.numero}>
            <Text style={estilos.valor}>{duracionLinda(r.total_segundos)}</Text>
            <Text style={estilos.etiqueta}>{T.stats.totalEn(r.validas)}</Text>
          </View>
        </View>
      ) : (
        <Text style={estilos.nota}>{T.stats.sinDuracion}</Text>
      )}
      {dias.map((d) => (
        <View key={d.fecha} style={estilos.diaSesion}>
          <Text style={[estilos.dato, { width: 70 }]}>{etiquetaDeDia(d.fecha)}</Text>
          <View style={estilos.barra}>
            <Relleno fraccion={d.segundos / techo} style={estilos.relleno} />
          </View>
          <Text style={[estilos.dato, { width: 70, textAlign: 'right' }]}>
            {d.segundos > 0 ? duracionLinda(d.segundos) : '—'}
            {d.cuantas > 1 ? ` ×${d.cuantas}` : ''}
          </Text>
        </View>
      ))}
      {fuera.length > 0 && <Text style={estilos.nota}>{T.stats.fueraDelPromedio(fuera.join(', '))}</Text>}
    </View>
  );
}

/** EL PROMEDIO DIARIO DE LA SEMANA, bien a la vista y contra la meta (16/10, a pedido). */
function PromedioDePasos({ pasos, meta }: { pasos: { fecha: string; valor: number }[]; meta: number }) {
  useTema();
  const promedio = promedioDeLaSemana(pasos, hoyISO());
  if (promedio === null) return null;
  const miles = (n: number) => n.toLocaleString(T.general.locale);
  const c = contraLaMeta(promedio, meta);
  const frente =
    c.que === 'igual' ? T.stats.pasosEnMeta(miles(meta)) : c.que === 'arriba' ? T.stats.pasosSobreMeta(miles(c.diferencia), miles(meta)) : T.stats.pasosBajoMeta(miles(c.diferencia), miles(meta));
  return (
    <View testID="pasos-promedio" style={estilos.promedioPasos}>
      <Text style={estilos.promedioRotulo}>{T.stats.pasosPromedioRotulo}</Text>
      <Text style={estilos.promedioNumero}>{miles(promedio)}</Text>
      <Text style={[estilos.promedioFrente, c.que !== 'abajo' && estilos.promedioLlega]}>{frente}</Text>
      <Text style={estilos.promedioCuando}>{T.stats.pasosPromedioCuando}</Text>
    </View>
  );
}

/** El año entra de izquierda a derecha, de a una columna. */
function ColumnaDelAno({ indice, children }: { indice: number; children: ReactNode }) {
  useTema();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let vivo = true;
    void sinMovimiento().then((quieto) => {
      if (!vivo) return;
      if (quieto) return t.setValue(1);
      Animated.timing(t, { toValue: 1, duration: MS.entra, delay: indice * MS.columna, easing: LLEGA, useNativeDriver: true }).start();
    });
    return () => {
      vivo = false;
    };
  }, [indice, t]);
  return <Animated.View style={[estilos.columna, { opacity: t }]}>{children}</Animated.View>;
}

const estilos = conTema(() => StyleSheet.create({
  promedioPasos: { marginBottom: 14 },
  promedioRotulo: { color: C.tinta, fontSize: 15 },
  promedioNumero: { color: C.tinta, fontSize: 44, fontWeight: '300', fontFamily: L.dato, marginTop: 2 },
  promedioFrente: { color: C.sub, fontSize: 14, marginTop: 2 },
  promedioLlega: { color: C.claro },
  promedioCuando: { color: C.apagado, fontSize: 12, marginTop: 4, fontFamily: L.dato },
  tarjeta: {},
  mapa: { flexDirection: 'row', gap: 2 },
  columna: { flex: 1, gap: 2 },
  celdaAno: { aspectRatio: 1, borderRadius: 1, backgroundColor: C.celdaVacia },
  vidas: { marginBottom: 16, gap: 6 },
  et: { ...R.etiqueta },
  puntos: { flexDirection: 'row', gap: 8 },
  nota: { ...R.nota, marginTop: 6  },
  descargaste: { color: C.apagado, fontSize: 11, textAlign: 'center', marginTop: 28, fontFamily: L.dato },
  dosNumeros: { flexDirection: 'row', gap: 12 },
  numero: { flex: 1 },
  valor: { color: C.tinta, fontSize: 24, fontWeight: '300', fontFamily: L.dato, letterSpacing: -0.8 },
  etiqueta: { color: C.sub, fontSize: 12, marginTop: 2 },
  diaSesion: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  dato: { color: C.sub, fontSize: 12, fontFamily: L.dato },
  barra: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.barraPista, overflow: 'hidden' },
  relleno: { height: 6, borderRadius: 3, backgroundColor: C.barraDentro },
  pesoSolo: { color: C.tinta, fontSize: 30, fontWeight: '300', fontFamily: L.dato, letterSpacing: -1.2 },
  unidad: { color: C.sub, fontSize: 15 },
  anotar: { flexDirection: 'row', gap: 8, marginTop: 10 },
  campo: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.lineaFuerte,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: C.tinta,
    fontSize: 15,
  },
  botonFantasma: {
    borderWidth: 1,
    borderColor: C.lineaFuerte,
    borderRadius: 999,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  textoBoton: { color: C.tinta, fontSize: 14 },
  error: { color: C.error, fontSize: 13, marginTop: 6 },
  filaRango: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  filaRangoLinea: { borderBottomWidth: 1, borderBottomColor: C.linea },
  nombreRango: { flex: 1, color: C.tinta, fontSize: 15 },
  actual: { fontSize: 12, letterSpacing: 1 },
  dias: { color: C.sub, fontSize: 12, fontFamily: L.dato },
}));
