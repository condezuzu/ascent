import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { cargarAmigosDe, cargarPerfilDeAmigo, DIAS_VISIBLES, NO_SE_PUDO, type PerfilDeAmigo as Datos } from '@compartido/perfil';
import type { UsuarioPublico } from '@nucleo/tipos';
import FotoGrande from './FotoGrande';
import RutinaDe from './RutinaDe';
import Medallas from './Medallas';
import LogrosAlLado from './logros/LogrosAlLado';
import { puestasDe } from './logros/usoDeLogros';
import { aceptarAmistad, pedirAmistad } from '@compartido/ranking';
import { useEnVuelo } from '@compartido/useEnVuelo';
import { useRefrescoDeFirmadas } from '@compartido/useRefrescoDeFirmadas';
import { plataforma } from '@plataforma';
import AccionesDeUsuario from './AccionesDeUsuario';
import { DIAS_SEMANA, deISO, enDias, hoyISO, restarDias } from '@nucleo/fechas';
import { conComa } from '@nucleo/peso';
import { numeroDeRango, planetaDeDia } from '@nucleo/rangos';
import { T } from '@nucleo/textos';
import { supabase } from './supabase';
import { miId, quienSoy } from '@compartido/quienSoy';
import Avatar from './Avatar';
import FondoEspacial from './FondoEspacial';
import FotosQueVen from './FotosQueVen';
import Insignia from './Insignia';
import { C, conTema } from './colores';
import { useTema } from './useTema';
import { volverOInicio } from './volver';
import { useArriba } from './zonaSegura';
import { Text } from './Texto';
import { L } from './fuentes';
import { R } from './roles';
import Tocable from './Tocable';
import FondoOctogonal from './FondoOctogonal';

/**
 * EL PERFIL DE OTRO: su racha, su semana y lo que comparte.
 *
 * EL FONDO ES EL DE ÉL, no el tuyo. Es la mitad de para qué se entra: ver en
 * qué se convirtió la persona que está arriba tuyo en el ranking. Un fondo
 * neutro haría que todos los perfiles se vieran iguales, que es justo lo que
 * la app decidió no hacer con los rangos.
 *
 * SIN AMISTAD NO SE VE NADA SUYO, y no porque lo esconda la pantalla: la base
 * no lo deja leer. Lo que queda es el nombre, el botón de agregar, y decir qué
 * se va a ver cuando acepte.
 *
 * NO SE VEN SUS DESCANSOS. La semana se dibuja sin ellos: qué días descansa es
 * configuración suya, no un hecho de su racha.
 *
 * LO QUE NO SE PUEDE HACER ACÁ, a propósito: nada. No se toca ninguna de sus
 * fotos, no se comenta, no hay "me gusta". Eliminar de amigos se hace desde tu
 * propio perfil, que es donde está la lista.
 */
export default function PerfilDeAmigo() {
  useTema();
  const router = useRouter();
  const arriba = useArriba(60);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [dots, setDots] = useState<number | null>(null);
  const [puestas, setPuestas] = useState<(string | null)[]>([null, null, null]);
  // Sus amigos (migración 78): null = no se dibuja la sección.
  const [amigosDe, setAmigosDe] = useState<UsuarioPublico[] | null>(null);
  const [yoId, setYoId] = useState('');
  const [cargado, setCargado] = useState(false);
  const [error, setError] = useState('');
  const [noCargo, setNoCargo] = useState(false);
  const [accion, setAccion] = useState(false);
  const [fotoGrande, setFotoGrande] = useState(false);

  const cargar = useCallback(async () => {
    setError('');
    // El id viene de la URL: si no es un uuid, ni se consulta. Interpolarlo en
    // un filtro con formato inválido solo da errores de PostgREST.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id ?? '')) {
      return setCargado(true);
    }
    setNoCargo(false);
    const quien = await quienSoy(supabase);
    if (quien.estado !== 'con') {
      // Sin sesión lo resuelve la raíz. Sin poder preguntar, no es "no existe".
      setNoCargo(quien.estado === 'no-se');
      return setCargado(true);
    }
    const yo = quien.uid;
    setYoId(yo);
    // Tu propio perfil tiene su pantalla: entrar al tuyo por acá mostraría una
    // versión recortada de vos mismo.
    if (yo === id) return router.replace('/yo');
    const d = await cargarPerfilDeAmigo(supabase, yo, id);
    // Sin señal: se dice, con Reintentar, y lo que ya estaba en pantalla queda.
    if (d === NO_SE_PUDO) {
      setNoCargo(true);
      return setCargado(true);
    }
    if (!d) setError(T.social.noExiste);
    setDatos(d);
    setCargado(true);
    // El DOTS del amigo, número crudo. Sale de `ranking_fuerza`, que ya está
    // gateada a amigos aceptados (self + amigos): un no-amigo no aparece ahí, y
    // solo lo pedimos si esta persona ES amiga. Nunca expone su peso corporal,
    // solo el número, que los amigos ya ven en el ranking (§16.7).
    if (d?.esAmigo) {
      void cargarAmigosDe(supabase, id).then(setAmigosDe).catch(() => undefined);
      void puestasDe(id).then(setPuestas).catch(() => undefined);
      supabase.rpc('ranking_fuerza').then(({ data }) => {
        const fila = (data as { id: string; dots: number }[] | null)?.find((f) => f.id === id);
        setDots(fila && typeof fila.dots === 'number' ? fila.dots : null);
      });
    } else {
      setDots(null);
    }
  }, [id, router]);

  // Las fotos del perfil vencen a la hora: se vuelven a pedir antes de que se
  // rompan (ver `useRefrescoDeFirmadas`). Es lo que ve un amigo mirando tu perfil.
  const recargar = useRefrescoDeFirmadas(cargar, plataforma.ciclo.alCambiar);
  useEffect(() => {
    recargar();
  }, [recargar]);

  // Traba contra el doble-tap: sin esto, dos toques mandaban dos pedidos de
  // amistad a la misma persona.
  const mandarPedido = useEnVuelo(async () => {
    if (!datos) return;
    const yo = await miId(supabase);
    if (!yo) return;
    // La misma función que usa Ranking: la amistad se pide en un solo lugar.
    if (!(await pedirAmistad(supabase, yo, datos.usuario.id))) return setError(T.general.noSePudo);
    setDatos({ ...datos, pedidoPendiente: true });
  });

  const aceptarPedido = useEnVuelo(async () => {
    if (!datos?.pedidoRecibido) return;
    if (!(await aceptarAmistad(supabase, datos.pedidoRecibido))) return setError(T.general.noSePudo);
    cargar();
  });

  // LA SALIDA SE DIBUJA SIEMPRE, también mientras carga. La rama del error ya
  // la tenía; esta no, y una consulta que tarda encierra igual que una que
  // falla — con mala señal, tardar mucho es lo normal. Lo encontró el barrido
  // del 25/9 en el perfil propio, y esta pantalla tenía la mitad del problema.
  const salida = (
    <Tocable onPress={() => volverOInicio(router)} hitSlop={8} style={[estilos.volverSuelto, { paddingTop: arriba }]}>
      <Text style={estilos.enlace}>{T.general.volver}</Text>
    </Tocable>
  );

  if (!cargado) {
    return (
      <View style={estilos.raiz}>
        {salida}
        <View style={estilos.centrado}>
          <ActivityIndicator color={C.sub} />
        </View>
      </View>
    );
  }

  if (!datos) {
    return (
      <View style={estilos.raiz}>
        {salida}
        <View style={estilos.centrado}>
          {/* El "Volver" que estaba acá abajo se fue arriba con el resto: una
              sola salida, en el mismo lugar en las tres ramas, en vez de una
              que se mueve según lo que haya pasado. */}
          <Text style={estilos.error}>{noCargo ? T.inicio.noCargo : error || T.social.noExiste}</Text>
          {noCargo && (
            <Tocable onPress={cargar} hitSlop={8} style={{ marginTop: 14 }}>
              <Text style={estilos.enlace}>{T.inicio.reintentar}</Text>
            </Tocable>
          )}
        </View>
      </View>
    );
  }

  const { usuario, esAmigo, pedidoPendiente, pedidoRecibido, logs, fotos } = datos;
  const hoy = hoyISO();
  const semana = Array.from({ length: DIAS_VISIBLES }, (_, i) => {
    const fecha = restarDias(hoy, DIAS_VISIBLES - 1 - i);
    const log = logs.find((l) => l.fecha === fecha);
    return { fecha, entreno: !!log && !log.es_descanso, esHoy: fecha === hoy };
  });

  return (
    <View style={estilos.raiz}>
      <FondoEspacial
        rango={numeroDeRango(usuario.racha_actual)}
        planeta={planetaDeDia(usuario.racha_actual)}
        esquina="abajo-derecha"
        velo={0.72}
        // ES EL CUERPO DE ÉL: tu día de descanso no apaga su planeta. Ver
        // `ponerEstadoDelCuerpo` en `pedidoDeFondo.ts`.
        ajeno
      />
      <ScrollView contentContainerStyle={[estilos.pantalla, { paddingTop: arriba }]}>
        <Tocable onPress={() => volverOInicio(router)} hitSlop={8} style={estilos.volver}>
          <Text style={estilos.enlace}>{T.general.volver}</Text>
        </Tocable>

        <View style={estilos.cabecera}>
          {/* LA FOTO SE ABRE GRANDE (8/10). Sin foto no hay nada que abrir: la
              inicial no es un botón. */}
          <Tocable
            testID="abrir-foto-de-perfil"
            disabled={!usuario.avatar_url}
            onPress={() => setFotoGrande(true)}
            accessibilityRole="imagebutton"
            accessibilityLabel={T.social.verFoto(usuario.username ?? '')}
          >
            <Avatar url={usuario.avatar_url} nombre={usuario.username} tam={52} />
          </Tocable>
          <View style={{ flex: 1 }}>
            {/* AL LADO DE SU NOMBRE, SUS TRES MEDALLAS (3/12, igual que en tu perfil); las de marca bajan a su fila.
                Se pueden tocar: es la única forma de saber qué son, y acá no hay ningún botón con el que competir. */}
            <View style={estilos.nombreFila}>
              <Text style={estilos.nombre}>{usuario.username}</Text>
              <LogrosAlLado puestas={puestas} tam={20} />
            </View>
            <View style={estilos.meta}>
              <Insignia rango={numeroDeRango(usuario.racha_actual)} tam={16} />
              <Text style={estilos.metaTexto}>{T.stats.rachaDe(enDias(usuario.racha_actual))}</Text>
            </View>
            <View style={estilos.medallasAbajo}>
              <Medallas medallas={datos.medallas} tam={20} />
            </View>
            {esAmigo && dots !== null && (
              <Text style={estilos.dots}>
                <Text style={estilos.dotsNumero}>{conComa(String(dots))}</Text> DOTS
              </Text>
            )}
          </View>
        </View>

        {error !== '' && <Text style={estilos.error}>{error}</Text>}

        {esAmigo ? (
          <>
            <View style={estilos.tira}>
              {semana.map((d) => (
                <View key={d.fecha} style={estilos.tiraDia}>
                  <View style={[estilos.punto, d.entreno ? estilos.lleno : estilos.vacio, d.esHoy && estilos.puntoHoy]} />
                  <Text style={estilos.letra}>{DIAS_SEMANA[deISO(d.fecha).getDay()]}</Text>
                </View>
              ))}
            </View>
            <FotosQueVen fotos={fotos} />
            {/* SU RUTINA: solo de un amigo, plegada por día, y se puede copiar (14/10). */}
            {datos.esAmigo && <RutinaDe quien={usuario.id} nombre={usuario.username} />}
            {/* SUS AMIGOS (14/10): se toca para entrar al perfil de cada uno. */}
            {datos.esAmigo && amigosDe && amigosDe.length > 0 && (
              <View testID="amigos-de-amigo" style={estilos.amigos}>
                <Text style={estilos.rotulo}>
                  {T.social.amigos} {amigosDe.length}
                </Text>
                {amigosDe.map((a) => (
                  <Tocable
                    key={a.id}
                    style={estilos.amigo}
                    onPress={() => router.push(a.id === yoId ? '/yo' : `/perfil/${a.id}`)}
                    accessibilityRole="button"
                  >
                    <Avatar url={a.avatar_url} nombre={a.username} />
                    <Text style={estilos.amigoNombre} numberOfLines={1}>
                      {a.username}
                    </Text>
                    <Text style={estilos.amigoRacha}>{a.racha_actual}</Text>
                  </Tocable>
                ))}
              </View>
            )}
          </>
        ) : (
          <>
            {pedidoRecibido ? (
              <Tocable style={estilos.solido} onPress={() => aceptarPedido()}>
<FondoOctogonal relleno={C.claro} luz={C.claro} />
                <Text style={estilos.solidoTexto}>{T.social.aceptar}</Text>
              </Tocable>
            ) : pedidoPendiente ? (
              <View style={estilos.boton}>
                <Text style={estilos.botonTexto}>{T.social.pedidoDeAmistad}</Text>
              </View>
            ) : (
              <Tocable style={estilos.solido} onPress={() => mandarPedido()}>
<FondoOctogonal relleno={C.claro} luz={C.claro} />
                <Text style={estilos.solidoTexto}>{T.social.agregar}</Text>
              </Tocable>
            )}
            <Text style={estilos.nota}>{T.social.cuandoSeanAmigos}</Text>
          </>
        )}

        {/* Denunciar o bloquear: al alcance en el perfil de cualquiera, sea
            amigo o no. Bloquear también sirve para frenar a alguien que todavía
            no es amigo pero insiste con solicitudes. */}
        <Tocable onPress={() => setAccion(true)} hitSlop={8} style={estilos.reportar}>
          <Text style={estilos.reportarTexto}>{T.social.denunciarOBloquear}</Text>
        </Tocable>
      </ScrollView>

      <AccionesDeUsuario
        usuario={accion ? { id: usuario.id, username: usuario.username } : null}
        onCerrar={() => setAccion(false)}
        onBloqueado={() => volverOInicio(router)}
      />
      <FotoGrande url={fotoGrande ? usuario.avatar_url : null} onCerrar={() => setFotoGrande(false)} />
    </View>
  );
}

const estilos = conTema(() => StyleSheet.create({
  // Sin fondo propio: el motor está detrás del stack (ver `app/_layout.tsx`).
  raiz: { flex: 1 },
  pantalla: { padding: 24, paddingTop: 60, paddingBottom: 60 },
  centrado: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  volver: { paddingBottom: 10 },
  // La misma salida cuando no hay `ScrollView` que le ponga el margen de
  // arriba. Los 60 son el `paddingTop` de `pantalla`, para que no baile al
  // llegar los datos.
  volverSuelto: { paddingTop: 60, paddingHorizontal: 24, paddingBottom: 10 },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8, marginBottom: 22 },
  nombre: { color: C.tinta, fontSize: 18, fontWeight: '500' },
  nombreFila: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  medallasAbajo: { marginTop: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  metaTexto: { color: C.sub, fontSize: 13 },
  dots: { color: C.sub, fontSize: 12, marginTop: 4, fontFamily: L.dato },
  dotsNumero: { color: C.tinta, fontSize: 15, fontFamily: L.dato },
  tira: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 26 },
  tiraDia: { alignItems: 'center', gap: 7 },
  punto: { width: 26, height: 26, borderRadius: 13 },
  lleno: { backgroundColor: C.diaLleno },
  vacio: { borderWidth: 1, borderColor: C.lineaFuerte },
  puntoHoy: { borderWidth: 1, borderColor: C.claro },
  letra: { color: C.apagado, fontSize: 11, fontFamily: L.dato },
  rotulo: { ...R.etiqueta, marginBottom: 10  },
  solido: { paddingVertical: 15, alignItems: 'center', marginTop: 10 },
  solidoTexto: { color: C.fondo, fontSize: 15, fontWeight: '600' },
  boton: {
    borderWidth: 1,
    borderColor: C.lineaFuerte,
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 10,
  },
  botonTexto: { color: C.sub, fontSize: 14 },
  nota: { color: C.apagado, fontSize: 13, lineHeight: 19, marginTop: 20 },
  enlace: { color: C.sub, fontSize: 15 },
  error: { color: C.error, fontSize: 13, marginTop: 10 },
  reportar: { marginTop: 40, alignItems: 'center', paddingVertical: 8 },
  reportarTexto: { color: C.apagado, fontSize: 13 },
  amigos: { marginTop: 28 },
  amigo: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  amigoNombre: { color: C.tinta, fontSize: 15, flex: 1 },
  amigoRacha: { color: C.sub, fontSize: 14, fontFamily: L.dato },
}));
