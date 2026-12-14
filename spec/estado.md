# Estado actual

*Corte al 21 de agosto de 2026. Describe cómo está el proyecto hoy, no lo que
se decidió. Actualizar al terminar cada tanda.*

## Lo primero: producción tiene una cosa que el repo no

El trigger `sugerencia-nueva` sobre `feedback` vive **solo en producción**: lo
crea el panel y su definición no puede ir a un repo público. Está anotado en
`SOLO_EN_PRODUCCION`, en `supabase/verificar-conexion.mjs`. Si el correo de
sugerencias deja de llegar, empezá por mirarlo en el panel.

## Migraciones

**Aplicadas hasta la 100** (2/11, con la CLI: `db push` y después `test:conexion`, 81 sin
fallas). La 98 es invitar a un amigo al grupo y ver el grupo de un amigo; la 99, borrar
la cuenta de Ascent con Moss en el mismo usuario de Auth; la 100, que una invitación dure 15
minutos en Social (la mecha de 10 segundos es solo lo que está en pantalla).

**Moss: borrar con el vínculo activo** (verificado el 29/10 contra producción con
`supabase/probar-borrado-con-moss.sql`, que se deshace solo). Con dos usuarios de Auth
distintos, `eliminar_cuenta()` ya hace lo pedido sin tocarla: `moss.vinculo` cuelga de
`auth.users` con `on delete cascade` en las dos columnas, así que borrar cualquiera de las
dos corta el vínculo; lo que llegó a Moss (las marcas con `origen = 'ascent'`, guardadas en
la cuenta de Moss) se queda, y `moss.ascent_sesiones` deja de traer. Al revés igual. **El
caso que no cumple**: el mismo usuario de Auth para las dos apps (entrar a Moss con un
Apple ID del mismo correo: Supabase las enlaza solo): ahí borrar Ascent se llevaba Moss.
Lo arregla la 99 (la que en `moss-vinculo` era la 98): con una fila en `moss.perfiles` el
usuario de Auth queda para Moss, se borra todo lo de Ascent y se le sacan la identidad de
correo y la contraseña. Las bajas cierran solo esta sesión (`scope: local`), para no sacar
de Moss. Los textos de la baja que hablan de Moss llegan con `moss-vinculo`.

**Cuando la 1.2.0 esté en la tienda: juntar `moss-vinculo` en `main`**, para que quede una
sola rama.

Historia: **aplicadas hasta la 89** (15/10/2026, de noche: `version_del_esquema()` contestó
89 y `test:conexion` dio 81 sin fallas). La 88 son los grupos (multijugador) y la
89 el tope del storage (3 MB, solo JPG/PNG).

La 90 (16/10, cacería ronda 9: el grupo no junta a dos que se bloquearon) está
aplicada desde la mañana del 16/10.

**La 91 está escrita y sin aplicar** (16/10): el retrato de `test:conexion` mira
solo el catálogo fijo, no los ejercicios propios de los usuarios (con siete propios
nuevos daba una falla falsa). No toca datos ni la app; hasta pegarla, `test:conexion`
marca a producción una atrás.

## La vuelta grande (2/11, solo la nativa, por OTA, sin build)

Las seis propuestas de la sección 14 de la galería, aprobadas con cambios, más tres pedidos del mismo día.
La sonda es `probar-vuelta-grande` (y `probar-barra-iconos`, `probar-invitacion-llega`, `probar-menos-texto`);
las cuentas las pinea la sección 330 de `test:db`. **Nada de esto se vio en un iPhone.**

- **Horizonte** (`nucleo/horizonte.ts`): el cuerpo crece hasta ser el horizonte en los rangos 2 a 4; los demás
  quedan en su esquina. **Sin el arco de progreso sobre el planeta, a pedido**: por eso la barra de bajo el número
  se queda. **Hay que medir el calor en un iPhone**: es un cuerpo raytraceado en hasta el 40 % de la pantalla.
- **Cielo** (`compartido/motor/firmamento.ts`): tres capas de estrellas y una banda, sin texturas ni render
  targets (`expo-gl` no tiene `texStorage2D`). Las capas se corren al cambiar de pestaña; el giróscopo pide build.
- Se fueron las elipses, el velo parejo y el desenfoque de las otras pestañas. La web no cambia: pide lo de siempre.
- **Cifras**: un número grande por pantalla (Outfit 200). Los días son puntos sin letras, las vidas sin rótulo, el +
  es sólido y «Terminar» un enlace. **Desde el 5/11 (galería 17)** la serie volvió a los puntitos, sin número
  grande; el ejercicio queda arriba de ellos, la racha de entrenando pasó de 44 a 64, y «Terminar» va pegado a «Ver
  lista»: baja 48 pt solo mientras el globo del + está a la vista (lo tapaba, lo cazó `test:real`). Confirmar
  terminar es una fila, como el − y el +: «Terminar» con borde y «Seguir entrenando» sólido. En Stats, los días del año, una raya por mes
  y tres números sin caja; el año semana por semana se abre tocando los meses. Las letras de los meses van en
  `C.sub`: más tenues, en el rango 6 quedaban en 3,6:1.
- **Barra** (`ArcoDeLaBarra.tsx`): un arco con todo lo de abajo desenfocado parejo y un oscuro muy leve, y un
  punto que sigue a la tira. El desenfoque es una pieza de donde arranca el arco para abajo y columnas solo en
  la franja curva (`columnasDelArco`, 5/11): recortado por un círculo enorme reiniciaba el teléfono, del 3/11
  al 5/11 fue una franja oscura que se notaba como caja, en franjas de 2 pt de alto casi no desenfocaba (ver
  `spec/trampas.md`), y con columnas hasta el fondo, sobre la nube del rango 1, se veían franjas de colores. El nombre aparece un rato
  al soltar el dedo o tocar el icono, **debajo** del icono: arriba pisaba el arco.
- **Tu rutina**: las rayas se dibujan, los días suben en cascada y se abre el de hoy, o el próximo con algo. Antes
  estaban todos abiertos (20/10). Abrir y cerrar corre, en todos lados. En Entrenamiento, lo de abajo espera a que
  el día termine de abrirse (`YA_SE_ABRIO_EL_DIA_MS`): si no, llegaba y el día lo empujaba a la vista.
- **Movimiento**: el cuerpo viaja entre tres alturas, lo de una pantalla llega en cascada al tocar la barra (`Entra`;
  deslizando no, porque ya venía a la vista), los números ruedan (`NumeroQueRueda`) y el día se prende al registrarlo.
- **Meta de pasos**: como anotar el peso, con `ReglaConBotones`. Se fue `Deslizador`.
- **Social sin amigos**: la estrella es el botón; sube, abre el buscador y termina al lado de «Invítalos con un
  link». Reemplaza a la constelación del 31/10.
- **Iniciar grupo**: abre la lista de los que entrenan. Sin nadie, una frase y nada para tocar. Invitar empieza a
  entrenar; ya no comparte un link (sigue en Social).
- **La entrada a Moss**, arriba de Stats: se entra tirando para abajo desde el tope, o tocando. Desde el 5/11 es un
  globito con el logo de Moss («Moss · Pronto»); adentro, el logo (la estrella del ícono con su órbita), estrellas y
  la aurora, con los colores y las letras de Moss (`coloresDeMoss.ts`). Vincular espera a que Moss salga (galería
  16). **El tirón no se pudo probar**: la vista web no rebota.
- **La sección de Moss, vinculada** (19/11, rehecha el mismo día como la de Ascent en Moss, para alguien que entra
  por primera vez; con la cara de Moss): se llega abajo, a Tus músculos (para qué sirve, el cuerpo de frente o de
  espalda con la lista de ese lado y las series duras de 0 a 30 con la franja de 10 a 20, qué hacer en cada estado,
  al tocar uno el resto en gris, el pecho y el tríceps de cerca, el reloj de la recuperación y los kilos de la
  próxima vez) con **Para hoy** (entrenamiento, comida y sueño, `sugerenciasDeHoy.ts`); y se sube: fatigados, tu
  rutina, tu año, estancados, por qué (solo con alguno) y metas (0016). Tutorial de 5 pasos de 2 s, solo la primera
  vez y desde «! Cómo se lee». Las cuentas son copias de Moss (`puntajeMuscular.ts`, `progresoCompartido.ts`,
  `sugerenciasDeHoy.ts`, `cuerpo.ts`): se recopian antes de cada commit (`test:db` 343, 343b y 343c). **Diferencias
  conocidas**: Para hoy no dice la hora de acostarse (es de Moss y no la sube; «Más en Sueño» abre `moss://sueno`); no sabe de
  un trastorno de la alimentación ni de cuándo te despertaste; los textos de Moss de más de 95 caracteres van en dos
  renglones. Sonda: `probar-seccion-moss`.
- **Subir el peso y la rutina, en medio del entrenamiento** (21/11, a pedido). Cuando conviene subir, el peso
  **parpadea** (quieto con «Reducir movimiento») y debajo queda «↑ Puedes subir a …» hasta la primera serie; tocarlo
  pone el peso. La primera vez, un globo lo explica. La regla es **la de la sección de Moss** (`subirHoy` en
  `nucleo/semanaMuscular.ts`: todas las series al tope con 2 de reserva, dos sesiones seguidas; no con un músculo que
  se recupera ni tras una noche corta de Moss) y reemplaza a la 2 por 2 y a la del RIR (`nucleo/dosPorDos.ts`,
  borrado). La sesión relee la rutina cuando cambia (`releerLaRutina`): los topes y, con el bloque sin nada contado,
  lo que propone. Sonda: `probar-subir-peso`. **Solo en la nativa**: la web no tiene ni el aviso ni el editor.
- **La lista de hoy** (22/11, a pedido; el enlace «Editar la rutina» del 21/11 no gustó y se fue con su hoja). «Ver
  lista» pasa a ser «Lista de hoy» y está siempre en la sesión, también antes de la primera serie. Adentro: **Hecho**
  (lo de siempre, con sus correcciones) y **Lo que sigue** (lo de hoy en la rutina activa que falta), con una columna
  de puntos: lleno lo hecho, prendido lo que se hace, en aro lo que sigue. Tenía «Editar este día», que cambiaba la
  hoja por el editor de un día; se fue el 1/12 (la entrada que sigue). Sonda: `probar-subir-peso`. **Solo en la nativa.**
- **Las repes en gris y el botón de mantener** (5/12, notas del gimnasio; **publicado el 5/12**: 85db7b7, OTA a la
  7 y a la 10; test:real entero antes en la copia sin Metas, 769 bien y una de tiempos que repetida pasó). Después del + el
  cuadradito vuelve vacío con las de la serie anterior en gris (con otro peso, las de la última vez con ese), y sin
  escribir el + cuenta las grises, también desde el descanso (`repsEnGris`; el hook las pone en `serieHecha` con el
  ajuste prendido). El llenado de «Terminar entrenamiento» va de borde a borde, con las esquinas cortadas; al completarse
  el segundo vuelve a decir «Guardando…». `empezar` y `terminar` sueltan el cerrojo y `ocupado` pase lo que pase: un
  tropiezo antes del cierre dejaba el botón en «Guardando…» hasta reabrir la app (escenario `cerrojo`, sección 208).
  Y el grande sale ya con la última serie de lo último contada (antes hacía falta «Terminar serie», que ahí queda de
  enlace): en el gimnasio solo vio el «Terminar» chico (`completa` en `useListaDeHoy`).
  Sondas: `probar-reps`, `probar-lista-de-hoy` (señal lenta: 6 s), `probar-marca-sin-preguntar` (las grises hacen marca).
- **Tus tres medallas en el ranking; las de marca, al muro** (6/12, a pedido: «que las medallas que elijas aparezcan
  al lado de tu nombre para que la vean tus amigos en el ranking, y las de sos del x % … cambialo por medallas default
  que puedes sacar o no»; **publicado el 6/12**: 65fe643, OTA a la 7 y a la 10; test:real entero antes en la copia sin
  Metas: todo bien salvo un corte de red en `probar-rango`, que sola pasó). Las tres elegidas van al lado del nombre en
  el ranking (`puestasDeMuchos`, una consulta), en tu perfil, en el de un amigo y en Inicio; la fila de marca bajo la
  racha se fue (queda la de rango). Las de marca son 18 medallas de fuerza del muro (5 zonas × luna 50, planeta 80,
  estrella 95; galaxia en pecho, espalda y piernas, las tres juntas) que da la base con el percentil que el teléfono
  sigue dejando en `medallas`: migración 108, aplicada (trigger `medallas_a_logros` → `fuerza_al_dia`). Mientras no
  toques tus lugares (`logros_elegidos`) son tus tres mejores de fuerza, una por zona, y se ponen al día solas; la que
  sacas no vuelve. **Solo en la app**: la web sigue con las de marca. Sin tarjeta de Novedades. Sondas:
  `probar-medallas` (las tres solas, sacarla y que no vuelva, el ranking del amigo), sección 354 de `test:db`.
- **Microanimaciones para lo que aparecía de golpe** (a pedido el 11/12, «Todos»; **publicadas el 12/12**: c015507,
  OTA a la 7, grupo iOS 58ecce51, y a la 10, e3f411ea, de 3178023 = 391e7da + c015507, anotada en build-8-nativo como
  ac8fe13; test:real entero antes en la copia sin Metas: todo bien salvo 1 px del + en `probar-rir` con la máquina
  cargada, que sola pasa dos veces). Globitos, la sesión, Inicio, amigos en vivo y Stats; ver el commit 66bbbdf.
  `probar-microanimaciones` mide el corrimiento propio, no el de la pantalla de la sesión, que también entra
  deslizándose. Sin texto nuevo que buscar en el paquete: se comprobó por el id de la OTA y el tamaño.
- **«Terminar entrenamiento» más chico, que se prende** (a pedido el 11/12; **publicado el 11/12**: 953719c, OTA a la
  7, grupo iOS 1211bd19, y a la 10, 8d5c71b2, de 391e7da = c09d2ab + 953719c, anotada en build-8-nativo como e1a04b0;
  test:real entero antes en la copia sin Metas: 59 bien y dos de tiempos, `probar-juntos` (un `fill` que no llegó) y
  `probar-entrar-con-todo` («Tu año»), que solas pasan). 46 de alto, al medio; apagado mientras falta algo de la lista
  de hoy, toma el color en 0,6 s al completarla. Los dos paquetes bajados del servidor lo tienen y no Metas.
- **Terminar siempre manteniendo y las animaciones del selector** (aprobados el 9/12; **publicados el 11/12**:
  62a74ce, OTA a la 7, grupo iOS 6450b24d, y a la 10, d9feb64a, de c09d2ab = 1caf3e1 + 62a74ce, anotada en
  build-8-nativo como 236f71f; test:real entero antes en la copia sin Metas, todo bien). «Terminar entrenamiento» es
  siempre el grande que se mantiene, falte o no algo de la lista (la pregunta queda para VoiceOver). En el selector,
  cada ejercicio con su animación chica; tocada, se abre grande debajo con «Usar». Los 263 dibujos van como 12 assets
  `.xml` (bajados del servidor, los 12 de la 10 llegan bien). La web nombra los grupos con `nombreDeGrupo`. Las
  pruebas mantienen Terminar hasta que se va: con dos páginas el reloj de 1 s de la app tarda hasta 1,5 s.
  `bajar-paquete` necesita los `assetRequestHeaders` de la parte `extensions` del manifiesto (sin ellos, 403).
- **Tanda B del 8/12: el catálogo por músculo** (a pedido; **publicada el 9/12**: a8ac980, OTA a la 7, grupo iOS
  09e93955, y a la 10, 4f667ac4, de 1caf3e1 = 3f0b77e + a8ac980, anotada en build-8-nativo como c808c66; después la
  migración 109, aplicada; test:real entero antes en la copia sin Metas, 58 bien y una de tiempos en `probar-rir` que
  sola pasó). Doce categorías para elegir y para el propio: pecho, espalda, hombros, bíceps, tríceps, cuádriceps,
  isquiotibiales, glúteos, «Abductores / Aductores», gemelos, core y cardio; 263 ejercicios (151 nuevos, al menos 20
  por categoría). Moss publicó antes su parte (los grupos finos y `catalogoMuscular.json` de 238 claves). Stats por
  músculo, «Tu año», el resumen del año y el título del día siguen en los seis grupos de antes (`grupoGrueso`). Para
  sacar la OTA de una copia, `movil/node_modules` tiene que ser una instalación propia (`npm ci`): con un enlace a
  la carpeta principal la huella da otra (3c8e8332) y el publicador la frena.
- **Tanda A del 8/12: al abrir, todo ya está** (a pedido; **publicada el 8/12**: d85e992, OTA a la 7, grupo iOS
  0fcbee9a, y a la 10, 6936e043, de 3f0b77e = 141ff02 + d85e992, anotada en build-8-nativo como a86164a; test:real
  entero antes en la copia sin Metas, 58 bien y una de tiempos en `probar-forma` que sola pasó y quedó esperando las
  cifras). Al abrir en frío, el vigilante del gimnasio mira debajo del logo (hasta 4 s) y, si registró el día, Inicio
  sale con la racha ya subida; las otras cuatro pestañas se montan detrás, de a una. Las cifras de Stats vuelven a
  contar al llegar tocando la barra. Social pide las medallas en cada carga; las de un amigo se tocan y dicen su
  nombre, encima de la fila de abajo. El aro de fatiga de Moss va lleno recién entrenado. Los pasos, sin tocar. Sin
  tarjeta de Novedades. Sondas: `probar-entrar-con-todo` (la 59), `probar-medallas`, `probar-seccion-moss`; de noche,
  «Último tramo para el N.» se pliega al empezar la sesión (`probar-rir` lo espera).
- **«Mi año» como Spotify, los dibujos de fuerza y el propio creado en plena sesión** (6-7/12, a pedido y del
  gimnasio; **publicado el 7/12**: 43a63b5, OTA a la 7, grupo iOS 0567a1d2, y a la 10, 60e22e4c, de 141ff02 =
  5a5c7b5 + 43a63b5, anotada en build-8-nativo como c91aa4d; test:real entero antes en la copia sin Metas, 58 bien y
  una de tiempos en `probar-lista-de-hoy` que sola pasó). Las medallas de «Mi año» ya no se cortan al entrar (gira
  solo el disco); la imagen es de SVG ya girados y la app la pide al abrir: en local ~3,5 s, **en producción 8,5–9,5 s
  sin caché** (antes 14). Compartir abre una hoja con la imagen tal cual y un botón al menú del teléfono; la imagen
  lleva tu usuario y tu foto (solo del bucket avatares, JPEG, menos de 2 MB; sin foto, la inicial) y se llama «Mi año
  2026». Las de fuerza usan los dibujos nuevos del chat de modelos («Los nuevos», galería 38). Y un ejercicio creado
  en la sesión ya no hace saltar la rutina de hoy: la sesión lo suma a lo que conoce al crearse (`EJERCICIOS_CAMBIO`
  en `useSesion`). Sin tarjeta de Novedades. Sondas: `probar-mi-anio`, `probar-propio-en-la-sesion` (la 58).
- **«Mi año»: todas las medallas, compartir la imagen y las medallas prendidas; la ficha del muro; la CEO** (5/12,
  a pedido con una captura: «dice que me gané 6 pero me muestra 3»; **publicado el 5/12**: 52b316c, OTA a la 7
  y a la 10; test:real entero antes en la copia sin Metas, todo bien). La lámina de medallas muestra todas las del año
  y se desplaza. Compartir manda una imagen de 1080 × 1920 que dibuja la web (`/compartir/anio`, next/og; los datos
  van en la URL, armados por la app con `nucleo/imagenDelAnio.ts`): el cierre con sus números y hasta cinco medallas
  prendidas abajo en las esquinas, con cinta roja y bastoncito, torcidas y quietas (las de más valor; si hay menos de
  3 del año, completan las de siempre). Las mismas van en la lámina de cierre, con un brillo que pasa cada 4 s,
  achicadas al lugar libre (en un SE no entran y no salen). El teléfono baja el PNG y lo comparte; sin señal, el texto
  solo. Los cuerpos están en PNG junto a la ruta (el que dibuja no lee WebP). En el muro la ficha está siempre arriba
  («Toca una medalla» y tus tres lugares). La medalla **CEO de Ascent** (especial, dibujo del chat de modelos) es de
  la cuenta del dueño, CondeCEOAsc: migración 107, aplicada (si su usuario no estuviera, la 107 falla). Sin tarjeta
  de Novedades: mejora «Mi año», que ya tiene la suya. Sondas: `probar-mi-anio`, `probar-medallas`.
- **El resumen del año, adelantado** (3/12, a pedido: «ya empezaron a salir todos los resúmenes del año»;
  **publicado el 5/12**: 3c18aea, OTA a la 7 y a la 10; test:real entero antes, todo bien). Se ve del 1/12 al 8/1 (`anioALaVista`); antes de Navidad cuenta hasta hoy (`hastaDelResumen`) y la
  portada lo dice; la tarjeta dice «1·12» y «Del 1 de diciembre al 8 de enero». Se fue el adelanto escondido de
  Ajustes (`?antes=1` queda para las pruebas). Sonda: `probar-novedad-anio`, con el 30/11, el 1, 2 y 3/12, el 8 y 9/1.
- **Las medallas, primera tanda** (galerías 28 y 29, plan aprobado el 3/12: dos tandas y LA BASE decide;
  **publicadas el 3/12 a la noche**: 0b1fa71, OTA a la 7 y a la 10; test:real entero antes, todo bien). Migración 106 (aplicada): `mis_logros` calcula con tus datos, guarda las que alcanzaste (no se pierden)
  y dice cuánto falta; las del año se ganan al cerrar el año, con fecha del 25/12 y las reglas del resumen. En la app
  (solo la nativa): el muro `/medallas` (arriba fijo tu nombre con tus tres, cuántas tienes y la que tocaste con sus
  tres lugares; abajo la lista por familias y tres filtros), tus tres al lado del nombre en tu perfil y en el de un
  amigo (la de rango y las de marca bajan a su fila, elegido el 3/12), y la lámina «Tus medallas de…» en «Mi año». Los
  nombres y dibujos son del chat de modelos (las de rango con los días de verdad: 6, 16, 31, 51, 76, 106). Faltan
  «En alza» y «Siempre pierna» (se ganan igual con fecha del 25/12 cuando lleguen), las cuentas de Fundador y
  Tripulación, y la segunda tanda. `test:db` 353; sonda `probar-medallas`.
- **El peso de Moss en Ascent** (2/12, pedido del dueño por la sesión de Moss; migración 105, aplicada el 2/12;
  publicado el 3/12: 29c6778, OTA a la 7 y a la 10). Con
  la cuenta vinculada, Stats › Peso (nativa y web), «Anotar peso» y las medallas leen `moss.pesos_compartidos`, que
  junta los de las dos apps (el mismo día, el de Ascent); sin vínculo da `[]` y queda `weights` (`pesosConMoss`). El
  DOTS sale de `peso_actual`, que con la 105 también mira el de Moss: vale el más nuevo. Un solo DOTS en todos lados,
  también en el ranking (decidido por el dueño). Los de Moss no se corrigen desde Ascent: la lista de la web sigue con
  los de acá. Sin marcar «de Moss» en el gráfico (sería visual: va a la galería si lo quiere). `test:db` 352; sonda
  `probar-peso-de-moss`.
- **Cambiar la lista ahí mismo, y Terminar** (G1 y D + B de la galería 35, elegidas el 30/11; publicado el 2/12 tarde:
  67356e8, OTA a la 7 y a la 10).
  - **La lista:** cada ejercicio de «Lo que sigue» tiene ⋯ (Hacer ahora, Dejar para el final, Cambiar, Quitar), y
    abajo «+ Agregar ejercicio». Se arrastra solo desde los puntos, también en Stats. El último cambio se deshace.
  - **Solo hoy o todas las semanas:** cada cambio se guarda en el momento y **vale solo hoy** (`guardarSoloHoy`: en el
    teléfono, de esa cuenta, esa fecha y esa rutina). Lo siguen Inicio, la sesión, la lista y la ventana del final.
    Al cambiar algo aparece un interruptor, «Guardar para todos los lunes» (el día que sea); prendido, «Listo» lo pasa
    a la rutina. Si no se pudo, la hoja queda abierta y lo dice: para hoy ya está. Cambiar el día de hoy en Stats, o
    «Reemplazar» al terminar, deja sin efecto lo de «Solo hoy». Las series y los otros días se editan en Stats.
  - **La ventana del final:** lo puesto solo hoy no se pregunta, y «Reemplazar» no lo mete en la rutina. «Crear rutina
    nueva» sigue guardando todo lo que se hizo.
  - **Terminar:** el chico pregunta, como siempre. Con todo lo de la lista hecho y el último bloque cerrado con
    «Terminar serie», crece a «Terminar entrenamiento»: al tocarlo dice «Mantén para terminar» (sigue 1,5 s después de
    soltar) y mantenerlo un segundo termina, con un destello. Sin rutina ese día queda el chico. Con VoiceOver, la
    pregunta. La cuenta de lo que falta es una sola (`useListaDeHoy`), también para el «2 de 6» del enlace.
  - Los guardados de la rutina: ver `trampas.md`, «Dejar de esperar no es cortar». Sondas: `probar-cambiar-la-lista`
    y `probar-lista-de-hoy`; `test:db` 351. **Solo en la nativa.**
  - 2/12, en la vista web: `probar-cambiar-la-lista` 18 de 18, rota tres veces y las tres detectadas; `test:real` bien
    salvo «Mi año», que era de la prueba (ver `trampas.md`, «La lámina pasó sola»). Los puntos de arrastrar ocupan lo
    de antes (16 pt, el resto lo da el `hitSlop`): con 28, «Remo en máquina» se cortaba en Stats.
- **Las repes quedan escritas** (26/11, a pedido): con «Registrar repeticiones», el + las anota y quedan para la serie
  que sigue, como el peso; se borran al cambiar de ejercicio o al terminar el bloque (`nucleo/bloques.ts`). Sonda:
  `probar-reps`.
- **Registrar el día con lo de la rutina** (26/11, a pedido, migración 103): registrar solo el día se lleva, sin
  preguntar, lo del último entrenamiento del día de la rutina que toca hoy (la última sesión con la mitad o más de sus
  ejercicios en ese día; `entrenamientoParaCopiar`). La base lo guarda como sesión terminada y `copiada`
  (`anotar_entrenamiento_copiado`): cuenta para los músculos y la fatiga, no para el progreso de fuerza. Sin rutina,
  en descanso o sin uno de antes, queda el día solo. **Solo en la nativa.** Sonda: `probar-dia-con-rutina`.
  Acordado con Moss (que lo mismo hace en su 0019): la copiada tampoco cuenta para «la última vez», el globo de subir
  ni «Próxima vez» (sus kilos y su historial, `paraProgresar`). Y en las sugerencias, «sin recuperar» es solo lo
  `cargado` (faltan 2 días o más), como en Moss. Sonda: `probar-rir` (una copiada ayer no cambia la última vez).
- **La lista de hoy, al día y donde estás** (27/11, dos cosas del dueño; publicado el mismo día). (1) Después de «Editar
  este día» la lista y el editor volvían a mostrar la rutina de antes, y tocar algo ahí la guardaba encima: ver
  `trampas.md`, «Una lectura que salió antes llega después del guardado». (2) Al abrirse sola con «Terminar serie»,
  lo recién hecho queda en el medio (`alMedio` de `Hoja`, mientras la hoja llega) y «Listo» va fijo abajo (`pie`),
  en la lista y en el editor del día. Sonda: `probar-lista-de-hoy`; `test:db` 348.
- **La rutina que no es la tuya** (30/11, lo contó el dueño; publicado el 2/12: 88e4a73, OTA a la 7 y a la 10). Siete caminos cerrados, no se sabe por
  cuál le pasó: ver `trampas.md`, «No se pudo leer no es no hay ninguna». Desde ahora, sin señal para leer tus
  rutinas no se copia la de un amigo (dice que no se guardó), «Editar este día» es siempre de la activa (sin ninguna,
  ofrece armarla), «Lo que sigue» no repite lo hecho en otra sesión de hoy (ni esconde lo que no se hizo) y la ✕ ya no
  pierde el toque con la fila que enseña a arrastrar en movimiento (`probar-subir-peso`). Sondas: `probar-rutina-activa` y
  `probar-sesion-siguiente`; `test:db` 350.
- **La novedad del resumen del año** (galerías 30 y 33, 1/12; publicado el 2/12 con lo de arriba). La tarjeta arriba de Ajustes
  (`anio/TarjetaDelAnio.tsx`), con «Qué es» en tres pasos y tus días de verdad, y el aviso arriba de Inicio
  (`anio/AvisoDelAnio.tsx`): una vez por día hasta abrir «Mi año», nunca sobre la entrada, un pedido ni un entrenamiento.
  Los dos salen los 15 días del resumen y solo con 10 días entrenados; fuera de esa fecha no se pide nada
  (`novedadDelAnio`). El botón «Mi año» se agranda y su color se apaga en el negro del resumen. **El adelanto**: mantener
  1,5 s el título de Ajustes; se saca con las notas del dueño. Faltan las medallas. Sonda: `probar-novedad-anio`, con la
  fecha del 24/12 al 9/1.
- **El + en un teléfono chico** (23/11, «tocan el + y se les pone para escribir»). En un SE (medido en la vista web) el
  teclado del peso y las repes tapaba el + entero, y la pregunta de la marca subía la pantalla 173 puntos: en el lugar
  del + quedaban sus botones (5 de 6 series sin contar en la sonda). Ahora, con el teclado arriba, el + sube encima y
  cuenta al primer toque con el peso a medio escribir (`keyboardShouldPersistTaps="handled"` en Inicio); la pantalla
  vuelve donde estaba al irse el teclado o la pregunta, que corre hasta 24 puntos. Sonda: `probar-mas-quieto`.
- **Moss, de una** (23/11): el tirón desde el tope de Stats entra con 72 (o 36 si el dedo venía rápido; `entraAMoss`,
  sin medir en un iPhone). El vínculo y la sección se piden al entrar a Stats y lo del día queda en el teléfono
  (`compartido/mossGuardada.ts`, se borra al salir de la cuenta): al tirar ya está, sin el «Vincula» de un segundo.
  La sección con los cambios de Moss del 23/11 (su f1b1f7a): «Sugerencias para hoy» arriba de «Esta semana», «Al
  día», «faltan N días». Sonda: `probar-seccion-moss`.
- **La subida de rango que nadie vio** (21/11, bug del dueño: «subí de rango y no me apareció nada»). La ceremonia
  solo salía en el momento del registro con la app abierta; si el día entraba con la app cerrada (la llegada al
  gimnasio de fondo), en otro aparato o con la respuesta perdida, al abrir ya estaba el rango nuevo y no se festejaba.
  Ahora el teléfono recuerda, por cuenta, el último rango que festejó (`compartido/rangoFestejado.ts`) y al tener el
  perfil compara (`subidaSinVer` en `nucleo/rangos.ts`). Sin nada guardado —la primera vez con esta versión— festeja
  solo un rango alcanzado hace 2 días o menos. `test:db` 345 y `probar-subida-sin-ver`. **Solo en la nativa.**

En Moss, Ascent se muda de Hábitos a Progreso (subiendo desde abajo), pendiente de su aprobación en esa galería.

## La vuelta visual de la nativa (30 y 31/10, por OTA, sin build)

Las seis técnicas de la sección 11 de la galería, cada una con su commit y su sonda en
`test:real`: **contraste** (`probar-contraste`, piso de 4,5:1 contra el motor de verdad),
**rango** (`probar-rango`, una sola paleta: `C` con getters, `conTema` y `useTema`),
**letras** (`probar-letras`, `Texto.tsx`, `fuentes.ts`), **forma** (`probar-forma`,
`roles.tsx`, octágono o píldora), **profundidad** (`probar-profundidad`, luz de color) y
**movimiento** (`probar-movimiento`, `movimiento.ts`). Sin Reanimated: lo que lo necesita
(que las filas se reacomoden solas, arrastrar una hoja con el dedo) queda para la 1.2.0.

Al agregar un componente con un color teñido: su hoja va en `conTema` y el componente llama
a `useTema`, o no sigue al rango. Lo pinea la sección 323 de `test:db`. El widget de la
pantalla bloqueada sigue con `FIJO`: es Swift, necesita build.

**`expo-font` no va en `package.json`**: está en el binario anidado adentro de `expo`, y
sumarlo movería su ruta de autolinking. Se resuelve por alias en `metro.config.js`.

## Menos texto, más visual (31/10, por OTA, sin build)

Las once propuestas de la sección 12 de la galería, de la A a la K: lo que se explicaba con
una oración ahora se ve, y VoiceOver sigue leyendo la oración. `probar-menos-texto` las recorre
por pantalla, y la sección 328 de `test:db` pinea lo que la vista web no dibuja
(`accessibilityHint`). Lo que demuestra (`VidasExplicadas`, `AlbumVacio`, `SocialVacio`,
`GimnasioExplicado`) no toca datos. La meta de pasos se guarda con el botón (desde el 2/11, con
la regla: ver arriba). El doble de Salud
de la sonda existe solo con `__DEV__`.

## Las gráficas de línea (1/11, por OTA, sin build)

La pantalla del progreso de un ejercicio, y las gráficas de peso y de pasos rehechas con las
mismas piezas (`spec/pantallas.md`). Las cuentas, en `nucleo/grafico.ts` y `nucleo/progreso.ts`,
las pinea la sección 329 de `test:db`; el recorrido, `probar-progreso`. La web no se tocó: sigue
con su gráfica, y `trazarSerie` sigue siendo suya.

Encontrado de paso: en los pasos, «Mes» y «Año» salían en blanco y decían «0 días». La vista de la
línea reusaba la de las barras, del mismo tamaño, y una vista que no cambia de tamaño no dispara
`onLayout`, así que el ancho quedaba en 0. Visto en la vista web; en el iPhone no se pudo mirar.

**El gráfico de progreso por ejercicio espera aprobación** en la sección 13 de la galería:
todavía no tiene pantalla.

## Lo que cambió el 15/10 (OTA a `telefono` esa noche)

- **La entrada nueva** en las dos apps: cuatro pantallas (los pesos, el día que
  entra solo, el amigo en vivo, el ranking que termina en crear la cuenta), el
  circulito en vez de "Saltar", y de fondo el motor con `soloEstrellas`. **Se ve una
  sola vez por aparato** (`compartido/entradaVista.ts`) y nunca en uno que tuvo
  sesión: las cuentas que ya existían no la ven. La de los ocho objetos se borró.
- **El recorrido de seis pasos se sacó**; lo reemplazan seis globitos de cómic con
  colita (elegir ejercicio, el +, el descanso, agregar amigos, el álbum, la
  rutina). Las cuentas creadas antes del 15/10 no los ven (`GLOBOS_DESDE` en
  `compartido/guia.ts`), salvo "Volver a ver la guía". El alta ahora deja en
  Inicio (antes, en Ajustes, donde empezaba el recorrido).
- Llegar al gimnasio registra el día y **ya no arranca la sesión**.
- Las fotos se firman una vez por día y se reusan (`compartido/firmas.ts`); la web
  hace la miniatura.

> Hasta el 15/10 esto decía "aplicadas hasta la 44", del 18/9.

> Este párrafo decía "las 22 primeras están aplicadas; la 23 falta correr"
> hasta el 17/9/2026, con veinte migraciones ya corridas encima. Se actualiza
> ahora y queda la advertencia: **este número hay que moverlo en el mismo
> commit que agrega la migración**, porque es el único lugar donde está escrito
> qué tiene la base de verdad, y una nota vieja acá es peor que no tener nota.

**La 44** agrega `mis_ejercicios_usados()`, una función de lectura nueva. Era
de donde salía la sección "Tuyos" del selector de ejercicios, **que se retiró
de las dos apps el 18/9** a pedido (usándola en el gimnasio, la lista "no se
entendía"; el selector volvió a como estaba antes del 17/9). Ninguna app la
llama. Correrla o no da lo mismo hoy: no cambia ningún dato ni toca nada
existente, y §121 la sigue probando por si se vuelve a usar.

En una base nueva no hace falta ninguna: `supabase/schema.sql` ya las incluye a todas, y
`npm run test:db` lo comprueba comparando las dos bases entera. Que PRODUCCIÓN
coincida con el repo lo comprueba `npm run test:conexion`, que le pide a la
base real su propio retrato — y mientras la 20 no esté aplicada, avisa que no
comparó en vez de pasar en verde.

Las migraciones las aplica **el humano** en el SQL Editor: en `.env.local`
solo hay la anon key, así que desde una sesión de Claude no se puede tocar el
schema de la base real. El flujo es: escribir la migración → probarla con
`npm run test:db` contra PGlite → avisar.

## Dónde vive

- Código: `C:\Users\agusc\ascent` (fuera de OneDrive desde el 11/8).
- Repo: https://github.com/condezuzu/ascent, rama `main`.
- Producción: https://ascent-blush-seven.vercel.app
- Supabase: proyecto `okeanaihymbvbdmrdqph`. Dev en el puerto 3020.

## Hecho y funcionando

- **EL GIMNASIO POR UBICACIÓN, EN EL TELÉFONO (24/9).** La función central de
  Ascent, que hasta acá solo existía a medias: el puerto sabía registrar la
  zona en el sistema operativo desde la migración, pero **no lo llamaba
  nadie**, así que la app nativa hacía lo mismo que la web —entrar si la abrías
  estando ahí— teniendo a mano lo único que la web no tiene.
  - Ahora son **dos caminos y los dos hacen falta**. Con la app cerrada, iOS la
    despierta al entrar en la zona y `movil/src/llegadaDeFondo.ts` **registra
    el día** y **anota la hora de llegada**; ese despertar dura unos segundos y
    no dibuja nada, así que va en el cuerpo de un módulo, no en un componente.
    Con la app abierta, `movil/src/VigilanteDeGimnasio.tsx` también registra el
    día. **Desde el 15/10 llegar no arranca la sesión** (a pedido): la arranca
    la persona. El despertar ya no anota la hora de llegada.
  - (Hasta el 15/10) **La sesión quedaba fechada en la llegada, no en el momento en que sacaste el
    teléfono del bolsillo**: esa es la hora que dejó anotada el despertar.
  - Las reglas no se reescribieron: `decidir()` sigue siendo el de
    `nucleo/llegada.ts`, el mismo que usa la web.
  - **El techo que queda** y que Ajustes dice: hace falta el permiso de
    ubicación **siempre**. Sin él vuelve a ser lo de la web, que es el piso con
    el que §13 se diseñó.
- **Apple Health (24/9)**: `movil/src/plataforma/salud.ts` lee entrenamientos y
  pasos, y Ajustes tiene su sección. **Los entrenamientos de fuerza** son la
  señal honesta de "fui al gimnasio"; **los pasos se muestran y no deciden
  nada** (un día de caminata tiene más pasos que uno de fuerza). Todo contesta
  `null` para "no sé": sin permiso, HealthKit devuelve lo mismo que un día
  quieto, y decir "no entrenaste" ahí sería inventar.

  **Y desde el 23/9 los pasos se VEN**: Stats → General tiene su gráfico, el
  mismo que el del peso —media móvil de siete días, las tres ventanas, arrastrar
  el dedo para leer un día— con la cuenta compartida en `nucleo/tendencia.ts`.
  **Todos los días, no solo los de entrenamiento.** Un año se pide en UNA
  consulta (`pasosPorDia`, cubos de un día del lado de iOS) y no en 365; los
  días sin dato se saltean en vez de valer 0, porque un día sin el teléfono
  encima no es un día sin caminar. En web la sección no existe: ningún navegador
  ve los pasos del teléfono.
- **Racha, rangos y pérdida**: ocho rangos de diez días, planeta del día en el
  rango 4, pérdida de −10 una vez por corte, piso de misericordia, corrección
  manual por calendario, recálculo sin rebote.
- **Descansos fechados**: cambiar la rutina no toca el pasado.
- **Seguridad**: RLS + grants por columna + políticas de storage acotadas.
  Verificado con dos cuentas: el peso no se ve nunca, ni entre amigos.
- **Auth**: alta, login, recuperación por correo, onboarding.
- **Social**: amigos, solicitudes, campo estelar, lista, feed, perfil de
  amigo, retos, eliminar amigo.
- **Fotos**: subida, visibilidad por foto, borrado, avatar con recorte
  circular (sube 512×512 jpeg, ~9 KB, nunca el original de la cámara).
- **Perfil propio** (`/yo`): cambiar foto, elegir qué fotos ven los amigos
  desde un solo lugar, modo "ver como lo ven los demás", administrar amigos.
  La vista previa y el perfil ajeno comparten el componente `ComoMeVen`, así
  que no pueden mostrar cosas distintas.
- **Ajustes**: nombre de usuario con unicidad insensible a mayúsculas,
  visibilidad por defecto de fotos nuevas, unidad de peso kg/lb, sexo para el
  DOTS, exportar mis datos, eliminar la cuenta. El peso **siempre se guarda en
  kilos**; la unidad es solo de presentación. Cada sección vive en su propio
  archivo (`components/ajustes/`): la pantalla crece cada vez que aparece una
  preferencia nueva, y así tocar una no obliga a leer todas.
- **Fuerza** (§16): marcas con Epley o 1RM real, catálogo de 100 ejercicios,
  DOTS con los coeficientes de OpenPowerlifting, ranking entre amigos
  y percentil global. `/fuerza` se escribe, Stats se lee, y en la principal va
  una línea mono con los tres pesos. El DOTS se calcula **en la base**: la
  fórmula necesita el peso corporal, que ningún cliente ajeno puede leer.
- **Cronómetro de sesión** (§17): el día se registra al INICIAR, no al
  terminar; a las 4 horas se cierra sola y queda **sin duración**, nunca con un
  número inventado; abajo de 5 minutos cuenta como día pero no como duración;
  la duración es **privada**, ni los amigos la ven. El tiempo se calcula
  siempre contra el `inicio` guardado, nunca sumando ticks. Y el peso corporal
  se puede anotar desde `/fuerza` (`anotar_peso`), que antes era un callejón
  sin salida si ya habías registrado el día.
- **Descanso entre series** (§18): botón
  "Descansar" adentro de la sesión, cuenta atrás a pantalla completa con el
  número como única cosa grande, presets de 60 s a 5 min que valen para lo que
  queda de la sesión, y Wake Lock para que no se apague la pantalla. **No toca
  la base**: el timestamp de fin vive en localStorage, así que sobrevive a
  cerrar la app y arranca sin red. El aviso es vibración primero y sonido
  después —apagado por defecto—, y Ajustes dice qué va a pasar de verdad en ese
  teléfono, porque en iPhone la web no vibra.
- **Stats**: además de la constancia, el mapa del año y el peso, en Sesiones
  van los **últimos 7 días con su duración** —agrupados por día, porque puede
  haber más de una sesión por jornada, y las abandonadas suman cero en vez de
  inventar un número— y en Fuerza un bloque **"Dónde estoy"** con el percentil
  y la **categoría** de la fuente —intermedio, avanzado— además del porcentaje,
  **por ejercicio y nunca para el total**: sumar los umbrales de los tres no da
  el umbral del total y en las colas se rompe. El total lo resume el DOTS, que
  existe para eso. Debajo de la primera categoría se muestra **cuánto falta**
  para principiante, en vez de un hueco.
  Se compara contra **tablas publicadas que viven en el repo**
  (`src/lib/estandares.ts`, Strength Level 2026), no contra los usuarios de
  Ascent: sirve desde el primer usuario y se calcula en el teléfono, sin
  llamadas. Con sexo femenino la app avisa que la muestra es más chica.
- **Onboarding**: recorrido de tres pantallas (`/bienvenida`) entre el nombre
  y la principal, saltable; globos de primera vez en Leaderboard, Stats y
  Álbum; se repite desde Ajustes.
- **Motor**: los ocho rangos con shaders propios, subidas de rango, paleta por
  rango que tiñe toda la app, fantasma de la mejor racha, estado de descanso.
- **Rendimiento**: un solo renderer para toda la app, three.js en chunk
  aparte, caché del perfil, fondo CSS inmediato. Cambiar de pantalla: ~8 ms.
- **Correo**: Resend configurado; cada sugerencia llega por mail.
- **Reglas escritas dos veces**: las cuentas que corren en SQL y en el cliente
  a la vez (1RM, número de rango, planetas, descansos vigentes) viven en
  `src/lib/reglas.ts` y la sección 26 de `test:db` corre las dos contra los
  mismos valores. Ese archivo **no importa nada** a propósito: si le agregan un
  import, Node no puede cargarlo y el test se cae. Ver `trampas.md`.

### Verificado de punta a punta el 18/8

- **Cronómetro y descanso en el navegador, con sesión real**: empezar registró
  el día (racha 0 → 1), el descanso arrancó en 3:00, y **recargar la página en
  medio del descanso lo retomó en 2:26** —lo que decía el reloj—, no en 3:00.
  Esa es la prueba de que no se cuentan ticks. Los presets cambian la cuenta al
  toque, y al llegar a cero el fondo vuelve de golpe al del rango.
- **Cronómetro contra la base real** con sesión de verdad: iniciar/terminar,
  el piso de 5 minutos, que nadie pueda insertar una sesión a mano, y
  `anotar_peso` guardando sin registrar un día.
- **Fuerza contra la base real**, con las dos cuentas y sesión de verdad: se
  carga una marca, el 1RM real de 5 repes lo frena la restricción, el DOTS usa
  el peso corporal más reciente, un amigo ve las marcas y **el DOTS exacto**
  (migración 28) pero **nunca el peso**, y sin peso corporal cargado la persona
  queda fuera del ranking. Los helpers que tocan el peso ajeno siguen sin alcance
  desde el cliente.
- Confirmado de paso que **el peso corporal no se puede escribir directo**:
  `weights` solo tiene `select`. Se carga por `registrar_dia` o, desde la
  migración 09, por `anotar_peso`.

### Verificado de punta a punta el 11/8

- **Baja de cuenta**: cuenta descartable con datos en todas las tablas y
  archivos en los dos buckets, borrada desde la interfaz real. Se fue todo:
  `auth.users` (el correo quedó libre), perfil, días, pesos, descansos,
  amistades, retos, y los archivos de los dos buckets. Destapó el bug del
  avatar huérfano, ya arreglado (ver `seguridad.md` §5b).
- **Storage**: los avatares se siguen viendo sin credenciales, y el listado
  del bucket ya no devuelve nada ajeno.

- **Todo el texto en un solo archivo** (`src/textos.ts`): las ~31 pantallas y
  componentes leen de ahí. Cambiar una frase es una línea. Quedan afuera a
  propósito los nombres de rangos y planetas (vocabulario, no interfaz), las
  citas con autor, y el artículo largo de "Cómo se compara la fuerza".
- **El punto del gimnasio, a la vista**: se presenta en la bienvenida sin pedir
  nada, se recuerda en Inicio mientras no esté marcado, y se insiste una vez,
  justo después de registrar el día — el único momento en que es probable que
  la persona esté parada ahí. **Nunca al empezar la sesión.**

## A medias

- **Para probar en el iPhone (15/10)**: al volver deslizando desde una pantalla
  apilada, ¿el desenfoque de atrás se aclara mientras arrastrás, o recién al
  soltar? Depende de si iOS manda el avance de la transición durante el gesto
  (`DesenfoqueDeVuelta`); en el navegador no se puede ver.

- **La app nativa, contra la web**: el inventario pantalla por pantalla está en
  la bitácora del 22/9. Ajustes ya está (falta "ver la guía", que no puede
  existir hasta que exista el recorrido). El orden de lo que queda, fijado por
  el humano el 22/9:

  1. ~~**EL GIMNASIO POR UBICACIÓN.**~~ **Hecho el 22/9**, en la build
     `9a719bde` (ver arriba). Falta probarlo caminando hasta un gimnasio.
  2. ~~**El recorrido de primera vez.**~~ **Hecho el 23/9**, por el aire.
  3. ~~**DOTS + pantalla de marcas.**~~ **Hecho el 23/9**, por el aire. El
     DOTS ya estaba; lo que faltaba era `/marcas`, donde se cargan las marcas
     de las que sale ese número.
  4. ~~**Apple Health** (los pasos).~~ **Hecho el 22/9**, en `9a719bde`.
  5. ~~**Lo que falta portar**~~ **Hecho el 23/9**, por el aire: la racha al
     costado, la barra de rango, la animación del Álbum, "ver la guía" y los
     estados de borde de Inicio.
  6. **Picture in picture del cronómetro** (§13d). **Escrito y compilando,
     esperando una build.** Vive en la rama `live-activity` y no en `main`,
     y el motivo es el que manda ahora: un target de widget cambia la huella
     nativa, y la huella es lo que decide a qué builds les llega una
     actualización por el aire. En `main`, la build instalada habría dejado
     de recibir OTAs en el acto. Lo que falta es UNA corrida interactiva de
     `eas build` —el widget es otro bundle id y necesita su propio perfil de
     aprovisionamiento, igual que HealthKit—. Detalle en `movil/EAS.md`.

  **Los seis están hechos.** El 6 se instaló el 23/9 en la build `a4aaf8d4`,
  y con eso `live-activity` se mergeó a `main` y la rama se borró.

### Lo que falta de la nativa contra la web (barrido del 23/9)

Salió de comparar qué textos usa cada app: si la web usa un texto y la
nativa no, ahí hay algo que no está portado. Es un método tosco y encontró
cosas que el inventario por pantallas no había visto — entre ellas el
diagnóstico, que hacía falta el mismo día.

- ~~**El diagnóstico del gimnasio.**~~ **Hecho el 23/9.** Era el más urgente
  y no estaba en ninguna lista: la bitácora del vigilante se escribía y no
  había forma de leerla desde el teléfono, o sea que la función central de la
  app se probaba a ciegas.
- ~~**La subida de rango.**~~ **Hecha el 23/9, y completa el mismo día.** Era
  un agujero: el evento se emitía y no lo escuchaba nadie. La primera versión
  abrió la pantalla pero mostraba el objeto nuevo **ya formado**, con la
  animación de entrada del fondo; faltaba lo único que la subida cuenta, que es
  la transformación. Ahora corre la coreografía de verdad —las 900 partículas
  del objeto viejo se dispersan y se reorganizan en el nuevo, con su flash en el
  4 → 5—, y es **el mismo archivo que la web**: la aritmética se mudó a
  `nucleo/subida.ts` y el dibujo a `compartido/motor/subida.ts`, que pide al
  lienzo las seis cosas que antes tomaba del navegador.
- ~~**El botón de volumen suma una serie**~~ (§13f). **Hecho el 23/9**, por el
  aire, como estaba previsto: el módulo viajaba en la build desde el 22/9 y lo
  que faltaba era JavaScript. Escucha solo mientras corre la sesión.

  Tres cosas que solo aparecen al escribirlo, porque **iOS no da las teclas: da
  el volumen del sistema** (todas en `movil/src/plataforma/volumen.ts`): con el
  volumen en un extremo una de las dos teclas queda muerta y hay que correrlo;
  devolverlo a su lugar genera otro aviso que sin filtrar contaría dos series
  por pulsación; y el cartelito de volumen del sistema hay que apagarlo o tapa
  la pantalla doce veces por sesión. Al salir se deja todo como estaba.

  **La promesa corregida sigue en pie**: con la pantalla bloqueada no se puede,
  y no se prometió. El globo de la primera sesión lo dice en un renglón aparte,
  y solo en el teléfono.
- ~~**Retos entre amigos.**~~ **Fuera de la lista el 23/9, por decisión del
  humano.** No es una postergación más: la spec siempre dijo que eran "la más
  cara y la que menos sirve sin usuarios activos" (§14), y sigue habiendo un
  solo usuario — un reto contra nadie no se puede ni probar. Lo construido no
  se toca: sigue escondido detrás de `RETOS_LISTOS`, que se prende con una
  línea el día que entre gente.

  En su lugar entran las **medallas por marca**, que hacen lo mismo que un
  reto quería hacer —dar algo que mostrarle a alguien— y **funcionan con un
  usuario o con cien**. Bocetos en `/galeria/medallas`, sin construir.
- **Insistir con el punto del gimnasio** justo después de registrar el día —
  el único momento en que es probable que la persona esté parada ahí. La web
  lo hace; la nativa solo recuerda mientras no esté marcado.
- **Cambiar la contraseña desde adentro** (12 textos). Hoy la nativa lo manda
  por correo, que es el camino de "me la olvidé". Puede quedar así.
- **El recorte de la foto de perfil** (8 textos). La nativa usa el recorte del
  selector de fotos del sistema.
- **La bienvenida cinematográfica** (12 textos). NO va: la reemplazó el
  recorrido a propósito.

Lo de `nav` que aparece en ese barrido es ruido: la nativa lee `T.nav[p]` con
índice, así que el barrido no lo ve.

  El perfil —`/yo`, `/perfil/[id]` y las filas de Ranking tocables— quedó hecho
  el 22/9 con Expo Router.

  El aviso de las 20:30 NO está en esa lista: se sacó.

  **Detalles que faltan portar, encontrados USANDO la app el 22/9** y que el
  inventario por pantallas no había visto, porque no son funciones que falten
  sino formas que quedaron distintas:

  - **La racha: el rótulo va al COSTADO del número, no arriba.** En la web es
    `.racha-label`, con `writing-mode: vertical-rl`, al lado de
    `.racha-numero` (`globals.css`); en la nativa es un `Text` encima. El
    humano prefiere el de la web y tiene razón: el número es lo único grande de
    esa pantalla y un rótulo arriba le roba el arranque.
  - **Falta la barra de progreso al rango siguiente.** En la web sale de
    `progresoEnRango` y `siguienteRango` (`nucleo/rangos.ts`, ya compartido) y
    se dibuja sin etiqueta debajo de la racha. La nativa no la tiene: el
    cálculo está, falta la barra.
  - **El Álbum entra de golpe.** En la web cada celda lleva `--i` y entra
    escalonada; en la nativa aparecen todas juntas. Ya existe `Surgir.tsx`
    (Ranking lo usa), así que es ponerlo, no escribirlo.
- **TestFlight: ya está.** La app existe en App Store Connect como "Ascent —
  Streak & Strength" (ASC App ID 6815006917, bundle `uy.ascent.app`, contrato
  de apps gratuitas activo) y la primera build subida es `fea8f17a`. El
  certificado de distribución lo creó el humano el 22/9 y quedó una clave de
  API con rol APP_MANAGER, así que las builds y las subidas siguientes no lo
  necesitan a él. Los textos de la ficha están en `spec/ficha-tienda.md`.
- **Gente sugerida**: decidido que la lógica se escriba pero quede oculta
  hasta que haya 10 usuarios reales. Todavía NO está implementada.
- **Retos**: tienen UI construida por pedido explícito. Si la beta arranca sin
  ellos, se **ocultan, no se borran**.
- **`/galeria`**: ruta de QA pública en producción. No expone datos.
  Decidir si se esconde antes de la beta.
- **Google como proveedor**: el botón está oculto tras la constante
  `GOOGLE_LISTO` en `src/app/login/page.tsx`. Poner en `true` el día que se
  configure el proveedor en Supabase.

## Falta

1. **Probar en un teléfono de verdad** lo que el panel no puede: que vibre al
   terminar el descanso (Android), que la pantalla no se apague mientras corre,
   y que el aviso llegue con la app adelante.
   - **Y desde el 24/9, lo más importante de esta lista: CAMINAR HASTA EL
     GIMNASIO.** El geofencing no se puede probar de ninguna otra forma —en un
     navegador no hay zona, ni despertar, ni app cerrada— así que todo lo que
     pasa ahí queda anotado en la bitácora (Ajustes → diagnóstico) en lugar de
     en una consola: a qué distancia te vio, con cuánto error, si registró el
     día, cuánto falta para que arranque la sesión. Lo que hay que mirar es
     **que el día entre con el teléfono en el bolsillo**, y después que la
     sesión diga la hora de llegada y no la de cuando abriste la app.
   - Apple Health igual: HealthKit no existe fuera de un iPhone. En Ajustes →
     Salud del teléfono, conectar y ver si aparecen los pasos de hoy.
2. **Gente sugerida**: sin usuarios no tiene a quién sugerir. Espera.
3. **Traducir al inglés.** El texto ya está todo en `src/textos.ts`; el trabajo
   es agregar `en` con la misma forma, y el tipo de uno obliga al otro a estar
   completo. Va **después** de migrar a nativo, no antes.

Las migraciones 20 a 24 están corridas y verificadas contra producción
(`test:conexion` compara producción con el repo; `test:vuelta-atras` comprobó
la 24 de punta a punta: la sesión arrancó 60 s atrás con `origen = ubicacion`).

## Usarla dos semanas seguidas: qué mirar

**Nada bloquea empezar.** El e2e pasa entero contra Supabase real (57/57) con
la migración 24 aplicada, y lo que se rompe en un uso largo —vuelta de día,
subida de rango, pérdida de racha, cierre de sesión a las 4 h, cambio de zona
horaria— está cubierto por tests. Lo que sigue es qué vigilar, no qué falta.

1. **El automático en un gimnasio de verdad.** Es lo único que no se puede
   probar desde acá: GPS real, radio real, tu gimnasio. Todo lo que pase queda
   anotado en **Ajustes → Diagnóstico**, que existe justo para eso.
2. **Si te desloguea.** Se encontró y se arregló la causa (dos bugs
   encadenados en el middleware, ver `trampas.md`), pero es lo peor que puede
   pasar y no está probado en la calle. La bitácora anota ahora cada refresco
   de token, cada pérdida de sesión y cada rebote a /login: si pasa, buscá
   `SESIÓN PERDIDA` o `REBOTE` en Ajustes → Diagnóstico.
3. **El radio del gimnasio.** El GPS bajo techo tiene 20 a 50 m de error. Si el
   automático no dispara, "Mirar ahora" en el Diagnóstico dice a cuántos metros
   te ve; con eso se ajusta el radio en vez de adivinar.
4. **Señal en el gimnasio.** Muchos son subsuelos. Si falla la red, el día y la
   sesión **se reintentan solos cada dos minutos** mientras estés adentro, y el
   día siempre se puede corregir a mano desde Ajustes.

Lo que NO va a andar y no es un bug: **con la app cerrada no pasa nada**. El
navegador no despierta a nadie. Ver `etapa-nativa.md` §13.

## Nada de esto está en el camino crítico

**No hay beta con gente.** El plan es: terminar la web, usarla el dueño solo
una o dos semanas cazando bugs, pasarla a nativo con Expo, y recién ahí
marketing. Sin usuarios ajenos, todo lo que sigue **espera a la etapa nativa**
y no bloquea nada:

- SMTP propio en Auth y dominio verificado. Con un solo usuario, los 2 correos
  por hora del SMTP de cortesía alcanzan de sobra.
- **"Confirm email" queda APAGADO.** Es lo que deja correr `npm run test:e2e`.
- Backups automáticos: el plan Free no tiene. Se queda en Free — no hay datos
  de nadie más que del dueño, y el schema entero está en el repo.
- Renombrar o borrar las cuentas de prueba. Nadie las va a encontrar.
- Rotar las llaves. La ventana de exposición la cerró la migración 19 y no hay
  terceros en la base. Se hace junto con el pasaje a nativo, que ya obliga a
  tocar la configuración.

El runbook completo, para cuando toque, está en el README (`Preparar la beta`).

## Cuentas de prueba vivas

Dos: `prueba_uno` y `prueba_dos`, con racha de 3 cada una y amistad aceptada
entre ellas; `prueba_uno` tiene fotos, pesos y avatar. Supabase acepta dominios
inventados como `.test` para el alta.

**Las claves NO están en el repo.** Viven en `.env.local`, en `PRUEBA_UNO` y
`PRUEBA_DOS`. `prueba_uno` es además la cuenta con la que `test:conexion` pide
el retrato de la base (`CONEXION_EMAIL` / `CONEXION_PASSWORD`, el mismo par).

Estuvieron publicadas acá hasta el 21/8/2026, en un repo público. Se rotaron
ese día. Si alguna vez hay que volver a escribirlas en algún lado, que sea
`.env.local` y nada más: en el repo va el nombre de la variable.

## Problemas conocidos

### RESUELTO (18/9): la página se congelaba al montar el motor — eran dos causas

Lo que se veía: con el motor montado, un toque tardaba 7-20 s (medido con
`herramientas/sonda-como-se-compara.mjs`), y las marcas del motor no veían ese
tiempo. **Esto explica las capturas intermitentes que veníamos arrastrando**:
no eran de la captura, eran la página trabada. Medido en "Cómo se compara"
(4 de 4 visitas con el motor montado). `stats-calendario` falló con el mismo
síntoma pero NO se midió aparte: lo confirma o lo desmiente la primera corrida
de `npm run capturas` con el arreglo.

**Causa 1 — WebGL por software.** El navegador de las sondas no tiene GPU:
dibuja con SwiftShader, en la CPU. Perfil de CPU
(`herramientas/perfilar-bloqueo.mjs`): 4,5 s de tarea larga al montar y
después ~1 s POR CUADRO, todo en código nativo del navegador (el JS suma
milisegundos). Con la GPU de la misma máquina: ninguna tarea larga. Le pasa
también a gente real: máquinas virtuales, escritorio remoto, placas en la lista
negra de Chrome. **Arreglo:** sin GPU de verdad el motor no se prende y queda
el fondo de CSS (`src/motor/escena.ts`: el caveat del navegador, el nombre del
renderizador siempre, y la medición de los primeros cuadros, que es la que
decide). Los cuatro casos —GPU real, software, Chrome que informa mal, GPU
lenta— se prueban con `herramientas/probar-filtro-gpu.mjs`.

**Causa 2 — el shader de cuerpos en Direct3D, y esta era la grave.** Con GPU
el login tardaba 149 s en entrar. Medido paso por paso: compilar el programa
del shader de cuerpos (33 KB, los seis modos en uno, elegidos con un uniform)
tomaba el hilo **134-140 s** en Chrome de Windows, también en el Chrome
instalado. Es la PRIMERA visita de cada persona en cada versión: la caché de
shaders del navegador se invalida con cada deploy. En el iPhone no pasa (Metal).
**Arreglo:** un programa por modo (`#define MODO`), bucles con límite que el
compilador no conoce (`+ uCero`), y el primer cuadro espera a `compileAsync`.
Primera visita en Chrome, antes → después (`herramientas/medir-bienvenida.mjs`):
el login acepta texto a los 127 503 ms → **38 ms**; hilo bloqueado en todo el
recorrido 133 480 ms → **0**. El planeta, el modo más caro, compila en 4,4 s
sin una sola tarea larga. La bienvenida en sí nunca trabó: su motor usa los
materiales de three.js, no este shader. §124 impide volver atrás.

Lo que queda para el teléfono: el costo por cuadro con los bucles sin
desenrollar se midió igual en esta GPU (`herramientas/medir-costo-cuadro.mjs`,
todo dentro del ruido de ±23 %), pero en una GPU chica podría no ser igual. Ver
el checklist de `spec/etapa-nativa.md`.

- El panel de preview del entorno **se cuelga**: los clicks por píxel se traban
  y `read_page` da timeout. Ya no se depende de él: el QA visual sale de
  `npm run capturas`, que levanta la app en su propio puerto y su propia
  carpeta de build, entra con la cuenta de prueba, recorre las pantallas en
  móvil y escritorio y deja los PNG en `capturas/` (ignorada por git). Avisa
  además de errores de consola y de contenido cortado por cualquiera de los dos
  lados.
- El `launch.json` del directorio de trabajo tiene rutas absolutas por
  proyecto: al mudar una carpeta hay que actualizarlo o el preview no arranca.

### De la caza del 15/9/2026: anotados, sin tocar (decisión del humano)

Salieron de `npm run test:real` y de leer el código. Ninguno pierde datos ni
deja afuera; los que sí, se arreglaron ese día.

**Medios**
- **Corregir un día desde el calendario son dos escrituras** (borrar y volver a
  poner, `HojaDelDia.tsx`). Si la red se corta entre las dos, el día queda
  vacío; se avisa en pantalla y se puede reintentar. Arreglo de fondo: una sola
  función en la base.
- **La nativa nunca llama a `fijar_zona`.** La web la actualiza al abrir. Con
  el teléfono en otro huso que el perfil, la nativa y la base discrepan sobre
  qué día es hoy. Solo importa viajando.

**Bajos**
- **Una foto que se vuelve privada** se sigue viendo hasta una hora en una
  pantalla que ya estaba abierta (los enlaces firmados duran 3600 s). El
  servidor la niega al instante para cualquier pedido nuevo.
- **Si la foto sube pero su fila no**, el archivo queda en el bucket sin usar.
  Al borrar la cuenta se borra igual (se lista la carpeta, no las filas).
- ~~**Si se pierde la respuesta de `iniciar_sesion`**, el reintento trae `registro: null`: se pierde el festejo de
  subida de rango de ese día.~~ **Arreglado el 21/11** en la nativa: ver «La subida de rango que nadie vio».
- **Sin mirar el error:** borrar una marca (`fuerza/page.tsx`), aceptar o
  rechazar un amigo y responder un reto (`social/page.tsx`,
  `perfil/[id]/page.tsx`). La pantalla recarga y muestra lo que quedó, pero
  no dice que falló.
- **Una marca cargada a mano en la web** (`CargarMarca`) se puede duplicar si
  la respuesta se pierde y se vuelve a tocar. La marca sugerida ya no.
- Queda un archivo de 1×1 en el bucket `fotos`, de una corrida vieja de
  `simular-semana`; borrarlo necesita service_role.


### De la caza del 4/10/2026: lo que quedó sin tocar, y por qué

El detalle de cada hallazgo está en `spec/caza-2026-10-04-detalle.md` (local,
sin subir). Lo arreglado está en el historial; esto es lo que NO.

**Dejado a propósito (más riesgo arreglarlo que dejarlo, tan cerca del lanzamiento)**
- **Un solo dueño del estado de la sesión de entrenamiento.** Ver
  `spec/alcance.md`, "Después": quedan dos carreras de respuesta vieja.
- **Viajar hacia el oeste:** la web revisa la pérdida con la zona guardada y
  recién después manda la nueva (en la nativa es una carrera). Cobra un día que
  todavía no terminó solo si se abre en las últimas horas del día local, sin
  haber entrenado, después de cruzar husos. El arreglo cambia el orden del
  arranque de Inicio y se cruza con la guarda de las 20 horas (§12b).
- **Guardar la vida para después con el día de hoy ya registrado** no corta
  nada hoy: el −10 cae mañana. El arreglo es en `devolver_impulsos` (la lógica
  de pérdida, en SQL) y sería otra migración encima de la 61.
- **El enlace de recuperar la contraseña de la web sigue sin servir en otro
  navegador.** Ahora lo DICE (`/auth/enlace-vencido`). Para que funcione hay
  que cambiar la plantilla del correo a `token_hash`, y esa plantilla es la
  misma que usa la build de tienda para volver por `ascent://confirmar`.

**Límites conocidos de lo que sí se arregló**
- Un bloque hecho entero en peso corporal pierde el modo al cerrarse: en la
  lista se ve con los campos de peso vacíos.
- Una foto elegida se pierde si se cierra la hoja de registrar (la hoja nace
  de nuevo en cada apertura; es el precio de que no arrastre estado viejo).
- El enlace con el que ARRANCÓ la app se vuelve a leer en cada reinicio del
  JavaScript (una OTA). Si entró por el de cambiar la contraseña, la pantalla
  de elegirla aparece otra vez ("Ahora no" la cierra); y un enlace ya viejo
  puede fallar al renovarse. El mecanismo es anterior —pasa igual con el de
  confirmar la cuenta—; arreglarlo es tocar el camino del reinicio por OTA.
- La pantalla de la clave nueva queda debajo de una hoja o del descanso si el
  enlace llega con uno de esos abierto: aparece al cerrarlo.
- Cerrar sesión sin señal no cierra (la librería no lo hace): ahora se dice, y
  no se borra nada.
- Un resumen de sesión que cruza la medianoche (empezó a las 23:30, terminó a
  las 00:15) se fecha con el día en que se muestra: ese día Inicio dice "Día
  registrado" hasta que se cierra el resumen con la equis.
- Días de descanso: una recarga del perfil que leyó ANTES de un toque y llega
  DESPUÉS de que el toque se guardó todavía puede pisar la pantalla. Se corrige
  con la recarga o el toque siguiente; la base queda bien.
- La suite de `test:db` corre en UTC desde la sección 101 (ver el comentario
  ahí). Una prueba que dependa del huso tiene que fijarlo a mano.

**Cambios de conducta que no se pidieron, y conviene saber**
- **"¿La guardo como marca?" aparece más seguido DURANTE la sesión.** Antes
  necesitaba la red para saber quién eras, así que entrenando sin señal no
  salía y quedaba para el resumen del final. Desde la etapa 1 eso se lee del
  teléfono, y la pregunta sale apenas vuelve la señal. Lo que se preguntó en la
  sesión NO se repite al terminar (así es desde el 18/9): si se la deja pasar
  mientras se entrena, esa marca no se vuelve a ofrecer.
- **El aviso de pérdida dura hasta que se vuelve a entrenar** (como mucho una
  semana), no solo el día siguiente. La alternativa —mostrarlo una sola vez por
  pérdida— pide anotar en el teléfono cuál ya se vio.
- **La web manda a Ajustes después de elegir el nombre, y el recorrido arranca
  en Inicio:** el primer paso ofrece "Ir" en vez de "Siguiente". Funciona; es
  una vuelta de más que quedó de cuando el recorrido empezaba por el gimnasio.
- `signOut({ scope: 'local' })` y la política de Storage no se pueden probar
  desde acá: se mira que se pidan así.

## El aviso de las 20:30, sacado (22/9/2026)

Se fue entero, por decisión del humano: el aviso, su cron, la suscripción push
del navegador y el puerto de avisos remotos. La nota que estaba acá explicaba
por qué el cron a las 23:30 UTC NO se corría con el horario de verano (Uruguay
no tiene desde 2015) y qué iba a pasar con la primera cuenta fuera de UTC−3.
Ese problema ya no existe, porque no existe el cron.

**Lo que quedó en la base y no se tocó:** la tabla de suscripciones y sus tres
funciones (`guardar_suscripcion_push`, `borrar_suscripcion_push`,
`olvidar_suscripcion_push`, migración 35). Sacarlas pide una migración que
aplica el humano y no molestan: no las llama nadie. Los tests que las cubren se
quedan, porque lo que prueban sigue estando ahí.

**Lo que quedó en Vercel:** `VAPID_*` y `CRON_SECRET`. Ya no los lee nadie.

**El aviso de fin de descanso NO es esto y sigue vivo:** es local, lo programa
la app, y en nativo llega con la pantalla bloqueada.
