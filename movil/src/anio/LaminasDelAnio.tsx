import { forwardRef, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Polygon, Rect, Stop, SvgXml, Text as TextoSvg } from 'react-native-svg';
import { T } from '@nucleo/textos';
import { nombreDeGrupo } from '@nucleo/ejercicios';
import { DESDE_RANGO, numeroDeRango } from '@nucleo/reglas';
import { COLORES_DEL_ANIO } from '@nucleo/progresoCompartido';
import { arcoDelLogo, LOGO, puntoDelLogo } from '@nucleo/logo';
import { LEVANTAMIENTOS, type ResumenDelAnio } from '@nucleo/resumenDelAnio';
import { cuerpoDe } from '@nucleo/rangos';
import type { Paleta } from '@nucleo/paletas';
import { DEL_ANIO as K, MATERIAL } from '../coloresFijos';
import { conAlfa } from '../colores';
import { Text } from '../Texto';
import Tocable from '../Tocable';
import FondoOctogonal from '../FondoOctogonal';
import { archivoDe, L } from '../fuentes';
import { LLEGA } from '../movimiento';
import { Cuenta, E, entre, miles, Quieto, suave, useLatido, useReloj } from './Entra';
import { MAPAS_DEL_ANIO } from './mapasDelAnio';
import type { MiAnio } from './datosDelAnio';
import { DEL_ANIO as LOGROS_DEL_ANIO, type Logro } from '@nucleo/logros';
import DiscoDeLogro, { logroDe, textosDe } from '../logros/DiscoDeLogro';
import { cintaDeMedalla, DESTELLO, PRENDIDA, PRENDIDAS } from '@nucleo/imagenDelAnio';

/** Lo que cada lámina recibe: los datos, el color de su rango y cómo cambiar el cuerpo de fondo (la racha). */
export type Contexto = { d: MiAnio; pal: Paleta; ponerRango: (r: number) => void; alCompartir: () => void; alDeNuevo: () => void; pausar: () => void };

export type Lamina = {
  id: string;
  /** Cuánto dura antes de pasar sola; 0 es la última, que se queda. */
  ms: number;
  rango: number;
  /** Dónde va el cuerpo (x, y desde el centro, escala, opacidad) y la luz (x, y, escala), los de la maqueta. */
  cuerpo: [number, number, number, number];
  luz: [number, number, number];
  Contenido: (c: Contexto) => ReactNode;
};

const MESES = () => T.fechas.meses;
// Adentro de un dibujo no pasa por `Text`: va el nombre del archivo de la fuente, no la familia.
const MONO_SVG = archivoDe(L.dato, '400', 'normal') ?? undefined;
const fechaLarga = (iso: string) => T.fechas.delMes(Number(iso.slice(8, 10)), MESES()[Number(iso.slice(5, 7)) - 1]);
const sombra: TextStyle = { textShadowColor: conAlfa(K.negro, 0.55), textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 14 };

/** Una frase con partes resaltadas: las posiciones impares (`T.anio`). */
function Resaltado({ partes, style, fuerte }: { partes: readonly string[]; style: StyleProp<TextStyle>; fuerte: StyleProp<TextStyle> }) {
  return <Text style={style}>{partes.map((p, i) => (i % 2 ? <Text key={i} style={fuerte}>{p}</Text> : p))}</Text>;
}

function Pie({ izq, der, d }: { izq: string; der?: string; d: number }) {
  return (
    <E d={d} style={e.pie}>
      <Text style={e.pieTexto}>{izq}</Text>
      {der ? <Text style={e.pieDato}>{der}</Text> : null}
    </E>
  );
}

const Kicker = ({ texto, c, d = 150 }: { texto: string; c: string; d?: number }) => (
  <E d={d}>
    <Text style={[e.k, { color: c }]}>{texto}</Text>
  </E>
);

// ------------------------------------------------------------ el logo que se dibuja (portada y firma)

// Animated les agrega `collapsable={false}`, que en la web llega al DOM como un atributo que no existe (como en la entrada).
const PathSinColapsar = forwardRef<Path, ComponentProps<typeof Path> & { collapsable?: boolean }>(function PathSinColapsar({ collapsable: _c, ...resto }, ref) {
  return <Path ref={ref} {...resto} />;
});
const CirculoSinColapsar = forwardRef<Circle, ComponentProps<typeof Circle> & { collapsable?: boolean }>(function CirculoSinColapsar({ collapsable: _c, ...resto }, ref) {
  return <Circle ref={ref} {...resto} />;
});
const PathAnimado = Animated.createAnimatedComponent(PathSinColapsar);
const CirculoAnimado = Animated.createAnimatedComponent(CirculoSinColapsar);

export function LogoQueSeDibuja({ tam, retraso, c }: { tam: number; retraso: number; c: string }) {
  const arco = arcoDelLogo();
  const punto = puntoDelLogo();
  const v = useRef(new Animated.Value(Quieto.si ? 1 : 0)).current;
  const planeta = useRef(new Animated.Value(Quieto.si ? 1 : 0)).current;
  const pop = useRef(new Animated.Value(Quieto.si ? 1 : 0)).current;
  useEffect(() => {
    if (Quieto.si) return;
    const a = Animated.parallel([
      Animated.timing(v, { toValue: 1, duration: 1100, delay: retraso, easing: LLEGA, useNativeDriver: false }),
      Animated.timing(planeta, { toValue: 1, duration: 700, delay: retraso + 500, useNativeDriver: false }),
      Animated.timing(pop, { toValue: 1, duration: 500, delay: retraso + 1050, easing: LLEGA, useNativeDriver: false }),
    ]);
    a.start();
    return () => a.stop();
  }, [v, planeta, pop, retraso]);
  return (
    <Svg width={tam} height={tam} viewBox="-60 -60 120 120" style={{ overflow: 'visible' }}>
      <CirculoAnimado r={LOGO.planeta} fill={K.tenue} opacity={planeta.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] })} />
      <PathAnimado d={arco.d} fill="none" stroke={K.sub} strokeWidth={LOGO.trazo} strokeLinecap="round" strokeDasharray={[arco.largo, arco.largo]} strokeDashoffset={v.interpolate({ inputRange: [0, 1], outputRange: [arco.largo, 0] })} />
      <CirculoAnimado cx={punto.x} cy={punto.y} r={pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, LOGO.punto * 1.5, LOGO.punto] })} fill={K.blanco} />
      <CirculoAnimado cx={punto.x} cy={punto.y} r={pop.interpolate({ inputRange: [0, 1], outputRange: [LOGO.punto, LOGO.punto * 3.2] })} fill={c} opacity={pop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.7, 0] })} />
    </Svg>
  );
}

// ------------------------------------------------------------ 1. la portada

function Rueda({ cifra, i, tam }: { cifra: number; i: number; tam: number }) {
  // Nueve números de paso y el de verdad al final: rueda hasta trabarse, cada cifra un poco después.
  const giros = Array.from({ length: 9 }, (_, k) => (cifra + 3 + k * 7 + i * 3) % 10);
  const v = useRef(new Animated.Value(Quieto.si ? 1 : 0)).current;
  useEffect(() => {
    if (Quieto.si) return;
    const a = Animated.timing(v, { toValue: 1, duration: 1500, delay: 500 + i * 170, easing: LLEGA, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, i]);
  return (
    <View style={{ height: tam, overflow: 'hidden' }}>
      <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -9 * tam] }) }] }}>
        {[...giros, cifra].map((n, k) => (
          <Text key={k} style={[e.anio, { height: tam, lineHeight: tam, fontSize: tam }]}>{n}</Text>
        ))}
      </Animated.View>
    </View>
  );
}

function Portada({ d, pal }: Contexto) {
  const latido = useLatido();
  const anio = String(d.resumen.periodo.anio);
  return (
    <View style={[e.lamina, { justifyContent: 'flex-end', paddingBottom: 132 }]}>
      <View style={{ marginBottom: 14 }}>
        <LogoQueSeDibuja tam={66} retraso={150} c={pal.claro} />
      </View>
      <Kicker texto={T.anio.tuAnioEnAscent} c={pal.claro} d={400} />
      <E como="aparece" d={350} style={{ flexDirection: 'row', marginTop: 8, marginLeft: -8 }}>
        {anio.split('').map((n, i) => (
          <Rueda key={i} cifra={Number(n)} i={i} tam={124} />
        ))}
      </E>
      <E como="barre" d={2500}>
        <Text style={[e.lema, sombra]}>{T.anio.lema}</Text>
      </E>
      <E d={3300} style={e.desde}>
        <Resaltado
          partes={d.alta ? T.anio.desdeElAlta(fechaLarga(d.alta)) : T.anio.desdeNavidad(d.resumen.periodo.hasta === `${d.resumen.periodo.anio}-12-24`)}
          style={e.desdeTexto}
          fuerte={{ color: K.tinta, fontWeight: '500' }}
        />
      </E>
      <E como="aparece" d={4300} style={e.toca}>
        <Animated.View style={{ opacity: latido }}>
          <Text style={[e.tocaTexto, { color: pal.claro }]}>{T.anio.tocaParaEmpezar}</Text>
        </Animated.View>
      </E>
    </View>
  );
}

// ------------------------------------------------------------ 2. los días

function Dias({ d, pal }: Contexto) {
  const r = d.resumen;
  const anio = r.periodo.anio;
  const desde = r.periodo.desde;
  const mejor = r.dias.mejorMes;
  return (
    <View style={e.lamina}>
      <Kicker texto={T.anio.fuiste} c={pal.claro} />
      <E como="golpe" d={350}>
        <Cuenta n={r.dias.fue} style={[e.n, sombra]} />
      </E>
      <E d={700}>
        <Text style={[e.u, { color: pal.claro }]}>{T.anio.deLosQueTocaban(r.dias.tocaban)}</Text>
      </E>
      <View style={e.medio}>
        <View style={{ gap: 3 }}>
          {MESES().map((nombre, m) => {
            const dias = new Date(Date.UTC(anio, m + 1, 0)).getUTCDate();
            return (
              <E key={m} como="aparece" d={1000 + m * 120} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <Text style={e.letraMes}>{nombre[0].toUpperCase()}</Text>
                {Array.from({ length: 31 }, (_, k) => {
                  const f = `${anio}-${String(m + 1).padStart(2, '0')}-${String(k + 1).padStart(2, '0')}`;
                  const estado = r.dias.estado[f];
                  const fuera = k >= dias || f < desde;
                  return (
                    <View
                      key={k}
                      style={[
                        e.celda,
                        fuera ? { opacity: 0 } : estado === 'fue' ? { backgroundColor: pal.principal } : estado === 'falto' ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: conAlfa(pal.claro, 0.85) } : null,
                      ]}
                    />
                  );
                })}
              </E>
            );
          })}
        </View>
        {d.alta && d.alta > `${anio}-01-01` ? (
          <E como="aparece" d={1000}>
            <Text style={e.empezaste}>{T.anio.empezaste(fechaLarga(d.alta))}</Text>
          </E>
        ) : null}
        <E como="aparece" d={2600} style={e.leyenda}>
          <View style={e.leyendaItem}>
            <View style={[e.cuadrito, { backgroundColor: pal.principal }]} />
            <Text style={e.leyendaTexto}>{T.anio.leyendaFue}</Text>
          </View>
          <View style={e.leyendaItem}>
            <View style={[e.cuadrito, { borderWidth: 1, borderColor: pal.claro }]} />
            <Text style={e.leyendaTexto}>{T.anio.leyendaTocaba}</Text>
          </View>
        </E>
        <E d={3300}>
          <Text style={[e.t, sombra]}>{T.anio.frase(r.dias.fue / 365, r.dias.porciento)}</Text>
        </E>
      </View>
      <Pie izq={T.anio.tuMejorMes} der={T.anio.mesYCuantos(MESES()[mejor], r.dias.porMes[mejor])} d={3900} />
    </View>
  );
}

// ------------------------------------------------------------ 3. los kilos

const FIGURAS = {
  avion: { vb: '0 0 120 42', ancho: 112, d: ['M8 23c0-4 6-5.5 14-5.5h70c10 0 20 2.6 21 5.5-1 2.9-11 5-21 5H22c-8 0-14-1-14-5z', 'M15 18 8 4h8l12 14z', 'M54 26 41 40h8l21-14z', 'M13 22 4 27h7l10-4z', 'M51 32h9v3.5h-9z'] },
  cohete: { vb: '0 0 40 130', ancho: 34, d: ['M20 2c7 9 9 20 9 32v50H11V34c0-12 2-23 9-32z', 'M11 62 2 86h9zM29 62l9 24h-9z', 'M13 86h14l-7 40z'] },
  ballena: { vb: '0 0 170 62', ancho: 170, d: ['M166 36c-16-22-70-30-112-16-12 4-22 9-30 16L10 22c-4 11-2 24 6 32l10-9c30 15 88 18 122 4 9-4 16-8 18-13z', 'M100 48l14 13-26-7z'] },
} as const;

/** Lo que pesa lo mismo cruza la lámina: el avión despega, el cohete sube, la ballena nada. */
function Figura({ cual, c }: { cual: keyof typeof FIGURAS; c: string }) {
  const f = FIGURAS[cual];
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (Quieto.si) return;
    const a = Animated.timing(v, { toValue: 1, duration: cual === 'ballena' ? 5000 : 3300, delay: 2400, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, cual]);
  const [vx, vy, vw, vh] = f.vb.split(' ').map(Number);
  const alto = (f.ancho * vh) / vw;
  const mov =
    cual === 'avion'
      ? { left: 0, bottom: 196, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-140, 330] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [70, -150] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-6deg', '-22deg'] }) }] }
      : cual === 'cohete'
        ? { right: 44, bottom: 60, transform: [{ translateY: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [40, 10, -640] }) }] }
        : { left: 0, bottom: 250, transform: [{ translateX: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-190, 70, 340] }) }] };
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', opacity: v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 1] }) }, mov]}>
      <Svg width={f.ancho} height={alto} viewBox={`${vx} ${vy} ${vw} ${vh}`}>
        {f.d.map((p, i) => (
          <Path key={i} d={p} fill={c} />
        ))}
      </Svg>
    </Animated.View>
  );
}

function Kilos({ d, pal }: Contexto) {
  const k = d.resumen.kilos!;
  const comp = k.comparacion;
  const figura = comp && comp.cual !== 'elefantes' ? comp.cual : null;
  return (
    <View style={e.lamina}>
      {figura ? <Figura cual={figura} c={pal.claro} /> : null}
      <Kicker texto={T.anio.moviste} c={pal.claro} />
      <E como="golpe" d={350}>
        <Cuenta n={k.total} style={[e.nMono, sombra]} />
      </E>
      <E d={700}>
        <Text style={[e.u, { color: pal.claro }]}>{T.anio.kilos}</Text>
      </E>
      <View style={e.medio}>
        {comp ? (
          <E como="barre" d={2500}>
            <Resaltado partes={T.anio.igualKilos(comp)} style={[e.igual, sombra]} fuerte={{ color: pal.claro, fontWeight: '400' }} />
          </E>
        ) : null}
        {comp?.cual === 'elefantes' ? (
          <View style={e.fichas}>
            {Array.from({ length: Math.min(comp.veces, 16) }, (_, o) => (
              <E key={o} como="salta" d={2300 + o * 90} style={e.ficha}>
                <Svg width="100%" height="100%" viewBox="0 0 10 10">
                  <Polygon points="3,0 7,0 10,3 10,7 7,10 3,10 0,7 0,3" fill={pal.claro} />
                </Svg>
              </E>
            ))}
          </View>
        ) : (
          <View style={e.discos}>
            {[100, 100, 92, 92, 84, 84, 70, 70, 58, 44, 30].map((ancho, o) => (
              <E key={o} como="crece" d={900 + o * 75} style={{ width: `${ancho}%`, height: 9, backgroundColor: pal.claro, opacity: 1 - o * 0.05 }} />
            ))}
          </View>
        )}
      </View>
      <Pie izq={T.anio.series} der={miles(k.series)} d={3400} />
    </View>
  );
}

// ------------------------------------------------------------ 4. las horas

function Anillo({ lleno, d, c }: { lleno: number; d: number; c: string }) {
  const v = useRef(new Animated.Value(Quieto.si ? 1 : 0)).current;
  useEffect(() => {
    if (Quieto.si) return;
    const a = Animated.timing(v, { toValue: 1, duration: 500, delay: d, useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [v, d]);
  const largo = 2 * Math.PI * 17;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 40 40">
      <Circle cx={20} cy={20} r={17} fill="none" stroke={conAlfa(K.blanco, 0.14)} strokeWidth={5} />
      <CirculoAnimado
        cx={20}
        cy={20}
        r={17}
        fill="none"
        stroke={c}
        strokeWidth={5}
        strokeDasharray={[largo, largo]}
        strokeDashoffset={v.interpolate({ inputRange: [0, 1], outputRange: [largo, largo * (1 - lleno)] })}
        transform="rotate(-90 20 20)"
      />
    </Svg>
  );
}

function Horas({ d, pal }: Contexto) {
  const h = d.resumen.horas!;
  const dias = h.total / 24;
  const anillos = Math.min(30, Math.max(1, Math.ceil(dias)));
  return (
    <View style={e.lamina}>
      <Kicker texto={T.anio.estuvisteEntrenando} c={pal.claro} />
      <E como="golpe" d={350}>
        <Cuenta n={h.total} style={[e.n, sombra]} />
      </E>
      <E d={700}>
        <Text style={[e.u, { color: pal.claro }]}>{T.anio.horas}</Text>
      </E>
      <View style={e.medio}>
        {h.comparacion ? (
          <E como="barre" d={1300} style={{ maxWidth: 220 }}>
            <Resaltado partes={T.anio.igualHoras(h.comparacion, T.anio.enDias(dias))} style={[e.igual, sombra]} fuerte={{ color: pal.claro, fontWeight: '400' }} />
          </E>
        ) : null}
        <View style={e.anillos}>
          {Array.from({ length: anillos }, (_, a) => (
            <View key={a} style={e.anillo}>
              <Anillo lleno={Math.min(1, dias - a)} d={1500 + a * 380} c={pal.claro} />
            </View>
          ))}
        </View>
        {dias >= 1 ? (
          <E como="aparece" d={1500} style={e.anillosPie}>
            <Text style={e.chico}>{T.anio.dia1}</Text>
            <Text style={e.chico}>{T.anio.enDias(dias)}</Text>
          </E>
        ) : null}
      </View>
      {h.horaDeSiempre !== null ? <Pie izq={T.anio.tuHoraDeSiempre} der={T.anio.aLas(h.horaDeSiempre)} d={4300} /> : null}
    </View>
  );
}

// ------------------------------------------------------------ 5. los pasos

function Ruta({ mapa, km, c }: { mapa: string; km: number; c: string }) {
  const m = MAPAS_DEL_ANIO[mapa];
  const t = useReloj(4300);
  const x = suave(entre((t - 1500) / 2700));
  const [px, py] = m.puntos[Math.round(x * (m.puntos.length - 1))];
  const izq = px > 196;
  const [a, b] = [m.puntos[0], m.puntos[m.puntos.length - 1]];
  return (
    <Svg width="100%" height={undefined} viewBox="0 0 288 132" style={{ aspectRatio: 288 / 132, overflow: 'visible', marginTop: 10 }}>
      <Path d={m.contorno} fill="none" stroke={conAlfa(K.blanco, 0.26)} strokeWidth={1.1} strokeLinejoin="round" strokeLinecap="round" />
      <Path d={m.ruta} fill="none" stroke={conAlfa(K.blanco, 0.16)} strokeWidth={2} strokeDasharray={[2, 6]} strokeLinecap="round" />
      <Path d={m.ruta} fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeDasharray={[m.largo, m.largo]} strokeDashoffset={m.largo * (1 - x)} />
      <Circle cx={a[0]} cy={a[1]} r={4} fill={K.cielo} stroke={c} strokeWidth={1.4} />
      <Circle cx={b[0]} cy={b[1]} r={4} fill={K.cielo} stroke={c} strokeWidth={1.4} />
      <Circle cx={px} cy={py} r={4.5} fill={K.blanco} />
      <TextoSvg x={px + (izq ? -11 : 11)} y={py - 9} textAnchor={izq ? 'end' : 'start'} fill={K.tinta} fontSize={11.5} fontFamily={MONO_SVG}>
        {T.anio.km(Math.round(km * x))}
      </TextoSvg>
    </Svg>
  );
}

function Pasos({ d, pal }: Contexto) {
  const p = d.resumen.pasos!;
  const lugares = p.comparacion ? T.anio.lugares[p.comparacion.mapa] : null;
  return (
    <View style={e.lamina}>
      <Kicker texto={T.anio.caminaste} c={pal.claro} />
      <E como="golpe" d={350}>
        <Cuenta n={p.total} style={[e.nMono, sombra]} />
      </E>
      <E d={700}>
        <Text style={[e.u, { color: pal.claro }]}>{T.anio.pasos}</Text>
      </E>
      <View style={e.medio}>
        {p.comparacion ? (
          <>
            <E como="barre" d={1300} style={{ maxWidth: 220 }}>
              <Resaltado partes={T.anio.igualPasos(p.comparacion, T.anio.veces(p.comparacion.veces))} style={[e.igual, sombra]} fuerte={{ color: pal.claro, fontWeight: '400' }} />
            </E>
            <Ruta mapa={p.comparacion.mapa} km={p.km} c={pal.claro} />
            {lugares ? (
              <E como="aparece" d={1600}>
                <Text style={e.tramo}>{T.anio.tramo(lugares[0], lugares[1])}</Text>
              </E>
            ) : null}
          </>
        ) : null}
      </View>
      {p.vecesMeta > 0 ? <Pie izq={T.anio.llegasteATuMeta} der={T.anio.cuantasVeces(p.vecesMeta)} d={4700} /> : null}
    </View>
  );
}

// ------------------------------------------------------------ 6. el progreso

function Progreso({ d, pal }: Contexto) {
  const p = d.resumen.progreso!;
  const a = p.mayor;
  const nombre = (id: string) => d.catalogo.get(id)?.nombre ?? id;
  const xs = a.puntos.map((q) => Date.parse(`${q.fecha}T12:00:00Z`));
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const ys = a.puntos.map((q) => q.kilos);
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const pts = a.puntos.map((q, i) => [4 + ((xs[i] - x0) / Math.max(1, x1 - x0)) * 280, 104 - ((q.kilos - y0) / Math.max(1, y1 - y0)) * 92] as const);
  const linea = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const largo = pts.reduce((t, [x, y], i) => (i ? t + Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]) : 0), 0);
  const [fx, fy] = pts[pts.length - 1];
  const t = useReloj(5600);
  const trazo = entre((t - 1300) / 2200);
  const mes = MESES()[Number(a.desde.fecha.slice(5, 7)) - 1];
  return (
    <View style={e.lamina}>
      <Kicker texto={T.anio.tuMayorProgreso} c={pal.claro} />
      <E como="golpe" d={400}>
        <Text style={[e.nFrase, sombra]}>{nombre(a.ejercicio)}</Text>
      </E>
      <View style={e.medio}>
        <Svg width="100%" height={undefined} viewBox="0 0 288 128" style={{ aspectRatio: 288 / 128, overflow: 'visible' }}>
          <Defs>
            <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={pal.claro} stopOpacity={0.42} />
              <Stop offset="1" stopColor={pal.claro} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Line x1={0} y1={104} x2={288} y2={104} stroke={conAlfa(K.blanco, 0.16)} strokeWidth={1} strokeDasharray={[2, 5]} />
          <Path d={`${linea} L${fx.toFixed(1)} 104 L4 104 Z`} fill="url(#area)" opacity={entre((t - 3000) / 600)} />
          <Line x1={fx} y1={fy} x2={fx} y2={104} stroke={conAlfa(pal.claro, 0.45)} strokeWidth={1} strokeDasharray={[3, 4]} opacity={entre((t - 3300) / 600)} />
          <Path d={linea} fill="none" stroke={pal.claro} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={[largo, largo]} strokeDashoffset={largo * (1 - suave(trazo))} />
          <Circle cx={pts[0][0]} cy={pts[0][1]} r={4 * entre((t - 1300) / 300)} fill={pal.claro} />
          <Circle cx={fx} cy={fy} r={5.5 * entre((t - 3300) / 300)} fill={pal.claro} />
          <G opacity={entre((t - 1500) / 600)}>
            <Rect x={0} y={108} width={100} height={18} rx={9} fill={conAlfa(K.cielo, 0.75)} stroke={conAlfa(pal.claro, 0.55)} strokeWidth={1} />
            <TextoSvg x={50} y={121} textAnchor="middle" fill={K.tinta} fontSize={11} fontFamily={MONO_SVG}>
              {T.anio.pildora(mes, a.desde.kilos)}
            </TextoSvg>
          </G>
          <G opacity={entre((t - 3500) / 600)}>
            <Rect x={Math.min(fx - 90, 196)} y={2} width={88} height={18} rx={9} fill={conAlfa(K.cielo, 0.75)} stroke={conAlfa(pal.claro, 0.55)} strokeWidth={1} />
            <TextoSvg x={Math.min(fx - 90, 196) + 44} y={15} textAnchor="middle" fill={K.tinta} fontSize={11} fontFamily={MONO_SVG}>
              {T.anio.pildora(T.anio.hoy, a.hasta.kilos)}
            </TextoSvg>
          </G>
        </Svg>
        <E d={3600} style={e.subiste}>
          <Text style={e.subisteTexto}>{T.anio.subisteUn}</Text>
          <Text style={[e.subisteNumero, { color: pal.claro }]}>
            {T.anio.masPorciento(Math.round(a.porciento * (1 - Math.pow(1 - entre((t - 3800) / 1600), 4))))}
          </Text>
        </E>
        <View style={{ gap: 7, marginTop: 14 }}>
          {p.otros.map((o, i) => (
            <E key={o.ejercicio} d={4500 + i * 250} style={e.otro}>
              <Text style={e.otroTexto}>{i === 0 ? T.anio.tambien(nombre(o.ejercicio)) : T.anio.yTambien(nombre(o.ejercicio))}</Text>
              <Text style={e.otroDato}>{T.anio.masPorciento(o.porciento)}</Text>
            </E>
          ))}
        </View>
      </View>
      <Pie izq={T.anio.pieProgreso(a.estimado, mes)} d={5200} />
    </View>
  );
}

// ------------------------------------------------------------ 7. las marcas

function Marcas({ d, pal }: Contexto) {
  const m = d.resumen.marcas!;
  const mayor = m.mayor;
  return (
    <View style={e.lamina}>
      <Kicker texto={T.anio.tuviste} c={pal.claro} />
      <E como="golpe" d={350}>
        <Cuenta n={m.cuantas} style={[e.n, sombra]} />
      </E>
      <E d={700}>
        <Text style={[e.u, { color: pal.claro }]}>{T.anio.marcasNuevas(m.cuantas)}</Text>
      </E>
      <View style={e.medio}>
        {mayor ? (
          <E d={1500} style={[e.mayor, { borderLeftColor: pal.claro }]}>
            <Text style={e.mayorCual}>{T.anio.elMayorPeso}</Text>
            <Text style={[e.mayorQue, sombra]}>{d.catalogo.get(mayor.ejercicio)?.nombre ?? mayor.ejercicio}</Text>
            <E como="golpe" d={2000}>
              <Text style={[e.mayorKg, sombra]}>
                {`${Math.round(mayor.kilos * 10) / 10} kg`}
                {mayor.reps && mayor.reps > 1 ? <Text style={{ fontSize: 22, color: pal.claro }}>{` ${T.anio.porReps(mayor.reps)}`}</Text> : null}
              </Text>
            </E>
          </E>
        ) : null}
        <View style={e.porMes}>
          {m.porMes.map((n, mes) => (
            <View key={mes} style={e.porMesCol}>
              {Array.from({ length: Math.min(n, 6) }, (_, k) => (
                <E key={k} como="salta" d={2500 + mes * 90 + k * 60} style={[e.puntoMes, { backgroundColor: pal.claro }]} />
              ))}
            </View>
          ))}
        </View>
        <E como="aparece" d={2600} style={e.meses}>
          {[0, 3, 6, 9, 11].map((mes) => (
            <Text key={mes} style={e.chico}>{MESES()[mes].slice(0, 3)}</Text>
          ))}
        </E>
      </View>
      <Pie izq={T.anio.tuMesDeMasMarcas} der={T.anio.mesYCuantos(MESES()[m.mejorMes], m.porMes[m.mejorMes])} d={3800} />
    </View>
  );
}

// ------------------------------------------------------------ 8. pierna

function CuadritoDePierna({ fue, o, color }: { fue: boolean; o: number; color: string }) {
  const latido = useLatido(fue ? 0 : 3, 2900);
  return (
    <E como="salta" d={900 + o * 34}>
      <Animated.View style={[e.cuadroPierna, fue ? { backgroundColor: color } : { borderWidth: 1.5, borderColor: K.blanco }, fue ? null : { opacity: latido }]} />
    </E>
  );
}

function Pierna({ d, pal }: Contexto) {
  const p = d.resumen.pierna!;
  const porMes = new Map<number, { fecha: string; fue: boolean }[]>();
  for (const x of p.dias) {
    const m = Number(x.fecha.slice(5, 7)) - 1;
    porMes.set(m, [...(porMes.get(m) ?? []), x]);
  }
  let o = 0;
  const cumplio = p.faltadas === 0;
  return (
    <View style={e.lamina}>
      <Kicker texto={cumplio ? T.anio.nuncaEsquivaste : T.anio.esquivaste} c={pal.claro} />
      <E como="golpe" d={400}>
        <Text style={[e.nPalabra, sombra]}>{T.anio.pierna}</Text>
      </E>
      <View style={e.medio}>
        <View style={e.pierna}>
          {[...porMes.entries()].map(([m, dias]) => (
            <View key={m} style={e.piernaMes}>
              <Text style={e.chicoMes}>{MESES()[m].slice(0, 3)}</Text>
              {dias.slice(0, 5).map((x) => (
                <CuadritoDePierna key={x.fecha} fue={x.fue} o={o++} color={pal.principal} />
              ))}
            </View>
          ))}
        </View>
        <E d={2700}>
          <Resaltado partes={cumplio ? T.anio.fuisteTodas(p.tocaban) : T.anio.faltaste(p.faltadas, p.tocaban)} style={[e.t, sombra]} fuerte={{ color: pal.claro, fontWeight: '600' }} />
        </E>
      </View>
      <E d={3800} style={e.remate}>
        <Resaltado partes={T.anio.datoDePierna} style={[e.remateTexto, sombra]} fuerte={{ color: pal.claro, fontWeight: '600' }} />
        <Text style={[e.remateTexto, { color: pal.claro, marginTop: 6 }]}>{cumplio ? T.anio.remateCumplio : T.anio.remateFalto}</Text>
      </E>
      <E d={4500}>
        <Text style={e.fuente}>{T.anio.fuenteDePierna}</Text>
      </E>
    </View>
  );
}

// ------------------------------------------------------------ 9. el favorito

function Favorito({ d, pal }: Contexto) {
  const g = d.resumen.favorito!;
  const [primero, segundo, tercero] = g;
  const ultimo = g.length > 3 ? g[g.length - 1] : null;
  const columna = (x: (typeof g)[number] | undefined, puesto: number, metal: string, alto: number, tiempos: [number, number, number]) =>
    x ? (
      <View style={[e.podioCol, puesto === 1 ? { flex: 1.15 } : null]}>
        <E como="gira" d={tiempos[0]}>
          <View style={[e.puesto, puesto === 1 ? { width: 56, height: 56 } : null, { borderColor: metal, shadowColor: metal }]}>
            <Text style={[e.puestoTexto, { color: metal }, puesto === 1 ? { fontSize: 23 } : null]}>{puesto}</Text>
          </View>
        </E>
        <E como="aparece" d={tiempos[1]}>
          <Text style={e.podioNombre}>{nombreDeGrupo(x.grupo)}</Text>
        </E>
        <E como="aparece" d={tiempos[1] + 50}>
          <Text style={[e.podioDato, { color: metal }]}>{T.anio.porciento(x.porciento)}</Text>
        </E>
        <E como="alza" d={tiempos[2]} style={[e.podioBarra, { height: alto, borderTopColor: metal, backgroundColor: conAlfa(metal, 0.2) }]} />
      </View>
    ) : (
      <View style={e.podioCol} />
    );
  return (
    <View style={e.lamina}>
      <Kicker texto={T.anio.tuFavorito} c={pal.claro} />
      <E como="golpe" d={400}>
        <Text style={[e.nPalabra, sombra]}>{nombreDeGrupo(primero.grupo)}</Text>
      </E>
      <E d={1100}>
        <Resaltado partes={T.anio.porcientoDelAnio(primero.porciento, nombreDeGrupo(primero.grupo))} style={[e.t, sombra, { maxWidth: undefined }]} fuerte={{ color: pal.claro, fontWeight: '600' }} />
      </E>
      <View style={e.medio}>
        <View style={e.podio}>
          {columna(segundo, 2, K.plata, 72, [2500, 2900, 2000])}
          {columna(primero, 1, K.oro, 104, [3000, 3400, 1800])}
          {columna(tercero, 3, K.bronce, 48, [2100, 2500, 2200])}
        </View>
      </View>
      {ultimo ? <Pie izq={T.anio.alFinal(nombreDeGrupo(ultimo.grupo))} der={T.anio.porciento(ultimo.porciento)} d={4200} /> : null}
    </View>
  );
}

// ------------------------------------------------------------ 10. entre tú y tus amigos

const COLOR_DE: Record<string, string> = { press_banca: COLORES_DEL_ANIO.pecho, peso_muerto: COLORES_DEL_ANIO.espalda, sentadilla: COLORES_DEL_ANIO.piernas };

function Amigos({ d, pal }: Contexto) {
  const { gente, puesto } = d.podio!;
  const tope = gente[0].puntos;
  const yo = gente[puesto - 1];
  // Sale el tercero (a la derecha), después el segundo (a la izquierda) y, con una pausa, el primero al medio.
  const SALE = [3000, 1800, 900];
  const columna = (i: number) => {
    const x = gente[i];
    const t = SALE[i];
    const esYo = i === puesto - 1;
    const partes = [...x.partes].sort((a, b) => b.puntos - a.puntos);
    return (
      <View key={i} style={[e.podioCol, i === 0 ? { flex: 1.15 } : null]}>
        <E como={i === 0 ? 'golpe' : 'gira'} d={t + 380} style={{ alignItems: 'center' }}>
          <Text style={[e.enPuesto, i === 0 ? { color: pal.claro, fontSize: 12 } : null]}>{T.anio.enPuesto(i + 1)}</Text>
          <Text numberOfLines={1} style={[e.quien, i === 0 ? { fontSize: 17 } : null, esYo ? { color: pal.claro } : null]}>{esYo ? T.anio.tu : x.username}</Text>
        </E>
        <E d={t + 500} style={{ alignItems: 'center' }}>
          <Text style={[e.total, i === 0 ? { fontSize: 32 } : null]}>{x.puntos}</Text>
          <Text style={e.totalPie}>{T.anio.puntos}</Text>
        </E>
        <E como="alza" d={t} style={[e.bloque, { height: Math.round((150 * x.puntos) / tope) }, esYo ? { borderWidth: 1.5, borderColor: pal.claro } : null]}>
          {partes.map((p) => (
            <View key={p.ejercicio} style={{ flex: Math.max(p.puntos, 1), minHeight: 16, backgroundColor: COLOR_DE[p.ejercicio], alignItems: 'center', justifyContent: 'center' }}>
              <Text style={e.parte}>{p.puntos}</Text>
            </View>
          ))}
        </E>
        <E d={t + 620}>
          <Text style={e.diasAmigo}>
            {x.dias !== null ? <Text style={e.diasAmigoN}>{x.dias}</Text> : null}
            {x.dias !== null ? ` ${T.anio.dias}` : ''}
            {x.constancia !== null ? `\n${T.anio.porciento(x.constancia)}` : ''}
          </Text>
        </E>
      </View>
    );
  };
  return (
    <View style={e.lamina}>
      <Kicker texto={T.anio.entreTuYTusAmigos} c={pal.claro} />
      <E como="golpe" d={3900}>
        <Text style={[e.nFrase, sombra, { fontSize: 38, lineHeight: 40 }]}>{T.anio.puesto(puesto)}</Text>
      </E>
      <E como="aparece" d={450} style={e.leyendaF}>
        {LEVANTAMIENTOS.map((l) => (
          <View key={l} style={e.leyendaItem}>
            <View style={[e.cuadrito, { backgroundColor: COLOR_DE[l], borderRadius: 2 }]} />
            <Text style={e.leyendaTexto}>{T.anio.levantamientos[l]}</Text>
          </View>
        ))}
      </E>
      <View style={e.medio}>
        <View style={[e.podio, { gap: 10 }]}>{[1, 0, 2].map(columna)}</View>
        <E d={4300}>
          <Text style={e.fuente}>{T.anio.fuenteDeFuerza}</Text>
        </E>
      </View>
      {puesto > 3 ? <Pie izq={T.anio.tuLinea(puesto)} der={T.anio.tusNumeros(yo.puntos, yo.dias ?? 0, yo.constancia ?? 0)} d={4500} /> : null}
    </View>
  );
}

// ------------------------------------------------------------ 11. la racha

function Racha({ d, pal, ponerRango }: Contexto) {
  const r = d.resumen.racha!;
  const t = useReloj(7400);
  const dias = Math.round(r.mejor * suave(entre((t - 900) / 4800)));
  const k = numeroDeRango(dias) - 1;
  const tope = DESDE_RANGO.length - 1;
  const x = k < tope ? (k + (dias - DESDE_RANGO[k]) / (DESDE_RANGO[k + 1] - DESDE_RANGO[k])) / tope : 1;
  const llego = t > 950;
  useEffect(() => {
    if (llego) ponerRango(k + 1);
  }, [k, llego, ponerRango]);
  return (
    <View style={[e.lamina, { alignItems: 'center' }]}>
      <Kicker texto={T.anio.tuRachaMasLarga} c={pal.claro} />
      <View style={{ height: 214 }} />
      <E como="aparece" d={500}>
        <Text style={[e.n, sombra, { fontSize: 104, lineHeight: 100, marginLeft: 0, textAlign: 'center' }]}>{dias}</Text>
      </E>
      <E d={700}>
        <Text style={[e.u, { color: pal.claro, marginTop: 0, textAlign: 'center' }]}>{T.anio.diasSeguidos}</Text>
      </E>
      <E como="aparece" d={500} style={e.riel}>
        <View style={e.rielLinea} />
        {DESDE_RANGO.map((_, i) => (
          <View key={i} style={[e.rielMarca, { left: `${(i / tope) * 100}%` }]} />
        ))}
        <View style={[e.rielLleno, { width: `${x * 100}%` }]} />
        <View style={[e.rielPunto, { left: `${x * 100}%`, shadowColor: pal.claro }]} />
      </E>
      {r.sigue ? (
        <E d={6300}>
          <Text style={[e.t, sombra, { maxWidth: undefined, marginTop: 10, textAlign: 'center' }]}>{T.anio.sigues}</Text>
        </E>
      ) : null}
      <E d={7300} style={[e.remate, { alignSelf: 'stretch', marginTop: 12 }]}>
        <Resaltado partes={T.anio.perdiste(r.perdidas)} style={[e.remateTexto, sombra, { fontSize: 19, textAlign: 'center' }]} fuerte={{ color: pal.claro, fontWeight: '600' }} />
        <Text style={[e.remateTexto, { fontSize: 19, color: pal.claro, marginTop: 6, textAlign: 'center' }]}>{T.anio.remateDeRacha(r.perdidas)}</Text>
      </E>
    </View>
  );
}

// ------------------------------------------------------------ 12. el cierre

function Celda({ titulo, valor, pie, d, palabra }: { titulo: string; valor: string; pie: string; d: number; palabra?: boolean }) {
  return (
    <E d={d} style={e.celdaCierre}>
      <FondoOctogonal relleno={conAlfa(K.cielo, 0.84)} borde={conAlfa(K.blanco, 0.22)} corte={9} />
      <Text numberOfLines={1} style={e.celdaTitulo}>{titulo}</Text>
      <Text numberOfLines={1} style={[e.celdaValor, palabra ? { fontSize: 24 } : null]}>{valor}</Text>
      <Text numberOfLines={1} style={e.celdaPie}>{pie}</Text>
    </E>
  );
}

// ------------------------------------------------------------ las medallas del año (galería 28)
const PESO_MATERIAL: Record<Logro['material'], number> = { origen: 0, galaxia: 1, estrella: 2, planeta: 3, luna: 4 };
function MedallasDelAnio({ d, pal, pausar }: Contexto) {
  // TODAS, las de más valor primero (5/12: «dice que me gané 6 y me muestra 3»); si no entran, se desplazan.
  const todas = d.medallas
    .map((id) => LOGROS_DEL_ANIO.find((l) => l.id === id))
    .filter((l): l is Logro => !!l)
    .sort((a, b) => PESO_MATERIAL[a.material] - PESO_MATERIAL[b.material]);
  return (
    <View style={e.lamina}>
      <Kicker texto={T.anio.tusMedallas(d.resumen.periodo.anio)} c={pal.claro} />
      <E como="golpe" d={400}>
        <Text style={[e.ganaste, sombra]}>{T.anio.ganaste(d.medallas.length)}</Text>
      </E>
      {/* Quien se pone a recorrerlas no quiere que la lámina pase sola: espera al toque. */}
      <ScrollView style={e.medallasLista} contentContainerStyle={e.medallasDentro} onScrollBeginDrag={pausar} showsVerticalScrollIndicator={false} testID="anio-medallas-lista">
        {/* Gira solo la medalla y el texto entra al lado (7/12): con el renglón entero girando, al acercarse quedaba
            más ancho que la lista, que recorta, y la medalla se cortaba un momento. */}
        {todas.map((l, i) => (
          <View key={l.id} style={e.medalla}>
            <E como="gira" d={1100 + Math.min(i, 4) * 500}>
              <DiscoDeLogro logro={l} tam={64} />
            </E>
            <E como="barre" d={1250 + Math.min(i, 4) * 500} style={e.medallaTextos}>
              <Text style={[e.medallaNombre, sombra]}>{textosDe(l).nombre}</Text>
              <Text style={e.medallaComo}>{textosDe(l).como}</Text>
            </E>
          </View>
        ))}
      </ScrollView>
      <E d={3300} style={e.pie}>
        <Text style={e.medallaComo}>{T.anio.quedanEnTuPerfil}</Text>
      </E>
    </View>
  );
}

type CeldaDelCierre = { titulo: string; valor: string; pie: string; palabra?: boolean };
/** Las celdas del cierre: las mismas en la lámina y en la imagen para compartir. */
export function celdasDelCierre(d: MiAnio): CeldaDelCierre[] {
  const r = d.resumen;
  const nombre = (id: string) => d.catalogo.get(id)?.nombre ?? id;
  return [
    r.racha && { titulo: T.anio.mejorRacha, valor: String(r.racha.mejor), pie: T.anio.diasSeguidos },
    r.kilos && { titulo: T.anio.kilosMovidos, valor: miles(r.kilos.total / 1000), pie: T.anio.toneladas },
    r.horas && { titulo: T.anio.horasCelda, valor: String(r.horas.total), pie: T.anio.entrenando },
    r.marcas && { titulo: T.anio.marcasCelda, valor: String(r.marcas.cuantas), pie: T.anio.enElAnio },
    r.favorito && { titulo: T.anio.favorito, valor: nombreDeGrupo(r.favorito[0].grupo), pie: T.anio.delAnio(r.favorito[0].porciento), palabra: true },
    r.progreso && { titulo: T.anio.mayorProgreso, valor: T.anio.masPorciento(r.progreso.mayor.porciento), pie: nombre(r.progreso.mayor.ejercicio).toLowerCase() },
  ].filter((x): x is CeldaDelCierre => !!x);
}

/** Las que cuelgan de la imagen para compartir: las del año, las de más valor primero; si no llegan a 3, las de siempre. */
export function medallasParaCompartir(d: MiAnio): string[] {
  const delAnio = d.medallas
    .map((id) => LOGROS_DEL_ANIO.find((l) => l.id === id))
    .filter((l): l is Logro => !!l)
    .sort((a, b) => PESO_MATERIAL[a.material] - PESO_MATERIAL[b.material])
    .map((l) => `${d.resumen.periodo.anio}-${l.id}`);
  return [...delAnio, ...d.deVida.slice(0, Math.max(0, 3 - delAnio.length))].slice(0, 5);
}

function Cierre({ d, pal, alCompartir, alDeNuevo }: Contexto) {
  const r = d.resumen;
  const t = useReloj(2100);
  const lleno = (r.dias.porciento / 100) * suave(entre((t - 500) / 1500));
  const largo = 2 * Math.PI * 40;
  const celdas = celdasDelCierre(d);
  return (
    <View style={e.lamina}>
      <Kicker texto={T.anio.tuAnio(r.periodo.anio)} c={pal.claro} />
      <E como="aparece" d={200} style={e.firma}>
        <LogoQueSeDibuja tam={40} retraso={300} c={pal.claro} />
        <Text style={e.firmaTexto}>{T.anio.marca}</Text>
      </E>
      <E d={400} style={e.heroe}>
        <Svg width={104} height={104} viewBox="0 0 92 92">
          <Circle cx={46} cy={46} r={40} fill={conAlfa(K.cielo, 0.5)} stroke={conAlfa(K.blanco, 0.2)} strokeWidth={6} />
          <Circle cx={46} cy={46} r={40} fill="none" stroke={pal.claro} strokeWidth={6} strokeLinecap="round" strokeDasharray={[largo, largo]} strokeDashoffset={largo * (1 - lleno)} transform="rotate(-90 46 46)" />
          <TextoSvg x={46} y={52} textAnchor="middle" fill={K.tinta} fontSize={17} fontFamily={MONO_SVG}>
            {T.anio.porciento(r.dias.porciento)}
          </TextoSvg>
        </Svg>
        <View style={{ flex: 1 }}>
          <Text style={[e.heroeN, sombra]}>{r.dias.fue}</Text>
          <Text style={e.heroeDe}>{T.anio.diasDeLosQueTocaban(r.dias.tocaban)}</Text>
        </View>
      </E>
      <View testID="anio-celdas" style={e.celdas}>
        {celdas.map((c, i) => (
          <Celda key={c.titulo} {...c} d={900 + i * 100} />
        ))}
      </View>
      <Prendidas d={d} />
      <E d={2000} style={e.botones}>
        <Tocable testID="anio-compartir" onPress={alCompartir} style={e.solido}>
          <FondoOctogonal relleno={pal.claro} corte={10} />
          <Text style={e.solidoTexto}>{T.anio.compartir}</Text>
        </Tocable>
        <Tocable testID="anio-de-nuevo" onPress={alDeNuevo} hitSlop={8}>
          <Text style={e.fantasma}>{T.anio.verDeNuevo}</Text>
        </Tocable>
      </E>
    </View>
  );
}

/**
 * LAS PRENDIDAS (5/12): las mismas medallas de la imagen, en las esquinas de abajo, quietas, con un brillo que pasa.
 * Se achican con el lugar que dejan las celdas y el botón; si no entran ni a la mitad, no salen.
 */
function Prendidas({ d }: { d: MiAnio }) {
  const [lugar, setLugar] = useState(0);
  const logros = medallasParaCompartir(d).map(logroDe).filter((l): l is Logro => !!l);
  // Hasta 1,2: lo mismo que en la imagen.
  const escala = Math.min(1.2, lugar / (PRENDIDA.cinta + PRENDIDA.disco + 16));
  return (
    <View style={e.prendidas} onLayout={(ev) => setLugar(ev.nativeEvent.layout.height)} pointerEvents="none">
      {escala >= 0.5 && logros.map((l, i) => <Prendida key={l.id} logro={l} i={i} escala={escala} />)}
    </View>
  );
}

function Prendida({ logro, i, escala }: { logro: Logro; i: number; escala: number }) {
  const lugar = PRENDIDAS[i];
  const ancho = PRENDIDA.ancho * escala;
  const disco = PRENDIDA.disco * escala;
  // El brillo se recorta al disco dibujado (radio 29,5 de 64), no a la caja.
  const borde = (disco * 2.5) / 64;
  const brillo = useBrillo(2400 + i * 500);
  const pasa = brillo.interpolate({ inputRange: [0, 1], outputRange: [-disco * 0.5, disco * 1.1] });
  const destello = brillo.interpolate({ inputRange: [0, 0.45, 0.65, 1], outputRange: [0.3, 1, 1, 0.3] });
  const lado = lugar.lado === 'izquierda' ? { left: lugar.x * escala - ancho / 2 } : { right: lugar.x * escala - ancho / 2 };
  return (
    <E como="aparece" d={1500 + i * 150} style={[{ position: 'absolute', bottom: lugar.alto * escala, width: ancho, transform: [{ rotate: `${lugar.giro}deg` }] }, lado]}>
      <View testID={`anio-prendida-${i}`}>
        <SvgXml
          xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 46">${cintaDeMedalla({ lazo: K.lazo, raya: K.rayaDelLazo, metal: MATERIAL[logro.material] })}</svg>`}
          width={ancho}
          height={PRENDIDA.cinta * escala}
        />
        <View style={{ width: ancho, height: disco }}>
          <DiscoDeLogro logro={logro} tam={disco} />
          <View style={{ position: 'absolute', left: borde, top: borde, width: disco - 2 * borde, height: disco - 2 * borde, borderRadius: disco, overflow: 'hidden' }}>
            <Animated.View style={{ position: 'absolute', top: -disco * 0.2, width: disco * 0.24, height: disco * 1.4, transform: [{ translateX: pasa }, { rotate: '28deg' }] }}>
              <Svg width="100%" height="100%">
                <Defs>
                  <LinearGradient id="brillo-prendida" x1="0" x2="1" y1="0" y2="0">
                    <Stop offset="0" stopColor={K.blanco} stopOpacity={0} />
                    <Stop offset="0.5" stopColor={K.blanco} stopOpacity={0.5} />
                    <Stop offset="1" stopColor={K.blanco} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" fill="url(#brillo-prendida)" />
              </Svg>
            </Animated.View>
          </View>
          <Animated.View style={{ ...StyleSheet.absoluteFillObject, opacity: destello }}>
            <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${DESTELLO}</svg>`} width={disco} height={disco} />
          </Animated.View>
        </View>
      </View>
    </E>
  );
}

/** La franja de luz que cruza el disco cada tanto, de 0 a 1. Si la lámina no se mueve, queda en la mitad, como en la imagen. */
function useBrillo(retraso: number) {
  const v = useRef(new Animated.Value(Quieto.si ? 0.5 : 0)).current;
  useEffect(() => {
    if (Quieto.si) return;
    const pasada = Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.delay(2800),
      Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]);
    const a = Animated.sequence([Animated.delay(retraso), Animated.loop(pasada)]);
    a.start();
    return () => a.stop();
  }, [v, retraso]);
  return v;
}

// ------------------------------------------------------------ cuáles salen

/** Las láminas que tienen datos, en orden. El cuerpo de cada una es el de un rango; el del cierre, el tuyo. */
export function laminasDe(d: MiAnio): Lamina[] {
  const r: ResumenDelAnio = d.resumen;
  const tuyo = numeroDeRango(d.racha);
  const todas: (Lamina | null | false)[] = [
    { id: 'portada', ms: 6000, rango: 1, cuerpo: [10, -156, 1.15, 1], luz: [0, -120, 1.15], Contenido: Portada },
    { id: 'dias', ms: 8000, rango: 2, cuerpo: [150, -250, 0.85, 0.85], luz: [150, -240, 1], Contenido: Dias },
    r.kilos && { id: 'kilos', ms: 8000, rango: 3, cuerpo: [150, -230, 0.95, 1], luz: [-140, 60, 1.2], Contenido: Kilos },
    r.horas && { id: 'horas', ms: 8000, rango: 4, cuerpo: [160, 90, 1, 0.8], luz: [150, 60, 1.1], Contenido: Horas },
    r.pasos && { id: 'pasos', ms: 8500, rango: 5, cuerpo: [150, -230, 0.95, 0.9], luz: [140, -220, 1.2], Contenido: Pasos },
    r.progreso && { id: 'progreso', ms: 8500, rango: 6, cuerpo: [150, -240, 1.05, 0.9], luz: [140, -230, 1.2], Contenido: Progreso },
    r.marcas && { id: 'marcas', ms: 8000, rango: 7, cuerpo: [40, 300, 1.1, 0.95], luz: [20, 280, 1.1], Contenido: Marcas },
    r.pierna && { id: 'pierna', ms: 9500, rango: 2, cuerpo: [160, -250, 0.8, 0.8], luz: [150, 200, 1.2], Contenido: Pierna },
    r.favorito && { id: 'favorito', ms: 8500, rango: 4, cuerpo: [175, -265, 0.75, 0.8], luz: [60, 180, 1.3], Contenido: Favorito },
    d.podio && { id: 'amigos', ms: 9500, rango: 6, cuerpo: [170, -300, 0.6, 0.55], luz: [0, 140, 1.2], Contenido: Amigos },
    r.racha && { id: 'racha', ms: 11500, rango: 1, cuerpo: [0, -146, 0.85, 1], luz: [0, -130, 1.25], Contenido: Racha },
    // Más medallas, más tiempo para leerlas: medio segundo largo por cada una después de la tercera, hasta 14 s.
    d.medallas.length > 0 && { id: 'medallas', ms: 8000 + Math.min(6000, Math.max(0, d.medallas.length - 3) * 700), rango: 5, cuerpo: [170, -270, 0.8, 0.75], luz: [0, 60, 1.3], Contenido: MedallasDelAnio },
    { id: 'cierre', ms: 0, rango: tuyo, cuerpo: [110, -236, 1.15, 1], luz: [80, -200, 1.4], Contenido: Cierre },
  ];
  return todas.filter((x): x is Lamina => !!x);
}

/** El planeta del rango 4: el tuyo si estás en el 4; si no, Marte. */
export const planetaDel4 = (racha: number) => (numeroDeRango(racha) === 4 ? cuerpoDe(racha).planeta : null) ?? 'Marte';

const e = StyleSheet.create({
  lamina: { ...StyleSheet.absoluteFillObject, paddingHorizontal: 26, paddingBottom: 30, flexDirection: 'column' },
  k: { fontSize: 10.5, letterSpacing: 2.7, textTransform: 'uppercase' },
  n: { fontFamily: L.racha, fontWeight: '200', fontSize: 108, lineHeight: 104, letterSpacing: -3, marginTop: 10, marginLeft: -4, color: K.tinta, fontVariant: ['tabular-nums'] },
  nMono: { fontFamily: L.dato, fontWeight: '300', fontSize: 58, lineHeight: 64, letterSpacing: -2.3, marginTop: 10, marginLeft: -2, color: K.tinta },
  nPalabra: { fontFamily: L.racha, fontWeight: '300', fontSize: 70, lineHeight: 70, marginTop: 10, marginLeft: -4, color: K.tinta },
  nFrase: { fontFamily: L.racha, fontWeight: '300', fontSize: 46, lineHeight: 47, letterSpacing: -0.9, marginTop: 10, color: K.tinta },
  u: { fontFamily: L.racha, fontWeight: '300', fontSize: 24, lineHeight: 28, marginTop: 6 },
  t: { fontSize: 16, lineHeight: 22, marginTop: 14, color: K.tinta, maxWidth: 260 },
  igual: { fontFamily: L.racha, fontWeight: '300', fontSize: 24, lineHeight: 28, color: K.tinta, maxWidth: 230 },
  medio: { marginVertical: 'auto', paddingVertical: 12 },
  // Aire para que la medalla, al girar y crecer un poco, no toque el borde que recorta: lo que se corre la lista para
  // afuera vuelve como relleno, así nada cambia de lugar.
  medallasLista: { flexGrow: 0, marginVertical: 'auto', marginHorizontal: -10 },
  medallasDentro: { paddingVertical: 12, paddingHorizontal: 10 },
  ganaste: { fontFamily: L.racha, fontWeight: '300', fontSize: 42, lineHeight: 46, marginTop: 10, color: K.tinta },
  medalla: { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 8 },
  medallaTextos: { flex: 1, gap: 2 },
  medallaNombre: { fontSize: 18, fontWeight: '600', color: K.tinta },
  medallaComo: { fontSize: 13, lineHeight: 18, color: K.sub },
  pie: { marginTop: 'auto', paddingTop: 13, borderTopWidth: 1, borderTopColor: conAlfa(K.blanco, 0.16), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  pieTexto: { fontSize: 13, color: K.sub, flexShrink: 1 },
  pieDato: { fontFamily: L.dato, fontSize: 12.5, color: K.tinta },
  anio: { fontFamily: L.racha, fontWeight: '200', letterSpacing: -5, color: K.tinta },
  lema: { fontFamily: L.racha, fontWeight: '300', fontSize: 23, lineHeight: 27, marginTop: 12, color: K.tinta },
  desde: { marginTop: 18, paddingTop: 12, borderTopWidth: 1, borderTopColor: conAlfa(K.blanco, 0.16), maxWidth: 300 },
  desdeTexto: { fontSize: 13, lineHeight: 19, color: K.sub },
  toca: { position: 'absolute', left: 0, right: 0, bottom: 40, alignItems: 'center' },
  tocaTexto: { fontSize: 12, letterSpacing: 2.4, textTransform: 'uppercase' },
  letraMes: { width: 12, fontFamily: L.dato, fontSize: 9, color: K.tenue },
  celda: { flex: 1, height: 11, backgroundColor: conAlfa(K.blanco, 0.07) },
  empezaste: { marginTop: 6, fontFamily: L.dato, fontSize: 10, color: K.tenue },
  leyenda: { flexDirection: 'row', gap: 14, marginTop: 9 },
  leyendaF: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 14 },
  leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  leyendaTexto: { fontSize: 11, color: K.sub },
  cuadrito: { width: 9, height: 9 },
  discos: { flexDirection: 'column-reverse', gap: 4, marginTop: 16 },
  fichas: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 16 },
  ficha: { width: 30, height: 30 },
  anillos: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 18 },
  anillo: { width: 42, height: 42 },
  anillosPie: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  chico: { fontFamily: L.dato, fontSize: 10, color: K.sub },
  chicoMes: { width: 30, fontFamily: L.dato, fontSize: 10, color: K.tenue },
  tramo: { marginTop: 8, fontFamily: L.dato, fontSize: 10.5, color: K.tenue },
  subiste: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 8 },
  subisteTexto: { fontFamily: L.racha, fontWeight: '300', fontSize: 22, color: K.tinta },
  subisteNumero: { fontFamily: L.dato, fontWeight: '300', fontSize: 56, lineHeight: 58, letterSpacing: -2.2 },
  otro: { flexDirection: 'row', justifyContent: 'space-between' },
  otroTexto: { fontSize: 14, color: K.sub },
  otroDato: { fontFamily: L.dato, fontSize: 14, color: K.tinta },
  mayor: { paddingLeft: 14, borderLeftWidth: 1 },
  mayorCual: { fontSize: 14, color: K.sub },
  mayorQue: { fontFamily: L.racha, fontWeight: '300', fontSize: 26, lineHeight: 29, marginTop: 2, color: K.tinta },
  mayorKg: { fontFamily: L.dato, fontWeight: '300', fontSize: 44, lineHeight: 48, color: K.tinta },
  porMes: { flexDirection: 'row', marginTop: 26, height: 78, alignItems: 'flex-end' },
  porMesCol: { flex: 1, height: '100%', flexDirection: 'column-reverse', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: conAlfa(K.blanco, 0.18), paddingBottom: 7 },
  puntoMes: { width: 11, height: 11, borderRadius: 6 },
  meses: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  pierna: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, rowGap: 6 },
  piernaMes: { width: '45%', flexDirection: 'row', alignItems: 'center', gap: 5 },
  cuadroPierna: { width: 15, height: 15 },
  remate: { paddingTop: 13, borderTopWidth: 1, borderTopColor: conAlfa(K.blanco, 0.16) },
  remateTexto: { fontFamily: L.racha, fontWeight: '300', fontSize: 22, lineHeight: 26, color: K.tinta },
  fuente: { fontSize: 10.5, lineHeight: 14, color: conAlfa(K.tinta, 0.5), marginTop: 8 },
  podio: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 18 },
  podioCol: { flex: 1, alignItems: 'center' },
  puesto: { width: 44, height: 44, borderRadius: 999, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: K.cielo, shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  puestoTexto: { fontFamily: L.dato, fontWeight: '500', fontSize: 18 },
  podioNombre: { fontWeight: '500', fontSize: 14, marginTop: 8, color: K.tinta },
  podioDato: { fontFamily: L.dato, fontSize: 13, marginTop: 1 },
  podioBarra: { alignSelf: 'stretch', marginTop: 8, borderTopWidth: 1.5 },
  enPuesto: { fontFamily: L.dato, fontSize: 11, color: K.tenue },
  quien: { fontWeight: '500', fontSize: 14, color: K.tinta, maxWidth: '100%' },
  total: { fontFamily: L.racha, fontWeight: '300', fontSize: 26, lineHeight: 28, color: K.tinta, marginTop: 6 },
  totalPie: { fontSize: 10, color: K.tenue, letterSpacing: 0.6 },
  bloque: { alignSelf: 'stretch', marginTop: 6, gap: 2, borderTopLeftRadius: 2, borderTopRightRadius: 2, overflow: 'hidden' },
  parte: { fontFamily: L.dato, fontSize: 10.5, color: K.blanco },
  diasAmigo: { marginTop: 6, textAlign: 'center', fontSize: 10.5, lineHeight: 14, color: K.sub },
  diasAmigoN: { fontFamily: L.dato, color: K.tinta },
  riel: { alignSelf: 'stretch', height: 22, marginTop: 14 },
  rielLinea: { position: 'absolute', left: 0, right: 0, top: 10, height: 1, backgroundColor: conAlfa(K.blanco, 0.22) },
  rielMarca: { position: 'absolute', top: 6, width: 1, height: 9, backgroundColor: conAlfa(K.blanco, 0.4) },
  rielLleno: { position: 'absolute', left: 0, top: 10, height: 1, backgroundColor: K.blanco },
  rielPunto: { position: 'absolute', top: 4, width: 13, height: 13, marginLeft: -6.5, borderRadius: 7, backgroundColor: K.blanco, shadowOpacity: 1, shadowRadius: 7, shadowOffset: { width: 0, height: 0 } },
  // A la altura del título, como en la maqueta (66 desde arriba del teléfono, con la lámina empezando en 78).
  firma: { position: 'absolute', top: -12, right: 22, flexDirection: 'row', alignItems: 'center', gap: 8 },
  firmaTexto: { fontFamily: L.racha, fontWeight: '300', fontSize: 17, color: K.tinta },
  heroe: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14 },
  heroeN: { fontFamily: L.racha, fontWeight: '200', fontSize: 78, lineHeight: 74, letterSpacing: -2.3, color: K.tinta },
  heroeDe: { fontSize: 13.5, color: K.sub, marginTop: 5 },
  celdas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  celdaCierre: { width: '48.5%', height: 84, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 9, justifyContent: 'space-between' },
  celdaTitulo: { fontSize: 9, letterSpacing: 1.8, textTransform: 'uppercase', color: K.tenue },
  celdaValor: { fontFamily: L.racha, fontWeight: '300', fontSize: 30, lineHeight: 32, color: K.tinta },
  celdaPie: { fontSize: 10.5, color: K.tenue },
  botones: { marginTop: 'auto', gap: 8, alignItems: 'center' },
  prendidas: { flex: 1, marginTop: 12, marginBottom: 10 },
  solido: { alignSelf: 'stretch', paddingVertical: 13, alignItems: 'center' },
  solidoTexto: { fontSize: 15, fontWeight: '600', color: K.cielo },
  fantasma: { fontSize: 13.5, color: K.tinta, textDecorationLine: 'underline', paddingHorizontal: 8, paddingVertical: 2 },
});
