import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { DEL_ANIO, DE_VIDA, FAMILIAS, aniosAVer, estadoDe, idEnLaBase, ordenar, type Familia, type Logro, type MisLogros } from '@nucleo/logros';
import { hoyISO } from '@nucleo/fechas';
import { conComa } from '@nucleo/peso';
import { T } from '@nucleo/textos';
import { ultimoMiPerfil } from '@compartido/perfil';
import { C, conTema } from '../colores';
import { Text } from '../Texto';
import Tocable from '../Tocable';
import Segmentado from '../Segmentado';
import Avatar from '../Avatar';
import { useTema } from '../useTema';
import { useArriba } from '../zonaSegura';
import { volverOInicio } from '../volver';
import DiscoDeLogro, { logroDe, textosDe } from './DiscoDeLogro';
import LogrosAlLado from './LogrosAlLado';
import { useMisLogros } from './usoDeLogros';

type Filtro = 'todas' | 'tengo' | 'progreso';
const POR_FILA = 5;

/** Cuánto llevas, con las palabras de cada una: «Vas en 86 %» en las de asistencia, «Más que el 62 %» en las de fuerza por zona, «17 de 25» en las demás. */
function cuanto(idBase: string, mis: MisLogros): string | null {
  const p = mis.progreso[idBase];
  if (!p) return null;
  const [v, m] = p.map(Number);
  if (/asistencia/.test(idBase)) return T.logros.vasEn(Math.round(v));
  // Las de fuerza por zona llevan el percentil: «17 de 50» no se entiende.
  if (/^fuerza-.+-(luna|planeta|estrella)$/.test(idBase)) return T.logros.masQue(Math.round(v));
  const num = (n: number) => conComa(String(Math.round(n * 10) / 10));
  return T.logros.deCuantas(num(v), num(m));
}

/**
 * EL MURO DE MEDALLAS (galería 29). Arriba, fijo: tu nombre con tus tres, cuántas tienes, y la que tocaste con sus tres
 * lugares (tocas el 1, el 2 o el 3 y va ahí; si tocas el suyo, se saca). La ficha está siempre, también sin nada tocado
 * (5/12): antes aparecía al tocar y la lista saltaba debajo del dedo. Abajo solo se desplaza la lista, por familias:
 * primero las que tienes, después las que estás por ganar, con su barrita. Lo que dice si la tienes es de la base.
 */
export default function MuroDeLogros() {
  useTema();
  const router = useRouter();
  const arriba = useArriba(60);
  const { width } = useWindowDimensions();
  const { mis, error, cargar, poner } = useMisLogros();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [tocado, setTocado] = useState<string | null>(null);
  const [noSePudo, setNoSePudo] = useState(false);
  const perfil = ultimoMiPerfil()?.perfil ?? null;
  const ancho = Math.floor((Math.min(width, 520) - 32 - (POR_FILA - 1) * 8) / POR_FILA);

  const volver = (
    <Tocable onPress={() => volverOInicio(router)} hitSlop={8} style={estilos.volver}>
      <Text style={estilos.enlace}>{T.general.volver}</Text>
    </Tocable>
  );
  if (!mis) {
    return (
      <View style={[estilos.raiz, { paddingTop: arriba }]}>
        {volver}
        <View style={estilos.centrado}>
          {error ? (
            <Tocable onPress={() => void cargar()}>
              <Text style={estilos.sub}>{T.inicio.noCargo}</Text>
              <Text style={estilos.enlace}>{T.inicio.reintentar}</Text>
            </Tocable>
          ) : (
            <ActivityIndicator color={C.sub} />
          )}
        </View>
      </View>
    );
  }

  const anios = aniosAVer(mis.ganadas, hoyISO());
  const grupos: { clave: string; titulo: string; ids: { base: string; logro: Logro }[] }[] = [];
  for (const f of FAMILIAS) {
    if (f === 'delAnio') {
      for (const a of anios) grupos.push({ clave: `anio-${a}`, titulo: T.logros.familias.delAnio(a), ids: DEL_ANIO.map((l) => ({ base: idEnLaBase(l, a), logro: l })) });
      continue;
    }
    grupos.push({ clave: f, titulo: T.logros.familias[f as Exclude<Familia, 'delAnio'>], ids: DE_VIDA.filter((l) => l.familia === f).map((l) => ({ base: l.id, logro: l })) });
  }
  const todas = grupos.flatMap((g) => g.ids);
  const tengo = todas.filter((x) => estadoDe(x.base, mis) === 'tengo').length;
  const elegido = tocado ? todas.find((x) => x.base === tocado) ?? null : null;
  const estado = elegido ? estadoDe(elegido.base, mis) : 'no';
  const lugar = elegido ? mis.puestas.indexOf(elegido.base) : -1;
  const sePuede = !!elegido && estado === 'tengo';

  async function tocarLugar(n: number) {
    if (!elegido) return;
    const ok = await poner(n, mis?.puestas[n - 1] === elegido.base ? null : elegido.base);
    setNoSePudo(!ok);
  }

  return (
    <View style={[estilos.raiz, { paddingTop: arriba }]}>
      <View style={estilos.fijo}>
        {volver}
        <View style={estilos.perfil}>
          {perfil && <Avatar url={perfil.avatar_url} nombre={perfil.username} tam={44} />}
          <View style={estilos.identidad}>
            <View style={estilos.nombreFila}>
              {perfil && <Text style={estilos.nombre}>{perfil.username}</Text>}
              <LogrosAlLado puestas={mis.puestas} />
            </View>
            <Text style={estilos.sub} testID="logros-cuantas">{T.logros.cuantas(tengo, todas.length)}</Text>
          </View>
        </View>

        <View style={estilos.ficha} testID="logros-ficha">
          <View style={estilos.fichaArriba}>
            {elegido ? <DiscoDeLogro logro={elegido.logro} tam={72} apagado={estado !== 'tengo'} /> : <View style={estilos.discoVacio} />}
            <View style={estilos.fichaTextos}>
              <Text style={estilos.fichaNombre}>{elegido ? textosDe(elegido.logro).nombre : T.logros.tocaUna}</Text>
              <Text style={estilos.sub}>{elegido ? textosDe(elegido.logro).como : T.logros.tocaUnaComo}</Text>
              {elegido &&
                (estado === 'tengo' ? (
                  lugar >= 0 && <Text style={estilos.equipada}>{T.logros.equipada}</Text>
                ) : (
                  <Text style={estilos.falta}>{cuanto(elegido.base, mis) ?? T.logros.sinGanar}</Text>
                ))}
            </View>
          </View>
          {/* Los tres lugares también, siempre: sin una tuya elegida se ven y no se tocan. */}
          <View style={estilos.lugares}>
            <Text style={estilos.lugarTexto}>{!sePuede ? T.logros.tusLugares : lugar >= 0 ? T.logros.enElLugar(lugar + 1) : T.logros.eligeLugar}</Text>
            {[1, 2, 3].map((n) => {
              const ahi = mis.puestas[n - 1];
              const l = ahi ? logroDe(ahi) : null;
              const este = !!elegido && ahi === elegido.base;
              return (
                <Tocable
                  key={n}
                  testID={sePuede ? `logros-lugar-${n}` : undefined}
                  disabled={!sePuede}
                  onPress={() => void tocarLugar(n)}
                  accessibilityRole="button"
                  accessibilityLabel={T.logros.lugar(n)}
                  style={estilos.lugar}
                >
                  {l ? <DiscoDeLogro logro={l} tam={40} /> : <View style={estilos.vacio} />}
                  <View style={[estilos.numero, este && estilos.numeroEste]}>
                    <Text style={[estilos.numeroTexto, este && estilos.numeroTextoEste]}>{n}</Text>
                  </View>
                </Tocable>
              );
            })}
          </View>
          {noSePudo && <Text style={estilos.error}>{T.logros.noSePudo}</Text>}
        </View>

        <Segmentado
          opciones={[
            { valor: 'todas' as Filtro, texto: T.logros.todas, testID: 'logros-todas' },
            { valor: 'tengo' as Filtro, texto: T.logros.tengo, testID: 'logros-tengo' },
            { valor: 'progreso' as Filtro, texto: T.logros.enProgreso, testID: 'logros-progreso' },
          ]}
          valor={filtro}
          alElegir={setFiltro}
        />
      </View>

      <ScrollView style={estilos.lista} contentContainerStyle={estilos.listaDentro} testID="logros-lista">
        {grupos.map((g) => {
          const ids = ordenar(
            g.ids.map((x) => x.base),
            mis
          ).filter((id) => filtro === 'todas' || estadoDe(id, mis) === filtro);
          if (!ids.length) return null;
          const suyas = g.ids.filter((x) => estadoDe(x.base, mis) === 'tengo').length;
          return (
            <View key={g.clave} style={estilos.familia}>
              <View style={estilos.familiaCabeza}>
                <Text style={estilos.familiaTitulo}>{g.titulo.toUpperCase()}</Text>
                <Text style={estilos.familiaCuenta}>{T.logros.deCuantas(String(suyas), String(g.ids.length)).toUpperCase()}</Text>
              </View>
              <View style={estilos.grilla}>
                {ids.map((id) => {
                  const x = g.ids.find((y) => y.base === id)!;
                  const e = estadoDe(id, mis);
                  const p = mis.progreso[id];
                  const n = mis.puestas.indexOf(id);
                  return (
                    <Tocable
                      key={id}
                      testID={`logro-${id}`}
                      onPress={() => {
                        setTocado(id);
                        setNoSePudo(false);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={textosDe(x.logro).nombre}
                      style={[estilos.medalla, { width: ancho }]}
                    >
                      <View>
                        <DiscoDeLogro logro={x.logro} tam={Math.min(52, ancho)} apagado={e !== 'tengo'} />
                        {n >= 0 && (
                          <View style={estilos.enLugar}>
                            <Text style={estilos.enLugarTexto}>{n + 1}</Text>
                          </View>
                        )}
                      </View>
                      {e === 'progreso' && p && (
                        <View style={estilos.barra}>
                          <View style={[estilos.barraLlena, { width: `${Math.min(100, (Number(p[0]) / Number(p[1])) * 100)}%` }]} />
                        </View>
                      )}
                      <Text style={[estilos.medallaNombre, e !== 'tengo' && estilos.medallaNombreNo]} numberOfLines={2}>
                        {textosDe(x.logro).nombre}
                      </Text>
                    </Tocable>
                  );
                })}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const estilos = conTema(() =>
  StyleSheet.create({
    raiz: { flex: 1, backgroundColor: C.fondo },
    centrado: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
    fijo: { paddingHorizontal: 16, paddingBottom: 12, gap: 14, borderBottomWidth: 1, borderBottomColor: C.linea },
    volver: { alignSelf: 'flex-start' },
    enlace: { color: C.sub, fontSize: 15 },
    perfil: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    identidad: { flex: 1, gap: 2 },
    nombreFila: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    nombre: { color: C.tinta, fontSize: 20, fontWeight: '600' },
    sub: { color: C.sub, fontSize: 13 },
    ficha: { gap: 12, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.linea },
    fichaArriba: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    fichaTextos: { flex: 1, gap: 4, alignItems: 'flex-start' },
    fichaNombre: { color: C.tinta, fontSize: 19, fontWeight: '600' },
    equipada: { color: C.fondo, backgroundColor: C.claro, fontSize: 11, fontWeight: '700', letterSpacing: 1.4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
    falta: { color: C.tinta, fontSize: 13 },
    lugares: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    lugarTexto: { flex: 1, color: C.sub, fontSize: 13 },
    lugar: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
    vacio: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.lineaFuerte },
    discoVacio: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, borderStyle: 'dashed', borderColor: C.lineaFuerte },
    numero: { position: 'absolute', right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, backgroundColor: C.superficie, alignItems: 'center', justifyContent: 'center' },
    numeroEste: { backgroundColor: C.claro },
    numeroTexto: { color: C.tinta, fontSize: 11, fontWeight: '700' },
    numeroTextoEste: { color: C.fondo },
    error: { color: C.error, fontSize: 13 },
    lista: { flex: 1 },
    listaDentro: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 48, gap: 22 },
    familia: { gap: 12 },
    familiaCabeza: { flexDirection: 'row', justifyContent: 'space-between' },
    familiaTitulo: { color: C.sub, fontSize: 11, letterSpacing: 2.2 },
    familiaCuenta: { color: C.sub, fontSize: 11, letterSpacing: 1.6 },
    grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, rowGap: 14 },
    medalla: { alignItems: 'center', gap: 6 },
    enLugar: { position: 'absolute', right: -3, top: -3, width: 16, height: 16, borderRadius: 8, backgroundColor: C.claro, alignItems: 'center', justifyContent: 'center' },
    enLugarTexto: { color: C.fondo, fontSize: 10, fontWeight: '700' },
    barra: { alignSelf: 'stretch', height: 2, backgroundColor: C.linea, marginHorizontal: 6 },
    barraLlena: { height: 2, backgroundColor: C.tinta },
    medallaNombre: { color: C.tinta, fontSize: 11, textAlign: 'center', lineHeight: 14 },
    medallaNombreNo: { color: C.sub },
  })
);
