import { useCallback, useEffect, useState, memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { hayAlgo, tituloDelDia, type DiaDeSemana } from '@nucleo/rutinas';
import { T } from '@nucleo/textos';
import { eventos, EJERCICIOS_CAMBIO, LISTA_DE_HOY_CAMBIO, RUTINA_CAMBIO } from '@compartido/eventos';
import { miId } from '@compartido/quienSoy';
import { cargarRutinaParaVer, catalogoDeRutina, conLoDeHoy, rutinaActivaDelTelefono, type CatalogoDeRutina } from '@compartido/rutinas';
import { irAPestana, useRecargarAlVolver } from './irAPestana';
import { pedirEntrenamiento } from './abrirEntrenamiento';
import { supabase } from './supabase';
import { C } from './colores';
import { useTema } from './useTema';
import Aparece from './Aparece';
import { filaPrecargada } from '@compartido/inicioAlArrancar';
import { Text } from './Texto';

/**
 * LO QUE TOCA HOY, EN INICIO (15/10). Un renglón —"Pecho, hombro y brazo"— que
 * lleva a la rutina entera, en Stats → Entrenamiento (16/10: la rutina volvió ahí).
 * No sale mientras se entrena: ahí la rutina ya está proponiendo el ejercicio siguiente.
 */
function FilaRutina() {
  useTema();
  // Con lo que se pidió debajo del logo, si ya llegó: así nace dibujada (28/10).
  const [dias, setDias] = useState<DiaDeSemana[] | null>(() => filaPrecargada()?.dias ?? null);
  const [catalogo, setCatalogo] = useState<CatalogoDeRutina>(() => filaPrecargada()?.catalogo ?? new Map());

  const cargar = useCallback(async () => {
    const yo = await miId(supabase);
    if (!yo) return;
    const [vista, cat] = await Promise.all([cargarRutinaParaVer(supabase, yo, true), catalogoDeRutina(supabase)]);
    // SIN SEÑAL AL ABRIR (16/10) la fila desaparecía hasta la próxima recarga —en el
    // gimnasio, recién al terminar—: cae a la rutina guardada que tiene el teléfono.
    // Con lo de «Solo hoy», que es lo que va a proponer la sesión.
    const dias = vista ? await conLoDeHoy(vista.dias, vista.id) : ((await rutinaActivaDelTelefono())?.dias ?? null);
    if (dias) setDias(dias);
    setCatalogo(cat);
  }, []);

  useEffect(() => {
    void cargar();
    const a = eventos.escuchar(RUTINA_CAMBIO, () => void cargar());
    const b = eventos.escuchar(EJERCICIOS_CAMBIO, () => void cargar());
    const c = eventos.escuchar(LISTA_DE_HOY_CAMBIO, () => void cargar());
    return () => {
      a();
      b();
      c();
    };
  }, [cargar]);
  useRecargarAlVolver('inicio', cargar);

  if (!dias) return null;
  const hoy = dias[new Date().getDay()];
  const titulo = hoy ? tituloDelDia(hoy, (id) => catalogo.get(id)?.grupo ?? null, T.rutina.descanso) : '';
  const texto = !hayAlgo(dias) ? T.rutina.armarSemana : hoy?.descanso ? T.rutina.descanso : titulo || T.rutina.sinCargar;

  // UNA LÍNEA SIN CAJA (15/10, la A de tres): la caja le competía al botón de empezar.
  return (
    <Aparece>
    <Pressable
      testID="inicio-rutina"
      style={({ pressed }) => [estilos.fila, pressed && estilos.tocada]}
      onPress={() => {
        irAPestana('stats');
        pedirEntrenamiento();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${T.rutina.titulo}: ${texto}`}
    >
      <Text style={estilos.texto} numberOfLines={1}>
        {texto}
      </Text>
      {/* LA FLECHA, CON UNA SOMBRA SUAVE ATRÁS (1/12): el polvo del rango 1 se arma al azar en cada arranque y, con su
          parte clara detrás, llegaba a 2,4:1. El blanco solo, o con la sombra de las letras, tampoco llega a 4,5. */}
      <View>
        <Svg width={88} height={88} style={estilos.sombra} pointerEvents="none">
          <Defs>
            <RadialGradient id="sombra-flecha" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={C.fondo} stopOpacity={0.3} />
              <Stop offset="0.35" stopColor={C.fondo} stopOpacity={0.2} />
              <Stop offset="0.7" stopColor={C.fondo} stopOpacity={0.06} />
              <Stop offset="1" stopColor={C.fondo} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={44} cy={44} r={44} fill="url(#sombra-flecha)" />
        </Svg>
        <Text style={estilos.flecha}>›</Text>
      </View>
    </Pressable>
    </Aparece>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, marginTop: 6 },
  tocada: { opacity: 0.6 },
  texto: { flex: 1, color: C.tinta, fontSize: 15 },
  flecha: { color: C.tinta, fontSize: 22 },
  sombra: { position: 'absolute', left: -40, top: -31 },
});

// Con los mismos props no se redibuja: el + de la sesión redibuja Inicio y esto no cambió (15/10).
export default memo(FilaRutina);
