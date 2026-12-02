import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { supabase } from './supabase';
import { DIAS_SEMANA } from '@nucleo/fechas';
import { cuerpoDe } from '@nucleo/rangos';
import { umbralesDisponibles, umbralValido, type Umbral } from '@nucleo/estancamiento';
import { useVersionDelEsquema } from '@compartido/esquema';
import type { Perfil, UnidadPeso } from '@nucleo/tipos';
import { T } from '@nucleo/textos';
import { guardarSonido, leerSonido } from '@compartido/descanso';
import { guardarMostrarUltimaVez, leerMostrarUltimaVez } from '@compartido/mostrarUltimaVez';
import { guardarRegistrarReps, leerRegistrarReps } from '@compartido/registrarReps';
import { guardarRegistrarRir, leerRegistrarRir } from '@compartido/registrarRir';
import { disponible } from '@nucleo/esquema';
import Segmentado from './Segmentado';
import { fijarPreferenciaIdioma, idiomaElegido, leerPreferenciaIdioma, type Idioma } from '@compartido/idioma';
import { escritorEnFila } from '@compartido/enFila';
import Avatar from './Avatar';
import FondoEspacial from './FondoEspacial';
import Gimnasio, { RESALTAR_GIMNASIO } from './ajustes/Gimnasio';
import { eventos } from '@compartido/eventos';
import Salud from './ajustes/Salud';
import Identidad from './ajustes/Identidad';
import Fondo from './ajustes/Fondo';
import ComoSeCompara from './ajustes/ComoSeCompara';
import MisDatos from './ajustes/MisDatos';
import Sugerencias from './ajustes/Sugerencias';
import Cuenta from './ajustes/Cuenta';
import Bloqueados from './ajustes/Bloqueados';
import Diagnostico from './ajustes/Diagnostico';
import TarjetaDelAnio from './anio/TarjetaDelAnio';
import { prenderAdelanto } from './anio/novedadDelAnio';
import Interruptor from './Interruptor';
import { useArriba } from './zonaSegura';
import { C, conTema } from './colores';
import { useTema } from './useTema';
import { Text } from './Texto';
import { R } from './roles';
import Tocable from './Tocable';
import { irAPestana } from './irAPestana';
import { plataforma } from '@plataforma';
import AjusteQueSeMuestra from './AjusteQueSeMuestra';

/**
 * AJUSTES — lo que se puede cambiar, en la app nativa.
 *
 * SON TODAS PREFERENCIAS DEL DUEÑO y por eso comparten forma: se pinta el
 * cambio YA y se guarda de fondo. Esperar el viaje de red deja el botón medio
 * segundo sin responder, que se siente roto para algo que es un interruptor.
 * Si la base lo rechaza, vuelve solo y se dice — volver atrás en silencio es
 * peor que no volver, porque el interruptor se mueve solo y parece que la app
 * hace lo que quiere.
 *
 * LOS DÍAS DE DESCANSO no se escriben directo: van por `fijar_descansos`, que
 * los guarda CON FECHA. El cambio rige desde hoy hacia adelante y el pasado
 * queda con la configuración que estaba vigente entonces — cambiar de rutina
 * nunca puede hacer perder una racha ya ganada.
 *
 * LO QUE FALTA, Y ESTÁ EN LA TANDA 3: el punto del gimnasio. Necesita el GPS y
 * el diálogo de permisos, o sea el teléfono de verdad, y va junto con el resto
 * de lo que depende de los puertos. El sexo para el DOTS y el descanso entre
 * series llegan con sus pantallas.
 */

/**
 * EL PANEL DE DIAGNÓSTICO SOLO EN LAS BUILDS INTERNAS (26/9).
 *
 * Es el mismo flag con el que `Raiz` ya esconde el botón flotante de la caja
 * negra (`EXPO_PUBLIC_DIAGNOSTICO`), y va puesto en los perfiles `telefono`,
 * `dev` y `minimo` de `eas.json` — pero NO en `store`. El panel de abajo de
 * Ajustes (la caja negra, el vigilante del gimnasio, medir cuadros, compartir
 * el log crudo) no leía el flag y se colaba en la build de tienda, visible
 * para cualquiera. Es un banco de trabajo, no una pantalla de la app: en
 * producción no va.
 */
const CON_DIAGNOSTICO = process.env.EXPO_PUBLIC_DIAGNOSTICO === '1';

export default function Ajustes({
  perfil,
  alCambiar,
  alSalir,
}: {
  perfil: Perfil;
  alCambiar: (parcial: Partial<Perfil>) => void;
  alSalir: () => void;
}) {
  useTema();
  const router = useRouter();
  const arriba = useArriba(60);
  const [fallo, setFallo] = useState('');
  // El sonido del descanso es de ESTE teléfono, igual que en la web: se guarda
  // en el aparato y no en la cuenta.
  const [sonido, setSonido] = useState(false);
  const [ultimaVez, setUltimaVez] = useState(false);
  const [reps, setReps] = useState(false);
  const [rir, setRir] = useState(false);
  // LO QUE NO SE USA TODOS LOS DÍAS, plegado (item estructura). Lo frecuente
  // —gimnasio, salud, descanso, peso, avisos, quién sos— queda arriba y a la
  // vista; el resto entra acá adentro para que Ajustes no sea una lista larga y
  // plana donde "cuentas bloqueadas" aparecía de la nada.
  const [avanzado, setAvanzado] = useState(false);
  // El idioma, también de este teléfono (14/10). Dos opciones y la que rige ya
  // marcada (15/10): "el del teléfono" terminaba siendo una de las dos igual.
  const [idioma, setIdioma] = useState<Idioma>(T.idioma === 'en' ? 'en' : 'es');
  useEffect(() => {
    leerSonido().then(setSonido);
    leerMostrarUltimaVez().then(setUltimaVez);
    leerRegistrarReps().then(setReps);
    leerRegistrarRir().then(setRir);
    void leerPreferenciaIdioma().then((p) => setIdioma(idiomaElegido(p)));
  }, []);

  /** Pinta el cambio, guarda, y vuelve atrás si la base dice que no. */
  async function guardar(parcial: Partial<Perfil>, aviso: string) {
    const antes: Partial<Perfil> = {};
    for (const k of Object.keys(parcial) as (keyof Perfil)[]) {
      (antes as Record<string, unknown>)[k] = perfil[k];
    }
    setFallo('');
    alCambiar(parcial);
    const { error } = await supabase.from('profiles').update(parcial).eq('id', perfil.id);
    if (error) {
      alCambiar(antes);
      setFallo(aviso);
    }
  }

  // "Deja que se marque solo" trae acá. Desde que Perfil va después de Entrenamiento (21/10),
  // Mi gimnasio ya no está arriba de todo: se va a donde quedó.
  const desplazable = useRef<ScrollView>(null);
  const yGimnasio = useRef(0);
  useEffect(() => eventos.escuchar(RESALTAR_GIMNASIO, () => desplazable.current?.scrollTo({ y: Math.max(0, yGimnasio.current - 24), animated: true })), []);

  // LOS DÍAS DE DESCANSO VAN EN FILA: ver `escritorEnFila`. `alCambiar` llega
  // nuevo en cada dibujo, y la fila vive más que un dibujo: se llama al último.
  const pintarDias = useRef(alCambiar);
  useEffect(() => {
    pintarDias.current = alCambiar;
  });
  const [descansos] = useState(() =>
    escritorEnFila<number[]>({
      guardado: perfil.dias_descanso,
      escribir: async (dias) => !(await supabase.rpc('fijar_descansos', { p_dias: dias })).error,
      iguales: (a, b) => a.length === b.length && a.every((d) => b.includes(d)),
      pintar: (dias) => pintarDias.current({ dias_descanso: dias }),
      alFallar: () => setFallo(T.general.falloDescansos),
    })
  );
  useEffect(() => {
    descansos.alDia(perfil.dias_descanso);
  }, [descansos, perfil.dias_descanso]);

  function alternarDia(dia: number) {
    const ahora = descansos.deseado();
    const nuevos = ahora.includes(dia) ? ahora.filter((d) => d !== dia) : [...ahora, dia];
    setFallo('');
    alCambiar({ dias_descanso: nuevos });
    descansos.pedir(nuevos);
  }

  const umbral = umbralValido(perfil.umbral_estancamiento);
  // El 2 aparece cuando la base lo acepta (migración 40).
  const version = useVersionDelEsquema();
  const avisos = perfil.avisos_estancamiento !== false;

  return (
    <>
      {/* AJUSTES NO PEDÍA FONDO, así que se quedaba con el de la pantalla
          anterior — o sea, con el planeta de Inicio. Ahora pide el suyo:
          solo el cielo, como las otras tres que no son Inicio. */}
      <FondoEspacial {...cuerpoDe(perfil.racha_actual)} velo={0.72} />
    {/* `automaticallyAdjustKeyboardInsets`: sin esto el teclado tapaba el campo
        de abajo —el de escribir el nombre para darse de baja— y se escribía a
        ciegas (28/9). iOS ahora insetea el scroll y lleva el campo enfocado a la
        vista. Cubre también el nombre de usuario y la meta de pasos, que viven
        en esta misma pantalla. */}
    <ScrollView ref={desplazable} style={estilos.scroll} contentContainerStyle={[estilos.pantalla, { paddingTop: arriba }]} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">

      {/* EL ADELANTO ESCONDIDO DEL RESUMEN DEL AÑO (30/11): mantener apretado el título. Se saca con las notas del dueño. */}
      <Tocable
        testID="ajustes-titulo"
        hundir={1}
        accessibilityRole="header"
        delayLongPress={1500}
        onLongPress={() => {
          plataforma.haptica.pulso();
          prenderAdelanto();
          irAPestana('inicio');
        }}
      >
        <Text style={estilos.titulo}>{T.ajustes.titulo}</Text>
      </Tocable>

      <TarjetaDelAnio alEncender={() => desplazable.current?.scrollTo({ y: 0, animated: true })} />

      {/* EN TRES GRUPOS (21/10, a pedido): lo de entrenar, lo tuyo y lo general. Cada
          cosa quedó como estaba; solo cambió de lugar. */}
      <Text testID="ajustes-entrenamiento" style={[estilos.grupo, estilos.grupoPrimero]}>{T.ajustes.seccionEntrenamiento}</Text>

      {/* LAS REPETICIONES DE CADA SERIE (21/10): apagado de fábrica. Sin la migración 94
          la base las tiraría, así que hasta entonces no aparece. */}
      {disponible('repsPorSerie', version) && (
        <>
          <View style={estilos.filaOpcion}>
            <View style={estilos.textoOpcion}>
              <Text style={estilos.opcion}>{T.ajustes.registrarReps}</Text>
            </View>
            <Interruptor
              value={reps}
              accessibilityLabel={T.ajustes.registrarReps}
              accessibilityHint={T.ajustes.registrarRepsNota}
              onValueChange={(nuevo) => {
                setReps(nuevo);
                void guardarRegistrarReps(nuevo);
              }}
            />
          </View>
          {/* EL RIR (12/11): apagado de entrada, y solo con la 102, que lo deja guardar. */}
          {disponible('rirPorSerie', version) && (
            <View style={estilos.filaOpcion}>
              <View style={estilos.textoOpcion}>
                <Text style={estilos.opcion}>{T.ajustes.registrarRir}</Text>
              </View>
              <Interruptor
                value={rir}
                accessibilityLabel={T.ajustes.registrarRir}
                accessibilityHint={T.ajustes.registrarRirNota}
                onValueChange={(nuevo) => {
                  setRir(nuevo);
                  void guardarRegistrarRir(nuevo);
                }}
              />
            </View>
          )}
        </>
      )}

      {/* LA ÚLTIMA VEZ, AL ENTRENAR (20/10): apagado de fábrica. */}
      <View style={estilos.filaOpcion}>
        <View style={estilos.textoOpcion}>
          <Text style={estilos.opcion}>{T.ajustes.mostrarUltimaVez}</Text>
        </View>
        <Interruptor
          value={ultimaVez}
          accessibilityLabel={T.ajustes.mostrarUltimaVez}
          accessibilityHint={T.ajustes.mostrarUltimaVezNota}
          onValueChange={(nuevo) => {
            setUltimaVez(nuevo);
            void guardarMostrarUltimaVez(nuevo);
          }}
        />
      </View>
      {/* LO QUE HACEN LOS DOS, A LA VISTA (propuesta G): el bloque de entrenar, y lo que le aparece. */}
      <AjusteQueSeMuestra ultimaVez={ultimaVez} reps={reps && disponible('repsPorSerie', version)} />

      {/* LOS CINCO PRESETS DE DURACIÓN SE FUERON (23/9, "Ajustes tiene
          demasiados botones"). No se perdió nada: la duración ya se elige
          DENTRO de la pantalla del descanso, que es donde se decide de
          verdad —mirando el número correr, no dos días antes—, y lo que se
          elige ahí vale para lo que queda de la sesión (§18.5).

          EL SONIDO SE QUEDA, y es una línea, no cinco botones: es de ESTE
          teléfono, no de la cuenta, y no tiene otra casa — entró en N4
          justamente porque arrancaba apagado y no había dónde prenderlo. */}
      <Text style={estilos.seccion}>{T.ajustes.avisoDelDescanso}</Text>
      {/* UN INTERRUPTOR COMO LOS DE ARRIBA (15/10), no un texto con una tilde. */}
      <View style={estilos.filaOpcion}>
        <View style={estilos.textoOpcion}>
          <Text style={estilos.opcion}>{T.ajustes.sonidoAlTerminar}</Text>
        </View>
        <Interruptor
          value={sonido}
          accessibilityLabel={T.ajustes.sonidoAlTerminar}
          onValueChange={(nuevo) => {
            setSonido(nuevo);
            void guardarSonido(nuevo);
          }}
        />
      </View>

      <Text style={estilos.seccion}>{T.ajustes.diasDescanso}</Text>
      <View style={estilos.fila}>
        {DIAS_SEMANA.map((d, i) => (
          <Tocable
            key={i}
            onPress={() => alternarDia(i)}
            style={[estilos.pastilla, perfil.dias_descanso.includes(i) && estilos.prendida]}
          >
            <Text
              style={[
                estilos.textoPastilla,
                perfil.dias_descanso.includes(i) && estilos.textoPrendido,
              ]}
            >
              {d}
            </Text>
          </Tocable>
        ))}
      </View>

      <Text style={estilos.seccion}>{T.ajustes.estancamiento}</Text>
      <Segmentado
        opciones={[
          { valor: true, texto: T.ajustes.estancamientoSi },
          { valor: false, texto: T.ajustes.estancamientoNo },
        ]}
        valor={avisos}
        alElegir={(v) => guardar({ avisos_estancamiento: v }, T.general.falloPreferencia)}
      />
      {avisos && (
        <View style={{ marginTop: 10 }}>
          <Segmentado
            opciones={umbralesDisponibles(version).map((u: Umbral) => ({ valor: u, texto: T.ajustes.semanas(u) }))}
            valor={umbral}
            alElegir={(u) => guardar({ umbral_estancamiento: u }, T.general.falloPreferencia)}
          />
        </View>
      )}

      <Text testID="ajustes-perfil" style={estilos.grupo}>{T.ajustes.seccionPerfil}</Text>

      {/* TU PERFIL, arriba de todo en Perfil: Ajustes es donde se lo
          busca cuando no se lo encontró en Inicio. */}
      <Tocable style={estilos.tuPerfil} onPress={() => router.push('/yo')} accessibilityRole="button">
        <Avatar url={perfil.avatar_url} nombre={perfil.username} tam={40} />
        <View style={{ flex: 1 }}>
          <Text style={estilos.tuNombre}>{perfil.username}</Text>
        </View>
      </Tocable>

      {/* EL GIMNASIO VA PRIMERO EN PERFIL, igual que en la web: es lo que diferencia a
          la app, y en una lista de interruptores al fondo no lo marca nadie. */}
      <View onLayout={(e) => (yGimnasio.current = e.nativeEvent.layout.y)}>
        <Gimnasio perfil={perfil} alCambiar={alCambiar} />
      </View>

      {/* ACTIVIDAD EN VIVO: opt-in, apagado por defecto (27/9). Cuando el
          vigilante te detecta en el gimnasio, tus amigos ven "estás entrenando
          ahora" en Ranking —nunca dónde—; caduca sola a las 2 h. Solo tiene
          sentido con un punto marcado, así que aparece cuando lo hay. Se apaga
          acá y deja de aparecer al toque. */}
      {/* A LA VISTA DE TODOS, con gimnasio marcado o sin él (12/10): desde que
          "entrenando ahora" se prende también al iniciar una sesión a mano,
          quien no marcó su gimnasio no tenía cómo prenderlo. */}
      <View style={estilos.filaOpcion}>
          <View style={estilos.textoOpcion}>
            <Text style={estilos.opcion}>{T.ajustes.comparteGimnasio}</Text>
          </View>
          <Interruptor
            value={perfil.comparte_gimnasio === true}
            accessibilityLabel={T.ajustes.comparteGimnasio}
            onValueChange={async (v) => {
              alCambiar({ comparte_gimnasio: v } as Partial<Perfil>);
              const { error } = await supabase.rpc('fijar_comparte_gimnasio', { p_valor: v });
              // Con una sesión corriendo surte efecto en el acto: la base lo lee del perfil.
              if (error) alCambiar({ comparte_gimnasio: !v } as Partial<Perfil>);
            }}
          />
      </View>

      {/* LA RUTINA A LA VISTA DE LOS AMIGOS (8/10): prendido por omisión, se
          esconde acá. Solo los ejercicios de cada día; ver la migración 64. */}
      <View style={estilos.filaOpcion}>
        <View style={estilos.textoOpcion}>
          <Text style={estilos.opcion}>{T.ajustes.comparteRutina}</Text>
        </View>
        <Interruptor
          value={perfil.comparte_rutina !== false}
          accessibilityLabel={T.ajustes.comparteRutina}
          onValueChange={async (v) => {
            alCambiar({ comparte_rutina: v } as Partial<Perfil>);
            const { error } = await supabase.rpc('fijar_comparte_rutina', { p_valor: v });
            if (error) alCambiar({ comparte_rutina: !v } as Partial<Perfil>);
          }}
        />
      </View>

      {/* Y LA SALUD DEL TELÉFONO JUSTO DEBAJO: son las dos formas de que un
          día entre sin que aprietes nada, y leerlas juntas se entiende. La
          web no tiene esta sección porque el navegador no ve nada de esto. */}
      <Salud />
      {/* LA META DE PASOS YA NO VA ACÁ (27/9). Vive en Stats, al lado del
          gráfico de pasos (`GraficoPasos` → `PieDeMeta`/`HojaDeMeta`), que es
          donde se ve para qué sirve. Acá era un campo de texto suelto que
          parecía un enlace azul, y encima a veces abría el editor al entrar. */}

      <Identidad perfil={perfil} alCambiar={alCambiar} />

      <Text testID="ajustes-general" style={estilos.grupo}>{T.ajustes.seccionGeneral}</Text>

      <Text style={estilos.seccion}>{T.ajustes.peso}</Text>
      <Segmentado
        opciones={[
          { valor: 'kg' as UnidadPeso, texto: T.ajustes.kilos },
          { valor: 'lb' as UnidadPeso, texto: T.ajustes.libras },
        ]}
        valor={(perfil.unidad_peso ?? 'kg') as UnidadPeso}
        alElegir={(u) => guardar({ unidad_peso: u }, T.general.falloPreferencia)}
      />

      <Text style={estilos.seccion}>{T.ajustes.idioma}</Text>
      <Segmentado
        opciones={[
          { valor: 'es' as Idioma, texto: T.ajustes.idiomaEs, testID: 'idioma-es' },
          { valor: 'en' as Idioma, texto: T.ajustes.idiomaEn, testID: 'idioma-en' },
        ]}
        valor={idioma}
        alElegir={(p) => {
          setIdioma(p);
          void fijarPreferenciaIdioma(p);
        }}
      />

      {fallo !== '' && <Text style={estilos.error}>{fallo}</Text>}

      {/* AJUSTES AVANZADOS: todo lo que no se toca seguido, detrás de un solo
          pliegue. Adentro va cada cosa con su propio contexto —incluida cuentas
          bloqueadas— así ninguna aparece suelta en medio de la lista. */}
      <Tocable
        style={estilos.avanzadoCabe}
        onPress={() => setAvanzado(!avanzado)}
        accessibilityRole="button"
        accessibilityState={{ expanded: avanzado }}
      >
        <Text style={estilos.avanzadoTitulo}>{T.ajustes.avanzados}</Text>
        <Text style={estilos.avanzadoSigno}>{avanzado ? '−' : '+'}</Text>
      </Tocable>

      {avanzado && (
        <>
          {/* El fondo es una preferencia de ESTE aparato, no un dato de la cuenta. */}
          <Fondo />

          <Sugerencias userId={perfil.id} />

          <MisDatos perfil={perfil} />

          {/* Dos pantallas de texto: el que las busca las encuentra igual. */}
          <ComoSeCompara />

          {/* Cuentas bloqueadas: privacidad, con su contexto y su cuenta. */}
          <Bloqueados />

          {/* Cerrar sesion, cambiar la clave y darse de baja: sobre la cuenta,
              no sobre como entrenas. Van juntas y al final. */}
          <Cuenta perfil={perfil} alSalir={alSalir} />

          {/* El banco de trabajo del gimnasio. Solo en builds internas. */}
          {CON_DIAGNOSTICO && <Diagnostico perfil={perfil} />}
        </>
      )}
    </ScrollView>
    </>
  );
}

const estilos = conTema(() => StyleSheet.create({
  tuPerfil: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, marginBottom: 4 },
  tuNombre: { color: C.tinta, fontSize: 17 },
  // EL FONDO VA EN EL SCROLLVIEW, NO SOLO EN EL CONTENIDO (29/9). El
  // `contentContainerStyle` pinta el ALTO DEL CONTENIDO; con Ajustes corto (todo
  // plegado en avanzados) el rebote de iOS tiraba de más y dejaba ver el motor
  // detrás —el rectángulo negro se terminaba y aparecía el sol—. El fondo en el
  // ScrollView mismo llega hasta el borde con el contenido corto, largo, y con
  // el rebote. `pantalla` mantiene su fondo por si el contenido no llena.
  scroll: { flex: 1, backgroundColor: C.fondo },
  pantalla: { flexGrow: 1, backgroundColor: C.fondo, padding: 24, paddingTop: 60 },
  titulo: {
    color: C.sub,
    fontSize: 11,
    letterSpacing: 4,
    textTransform: 'uppercase',
    fontWeight: '500',
    marginBottom: 26,
  },
  seccion: {
    color: C.sub,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
    fontWeight: '500',
    marginTop: 26,
    marginBottom: 10,
  },
  // Entrenamiento, Perfil y General (21/10): más claros que las secciones de adentro y con
  // la misma hairline que "Ajustes avanzados", para que se lea dónde empieza cada uno.
  grupo: {
    color: C.claro,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginTop: 40,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: C.linea,
  },
  grupoPrimero: { marginTop: 0, paddingTop: 0, borderTopWidth: 0 },
  // El pliegue de "Ajustes avanzados": una línea con su signo, separada arriba
  // por una hairline para que se lea como el corte entre lo de siempre y el resto.
  avanzadoCabe: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    marginTop: 30,
    borderTopWidth: 1,
    borderTopColor: C.linea,
    paddingTop: 18,
  },
  avanzadoTitulo: { ...R.etiqueta },
  avanzadoSigno: { color: C.sub, fontSize: 18 },
  fila: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  pastilla: {
    width: 40,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.lineaFuerte,
    alignItems: 'center',
  },
  ancha: {
    flex: 1,
    minWidth: 84,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.lineaFuerte,
    alignItems: 'center',
  },
  // Cuatro en una fila: con el ancho mínimo de las otras, el cuarto bajaba solo.
  umbral: { minWidth: 0 },
  prendida: { borderColor: C.principal },
  textoPastilla: { color: C.sub, fontSize: 13 },
  textoPrendido: { color: C.claro },
  nota: { color: C.apagado, fontSize: 12, marginTop: 8, lineHeight: 18 },
  filaOpcion: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  textoOpcion: { flex: 1 },
  opcion: { color: C.tinta, fontSize: 15 },
  error: { color: C.error, fontSize: 13, marginTop: 18, lineHeight: 19 },
  enlace: { color: C.sub, fontSize: 13 },
  salir: { marginTop: 48, alignItems: 'center' },
}));
