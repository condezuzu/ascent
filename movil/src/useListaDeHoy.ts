import { useCallback, useEffect, useState } from 'react';
import { metaCumplida, type EstadoBloques } from '@nucleo/bloques';
import { listaDeHoy, type EjercicioDelDia } from '@nucleo/rutinas';
import { hoyISO } from '@nucleo/fechas';
import { rutinaActivaDelTelefono } from '@compartido/rutinas';
import { sesionesRutinaRef } from '@compartido/sesionViva';
import { eventos, LISTA_DE_HOY_CAMBIO, RUTINA_CAMBIO } from '@compartido/eventos';

/**
 * LO QUE TOCA HOY EN LA SESIÓN, con la copia del teléfono (anda sin señal) y lo de «Solo hoy». Una sola cuenta
 * (`listaDeHoy`) para la lista, el «2 de 6» y Terminar (1/12): con una en cada lado, el botón grande podía salir con
 * algo sin hacer.
 *
 * `activa` es cuándo mirar (la hoja abierta, la sesión corriendo). Se relee también al cerrar un bloque: lo hecho en
 * las sesiones anteriores de hoy llega un rato después de empezar.
 */
export function useListaDeHoy(estado: EstadoBloques, activa: boolean) {
  const [dia, setDia] = useState<{ conRutina: boolean; todos: EjercicioDelDia[]; antesHoy: string[] }>({ conRutina: false, todos: [], antesHoy: [] });
  const leer = useCallback(async () => {
    const rutina = await rutinaActivaDelTelefono();
    const d = rutina?.dias[new Date().getDay()];
    const hoy = hoyISO();
    setDia({
      conRutina: !!rutina,
      todos: d && !d.descanso ? d.ejercicios : [],
      antesHoy: sesionesRutinaRef.current.filter((x) => x.fecha === hoy).flatMap((x) => x.ejercicios),
    });
  }, []);
  const cerrados = estado.cerrados.length;
  useEffect(() => {
    if (!activa) return;
    void leer();
    const dejar = [RUTINA_CAMBIO, LISTA_DE_HOY_CAMBIO].map((e) => eventos.escuchar(e, () => void leer()));
    return () => dejar.forEach((f) => f());
  }, [activa, cerrados, leer]);

  const enEstaSesion = [...estado.cerrados.map((b) => b.ejercicio), estado.hechas > 0 ? estado.ejercicio : null].filter((e): e is string => !!e);
  const { pendientes, hechos } = listaDeHoy(dia.todos, dia.antesHoy, enEstaSesion);
  return {
    conRutina: dia.conRutina,
    total: dia.todos.length,
    pendientes,
    hechos,
    /**
     * Se hizo todo: el último bloque cerrado, o con su meta cumplida (5/12, «no me apareció la opción de mantener»: con
     * la última serie contada hacía falta «Terminar serie» primero). Ahí «Terminar serie» pasa a enlace, en `Bloque`.
     */
    completa: dia.todos.length > 0 && pendientes.length === 0 && (estado.hechas === 0 ? cerrados > 0 : metaCumplida(estado)),
  };
}
