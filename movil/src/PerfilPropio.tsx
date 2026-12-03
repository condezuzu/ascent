import { useCallback, useEffect, useRef, useState } from 'react';
import RutinaDe from './RutinaDe';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { cargarMiPerfil, ultimoMiPerfil, type DatosDePerfil } from '@compartido/perfil';
import FotoGrande from './FotoGrande';
import { subirAvatar } from '@compartido/avatar';
import { conComa } from '@nucleo/peso';
import { numeroDeRango, planetaDeDia } from '@nucleo/rangos';
import type { Perfil } from '@nucleo/tipos';
import { T } from '@nucleo/textos';
import { useEnVuelo } from '@compartido/useEnVuelo';
import { useRefrescoDeFirmadas } from '@compartido/useRefrescoDeFirmadas';
import { plataforma } from '@plataforma';
import { supabase } from './supabase';
import { miId } from '@compartido/quienSoy';
import { prepararFoto } from './foto';
import Avatar from './Avatar';
import Medallas from './Medallas';
import LogrosAlLado from './logros/LogrosAlLado';
import { useMisLogros } from './logros/usoDeLogros';
import { cuantas } from '@nucleo/logros';
import { hoyISO } from '@nucleo/fechas';
import { Fantasma } from './roles';
import FondoEspacial from './FondoEspacial';
import FotosQueVen from './FotosQueVen';
import GloboPrimeraVez from './GloboPrimeraVez';
import Insignia from './Insignia';
import Surgir from './Surgir';
import { C } from './colores';
import { volverOInicio } from './volver';
import InvitarConLink from './InvitarConLink';
import { useArriba } from './zonaSegura';
import { Text } from './Texto';
import { L } from './fuentes';
import { R } from './roles';
import Tocable from './Tocable';

/**
 * TU PERFIL: quién sos acá adentro, cómo te ven tus amigos, y quiénes son.
 *
 * ES LA PRIMERA PANTALLA APILADA de la app nativa, y por eso llegó recién con
 * el router: no es una pestaña, se entra DESDE otra pantalla y se vuelve. Con
 * el `useState` de antes habría sido una sexta pestaña o un estado más adentro
 * de Inicio, y las dos cosas son mentiras distintas sobre lo que es.
 *
 * LO QUE SE VE ES LO QUE VEN ELLOS (decisión del 19/9): las fotos que se
 * muestran son las COMPARTIDAS, las últimas nueve, con la misma cuenta que usa
 * el perfil de un amigo. Acá no se administran ni se ven todas: eso es el
 * Álbum. Si fueran todas, esta pantalla contestaría "qué tengo" en vez de
 * "qué se ve de mí", que es la única pregunta que justifica que exista.
 *
 * LA FOTO DE PERFIL SE RECORTA CON EL SISTEMA (`allowsEditing`), y eso es una
 * diferencia con la web a favor: allá hubo que escribir un recortador
 * (`RecorteCircular`) porque el navegador no tiene ninguno. Acá el recorte es
 * el de iOS, que la gente ya sabe usar.
 */
export default function PerfilPropio() {
  const router = useRouter();
  const { mis: logros, cargar: recargarLogros } = useMisLogros();
  // Al volver del muro, tus tres pueden ser otras.
  const yaTuvoFoco = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!yaTuvoFoco.current) {
        yaTuvoFoco.current = true;
        return;
      }
      void recargarLogros();
    }, [recargarLogros])
  );
  const arriba = useArriba(60);
  const [datos, setDatos] = useState<DatosDePerfil | null>(() => ultimoMiPerfil());
  const [dots, setDots] = useState<number | null>(null);
  const [cargado, setCargado] = useState(() => ultimoMiPerfil() !== null);
  const [fotoGrande, setFotoGrande] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [porQuitar, setPorQuitar] = useState<string | null>(null);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setError('');
    const uid = await miId(supabase);
    if (!uid) return setCargado(true);
    const d = await cargarMiPerfil(supabase, uid);
    if (!d) setError(T.inicio.noCargo);
    setDatos(d);
    setCargado(true);
    // El DOTS propio, aparte: su propia carga, y si no llega no rompe el perfil.
    // Número CRUDO (lo que devuelve la base, dos decimales), no el redondeo del
    // ranking: acá es tu marca exacta.
    supabase.rpc('mi_fuerza').then(({ data }) => {
      const d2 = (data as { dots?: number | null } | null)?.dots;
      setDots(typeof d2 === 'number' ? d2 : null);
    });
  }, []);

  // Las fotos que ven tus amigos vencen a la hora: se vuelven a pedir antes de que
  // se rompan (ver `useRefrescoDeFirmadas`).
  const recargar = useRefrescoDeFirmadas(cargar, plataforma.ciclo.alCambiar);
  useEffect(() => {
    recargar();
  }, [recargar]);

  async function cambiarFoto() {
    if (!datos) return;
    setError('');
    try {
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        // El recorte cuadrado es del sistema: la foto de perfil se dibuja
        // redonda y lo que entra tiene que ser cuadrado o se deforma.
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
        exif: false,
      });
      const a = r.canceled ? null : r.assets?.[0];
      if (!a) return;
      setSubiendo(true);
      const lista = await prepararFoto(a.uri, a.width, a.height);
      if (!lista.ok) throw new Error('no se pudo preparar');
      const subida = await subirAvatar(supabase, datos.perfil.id, lista.datos);
      if ('error' in subida) throw new Error(subida.error);
      setDatos({ ...datos, perfil: { ...datos.perfil, avatar_url: subida.url } as Perfil });
    } catch {
      setError(T.yo.noSePudoLaFoto);
    } finally {
      setSubiendo(false);
    }
  }

  // Traba contra el doble-tap: una sola a nivel del componente (el botón vive en
  // un `.map`) y el `id` decide a quién quita. Sin esto, dos toques mandaban dos
  // `eliminar_amigo` sobre el mismo amigo (el segundo ya no encuentra la amistad).
  const quitarAmigo = useEnVuelo(async (id: string) => {
    const { error: err } = await supabase.rpc('eliminar_amigo', { p_otro: id });
    if (err) return setError(T.general.noSePudo);
    setPorQuitar(null);
    cargar();
  });

  /**
   * LA SALIDA, QUE VA EN LOS TRES ESTADOS.
   *
   * ENCONTRADO POR EL BARRIDO (25/9), sin red: esta pantalla se abría, no
   * podía traer los datos y mostraba el cartel a pantalla completa —sin barra
   * de pestañas, porque es una pantalla apilada, y sin "Volver", porque esa
   * rama no lo dibujaba—. Quedabas encerrado: el único botón era "Reintentar",
   * que sin señal no puede hacer nada. De ahí no se salía más que cerrando la
   * app.
   *
   * Y NO ERA SOLO EL ERROR: mientras carga tampoco había salida. Una consulta
   * que tarda mucho encierra igual que una que falla, y con mala señal tardar
   * mucho es lo normal.
   *
   * La regla, entonces: la puerta de salida de una pantalla apilada se dibuja
   * SIEMPRE, antes que su contenido, y no depende de que ese contenido haya
   * llegado.
   */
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
          <Text style={estilos.error}>{error || T.inicio.noCargo}</Text>
          <Tocable onPress={cargar}>
            <Text style={estilos.enlace}>{T.inicio.reintentar}</Text>
          </Tocable>
        </View>
      </View>
    );
  }

  const { perfil, fotos, amigos } = datos;

  return (
    <View style={estilos.raiz}>
      <FondoEspacial
        rango={numeroDeRango(perfil.racha_actual)}
        planeta={planetaDeDia(perfil.racha_actual)}
        esquina="abajo-derecha"
        velo={0.72}
      />
      <ScrollView contentContainerStyle={[estilos.pantalla, { paddingTop: arriba }]}>
        <Tocable onPress={() => volverOInicio(router)} hitSlop={8} style={estilos.volver}>
          <Text style={estilos.enlace}>{T.general.volver}</Text>
        </Tocable>

        <View style={estilos.cabecera}>
          {/* Con foto, primero se ve en grande; sin foto, no hay nada que mirar. */}
          <Tocable onPress={() => (perfil.avatar_url ? setFotoGrande(true) : void cambiarFoto())} disabled={subiendo} accessibilityLabel={T.yo.cambiarFoto}>
            <Avatar url={perfil.avatar_url} nombre={perfil.username} tam={76} />
          </Tocable>
          <View style={estilos.identidad}>
            {/* AL LADO DEL NOMBRE, TUS TRES MEDALLAS (galería 29; decidido el 3/12): tocarlas abre el muro. La de rango
                y las de marca bajan a su fila, debajo de la racha. `flexWrap` para un nombre largo. */}
            <View style={estilos.nombreFila}>
              <Text style={estilos.nombre}>{perfil.username}</Text>
              {logros && <LogrosAlLado puestas={logros.puestas} alTocar={() => router.push('/medallas')} />}
            </View>
            <View style={estilos.meta}>
              <Insignia rango={numeroDeRango(perfil.racha_actual)} tam={16} />
              <Text style={estilos.metaTexto}>
                {subiendo ? T.yo.subiendoFoto : T.yo.deRacha(perfil.racha_actual)}
              </Text>
            </View>
            {/* Un poco abajo: la cinta de la medalla de rango sube más que el disco y tapaba la racha. */}
            <View style={estilos.medallasAbajo}>
              <Medallas medallas={datos.medallas} mejorRacha={perfil.mejor_racha} />
            </View>
            {dots !== null && (
              <Text style={estilos.dots}>
                <Text style={estilos.dotsNumero}>{conComa(String(dots))}</Text> DOTS
              </Text>
            )}
            {logros && (
              <Fantasma
                testID="abrir-medallas"
                texto={T.logros.titulo}
                dato={T.logros.deCuantas(String(cuantas(logros, hoyISO()).tengo), String(cuantas(logros, hoyISO()).de))}
                alTocar={() => router.push('/medallas')}
                alinear="flex-start"
              />
            )}
          </View>
        </View>

        {error !== '' && <Text style={estilos.error}>{error}</Text>}

        {/* LO QUE VEN TUS AMIGOS, con el MISMO componente que dibuja el
            perfil de un amigo. No es ahorro de código: esta pantalla promete
            "así te ven", y la única forma de que la promesa no se rompa es
            que sea literalmente el mismo dibujo. Con dos copias, la del dueño
            se mejora un día y la promesa pasa a ser falsa sin que nadie lo
            note. Lo cazó §135. */}
        {/* EL TITULO DICE QUE ES Y QUIEN LO VE, en dos palabras. Antes el pie
            cargaba con todo —"son las que ven tus amigos, cuales compartes se
            eligen en el album"— y nadie habla asi. */}
        <Text style={estilos.seccion}>{T.yo.fotosTitulo}</Text>
        <FotosQueVen fotos={fotos} />
        <Text style={estilos.nota}>{fotos.length > 0 ? T.yo.fotosPie : T.yo.sinFotos}</Text>

        {/* TU RUTINA (14/10): hasta acá no se veía en ningún lado. */}
        <RutinaDe quien={perfil.id} esYo />

        <Text style={estilos.seccion}>
          {T.yo.amigos} {amigos.length > 0 ? amigos.length : ''}
        </Text>
        {amigos.length === 0 && <Text style={estilos.nota}>{T.yo.sinAmigos}</Text>}
        <InvitarConLink usuario={perfil.username} />
        {amigos.map((a, i) => (
          <Surgir key={a.id} indice={i}>
            <View style={estilos.amigo}>
              <Tocable style={estilos.amigoTocable} onPress={() => router.push(`/perfil/${a.id}`)} accessibilityRole="button">
                <Avatar url={a.avatar_url} nombre={a.username} />
                <Text style={estilos.amigoNombre}>{a.username}</Text>
              </Tocable>
              {porQuitar === a.id ? (
                <>
                  <Tocable onPress={() => quitarAmigo(a.id)} hitSlop={8}>
                    <Text style={estilos.peligro}>{T.yo.eliminar}</Text>
                  </Tocable>
                  <Tocable onPress={() => setPorQuitar(null)} hitSlop={8}>
                    <Text style={estilos.apagada}>{T.yo.no}</Text>
                  </Tocable>
                </>
              ) : (
                <Tocable onPress={() => setPorQuitar(a.id)} hitSlop={8}>
                  <Text style={estilos.apagada}>{T.yo.quitar}</Text>
                </Tocable>
              )}
            </View>
          </Surgir>
        ))}
      </ScrollView>
      <FotoGrande url={fotoGrande ? perfil.avatar_url : null} onCerrar={() => setFotoGrande(false)} alCambiar={() => void cambiarFoto()} />
    </View>
  );
}

const estilos = StyleSheet.create({
  // SIN FONDO PROPIO: el motor está detrás del stack (ver `app/_layout.tsx`).
  raiz: { flex: 1 },
  pantalla: { padding: 24, paddingTop: 60, paddingBottom: 60 },
  centrado: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  volver: { paddingBottom: 10 },
  // La misma salida cuando no hay `ScrollView` que le ponga el margen de
  // arriba: mientras carga y cuando no se pudo cargar. Los 60 son el
  // `paddingTop` de `pantalla`, para que no baile al llegar los datos.
  volverSuelto: { paddingTop: 60, paddingHorizontal: 24, paddingBottom: 10 },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8, marginBottom: 26 },
  identidad: { flex: 1 },
  nombre: { color: C.tinta, fontSize: 22, fontWeight: '500' },
  nombreFila: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  medallasAbajo: { marginTop: 10 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  metaTexto: { color: C.sub, fontSize: 13 },
  dots: { color: C.sub, fontSize: 12, marginTop: 4, fontFamily: L.dato },
  dotsNumero: { color: C.tinta, fontSize: 15, fontFamily: L.dato },
  seccion: { ...R.etiqueta, marginTop: 34, marginBottom: 10  },
  amigo: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  amigoTocable: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  amigoNombre: { color: C.tinta, fontSize: 15, flex: 1 },
  nota: { ...R.nota, marginTop: 10  },
  enlace: { color: C.sub, fontSize: 15 },
  apagada: { color: C.apagado, fontSize: 13 },
  peligro: { color: C.error, fontSize: 13 },
  error: { color: C.error, fontSize: 13, marginTop: 10 },
});
