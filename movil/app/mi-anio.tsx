import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import MiAnio from '../src/anio/MiAnio';
import { volverOInicio } from '../src/volver';

/**
 * `/mi-anio` — el resumen del año, a pantalla entera. Se llega desde Novedades en Ajustes y desde el aviso de Inicio;
 * `?antes=1` es el enlace de las pruebas (probar-mi-anio), con lo de hoy: ya no hay botón que lleve acá.
 */
export default function Pantalla() {
  const router = useRouter();
  const { antes } = useLocalSearchParams<{ antes?: string }>();
  return (
    <>
      {/* Las láminas se pasan tocando: deslizar para volver se las comería. */}
      <Stack.Screen options={{ animation: 'fade', gestureEnabled: false }} />
      <MiAnio antes={antes === '1'} alCerrar={() => volverOInicio(router)} />
    </>
  );
}
