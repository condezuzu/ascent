// LAS PRUEBAS CONTRA LA BASE DE VERDAD, de una. Se corren al final de cada
// tanda, igual que las capturas.
//
// POR QUÉ EXISTE: `test:db` prueba el schema en PGlite, con la red perfecta y
// el storage imitado. Las cuatro de acá usan Supabase real y cuentas
// descartables, y en su primera corrida (15/9/2026) encontraron seis bugs que
// PGlite no podía ver: el día que se borraba al terminar sin señal, la vida que
// decía "guardada" sin guardarse, la foto que la nativa tiraba, la visita al
// gimnasio que no vencía, las series que no subían solas y las funciones que
// contaban datos ajenos. Lo que no se vuelva a correr, se pierde.
//
//   1. simular-cuatro-semanas — la racha, las vidas, las sesiones y la red
//      cortándose, por la API.
//   2. probar-privacidad — qué ve otra persona, siendo amiga y sin serlo.
//   3. bateria-dos-apps — la web y la nativa con el mismo guion, por la
//      pantalla y desde una cuenta nueva: es también la PRIMERA VEZ de las dos
//      (cuenta → nombre → recorrido y gimnasio → sesión que crea el día →
//      primera marca → primera foto → Stats). Reemplaza a `primera-vez.mjs`,
//      que había quedado atrás de la pantalla actual.
//   4. probar-salto-marca — «La próxima, más» no se mueve cuando se va solo el
//      cuadro de «¿La guardo como marca?» (18/10), en la nativa.
//   5. probar-doble-toque — dos toques seguidos en el «+» o en «Terminar serie» no
//      suman una serie de más (19/10), en la nativa.
//   6. probar-rutina-en-perfil — tu perfil y Stats → Entrenamiento muestran los ejercicios de tu rutina al
//      abrir, sin tocar ningún día (20/10), en la nativa.
//   7. probar-entrada-logo — el aro del logo se dibuja y la app se monta recién con
//      el zoom (20/10), en la nativa y sin cuenta.
//   8. probar-peso-y-fotos — anotar el peso con el número grande, − y + y la regla
//      guarda lo que dice el número, y la hoja nueva de la foto registra el día con
//      la foto colgada (20/10), en la nativa.
//   9. probar-lista-de-amigos — la lista de amigos muestra cinco y la flechita la
//      abre y la cierra (20/10), en la nativa, con seis cuentas.
//  10. probar-olvidar-dia — «Olvidar este día» en la ventana de reemplazo no toca la
//      rutina y ese día no vuelve a preguntar (20/10), en la nativa.
//  11. probar-ultima-vez — con «Mostrar la última vez» prendido (viene apagado), al entrar o al elegir
//      a entrenar sale debajo del ejercicio lo de la última sesión que lo tuvo (20/10).
//  12. probar-timbre-descanso — la píldora del descanso se sacude como un despertador
//      al llegar a 0:00 y después dice cuánto se pasó (20/10), en la nativa, con el reloj de Playwright.
//  13. probar-sesion-siguiente — rutina A, B y C; una sesión cambiando A por X; la
//      siguiente del mismo día propone B (20/10), en la nativa.
//  14. probar-arranque — al abrir con sesión, Inicio se monta recién al terminar la entrada,
//      con sus datos pedidos una sola vez mientras corría (21/10), en la nativa.
//  15. probar-reps — con «Registrar repeticiones» (viene apagado) hay un cuadradito al lado del
//      peso, con la pista de la última sesión, que se vacía con el + (21/10), en la nativa.
//  16. probar-estrellas — las vidas son estrellas: en Inicio, arriba de los días; en el aviso,
//      arriba, en el cuadro y dentro de «Usar vida» (21/10), en la nativa.
//  17. probar-cardio — el cardio es un cronómetro (0:00 quieto, cuenta para arriba) y anota la
//      distancia de la vuelta (21/10), en la nativa.
//  18. probar-octogonos — los botones de Inicio y del bloque tienen las esquinas cortadas en
//      diagonal (21/10), en la nativa.
//  19. probar-subir-peso — el peso que parpadea cuando conviene subir, con la regla de la sección de
//      Moss: dice a cuánto, se explica la primera vez, tocarlo lo pone; «Editar la rutina» en la sesión (21/11).
//  20. probar-maximo-reps — en Stats, el peso máximo de cada ejercicio con sus repeticiones
//      («90 kg × 5»), con una marca de verdad (21/10), en la nativa.
//  21. (sacada el 29/10: era el globo de «Novedad», que ya no existe.)
//  22. probar-descansar — «Descansar» abre el cronómetro grande quieto: se eligen los minutos
//      y recién «Empezar descanso» lo arranca (21/10), en la nativa.
//  23. probar-rutina-stats — «Tu rutina» en Stats está apenas se abre Entrenamiento y no
//      empuja lo de abajo después (21/10), en la nativa.
//  24. probar-estrellas-stats — las vidas de Stats son estrellas en pantalla, no círculos
//      (26/10), en la nativa.
//  25. probar-series-a-mano — el «+» de las series: se escribe 7 y queda ×7, «0 de 7»
//      (26/10), en la nativa.
//  26. probar-reemplazar-confirma — «Reemplazar» lista la rutina entera; «No» no cambia nada
//      y «Sí» guarda lo que se mostró (26/10), en la nativa.
//  27. probar-dias-faltados — con las vidas al máximo, Stats dice los días faltados del año
//      donde estaba el ✓ (26/10), en la nativa. Sin la migración 97 se saltea.
//  28. probar-sin-saltos — lo que entra crece en vez de empujar de un salto, y los botones se
//      hunden al tocarlos (26/10), en la nativa y sin el fondo 3D.
//  29. probar-barra-iconos — la barra de pestañas: icono arriba, palabra abajo, y el de la abierta
//      encendido (28/10), en la nativa.
//  30. probar-titilan — las vidas de Inicio y de Stats titilan; la que falta ganar, quieta (28/10),
//      en la nativa y sin el fondo 3D.
//  31. probar-burbujas — las burbujas del multijugador arriba de Inicio («Iniciar grupo» y quién
//      entrena) y Inicio entero sin desplazar a 390×844 (28/10), en la nativa.
//  32. probar-burbuja-amigo — tocar a un amigo que entrena abre un globo: sin grupo, «Invitar a un
//      grupo»; en grupo, cuántos son, las caras y «Unirse» (29/10). Cuatro cuentas, en la nativa.
//  33. probar-invitacion-llega — la invitación que llega cae, se abre en píldora y quema una mecha
//      de 10 s; al terminar se va y se cancela, sin mover Inicio. Aceptar mete en el grupo (29/10).
//  34. probar-toque-trabado — con la CPU frenada y la página trabada 2,5 s, dos toques en el + a
//      1,2 s cuentan dos series (la traba mide desde el dedo); un doble toque sigue contando uno (29/10).
//  35. probar-contraste — todo el texto visible llega a 4,5:1 contra lo que tiene detrás de verdad, motor
//      incluido, en los siete rangos y los diez planetas (30/10), en la nativa.
//  36. probar-rango — el sólido, el chip y la pestaña son el claro de los siete rangos; subir con la app
//      abierta cambia la paleta sin remontar el motor ni perder la sesión; lo fijo sigue fijo (30/10).
//  37. probar-letras — nada en la fuente del sistema en Inicio, entrenando, el descanso ni Stats; el número
//      es Outfit, las cifras y el reloj son Geist Mono, y se dibujan de verdad (30/10), en la nativa.
//  38. probar-forma — ningún radio del medio en ninguna pantalla; las cifras de Stats en caja cortada, la
//      hoja con las esquinas de arriba cortadas y lo secundario subrayado (30/10), en la nativa.
//  39. probar-profundidad — ninguna sombra negra ni borde fino; lo que emite, emite en el color del rango:
//      la punta de la barra, el sólido, la pestaña y la neblina del descanso (30/10), en la nativa.
//  40. probar-movimiento — cuadro por cuadro: la hoja sube y se va más corto con el velo quieto, las cifras
//      cuentan, el pulgar viaja, los chips se cruzan, lo tocable se hunde, y con «reducir movimiento» nada (30/10).
//  41. probar-menos-texto — las once de la sección 12: la explicación ya no se lee, el dibujo hace lo que
//      dice y VoiceOver sigue teniendo el texto (31/10), en la nativa.
//  42. probar-progreso — la pantalla del progreso de un ejercicio y las gráficas de línea: el tiempo a
//  43. probar-vuelta-grande — lo de la sección 14: Iniciar grupo abre la lista, el número grande, la rutina
//      que llega, la cascada al tocar la barra, y la entrada a Moss.
//      escala, cada anotación sobre la línea, leer tocando y arrastrando (1/11), en la nativa.
//  44. probar-rutina-nueva — «Crear rutina nueva» al terminar guarda el día como se entrenó (orden,
//      series, sin lo que no se hizo, con un propio creado en el medio), y Entrenamiento ya la tiene (6/11).
//  45. probar-marca-sin-preguntar — con las repeticiones anotadas, la serie que supera la marca se
//      guarda con ellas sin preguntar a cuántas; la que no, nada; sin repeticiones, pregunta (6/11).
//  46. probar-rir — el botón RIR y «Rep. en Reserva», la última vez al tocar la fecha, el globo de subir
//      que se va a los 4 s sin mover nada, Stats → Vidas con el mes y la barra de una pieza (12/11).
//  47. probar-vincular-moss — el código de un uso de Moss abre /vincular/<código>: «Vincular» lo
//      canjea en la base real, el mismo código otra vez no sirve, y «Desvincular» lo deshace (18/11).
//  48. probar-seccion-moss — vinculada, la sección de Moss en Ascent: el cuerpo, las barras, el detalle
//      de un músculo, fatigados, tu año, estancados, metas y el tutorial (19/11).
//  49. probar-subida-sin-ver — el día entra con la app cerrada y sube de rango: al abrirla la ceremonia
//      sale sola, una vez; y sin nada anotado, un rango recién alcanzado también (21/11).
//  50. probar-mas-quieto — en un SE y en un 15, tocando siempre en el mismo punto: el + no se va de debajo
//      del dedo cuando la marca pregunta, y cuenta con el peso a medio escribir (23/11).
//  51. probar-dia-con-rutina — registrar solo el día se lleva lo del último entrenamiento de esa rutina:
//      una sesión de hoy, terminada y copiada, en la base real (26/11, migración 103).
//  52. probar-lista-de-hoy — la lista de hoy al día después de editar la rutina en Stats, también con la lectura de
//      las rutinas a 4 s (la red del gimnasio); al abrirse sola, lo recién hecho en el medio y «Listo» fijo (27/11); y
//      el Terminar grande que se mantiene, desde el 9/12 también con algo sin hacer.
//  53. probar-rutina-activa — copiar la rutina de un amigo con la lectura de las tuyas caída no la deja activa,
//      y sin ninguna activa la lista no deja cambiar la del amigo (30/11).
//  54. probar-novedad-anio — la tarjeta de Novedades y el aviso del resumen, con la fecha del 1/12 al 8/1: cuándo
//      salen, que llevan a «Mi año», que después no insisten, y que fuera de fecha no se pide nada (30/11).
//  55. probar-cambiar-la-lista — cambiar la lista de hoy ahí mismo: arrastrar solo desde los puntos, ⋯, agregar,
//      deshacer, «Solo hoy», «Hacer ahora», el interruptor con el guardado colgado y con señal, y lo de Stats (1/12).
//  56. probar-peso-de-moss — con Moss vinculado, Stats › Peso dibuja los pesos de Moss, «Anotar peso» arranca del
//      último y el DOTS sale con él; uno anotado hoy en Ascent manda (2/12, migración 105).
//  57. probar-medallas — la base decide y la pantalla lo muestra igual: tu perfil y el muro cuentan lo mismo, cada
//      filtro lo suyo, una que no tienes no se pone, y tus tres quedan en la base y las ve tu amigo (3/12, migración 106).
//  58. probar-propio-en-la-sesion — cambiar en la lista uno de la rutina por uno propio creado ahí mismo: el bloque
//      propone ese y, hecho, sigue el que venía después (7/12, del gimnasio).
//  59. probar-entrar-con-todo — abrir la app de cero parado en el gimnasio: la racha ya subida desde el primer
//      cuadro, y Ajustes y Social completos al llegar (8/12).
//  60. probar-animaciones — en el selector, cada ejercicio con su animación chica que se mueve sola; el nombre elige
//      de un toque, la chica abre la grande debajo (entera a la vista) y «Usar» la elige (9/12).
//  61. probar-microanimaciones — lo que aparecía de golpe ahora entra: el globo del +, «Terminar serie» en el + y
//      «Sumar otra», medidos cuadro por cuadro desde que aparecen (11/12).
//  62. probar-aviso-de-logro — la medalla nueva baja desde arriba, una vez; «Mostrar a todos» la pone primera y
//      «Guarda este momento» deja la foto en el álbum con la medalla y el día (13/12, migración 110).
//  64. probar-cambiar-desde-el-bloque — cambiar desde el bloque el que tocaba de la lista lo reemplaza en ella: el de
//      antes no vuelve al final, y «Reemplazar» lo deja en su lugar; lo mismo al corregir en la lista uno hecho por uno
//      de afuera (14/12, del gimnasio).
//
// NECESITA LOS DOS DEV SERVERS PRENDIDOS: la web en :3020 y la nativa en
// :8090. No los levanta: compilar mientras otro dev server corre es justo lo
// que no se hace en este repo.
//
// Borra lo que crea. Si una prueba revienta a la mitad, igual intenta borrar
// su cuenta; lo que no pueda, lo dice.
//
//   npm run test:real            (todas)
//   npm run test:real -- api     (sin navegador: 1 y 2)
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const DIR = dirname(fileURLToPath(import.meta.url));
const soloApi = process.argv.includes('api');

const PRUEBAS = [
  { nombre: 'cuatro semanas', archivo: 'simular-cuatro-semanas.mjs', args: [] },
  { nombre: 'privacidad', archivo: 'probar-privacidad.mjs', args: [] },
  // Dos cuentas, y con navegador dos pantallas a la vez: lo más parecido a dos
  // teléfonos que hay acá. Con `api` corre solo la parte de la base.
  { nombre: 'entrenar con otro', archivo: 'probar-juntos.mjs', args: soloApi ? ['api'] : [] },
  ...(soloApi ? [] : [{ nombre: 'web y nativa', archivo: 'bateria-dos-apps.mjs', args: ['ambas'], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'sin salto al irse la marca', archivo: 'probar-salto-marca.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'doble toque en el +', archivo: 'probar-doble-toque.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la rutina en tu perfil', archivo: 'probar-rutina-en-perfil.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la entrada del logo', archivo: 'probar-entrada-logo.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'peso y fotos', archivo: 'probar-peso-y-fotos.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la lista de amigos', archivo: 'probar-lista-de-amigos.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'olvidar este día', archivo: 'probar-olvidar-dia.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'mostrar la última vez', archivo: 'probar-ultima-vez.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'el timbre del descanso', archivo: 'probar-timbre-descanso.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la sesión siguiente del día', archivo: 'probar-sesion-siguiente.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'el arranque', archivo: 'probar-arranque.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'registrar repeticiones', archivo: 'probar-reps.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'las vidas son estrellas', archivo: 'probar-estrellas.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'el cardio', archivo: 'probar-cardio.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'los botones en octágono', archivo: 'probar-octogonos.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'subir el peso y la rutina en la sesión', archivo: 'probar-subir-peso.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'el máximo con sus repeticiones', archivo: 'probar-maximo-reps.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'descansar sin arrancar', archivo: 'probar-descansar.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la rutina en Stats, sin saltar', archivo: 'probar-rutina-stats.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'las vidas de Stats, estrellas en pantalla', archivo: 'probar-estrellas-stats.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'las series a mano', archivo: 'probar-series-a-mano.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: '«Reemplazar» confirma con la rutina entera', archivo: 'probar-reemplazar-confirma.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'los días faltados del año en Stats', archivo: 'probar-dias-faltados.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'lo que entra no salta, los botones se hunden', archivo: 'probar-sin-saltos.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la barra con iconos', archivo: 'probar-barra-iconos.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'las vidas titilan', archivo: 'probar-titilan.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'las burbujas del multijugador', archivo: 'probar-burbujas.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la burbuja de un amigo', archivo: 'probar-burbuja-amigo.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la invitación que llega', archivo: 'probar-invitacion-llega.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'dos toques con el teléfono trabado', archivo: 'probar-toque-trabado.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'el piso de contraste en los siete rangos', archivo: 'probar-contraste.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'toda la app sigue al rango', archivo: 'probar-rango.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'las letras de la nativa', archivo: 'probar-letras.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'octágono o píldora', archivo: 'probar-forma.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'luz de color y bordes de 1 pt', archivo: 'probar-profundidad.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'llega con la curva, se va más corto', archivo: 'probar-movimiento.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'menos texto, más visual', archivo: 'probar-menos-texto.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'las gráficas de línea', archivo: 'probar-progreso.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la vuelta grande', archivo: 'probar-vuelta-grande.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: '«Crear rutina nueva» guarda lo que se entrenó', archivo: 'probar-rutina-nueva.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la marca, sin preguntar a cuántas', archivo: 'probar-marca-sin-preguntar.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'el RIR, la última vez y el globo de subir', archivo: 'probar-rir.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'vincular desde Moss', archivo: 'probar-vincular-moss.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la sección de Moss en Ascent', archivo: 'probar-seccion-moss.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la subida de rango que nadie vio', archivo: 'probar-subida-sin-ver.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'el + no se va de debajo del dedo', archivo: 'probar-mas-quieto.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'registrar el día con lo de la rutina', archivo: 'probar-dia-con-rutina.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la lista de hoy, al día y donde estás', archivo: 'probar-lista-de-hoy.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la rutina de un amigo no pasa a ser la tuya', archivo: 'probar-rutina-activa.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la entrada: el cuerpo aterriza en su lugar de Inicio', archivo: 'probar-entrada-d.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: '«Mi año»: el resumen del año, lámina por lámina', archivo: 'probar-mi-anio.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'la novedad del resumen del año, del 1/12 al 8/1', archivo: 'probar-novedad-anio.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'cambiar la lista de hoy ahí mismo', archivo: 'probar-cambiar-la-lista.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'el peso de Moss en Stats y en el DOTS', archivo: 'probar-peso-de-moss.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'las medallas: la base decide, la pantalla muestra', archivo: 'probar-medallas.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'un propio creado en plena sesión', archivo: 'probar-propio-en-la-sesion.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'al abrir la app, todo ya está', archivo: 'probar-entrar-con-todo.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'las animaciones de los ejercicios en el selector', archivo: 'probar-animaciones.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'lo que aparecía de golpe, con su microanimación', archivo: 'probar-microanimaciones.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'el aviso del logro, su foto y «Mostrar a todos»', archivo: 'probar-aviso-de-logro.mjs', args: [], navegador: true }]),
  ...(soloApi ? [] : [{ nombre: 'cambiar desde el bloque el que tocaba de la lista', archivo: 'probar-cambiar-desde-el-bloque.mjs', args: [], navegador: true }]),
];

if (!soloApi) {
  const vivo = (u) => fetch(u, { redirect: 'manual' }).then(() => true).catch(() => false);
  const faltan = [];
  if (!(await vivo('http://localhost:3020/login'))) faltan.push('la web en :3020 (npm run dev)');
  if (!(await vivo('http://localhost:8090'))) faltan.push('la nativa en :8090 (movil/dev-web.cmd)');
  if (faltan.length) {
    console.log(`Faltan prendidos: ${faltan.join(' y ')}.\nO corré solo las de la API: npm run test:real -- api`);
    process.exit(1);
  }
}

function correr({ archivo, args }) {
  return new Promise((resolver) => {
    const hijo = spawn(
      process.execPath,
      ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', join(DIR, archivo), ...args],
      { env: process.env, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let salida = '';
    const juntar = (d) => {
      salida += d;
      process.stdout.write(d);
    };
    hijo.stdout.on('data', juntar);
    hijo.stderr.on('data', juntar);
    hijo.on('close', (codigo) => resolver({ codigo, salida }));
  });
}

const resultados = [];
for (const p of PRUEBAS) {
  console.log(`\n================ ${p.nombre} ================`);
  const t0 = Date.now();
  const { codigo, salida } = await correr(p);
  // La batería no sale con error cuando un paso falla (junta los problemas y
  // los imprime): se lee su propio resumen.
  const pasosMal = /--- \w+: (\d+)\/(\d+) pasos/g;
  let bien = codigo === 0;
  for (const m of salida.matchAll(pasosMal)) if (m[1] !== m[2]) bien = false;
  if (/PROBLEMAS:|DISTINTO|REVENTÓ|FALLA/.test(salida)) bien = false;
  resultados.push({ nombre: p.nombre, bien, segundos: Math.round((Date.now() - t0) / 1000) });
}

console.log('\n================ resumen ================');
for (const r of resultados) console.log(`  ${r.bien ? 'ok  ' : 'FALLA'} ${r.nombre} (${r.segundos} s)`);
const mal = resultados.filter((r) => !r.bien).length;
console.log(mal ? `\n${mal} con problemas: mirá arriba y en capturas/bateria/.` : '\nTodo bien contra la base real.');
process.exit(mal ? 1 : 0);
