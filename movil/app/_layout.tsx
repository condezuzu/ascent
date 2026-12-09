import '../src/idiomaAlArrancar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { supabase } from '../src/supabase';
import { quienSoy } from '@compartido/quienSoy';
import { precargarInicio } from '@compartido/inicioAlArrancar';
import { aplicarLoElegido, IDIOMA_CAMBIO } from '@compartido/idioma';
import { eventos } from '@compartido/eventos';
import { alEntrarCon } from '@compartido/cuenta';
import { plataforma } from '@plataforma';
import EntradaYLogin from '../src/EntradaYLogin';
import Onboarding from '../src/Onboarding';
import FondoRaiz from '../src/FondoRaiz';
import Raiz from '../src/Raiz';
import VigilanteDeGimnasio, { primeraMiradaDelGimnasio } from '../src/VigilanteDeGimnasio';
import HudDiagnostico from '../src/HudDiagnostico';
import EntradaDeLaApp from '../src/EntradaDeLaApp';
import { marcarEntradaTerminada } from '../src/anio/novedadDelAnio';
import { olvidarLoLeido } from '../src/plataforma/salud';
// SOLO POR EL EFECTO DE IMPORTARLO, y tiene que estar acá arriba. Es lo que
// deja puesto el gancho que corre cuando el teléfono despierta a la app al
// llegar al gimnasio: en ese despertar no se dibuja nada, así que un
// componente no alcanza — lo único que ocurre seguro es que el bundle se
// evalúa. Ver `src/llegadaDeFondo.ts`.
import '../src/llegadaDeFondo';
import { sesionDesdeEnlace } from '../src/enlace';
import ClaveNueva from '../src/ClaveNueva';
import { ProveedorDeSesion } from '../src/sesionDeLaApp';
import { buscarAlArrancar, useAplicarLoQueEsteListo } from '../src/actualizaciones';
import { fijarZonaDelTelefono } from '../src/zonaHoraria';
import { iniciarReporteDeErrores, fijarPantalla } from '../src/reporteDeErrores';
import { loVisible } from '../src/loVisible';
import { anotar, marcarListo, registrarError } from '../src/cajaNegra';
import { SELLOS } from '../src/sello';
import { reportarMedicionA } from '@compartido/medir';
import { trasElAviso, trasMirar } from '@nucleo/veredicto';
import { anotarEntradaVista } from '@compartido/entradaVista';
import { encenderTarjeta } from '@compartido/tarjeta';
import { pedirFondo, soltarFondo } from '../src/pedidoDeFondo';
import { cuerpoDe } from '@nucleo/rangos';
import { C, conTema } from '../src/colores';
import { useTema } from '../src/useTema';
import { seguirElFondo } from '../src/paletaDelFondo';
import { cargarFuentes } from '../src/fuentes';

// En el módulo y no en un efecto: el primer pedido de fondo sale antes de que se pinte nada.
seguirElFondo();

const FONDO_DEL_ARRANQUE = 'arranque';

/**
 * LA RAÍZ DE LA APP, y desde el 22/9 también la raíz del router.
 *
 * QUÉ ES `app/` Y POR QUÉ APARECIÓ. Expo Router arma la navegación con los
 * archivos de esta carpeta: `index.tsx` es la pantalla de las pestañas, `yo`
 * es el perfil propio, `perfil/[id]` el de un amigo. Hasta ahora las pestañas
 * eran un `useState` y alcanzaba, porque eran cinco pantallas planas sin nada
 * apilado encima. El perfil rompe eso: se entra DESDE Ranking, tiene que poder
 * volver con el gesto de siempre, y un día va a llegar por un enlace.
 *
 * LO QUE NO CAMBIÓ, que es la mitad del trabajo:
 *
 * - **El gesto de deslizar entre pestañas** y **el motor** siguen viviendo en
 *   `Pestanas`, que el router monta como una pantalla más. El router no toca
 *   las pestañas: solo apila cosas ENCIMA. Si alguna vez las pestañas pasan a
 *   ser rutas, el motor se monta y se tumba en cada cambio, que es exactamente
 *   lo que este diseño evita.
 * - **La caja negra** sigue envolviendo todo. Antes era `Raiz` cargando `App`
 *   con un `require`; ahora `Raiz` recibe lo que tiene que envolver, que es el
 *   `Stack`. Lo que hace es lo mismo: si algo tira al dibujar, se ve qué fue.
 * - **La sesión** se decide acá, como antes en `App.tsx`: sin sesión no hay
 *   router que valga, porque no hay adónde navegar.
 */

// Queda en la caja negra con qué variables se armó este JavaScript: ver `sello.ts`.
anotar(SELLOS.join(' '));

type Sesion = 'mirando' | 'con' | 'sin' | 'sin-nombre';

// El mismo flag con el que se esconde el botón de la caja negra y el panel de
// Diagnóstico (`EXPO_PUBLIC_DIAGNOSTICO`, perfil `telefono`). El medidor en
// pantalla no se monta siquiera en la build de tienda: no puede aparecer.
const CON_DIAGNOSTICO = process.env.EXPO_PUBLIC_DIAGNOSTICO === '1';

export default function Layout() {
  useTema();
  const [sesion, setSesion] = useState<Sesion>('mirando');
  // OTRO IDIOMA, TODO DE NUEVO (14/10): los textos ya cambiaron en `T`; con la
  // llave nueva se vuelve a dibujar todo lo de abajo. La sesión vive acá arriba y no se pierde.
  const [versionIdioma, setVersionIdioma] = useState(0);
  useEffect(() => {
    const dejar = eventos.escuchar(IDIOMA_CAMBIO, () => setVersionIdioma((v) => v + 1));
    void aplicarLoElegido();
    return dejar;
  }, []);
  // Se entró con el enlace de cambiar la contraseña: falta elegirla.
  const [claveNueva, setClaveNueva] = useState(false);
  // LA ENTRADA DEL LOGO (20/10). DESDE EL 21/10 NADA DE LA APP SE MONTA HASTA QUE TERMINA
  // (después del zoom): antes se montaba al empezarlo, e Inicio se veía con la ruedita debajo
  // del logo que se iba. Los datos de Inicio se piden mientras corre (ver más abajo).
  const [entrada, setEntrada] = useState<'logo' | 'abriendo' | 'fin'>('logo');
  const abierta = entrada === 'fin';
  const [datosListos, setDatosListos] = useState(false);
  const [cuerpoDeLaEntrada, setCuerpoDeLaEntrada] = useState<{ rango: number; planeta: string | null } | null>(null);
  // La entrada espera a las letras: si no, el zoom termina y todo cambia de fuente a la vista.
  const [letrasListas, setLetrasListas] = useState(false);
  useEffect(() => {
    void cargarFuentes().then(() => setLetrasListas(true));
  }, []);
  const abrir = useCallback(() => setEntrada('abriendo'), []);
  const terminarEntrada = useCallback(() => {
    setEntrada('fin');
    marcarEntradaTerminada();
  }, []);

  // Con marcas para la caja negra: si la app se queda en negro, dice si llegó
  // a preguntar la sesión y si la respuesta volvió.
  const mirar = useCallback(async () => {
    anotar('pidiendo la sesión');
    try {
      // SIN RED NO SE CONCLUYE NADA (4/10). Sin señal y con el token vencido,
      // esto devuelve "sin sesión" con un error: antes se leía como "no hay
      // sesión" y aparecía el login en pleno entrenamiento. Ver `quienSoy`.
      const quien = await quienSoy(supabase);
      const visto = quien.estado;
      // Si no es la última cuenta que usó este teléfono, lo que quedó de la
      // otra se va ANTES de dibujar nada que lo use: ver `alEntrarCon`.
      if (quien.estado === 'con') await alEntrarCon(quien.uid).catch(() => undefined);
      anotar(`sesión: ${visto === 'con' ? 'hay' : visto === 'sin' ? 'no hay' : 'no se pudo preguntar'}`);
      setSesion((actual) => trasMirar(actual, visto));
    } catch (e) {
      registrarError('al pedir la sesión', e);
    }
  }, []);

  useEffect(() => {
    if (sesion !== 'mirando') marcarListo();
    // Si la sesión se cae con la pantalla de la clave abierta, no vuelve a
    // aparecer sobre la cuenta que entre después.
    if (sesion === 'sin') setClaveNueva(false);
  }, [sesion]);

  // LA SESIÓN DE AUDIO SE DECLARA ACÁ, ANTES QUE NADA (25/9).
  //
  // Reporte del gimnasio: *"se frena mi música, al entrar a la app"*. Quien
  // decide la categoría de audio del proceso es el primero que la toca, y si
  // no la tocamos nosotros la toca el módulo de audio con lo que traiga de
  // fábrica — que en iOS puede ser una categoría que calla lo que esté
  // sonando. Declarándola acá, y declarándola MEZCLANDO, la primera palabra de
  // esta app sobre la música de la persona es "no la toco".
  //
  // Antes esto pasaba recién al abrir la pantalla del descanso, y ahí ya era
  // tarde: la música se había frenado al abrir la app.
  useEffect(() => {
    void plataforma.audio.preparar();
  }, []);

  // EL BUZÓN DE ERRORES DE JS, encendido temprano y una sola vez (26/9). Manda
  // a Supabase lo que la app no atrapa: un error de JS no sale en el reporte de
  // crashes de App Store Connect, y una actualización OTA se lo empuja a todos
  // en segundos. Dispara y se olvida, sin PII. Ver `src/reporteDeErrores.ts`.
  useEffect(() => {
    iniciarReporteDeErrores();
    // Las mediciones del motor (p. ej. cuánto tardó en compilar los shaders la
    // primera vez) van a la bitácora del Diagnóstico: es lo PRIMERO que hay que
    // mirar al instalar, porque el camino sincrónico en Metal nadie lo midió.
    reportarMedicionA((nombre, ms) => anotar(`${nombre}: ${ms} ms`));
  }, []);

  // La pantalla actual, para que el reporte de un error diga en cuál pasó.
  const pantalla = usePathname();
  useEffect(() => {
    fijarPantalla(pantalla);
  }, [pantalla]);

  // LA ACTUALIZACIÓN QUE YA SE BAJÓ SOLA, apenas se pueda aplicar (23/9).
  // `expo-updates` baja en segundo plano por su cuenta y deja la
  // actualización lista para el PRÓXIMO arranque; sin esto quedaba ahí,
  // esperando, y el chequeo explícito de más abajo anotaba "no hay" porque el
  // servidor no tenía nada NUEVO que dar. Ver `actualizaciones.ts`.
  useAplicarLoQueEsteListo(() => !loVisible()?.corriendo);

  const sinNombre = useCallback(() => setSesion('sin-nombre'), []);

  // LOS DATOS DE INICIO, MIENTRAS CORRE LA ENTRADA (21/10): se piden apenas se sabe la sesión y
  // la entrada espera a que lleguen antes del zoom. Inicio los toma al montarse: una sola carga.
  const conSesionEnLaEntrada = sesion === 'con' && entrada !== 'fin';
  useEffect(() => {
    if (!conSesionEnLaEntrada) return;
    let vivo = true;
    void quienSoy(supabase)
      .then(async (q) => {
        if (q.estado !== 'con') return null;
        // Si en el gimnasio se registró el día mientras tanto, otra vez: la racha sale ya subida (8/12). La primera
        // mirada se espera hasta 4 s; si tarda más, Inicio abre igual y la racha sube a la vista, como antes.
        const [d, registro] = await Promise.all([
          precargarInicio(supabase, q.uid),
          Promise.race([primeraMiradaDelGimnasio(), new Promise<boolean>((listo) => setTimeout(() => listo(false), 4000))]),
        ]);
        return registro ? precargarInicio(supabase, q.uid, true) : d;
      })
      .then((d) => {
        // EL PRIMER PEDIDO DEL FONDO, DESDE ACÁ (28/10): el motor no arranca hasta que alguien
        // pide, y el pedido de Inicio llegaba con Inicio, después del logo. Con la racha precargada
        // se pide lo mismo debajo del logo; Inicio lo pisa al montarse y este se suelta al final.
        if (vivo && d?.inicio.tipo === 'listo' && d.inicio.datos.perfil) {
          pedirFondo(FONDO_DEL_ARRANQUE, { ...cuerpoDe(d.inicio.datos.perfil.racha_actual), esquina: 'abajo-derecha', lecturaMedia: true, atmosfera: true });
          // La entrada lleva ese mismo cuerpo hasta su lugar: el que el motor está armando abajo (28/11).
          setCuerpoDeLaEntrada(cuerpoDe(d.inicio.datos.perfil.racha_actual));
        }
      })
      .catch(() => null)
      .then(() => vivo && setDatosListos(true));
    return () => {
      vivo = false;
    };
  }, [conSesionEnLaEntrada]);
  useEffect(() => {
    if (entrada === 'fin') soltarFondo(FONDO_DEL_ARRANQUE);
  }, [entrada]);

  // AL SALIR NO HAY QUE DESAPILAR NADA: el stack entero se desmonta cuando la
  // sesión se va, así que el perfil que estuviera encima se va con él. La
  // primera versión llamaba a `dismissAll` y la consola lo cantaba —
  // "POP_TO_TOP was not handled"— porque no había nada que sacar.
  const salir = mirar;

  // LA ACTUALIZACIÓN POR EL AIRE, al abrir y una sola vez (23/9). Se espera
  // unos segundos a propósito: la decisión de reiniciar necesita saber si hay
  // un entrenamiento andando, y eso lo sabe Inicio recién cuando se dibujó.
  // Sin la espera, la app podría reiniciarse sola con el cronómetro corriendo,
  // que se ve como que se cerró en medio de la serie.
  useEffect(() => {
    if (sesion !== 'con') return;
    const t = setTimeout(() => {
      void buscarAlArrancar(() => !loVisible()?.corriendo);
    }, 3000);
    return () => clearTimeout(t);
    // Solo al pasar a 'con': buscar en cada cambio de sesión sería buscar de
    // nuevo cada vez que el token se renueva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesion === 'con']);

  // UN APARATO CON SESIÓN YA NO VE LA ENTRADA (15/10): si sale de la cuenta, va
  // derecho al login. Ver `compartido/entradaVista.ts`.
  useEffect(() => {
    if (sesion === 'con') void anotarEntradaVista();
  }, [sesion]);

  // LA TARJETA DE LA PANTALLA BLOQUEADA SIGUE A LA SESIÓN (build 8): con la cuenta
  // abierta se enciende el que la decide. Ver `compartido/tarjeta.ts`.
  useEffect(() => {
    if (sesion !== 'con') return;
    return encenderTarjeta();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesion === 'con']);

  // EL ENLACE DEL CORREO. Se mira de las dos formas y hacen falta las dos: la
  // app puede estar CERRADA cuando se toca el enlace —ahí llega como URL
  // inicial— o abierta atrás, y ahí llega como evento. Con una sola, la mitad
  // de las confirmaciones no entran y no hay forma de saber cuál mitad.
  useEffect(() => {
    let vivo = true;
    const entrarCon = async (url: string | null) => {
      const entro = await sesionDesdeEnlace(url);
      if (!vivo || !entro) return;
      if (entro === 'clave-nueva') setClaveNueva(true);
      mirar();
    };
    Linking.getInitialURL().then(entrarCon);
    const sub = Linking.addEventListener('url', ({ url }) => entrarCon(url));
    return () => {
      vivo = false;
      sub.remove();
    };
  }, [mirar]);

  useEffect(() => {
    mirar();
    // ────────────────────────────────────────────────────────────────
    // ACÁ NO SE LE PREGUNTA NADA A SUPABASE. NUNCA. (25/9)
    //
    // Esto llamaba a `mirar()`, que hace `await supabase.auth.getSession()`, y
    // eso es un INTERBLOQUEO: `onAuthStateChange` corre con el candado del
    // cliente de auth tomado, y `getSession()` espera ese mismo candado. El
    // callback espera a la llamada, la llamada espera al callback, y a partir
    // de ahí **todo pedido a Supabase queda colgado para siempre**.
    //
    // ES EL BUG DEL GIMNASIO, el más grave de la lista: *"cuando suena la
    // alarma de fin de descanso se buguea todo: aparece Reintentar y las
    // páginas dejan de cargar, no puedo cambiar de pestaña"*. Es exactamente lo
    // que se ve desde afuera cuando los pedidos no vuelven nunca: cada pantalla
    // se queda cargando, y la que tiene reintento muestra su cartel.
    //
    // Y POR QUÉ JUSTO CON LA ALARMA: el candado se toma cuando el token se
    // renueva, y el token se renueva al volver la app al frente. Con el
    // descanso, la app pasa al fondo y vuelve doce veces por sesión, cada dos
    // minutos. Era cuestión de tiempo, y por eso parecía que lo causaba el
    // aviso.
    //
    // La sesión ya viene en el evento: no hay nada que ir a buscar.
    //
    // SALVO CUANDO VIENE VACÍO Y NO ES UNA SALIDA (4/10): al abrir sin señal con
    // el token vencido, el aviso inicial llega sin sesión y antes mandaba al
    // login. Ahí se pregunta con `mirar`, que sí ve el error — y FUERA de este
    // aviso, por el mismo candado de arriba.
    // ────────────────────────────────────────────────────────────────
    const { data } = supabase.auth.onAuthStateChange((evento, viva) => {
      const que = trasElAviso(evento, !!viva);
      if (que === 'preguntar') setTimeout(() => void mirar(), 0);
      else setSesion(que);
    });
    return () => data.subscription.unsubscribe();
  }, [mirar]);

  // LA ZONA HORARIA DEL TELÉFONO, al entrar y al volver al frente (26/9).
  //
  // El servidor cuenta "hoy" en la zona del perfil, que de fábrica es
  // Montevideo. La App Store es mundial: sin esto, quien esté en otro huso
  // registra el día con el calendario uruguayo y cerca de la medianoche local
  // eso corta o dobla una racha. Se fija al pasar a 'con' (forzado) y en cada
  // vuelta al frente por si cruzó un huso viajando. El RPC no escribe si no
  // cambió, y `fijarZonaDelTelefono` tampoco reenvía si no cambió. Es JS puro
  // (Intl) y no toca `onAuthStateChange`, así que no roza el interbloqueo de
  // arriba. Ver `src/zonaHoraria.ts`.
  useEffect(() => {
    if (sesion !== 'con') return;
    void fijarZonaDelTelefono(true);
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') void fijarZonaDelTelefono();
    });
    return () => sub.remove();
    // Solo al pasar a 'con', igual que el chequeo de actualización: colgarlo de
    // cada renovación de token sería reenviar la zona sin motivo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesion === 'con']);

  // Y EL TOKEN SE RENUEVA SOLO MIENTRAS LA APP ESTÁ ADELANTE.
  //
  // La otra mitad del mismo problema. `autoRefreshToken` es un temporizador de
  // JavaScript, y en el fondo iOS lo congela: una sesión larga —una hora de
  // gimnasio con el teléfono en el bolsillo— puede volver con el token vencido
  // y sin ningún intento de renovarlo hecho. Supabase pide exactamente esto en
  // React Native, y no estaba.
  //
  // Al volver al frente se renueva UNA VEZ y enseguida, en vez de esperar al
  // próximo tic: eso es lo que hace que la primera pantalla que se mire después
  // de guardar el teléfono ya tenga un token bueno.
  useEffect(() => {
    if (AppState.currentState === 'active') supabase.auth.startAutoRefresh();
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') {
        supabase.auth.startAutoRefresh();
        // AL VOLVER AL FRENTE, SE OLVIDA LO LEÍDO DE SALUD: así "los pasos de
        // hoy" se refrescan en cada entrada real (item 5.2), pero dentro de una
        // sesión la caché evita re-preguntarle a HealthKit en cada pestaña.
        olvidarLoLeido();
      } else supabase.auth.stopAutoRefresh();
    });
    return () => {
      sub.remove();
      supabase.auth.stopAutoRefresh();
    };
  }, []);

  return (
    <Raiz>
      <ProveedorDeSesion valor={{ salir, sinNombre }}>
      <View key={versionIdioma} style={estilos.todo}>
        <StatusBar style="light" />
        {abierta && sesion === 'mirando' && (
          <View style={estilos.centrado}>
            <ActivityIndicator color={C.sub} />
          </View>
        )}
        {abierta && sesion === 'sin' && <EntradaYLogin alEntrar={mirar} />}
        {abierta && sesion === 'sin-nombre' && <Onboarding alElegir={mirar} />}
        {/* EL STACK SOLO EXISTE CON SESIÓN, y la primera versión lo dejaba
            montado y escondido "para no perder el estado del router". Eso
            estaba mal y se vio en la primera corrida: con el login en pantalla,
            las pestañas de atrás ya se estaban dibujando, Inicio pedía sus
            datos sin sesión, le volvía un 401 y llamaba a `alSalir`. Quedaba
            la barra de abajo y ninguna pantalla.

            Y el estado que se quería conservar no existe: sin sesión no hay
            adónde navegar. */}
        {sesion === 'con' && (
        <View style={estilos.todo}>
          {/* EL MOTOR, DETRÁS DE TODO Y UNA SOLA VEZ. Vivía adentro de las
              pestañas, que era su lugar mientras no hubo nada apilado encima;
              con el perfil, entrar a /yo lo tapaba y el planeta desaparecía.
              Acá está detrás del stack entero, así que lo comparten las
              pestañas y lo que se empuje arriba, sin volver a montarse. */}
          <FondoRaiz />
          {/* EL MOTOR ARRANCA DEBAJO DEL LOGO (28/10): antes se montaba al terminar la entrada
              y el planeta se armaba a la vista. Lo demás sigue esperando a `abierta`. */}
          {/* EL QUE MIRA SI LLEGASTE AL GIMNASIO (§13), fuera del stack y sin
              dibujar nada. Va acá por lo mismo que el motor: llegar al
              gimnasio no es asunto de una pantalla, y montado adentro de
              Inicio solo miraría estando en esa pestaña. Con sesión y nada
              más — sin usuario no hay punto que vigilar. Desde el 8/12 arranca
              debajo del logo: la entrada espera su primera mirada. */}
          {sesion === 'con' && <VigilanteDeGimnasio />}
          {abierta && (
          <>
          {/* EL MEDIDOR EN PANTALLA (28/9), detrás del interruptor de
              Diagnóstico. Solo se monta en las builds con `EXPO_PUBLIC_DIAGNOSTICO`
              (perfil `telefono`); en la de tienda ni existe. Y aun montado,
              renderiza null salvo que se prenda desde Ajustes. */}
          {CON_DIAGNOSTICO && <HudDiagnostico />}
          {/* EL TEMA DEL NAVEGADOR, CON EL FONDO TRANSPARENTE. Cada pantalla
              del stack nace con el gris claro del sistema (#f2f2f2) debajo, y
              eso tapa el motor: entrar a /yo dejaba la pantalla BLANCA con el
              texto claro encima, ilegible. `contentStyle` no alcanza —en la
              vista web ni siquiera llega—; el color sale del tema. */}
          <ThemeProvider value={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: 'transparent' } }}>
          <Stack
            screenOptions={{
              headerShown: false,
              // El fondo del viaje es el de la app: con el blanco de fábrica,
              // cada empujón de pantalla destella.
              // TRANSPARENTE: detrás está el motor. Con un fondo opaco acá,
              // el planeta quedaría tapado por la propia pantalla.
              contentStyle: { backgroundColor: 'transparent' },
              animation: 'slide_from_right',
              // VOLVER DESLIZANDO desde cualquier punto (15/10), no solo desde el borde ni tocando "Volver".
              gestureEnabled: true,
              fullScreenGestureEnabled: true,
            }}
          >
            <Stack.Screen name="index" initialParams={{}} />
          </Stack>
          </ThemeProvider>
          </>
          )}
        </View>
        )}
        {/* Sobre lo que haya debajo, que sigue montado: ver `ClaveNueva`. */}
        {abierta && claveNueva && (sesion === 'con' || sesion === 'sin-nombre') && <ClaveNueva alTerminar={() => setClaveNueva(false)} />}
      </View>
      {/* Fuera de la llave del idioma: cambiarlo en medio no la vuelve a empezar. */}
      {entrada !== 'fin' && (
        <EntradaDeLaApp lista={letrasListas && sesion !== 'mirando' && (sesion !== 'con' || datosListos)} cuerpo={cuerpoDeLaEntrada} alAbrir={abrir} alTerminar={terminarEntrada} />
      )}
      </ProveedorDeSesion>
    </Raiz>
  );
}

const estilos = conTema(() => StyleSheet.create({
  todo: { flex: 1, backgroundColor: C.fondo },
  centrado: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // `display: none` y no desmontar: ver el comentario de arriba.
  escondido: { display: 'none' },
}));
