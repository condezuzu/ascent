# Trampas

Bugs que ya nos costaron una vez. Cada uno arrancó pareciendo otra cosa.

Leer antes de tocar el área correspondiente. Una línea por trampa: qué pasó y
qué regla queda.

---

## Motor (three.js)

**`sizeAttenuation: false` mide en píxeles físicos, no en unidades del mundo.**
Las partículas salían del tamaño correcto en una pantalla y diminutas en otra,
según el `devicePixelRatio` del teléfono.
→ **Regla:** con `sizeAttenuation: false`, escalar el `size` por el DPR
(`Math.min(devicePixelRatio, 2)`). Ver `src/motor/subida.ts`.

**El quad del shader tiene que ser `PlaneGeometry(2, 2)`, siempre.**
Se le cambió el tamaño a la geometría para achicar el cuerpo y el disco dejó
de entrar: se veía el cuadrado recortando al planeta. `vP` tiene que ir de −1
a 1 para que el shader dibuje el disco completo.
→ **Regla:** la geometría nunca cambia; el tamaño en pantalla lo da
`mesh.scale`. Ver `compartido/motor/shaders.ts`.

---

## Probar el motor (WebGL en un navegador sin cabeza)

Aprendido el 17 y 18/9/2026 armando `herramientas/medir-animacion.mjs`, que
tenía que responder una sola pregunta —¿el motor sigue animando igual?— y
contestó mal cinco veces seguidas, siempre con aspecto de respuesta buena.
Aplica a **cualquier** prueba futura que toque un canvas.

**Reemplazar `requestAnimationFrame` desconecta WebGL de la pantalla.**
Para controlar el tiempo se cambió el rAF por una cola propia. El motor dibujó
278 cuadros —contados— y las ocho fotos salieron idénticas al byte. Un canvas
sin `preserveDrawingBuffer` se presenta cuando el compositor produce un
cuadro, y el compositor se mueve con el rAF de verdad: el motor dibujaba en un
buffer que nadie llevaba a la pantalla.
→ **Regla:** el bucle de cuadros no se toca. Si hace falta tiempo
determinista, se virtualiza el **reloj** (`performance.now` avanza un delta
fijo por cuadro real), nunca el bucle.

**La captura de pantalla se queda vieja con WebGL.** Con el bucle arreglado,
`page.screenshot()` dejó de reflejar los cuadros nuevos a los ~1,6 s, aunque
el canvas cambiaba en 17 de 17 muestras. Con la foto como huella, cualquier
cambio en la animación después del segundo 1,6 daba verde.
→ **Regla:** para saber qué dibujó WebGL, se lee el canvas directo
(`toDataURL()`, con `preserveDrawingBuffer: true` forzado **solo en la
sonda**). La foto de la página es para que la mire una persona, no para
comparar.

**Virtualizar un reloj obliga a virtualizar todos.** Se cambió
`performance.now` y no `requestIdleCallback`. `FondoEspacial` tiene un piso
de 2 s medido con `performance.now` y reintenta con `setTimeout`: el reintento
corría en tiempo real y volvía a mirar un reloj congelado en 0. El motor
**nunca montó**, y los cuadros que se estaban midiendo eran de la entrada de
CSS.
→ **Regla:** si una sonda falsea el tiempo, lista primero todo lo que lo lee
—`performance.now`, `Date.now`, rAF, `requestIdleCallback`, `setTimeout`— y
decide para cada uno. Y antes de medir, confirma que lo medido existe: la
marca `ascent:motor-montar-fin` dice si el motor montó.

**En Inicio el motor monta tres veces.** Con la caché, con los datos frescos
y una vez más. Cuál queda último lo decide la red, y con eso dos corridas sin
tocar código daban distinto en los ocho cuadros.
→ **Regla:** el motor se prueba en `/galeria`, que monta una vez con
opciones fijas y sin cuenta. El cero del tiempo es el **montaje** (la marca
`ascent:motor-montar-inicio`), no la carga de la página, y ahí se resetean
reloj y semilla.

**Una huella que no se probó dos veces no es una huella.** Todo lo de arriba
salió a la luz corriendo la misma sonda dos veces sin tocar el código: si la
comparación da rojo sin cambios, da rojo siempre, y el día del rojo de verdad
nadie le cree.
→ **Regla:** antes de usar una comparación antes/después, correrla como
control. Tiene que dar idéntica.

**La huella "antes" no puede vivir en `capturas/`.** `npm run capturas` borra
lo viejo al arrancar —para no mostrar fotos de ayer como de hoy— y se llevó la
huella del motor. La comparación siguiente dijo "no hay huella antes", y la de
verdad hubo que reconstruirla de los hashes impresos en otra corrida.
→ **Regla:** lo que una comparación necesita para mañana vive en
`herramientas/huellas/`, commiteado. `capturas/` es descartable por diseño.

### Lo que se aprendió el 18/9 con GPU

**El navegador de las sondas no tiene GPU, y eso cambia qué se mide.** Sin
flags, Chromium dibuja WebGL con SwiftShader, en la CPU: ~1 s por cuadro del
motor, la página trabada, y cualquier click esperando. Todas las capturas
intermitentes con el motor montado eran esto. Para medir el motor se lanza con
`--enable-gpu --ignore-gpu-blocklist --use-angle=d3d11` y se imprime el
renderizador (`WEBGL_debug_renderer_info`) antes de medir nada.
→ **Regla:** una sonda que mira el motor dice qué WebGL tuvo. Si no lo dice,
no se sabe qué midió.

**Con GPU aparece otro problema que sin GPU no se ve.** Chrome en Windows
traduce los shaders a Direct3D, y ese compilador desenrolla bucles y compila
todas las ramas de un `if` sobre un uniform. El shader de cuerpos tardaba
134-140 s, con el hilo tomado, adentro de `getProgramInfoLog`. Sin GPU
(SwiftShader) compilaba en milisegundos: por eso nunca lo vimos.
→ **Regla:** en un shader, lo que elige un camino entero va por `#define`, no
por uniform; y un bucle con ruido adentro no lleva límite constante. §124.

**La caché de shaders miente en las mediciones.** Dentro de un mismo navegador
el programa compilado queda guardado: el login pagaba los 134 s y la pantalla
siguiente compilaba en 15 ms. Una sonda que entra por el login y mide otra
pantalla mide la caché, no el motor.
→ **Regla:** para medir compilación, perfil nuevo y medir la PRIMERA pantalla
que monta el motor.

**`gl.finish()` en Chrome no espera a la GPU.** Midió 0,1-0,2 ms por cuadro
en 4K para todos los cuerpos. Leer un píxel (`readPixels` 1x1) sí espera.

**`failIfMajorPerformanceCaveat` se equivoca para los dos lados.** El
Chromium de las sondas dio contexto con SwiftShader aunque se lo pidió. Por eso
el motor mira además el nombre del renderizador y mide sus primeros cuadros
(`herramientas/probar-filtro-gpu.mjs`).

**Un filtro que imprime al final esconde que la sonda terminó.** `| tail` y
`| grep` sin `--line-buffered` no muestran nada hasta el final: una sonda que
juntó sus datos en dos minutos y quedó colgada parecía seguir midiendo dos
horas. Y ninguna sonda tenía límite de tiempo. Ahora todas llaman a
`limiteDeSonda` (§123).

---

## Supabase Storage

**`remove()` devuelve éxito con cero archivos borrados si falta la política de
`delete`.** Con RLS activa, "no hay política" es "prohibido", pero la API no
da error. Una baja de cuenta borró todo menos el avatar, que quedó huérfano en
un bucket público y descargable por cualquiera con la URL.
→ **Regla:** nunca alcanza con mirar `error`; hay que **contar los archivos
que volvieron borrados** y abortar si no coinciden.

**La lectura de un bucket público NO pasa por la RLS.** Bajar por
`/storage/v1/object/public/...` no consulta las políticas, así que una política
de `select` amplia no es lo que hace que las imágenes se vean — solo habilita
*listar* el bucket, que es justo lo que no querés.
→ **Regla:** acotar el `select` a la carpeta propia. Las imágenes se siguen
viendo. Verificarlo con un cliente anónimo antes de asumirlo.

**`eliminar_cuenta()` no borra el storage: lo borra la app antes** (15/10). Los
scripts de prueba la llamaban directo y el bucket `fotos` juntó treinta archivos
sin dueño (e2e-*.png, *-priv.jpg, un .bin de 8 MB, un .sh).
→ **Regla:** en un script, borrar una cuenta es `borrarCuentaDePrueba(cliente)`
(`supabase/utiles.mjs`), nunca el `rpc` pelado. Y los buckets tienen tope desde
la migración 89: 3 MB y solo JPG/PNG.

**Un enlace firmado nuevo es una dirección nueva para el CDN** (medido el 15/10:
530–860 ms hasta el primer byte con cualquier peso; el mismo enlace otra vez,
40–60 ms). Firmar en cada apertura hacía lentas todas las fotos.
→ **Regla:** las fotos se firman con `firmarFotos` (`compartido/firmas.ts`), que
guarda el enlace un día y lo reusa. Nunca `createSignedUrl(s)` suelto.

**Las políticas de `storage.objects` se evalúan TODAS en cada consulta**, sin
importar el bucket. Si una falla, tumba la consulta entera — un bucket puede
quedar "protegido" por un error ajeno en vez de por su propia política.
→ **Regla:** no apoyarse en eso. Cada bucket se protege solo.

---

## Racha y fechas

**Los descansos no pueden aplicarse para atrás.** Con una sola columna de días
de descanso que se pisa, cambiar de rutina en marzo recalculaba enero y hacía
perder rachas ya ganadas.
→ **Regla:** configuraciones **fechadas**. Cada cambio guarda desde cuándo
rige y el cálculo de cada día usa la que estaba vigente **ese** día. El pasado
no se reescribe nunca.

**`mejor_racha` como contador que solo sube es un dato falso para siempre.**
Si alguien registra días por error y los borra, el récord tiene que bajar.
→ **Regla:** al borrar días, el historial es el **techo** del récord.

**Y recalcularlo entero en cada día también era falso (4/10).** La primera
regla fue "el máximo sale del historial": en cada día, `greatest(tirada más
larga, racha de hoy)`. Un récord hecho con racha arrastrada no está en ninguna
tirada, así que lo sostenía solo la racha y bajaba con la pérdida siguiente. El
primer arreglo —que el historial contara "un corte resta 10"— lo empeoraba: le
SUBÍA el récord a quien nunca lo tuvo, porque la racha de verdad no siempre
arrastra. Lo cazó la revisión, no las pruebas, que probaban el caso lindo.
→ **Regla:** el récord sube solo con lo que pasó (la racha de hoy, una tirada de
días seguidos). Lo reconstruido del historial sirve para bajar, nunca para
subir. Ver `spec/modelo-de-datos.md`, `profiles`.

**El servidor está en UTC y el usuario en UTC−3**, así que a las 21:00 de
Uruguay el día del servidor ya cambiaba. El primer arreglo fue peor que el
problema: la fecha pasó a mandarla **el cliente**, acotada a ±1 día, y eso
dejó una ventana de tres días para elegir. Adelantar la hora del teléfono,
registrar "mañana", volverla atrás y registrar "hoy" daba **dos días de racha
en un día real**, repetible.
→ **Regla:** el día lo decide el **servidor**, con la **zona** del usuario
(`mi_hoy()`). El cliente manda la zona, nunca la fecha, y esa es toda la
diferencia: una zona se verifica contra `pg_timezone_names`, una fecha es un
número que el cliente inventa.

**Un parámetro que se ignora MIENTE, y no era uno: eran siete.** Quedaron de
cuando el cliente mandaba la fecha; desde la migración 12 el día lo decide el
servidor y el parámetro no se mira. Se dejaron "por un deploy" y sobrevivieron
nueve migraciones. El costo real: la sección 6 del e2e pasaba `p_fecha` con
otra fecha creyendo que elegía el día, registraba hoy, chocaba con el día que
ya estaba, y **la prueba de la subida de rango no probaba nada**. Nadie lo vio
porque el test leía `data` sin mirar `error`.
→ **Regla:** un parámetro que no se usa se **borra** (migración 22), no se
ignora. Y no queda como revisión que alguien tiene que acordarse de hacer: la
sección 34 de `test:db` le pregunta a `pg_proc` los argumentos de entrada de
cada función y falla si alguno no aparece en el cuerpo.

Tres cosas que hicieron ruido al armar ese chequeo:

- **`proargnames` trae también los nombres de las columnas de salida** de las
  funciones `returns table(...)`, y esos por definición no aparecen en el
  cuerpo. Sin filtrar por `proargmodes`, el chequeo denunciaba media base y no
  servía para nada. Se filtra a los modos `i` y `b`.
- **`\b` dentro de un template literal es el carácter de retroceso**, otra vez
  — y esta vez adentro del chequeo que existe para cazar esta familia. Van dos
  barras, siempre.
- **Dropear una función la devuelve con EXECUTE para PUBLIC.** `create or
  replace` no puede cambiar la lista de parámetros, así que hay que dropear; y
  al recrearla vuelve con el permiso por omisión de Postgres. La migración 22
  dejaba siete funciones SECURITY DEFINER abiertas a `anon` hasta que se le
  agregó el `revoke`. Lo agarró `test-deriva` comparando la migración contra
  `schema.sql`.

**Y leer `data` sin mirar `error` convierte cualquier fallo en un misterio.**
El e2e decía "esperaba 40, obtuve null", que manda a buscar el problema en la
racha en vez de en la llamada.
→ **Regla:** el error se chequea SIEMPRE, con su propio `chequear`, antes de
mirar el resultado.

**Cambiar la zona tampoco regala días.** Registrás, movés la zona adelante,
"hoy" pasa a ser mañana, registrás de nuevo.
→ **Regla:** entre dos días tienen que pasar 20 horas de reloj real **si la
zona cambió** desde el último día registrado. Condicionado al cambio y no a
secas, porque entrenar un lunes a las 23:00 y el martes a las 07:00 son ocho
horas y dos días de verdad: la guarda incondicional rechazaba el segundo.

**Una guarda que bloquea sin explicar se lee como una app rota**, y más cuando
lo que está en juego es la racha. La guarda igual puede agarrar a un viajero
legítimo —vuela de noche, entrena al otro día, no pasaron 20 horas— y ahí no
hay forma de distinguirlo de la trampa.
→ **Regla:** el día **no se rechaza, queda pendiente** (`dia_pendiente`) y se
registra solo apenas pasa la ventana, resuelto perezosamente desde
`verificar_perdida`. Y `registrar_dia` **devuelve un resultado estructurado en
vez de tirar excepción**: una excepción deshace la transacción, así que no
había forma de guardar el pendiente y avisar en la misma llamada.

---

## Fuerza

**Epley con UNA repetición devuelve un 3% de más.** `peso × (1 + reps/30)` da
`peso × 31/30` cuando reps = 1, así que el mismo levantamiento daba distinto
según si se cargaba como "1RM real" o como "estimado de 1 repetición".
→ **Regla:** el caso de una repetición se saca a mano y devuelve el peso tal
cual. No hay nada que extrapolar. Ver `un_rm()` en `schema.sql`.

**Contra quién se compara cambia el resultado entero.** El percentil global
salía de los usuarios de Ascent, y eso no funcionaba hasta que hubiera diez
—y aun después, el mismo levantamiento valía distinto cada vez que entraba
gente—. Al pasarlo a tablas publicadas apareció la trampa de verdad: con datos
de **competidores federados** la mediana de sentadilla está en 2,28 veces el
peso corporal, así que alguien de 80 kg que levanta 132 kg queda casi último; y
132 kg es exactamente la MEDIANA de la gente que anota en apps. La misma marca,
percentil 50 o percentil 3 según contra quién.
→ **Regla:** se compara contra gente que anota en apps (Strength Level 2026),
que es el usuario de Ascent, y **la app dice contra quién** en Ajustes. Nunca
mostrar un percentil sin decir de qué población salió.

**Sumar percentiles no da un percentil.** El primer intento sacó la categoría
del total sumando los umbrales de los tres ejercicios. Está mal: los tres
levantamientos están correlacionados pero no son el mismo, así que la suma se
distribuye **más angosta** que sus partes. En el medio el error es chico —por
eso pasa desapercibido— y en las colas se rompe: ser élite en los tres a la vez
es mucho más raro que el 5%, así que "élite total" regalaba una categoría que
casi nadie tiene.
→ **Regla:** la categoría es **por ejercicio y nada más**. Para el total está
el DOTS, que existe justamente para resumir los tres en un número comparable.

**La categoría es el dato; el porcentaje es una derivación nuestra.** La fuente
publica cinco categorías, no una curva. Todo lo que hay entre ellas lo
interpolamos.
→ **Regla:** la categoría va primero y más grande. Y donde no hay datos no se
inventa: debajo del primer umbral no hay categoría, arriba del último el
porcentaje se corta en 95, y un peso corporal fuera de tabla usa el borde y lo
avisa. Extrapolar daría un número con la misma pinta que los demás y ningún
respaldo.

**La muestra de mujeres es mucho más chica en todas las fuentes** —un millón de
resultados contra casi diez millones en press de banca—, y presentarlos con la
misma firmeza le da a uno una precisión que no tiene.
→ **Regla:** con sexo femenino, la app lo dice al lado del número.

**Los coeficientes del DOTS no se tipean de memoria.** Un dígito cambiado
ordena mal el ranking y nadie lo nota, porque el número igual parece
razonable.
→ **Regla:** salen de la fuente (OpenPowerlifting) y se verifican contra un
caso publicado en `test:db` — hombre de 90 kg con 650 kg de total da 420,29.
Y el peso corporal se **acota** al rango calibrado, nunca se extrapola.

---

## Tiempo

**Una PWA suspende `setInterval` cuando la pantalla se apaga o la app pasa a
segundo plano.** Un cronómetro que acumula ticks se congela ahí: una sesión de
una hora marca veinte minutos, y el usuario no tiene forma de saber cuál de
los dos números es el bueno.
→ **Regla:** no se cuentan ticks. Se guarda el **timestamp de inicio** y en
cada pintada se calcula `transcurrido = ahora - inicio`. El `setInterval`
existe para repintar, no para contar. La duración que se GUARDA la calcula el
servidor, que es el único reloj confiable. Ver `cronometro.md` §17.5.

---

## Cosas que creemos y no probamos

**"En web no se puede" también hay que verificarlo.** La spec §13b afirmaba
que declarar la categoría de audio era imposible en web y que por eso el aviso
del descanso cortaba la música. Las dos mitades estaban sin medir: Safari
implementa la Audio Session API —`transient` es literalmente "un ping de
notificación que suena por encima de la reproducción"— y el sospechoso más
probable del corte no era el bip sino el `AudioContext` que quedaba despierto
los tres minutos del descanso.
→ **Regla:** un "no se puede" en la spec envejece igual que un dato. Antes de
mandar algo a la etapa nativa porque la web no llega, comprobar que siga siendo
cierto. Y lo nuevo tampoco está medido: sigue sin probarse en un iPhone.

**Se reverificaron las cinco** el 21/8/2026, con fecha y fuente en
`etapa-nativa.md` §13y. Tres seguían bien (geofencing, salud, vibración), una
estaba mal (audio) y otra estaba **mal por el motivo equivocado**: avisar con
la pantalla bloqueada SÍ se puede en web —Web Push anda en iOS desde 16.4 para
una PWA instalada— y lo que no existe es la notificación *local* programada.
Queda en nativo por costo, no por imposibilidad, y decirlo así importa: una
razón equivocada no se puede volver a evaluar cuando cambian las condiciones.

**La sonda de deploy también necesita su autotest.** Antes de dar un veredicto
busca un texto que TIENE que estar con el cliente viejo y con el nuevo. Sin eso
no distingue "no está" de "no supe mirar", y dio dos veces TODAVÍA VIEJO de un
deploy que ya había salido: leía la pantalla apenas la red se aquietaba, antes
de que Ajustes recibiera el perfil y pintara sus secciones.

**El truco de vibración en iPhone: INFORMACIÓN SIN VERIFICAR.** Circula que
`<input type="checkbox" switch>` (Safari 17.4) dispara el motor háptico si se
lo toca por JavaScript, y que **Apple lo tapó en iOS 26.5**. Las dos mitades
salen de **una sola fuente** y **nadie lo probó en un iPhone de verdad**.
→ **Regla:** tratarlo como rumor, no como dato. Sirve para no perder una tarde
redescubriéndolo; no sirve para decidir nada.

**Actualización del 21/8/2026:** la primera mitad quedó confirmada —iOS 18 sumó
hápticos NO estándar al `<input type="checkbox" switch>`— y la segunda sigue sin
verificarse. Igual no cambia nada: no es una API general y no sirve para el
aviso de descanso. Y la Vibration API de verdad **sigue sin existir en WebKit**,
que además se opone formalmente a implementarla.

---

## La app te desloguea sola: dos bugs que parecían uno

Se vieron como dos hechos sueltos y eran el mismo. Uno: cuatro capturas
seguidas que eran la pantalla de login, idénticas byte por byte, que se
atribuyeron a la herramienta. Otro: la sesión del navegador cayéndose una vez
entre navegaciones. **Era la misma cadena.**

En una app de rachas esto es lo peor que puede pasar: llegás al gimnasio,
abrís, te pide entrar. Y con el SMTP apagado no hay recuperación de
contraseña, así que quedar deslogueado es quedar afuera.

**Bug 1 — el error de `getUser()` se tiraba a la basura.**

```ts
const { data: { user } } = await supabase.auth.getUser();  // ← el error, ¿dónde?
if (!user && !esPublica) return NextResponse.redirect(login);
```

Esa llamada sale a la RED en cada pedido. Cuando fallaba por algo que no era
"no tenés sesión" —un corte de un segundo entre Vercel y Supabase, un 500, un
429 por exceso de pedidos— devolvía `user` en null igual, y esto no podía
distinguirlo. Un hipo de red te mandaba a /login.

**Bug 2 — el rebote se comía el token recién refrescado, y ESTE es el que
mataba la sesión de verdad.**

`setAll` dejaba los tokens nuevos en la respuesta de "seguir". Pero
`NextResponse.redirect()` es una respuesta NUEVA, que no los llevaba. Y
Supabase **rota** el refresh token: cada refresco invalida el anterior. O sea
que el navegador se quedaba con un token que el servidor acababa de consumir.

Medido contra la producción de verdad el 27/8/2026:

| | |
|---|---|
| El access token dura | **60 minutos** |
| El refresh token | **rota en cada refresco** |
| El viejo, enseguida | todavía se acepta (ventana de reuso, ~10 s) |
| El viejo, pasados esos segundos | **rechazado** |

Ahí está por qué parecía intermitente: dentro de la ventana de reuso no pasa
nada. Pasada —o sea, el tiempo que tardás en mirar la pantalla de login y
volver a intentar— el token viejo ya no sirve y la sesión está muerta. Un
rebote de un segundo se convertía en un deslogueo permanente.

→ **Regla 1: a /login solo se manda cuando se SABE que no hay sesión.** Los dos
errores no cuestan lo mismo. Dejar pasar a alguien sin sesión no expone nada
—RLS protege todo lo de atrás y la propia pantalla lo manda a entrar— y cuesta
un parpadeo. Mandar a /login a alguien con sesión lo deja afuera de la app.
Con esa asimetría, ante la duda se sigue. Y un error que no sabemos leer se
trata como de red: si aparece uno nuevo y lo tomamos por "no tenés sesión",
deslogueamos gente por algo que ni entendimos.

→ **Regla 2: que haya UNA sola salida.** El bug 2 fue un `return` que se
olvidó de copiar las cookies. Mientras haya dos caminos para devolver una
respuesta, alguno se va a olvidar. Ahora las cookies se copian en
`llevarCookies()` y no hay forma de salir sin pasar por ahí.

→ **Y lo que esto enseña de los síntomas raros:** "la herramienta de capturas
falla" y "una vez se cayó la sesión" parecían dos cosas de distinto tamaño, y
una de las dos parecía culpa de la herramienta. Cuando dos rarezas tocan el
mismo subsistema, vale la pena tratarlas como una hasta poder demostrar que no
lo son. Acá el que las juntó fue el humano, no yo.

El tipo de `llevarCookies` es estructural —cualquier cosa con `cookies.getAll()`
y `cookies.set()`— para que el archivo no importe nada y `test:db` lo pueda
cargar con node pelado. La sección 42 lo prueba con el `NextResponse` de
verdad, porque el bug era de esa clase y no de una imitación nuestra.

---

## Fallar en silencio

Cuatro síntomas distintos —el `+` que no sube, la foto que creés que subiste,
el interruptor que vuelve solo, los días de descanso que no se guardan— eran
el mismo bug escrito seis veces:

```ts
if (error) return;              // y nadie se entera de nada
if (!error) { pintar(); }       // lo mismo, al revés
if (typeof data === 'number')   // idem: si vino error, no hay número
```

Un barrido encontró **ocho** caminos así. Seis eran bugs; dos tienen que
quedarse callados y conviene tener claro por qué:

- `sincronizarZona` — el usuario no sabe que la app sincroniza su huso
  horario, y no puede hacer nada al respecto. Se reintenta solo en el próximo
  viaje. Avisar sería ruido sobre algo que no le pertenece.
- El registro del service worker — instalar la PWA es una comodidad, no una
  función.

→ **Regla:** si una escritura falla, se dice. La excepción es lo que el usuario
ni pidió ni puede resolver.

### Pero decirlo es la respuesta peor

Mejor todavía es que no haga falta. El `+` del cronómetro se toca cien veces
por entrenamiento en un subsuelo sin señal: ahí un mensaje de error es una
molestia repetida, no una solución. Ese va por una cola que insiste sola.

**Lo que puede ir a una cola tiene que cumplir DOS cosas, y la segunda se
olvida:**

1. **Repetirla es inofensiva.** `sumar_serie` era `series = series + 1`: si la
   escritura llegaba pero la respuesta se perdía, el reintento contaba dos. Se
   cambió por `fijar_series`, que manda el TOTAL. Es la misma propiedad que
   hace segura la vuelta atrás del PGRST202, y por la misma razón.

2. **Significa lo mismo más tarde.** Esta es la que casi se me pasa.
   `anotar_peso` y `registrar_dia` escriben sobre HOY, y *hoy* lo decide el
   servidor cuando la llamada llega. Una de esas encolada que se vacía mañana
   anota el día equivocado — peor que perderla. Por eso `fijar_series` lleva el
   **id de la sesión**: para que vaciarse tarde no la mande a otro lado.

→ **Regla:** encolar solo lo que es idempotente Y no depende de cuándo se
ejecuta. Todo lo demás avisa y se reintenta a mano.

→ **Y una consecuencia:** mientras haya algo en la cola, el número del teléfono
manda sobre el del servidor. Si no, abrir la app sin señal pisa con un valor
viejo las series que acabás de contar.

### Las tres preguntas, antes de encolar cualquier cosa

Para la próxima. Si alguna da que no, **no va a la cola**: avisa y se reintenta
a mano.

**1. ¿Correrla dos veces deja el mismo resultado que una?**
   `series = series + 1` no. `series = 7` sí. Un `insert` con clave única
   también, si el choque se trata como éxito y no como error. Esto se pregunta
   siempre y casi siempre se acierta.

**2. ¿Significa lo MISMO dentro de seis horas?**
   La que se pasa por alto, y la única que ensucia datos en silencio. Una
   escritura encolada se ejecuta cuando vuelve la señal, que puede ser al otro
   día. Si su significado depende de *cuándo* llega, va a escribir sobre la
   cosa equivocada — y nadie se va a enterar, porque técnicamente funcionó.

   El olor: cualquier cosa que el servidor resuelva en el momento de recibirla.
   `mi_hoy()`, `now()`, "la sesión que está corriendo", "el último registro".
   `anotar_peso` y `registrar_dia` escriben sobre HOY y por eso NO se pueden
   encolar: vaciadas mañana anotan el día equivocado, que es peor que perder la
   escritura.

   **El arreglo suele ser el mismo: clavarle el sujeto.** `fijar_series` no dice
   "la sesión corriendo", dice `p_sesion uuid`. Ahí deja de importar cuándo se
   ejecute. Si no se le puede clavar el sujeto, no se encola.

**3. Si nunca llega a salir, ¿qué se pierde?**
   Una serie sin contar es un número. Un día sin registrar es una racha rota.
   Cuanto más caro sea perderla, menos alcanza con encolar y callarse: encima
   de la cola tiene que haber algo que lo diga.

---



---

## El baile de orden entre el deploy y la migración

Hasta la migración 23, cada cambio de base traía la misma pregunta: ¿primero
la migración o primero el push? Las dos respuestas rompen algo en la ventana
del medio. Migración primero y el código viejo sigue llamando lo que ya no
existe; push primero y el código nuevo llama lo que todavía no existe.

**La migración 24 no tuvo baile**: el cliente prueba la firma nueva y, si la
base todavía no la tiene, cae solo a la vieja.

```ts
const NO_EXISTE = (e) => e?.code === 'PGRST202';

const r = await supabase.rpc('iniciar_sesion', { p_desde, p_origen });
if (!NO_EXISTE(r.error)) return r;
return supabase.rpc('iniciar_sesion');
```

Se prueba **primero la nueva** a propósito: apenas la migración corre, la
vuelta atrás deja de usarse sola y no hay que acordarse de sacarla.

→ **Regla:** usar este patrón siempre que se pueda, y **comprobarlo contra la
base de verdad** (`npm run test:vuelta-atras`), que es el único lugar donde el
código de error es el que es. PGlite no lo puede decir: ahí la migración
siempre está aplicada.

### Cuándo NO se puede

Cinco casos. Los primeros dos son de seguridad, los otros tres de corrección:

1. **Si el camino viejo escribe mal, no solo escribe menos.** Acá el viejo hace
   algo correcto y más pobre —arranca la sesión sin hora de llegada—, y eso es
   lo que lo hace aceptable. Si el camino viejo guardara un dato equivocado,
   caer en silencio sería peor que fallar de entrada: nadie se entera, y lo que
   queda mal en la base queda mal para siempre.

2. **Si la llamada no es idempotente y el error puede venir de ADENTRO de la
   función.** Acá funciona porque `PGRST202` lo tira PostgREST *antes* de
   ejecutar nada: no se escribió una fila. Si el error viniera de adentro
   —después de haber insertado algo— el reintento duplicaría la escritura.
   Antes de reintentar hay que poder afirmar que el primer intento no tocó
   nada.

3. **Si el error no se distingue.** El patrón necesita un código propio y
   específico. Con un 500 genérico, o con una violación de restricción, no se
   sabe si falló por la firma o por otra cosa, y reintentar a ciegas es
   exactamente el caso 2.

4. **Si el cambio es destructivo.** Agregar una columna o un parámetro con
   `default` es aditivo y el camino viejo sigue funcionando. Borrar o renombrar
   una columna, o poner un `not null` sin `default`, rompe al código viejo: ahí
   el orden es al revés —**deploy primero, migración después**— y la ventana no
   se puede tapar con una vuelta atrás, porque no hay a qué volver.

5. **Si lo que falta es corrección y no una función.** Cuando el código nuevo
   necesita la migración para estar bien —no para tener una capacidad de más—
   la vuelta atrás está tapando un problema en vez de resolverlo.

---

## El schema y las migraciones se separan solos

**Nadie había comprobado nunca que `schema.sql` desde cero produzca la misma
base que el schema original más las migraciones**, y son diecisiete. La
promesa del repo —"en una base nueva no hace falta ninguna"— era una promesa
sin prueba. Cuando se probó, había una diferencia: `hoy_uy()` seguía viva en
producción porque la migración 13 la reemplazó y **nunca la dropeó**.
→ **Regla:** una migración que reemplaza una función tiene que **dropear la
vieja**. Y `npm run test:db` corre `test-deriva.mjs`, que levanta las dos
bases en PGlite y las compara entera: columnas, tipos, restricciones, índices,
funciones, políticas, permisos, triggers y las filas del catálogo.

**Y las dos salen del repo**, así que si PRODUCCIÓN se separó de las dos,
ninguna se entera. Las migraciones se corren pegando SQL a mano en el SQL
Editor, que es justo donde se pierde un bloque sin que nadie lo note.
→ **Regla:** `npm run test:conexion` le pide a la base real su propio retrato
(`retrato_del_schema()`) y lo compara contra el de una base levantada solo con
`schema.sql`. La consulta vive **en la base** y no en los tests: si estuviera
duplicada en los dos lados tendríamos exactamente el problema que estos tests
persiguen, una capa más arriba.

**La primera vez que miró producción encontró un secreto.** En producción hay
un trigger `sugerencia-nueva` sobre `feedback` que no está en el repo: lo creó
Supabase al armar el webhook de sugerencias desde el panel, y **su definición
lleva la service_role key en texto plano**, más el header `x-ascent-secreto`.
El retrato devolvía `action_statement` tal cual y estaba otorgado a `anon`, así
que cualquiera con la anon key —que viaja en el bundle del navegador, es
pública por diseño— podía pedirlo y llevarse la llave que saltea toda la RLS.
→ **Regla:** el retrato devuelve **nombres en claro y todo el contenido
hasheado** — cuerpos de funciones y de triggers, defaults de columnas,
expresiones de restricciones, definiciones de índices, el `using` y el `with
check` de cada política, y las filas del catálogo de ejercicios en un solo
hash. Anotar el objeto que filtró en una lista de excepciones tapa ESE caso; el
próximo objeto que alguien cree desde el panel con un secreto adentro vuelve a
filtrar por el campo que quedó en claro. Un md5 distinto delata el cambio
igual, y el nombre alcanza para saber dónde ir a mirar. Queda en claro solo lo
que no es texto libre y sí importa leer: tipos, `not null`, `prosecdef`, la
volatilidad, el comando de cada política y quién tiene cada permiso.

Y de paso: **lo que crea el panel de Supabase no pasa por ninguna migración**,
así que es exactamente lo que este test existe para encontrar. Lo que vive solo
en producción a propósito se anota en `SOLO_EN_PRODUCCION`, con el motivo.

**Un retrato de la base viva no se le da a un anónimo**, aunque hoy todo lo que
devuelva esté publicado en GitHub. Refleja producción, no el repo —esa es la
diferencia entera—, y las políticas de RLS legibles por máquina y siempre al
día son un mapa de cómo funciona la seguridad.
→ **Regla:** `retrato_del_schema()` es `security definer`, con `search_path`
fijo, sin EXECUTE para `public` ni para `anon`, y `test:conexion` inicia sesión
con la cuenta de prueba (`CONEXION_EMAIL` / `CONEXION_PASSWORD` en
`.env.local`).

**Un grant a `anon` se ve igual que una función cerrada** si nadie mira los
permisos. El retrato original comparaba tablas, columnas, funciones y
políticas, pero no **quién puede ejecutar qué** — justo el agujero que lo
estrenó. Apenas se agregó el tema encontró una segunda diferencia real:
`tope_calendario()` estaba otorgada a mano en la migración 13 y no en
`schema.sql`.
→ **Regla:** el tema `permisos de función` sale de `aclexplode`, con
`coalesce(proacl, acldefault(...))` porque el caso peor es la función que nadie
tocó: `proacl` viene en NULL y el permiso por omisión de Postgres es EXECUTE
para PUBLIC.

**Y la lista de temas no se escribe a mano.** `test-deriva` los tenía
hardcodeados y el tema nuevo no se comparó: pasó en verde sin mirarlo.
→ **Regla:** los temas salen de la unión de lo que devuelven las dos bases.
Una lista fija deja pasar en silencio lo que nadie agregó a la lista.

Dos cosas que hicieron ruido al armarlo y conviene no volver a pisar:

- **Las migraciones NO son idempotentes contra un schema más nuevo.** El
  primer intento fue aplicarlas sobre el schema de hoy y la 09 revienta con
  "cannot remove parameter defaults", porque la 13 ya le cambió el default a
  esa función. Hay que reproducir la historia desde el schema original, que
  sale de git.
- **El fin de línea y los comentarios generan falsos positivos.** El archivo
  en disco viene con CRLF y `git show` con LF, así que el md5 del cuerpo de
  cada función daba distinto y el test denunciaba deriva en las treinta. Se
  normaliza el salto de línea, se sacan los comentarios y se colapsan los
  espacios: lo que importa es que las dos bases se COMPORTEN igual, no que la
  prosa coincida.
- **El NOT NULL cambió de lugar entre versiones de Postgres.** Desde PG 17
  tiene fila propia en `pg_constraint` y en la versión de Supabase todavía no,
  así que la primera corrida denunció 66 restricciones "faltantes" que estaban
  las dos veces. Se filtra `contype <> 'n'`: el NOT NULL ya se compara arriba,
  en `columnas`.

---

## Tests que mienten según la hora

**Dos secciones probaban la guarda del cambio de zona con Montevideo → Tokio**,
que son doce horas. Buena parte de la jornada las dos zonas caen en el MISMO
día del calendario, y ahí mover la zona no da ningún día que ganar: no hay nada
que bloquear, no queda pendiente, y lo que sigue no prueba nada. El test pasaba
en verde media vuelta al reloj y se caía la otra media, con un error de clave
duplicada que no tenía nada que ver.
→ **Regla:** cuando un test depende de que dos zonas caigan en días distintos,
el par tiene que hacerlo **a cualquier hora**. Midway (UTC−11) y Kiritimati
(UTC+14) están a veinticinco horas: no pueden coincidir nunca. Y el helper que
prepara el estado **comprueba que quedó preparado** (`bloqueó y dejó un
pendiente`) en vez de dejar que la falla aparezca diez líneas más abajo,
disfrazada de otra cosa.

---

## Credenciales

**Las claves de las cuentas de prueba estuvieron en `spec/estado.md`**, en un
repo público, mientras el trabajo de la semana era justamente cerrarle el
retrato de la base a los anónimos. "Solo para autenticados" no vale contra
alguien que lee el repo.
→ **Regla:** en el repo va el **nombre de la variable**, nunca el valor. Las
claves viven en `.env.local`. Y la clave que el e2e le pone a sus cuentas
descartables sale de `randomBytes`, no del sello de fecha y hora, que se
adivina leyendo el archivo. Las que estuvieron publicadas quedan en el
historial de git para siempre: **rotarlas es la única salida**, borrar la línea
no alcanza.

---

## Verificar el deploy, no deducirlo

**Antes de una migración con orden invertido hay que saber si producción ya
sirve el cliente nuevo, y deducirlo falla callado.** Las dos formas obvias
dieron respuestas que parecían buenas: el hash de los chunks cambia por el
ENTORNO y no solo por el código, así que "distinto a mi build local" no
significa "viejo"; y buscar `localStorage` en el bundle da lo mismo antes y
después del puerto de almacenamiento, porque el módulo de plataforma queda
empaquetado ahí igual.
→ **Regla, desde el 13/10/2026:** `npm run verificar:deploy` le pregunta al
deploy qué commit es (`/version`, que lee lo que Vercel pone en el entorno) y
lo compara con `HEAD`. Da DESPLEGADO, TODAVÍA VIEJO o NO SUPE MIRAR, y nunca
"no concluyente". **Una verificación que depende de acordarse de prepararla en
cada tanda termina sin verificar nada:** la versión anterior, la de abajo, dio
"no concluyente" tres veces seguidas porque casi ninguna tanda dejaba marca.

*La versión anterior (hasta el 13/10):* entraba con un navegador real y miraba
una MARCA. Hay dos clases y no siempre sirve la misma: algo que el cliente viejo
mandaba en un RPC —solo si ese RPC sale al abrir la app— o un texto que solo
existe en el cliente nuevo. La 23 necesitó la segunda: agrega un parámetro a
`registrar_dia`, que se llama recién cuando alguien registra un día. La sonda
también falla si no llegó a mirar nada: silencio no es éxito.

---

## Documentar no alcanza

**`\b` adentro de un template literal mordió TRES veces**, la última dentro
del chequeo que existe para cazar esta familia. Estaba anotado acá desde la
primera, con la regla escrita y todo, y se volvió a escribir mal igual.
→ **Regla:** el error tiene que ser **imposible**, no estar avisado.
`bordeDePalabra()` en `supabase/utiles.mjs` arma el patrón concatenando —donde
`'\\b'` es inequívoco— y la sección 36 de `test:db` recorre `src/` y
`supabase/` y falla si aparece un `\b` suelto adentro de un backtick. Se
recorre carácter por carácter y no con un regex, porque hay que saber si se
está adentro de un backtick y eso un regex no lo sabe.

Es la lección general: cuando algo se repite habiendo estado documentado, lo
que falta no es más documentación.

**Y el `window.dispatchEvent` no necesitaba un puerto: necesitaba desaparecer.**
El aviso de sesión viajaba por `window`, que en Expo no existe. Un emisor en
memoria (`src/plataforma/eventos.ts`) hace exactamente lo mismo —los oyentes
están en el mismo proceso— así que en vez de un puerto con dos
implementaciones, el problema se fue.
→ **Regla:** antes de armar un puerto, mirar si la dependencia de plataforma
era necesaria. El de `ascent:instalable` SÍ se queda en `window`, y por el
motivo contrario: `beforeinstallprompt` es del navegador y la sección Instalar
entera desaparece al migrar.

---

## Lo escrito dos veces

**Hay reglas que corren en SQL y en el cliente a la vez**, porque la pantalla
no puede pedir un viaje de red por tecla: el 1RM, el número de rango, los
nombres de los planetas y qué descansos rigen en una fecha. Nada avisa cuando
una de las dos copias se toca sola.
→ **Regla:** todas viven en `src/lib/reglas.ts`, que **no importa nada** para
que Node pueda cargarlo, y la sección 26 de `test:db` corre las dos contra los
mismos valores. Si le agregás un import a ese archivo, el test deja de poder
cargarlo y la red se cae sin hacer ruido.

**Un mismo hecho guardado en dos tablas: "está entrenando" (12 y 13/10/2026).**
La sesión ya decía cuándo empieza y cuándo termina un entrenamiento, pero
"Entrenando ahora" salía de otra tabla, `en_el_gimnasio`, con una marca de dos
horas que ponía también el vigilante con solo estar adentro del radio del
gimnasio. Las dos se separaron solas: aparecía entrenando quien había terminado
hacía dos horas y quien vivía al lado. Es la misma forma que el planeta, el
rango y el peso propuesto.

*La evidencia, de la base real (consultas del humano, 13/10/2026, antes de
aplicar la 72):* sesiones corriendo en toda la base, **cero**. Filas en
`en_el_gimnasio`, **tres, las tres sin sesión**:
- `valentinossj100`: marcada por primera vez el 7/10, última marca el 13/10 a
  las 15:50, **vigente** — figuraba entrenando en ese momento, sin sesión;
- `jererossano`: última marca el 12/10 a las 21:25 — es el amigo que el humano
  vio "entrenando" a las 21;
- `marrconndee`: última marca el 9/10 a las 19:19.
Ninguna de las tres personas estaba entrenando. No es una explicación
probable: es lo que había en la tabla.
→ **Regla:** un hecho, una tabla. Desde la migración 72 `entrenando_ahora` lee
`sesiones` y la otra tabla no existe. Y **no se inventa una señal que el
teléfono no puede dar**: con la pantalla bloqueada iOS congela la app, así que
no hay "sigo acá" posible; lo único que hay es la última serie. La primera
versión de la 72 pedía esa señal y habría borrado de la lista a quien entrena
con el teléfono en el bolsillo; la frenó el humano antes de pegarla.

**La base juzga la sesión con lo que le llegó, y el teléfono le preguntaba con
cosas sin subir (13/10/2026).** Cuatro bugs de señal mala eran el mismo:
preguntar si la sesión sigue viva (`mi_sesion`), abrir Stats
(`resumen_sesiones`), iniciar otra o adoptar la que devuelve la base, todo con
series de esa sesión todavía en la cola. La base cerraba en el minuto 3 un
entrenamiento de 47, o devolvía un conteo viejo que el toque siguiente daba por
bueno. `terminar` ya lo miraba desde el 15/9; los demás no.
→ **Regla:** mientras `quedaDeLaSesion(id)` (`compartido/cola.ts`) diga que hay
escrituras de una sesión sin subir, no se le pregunta a la base nada que la
haga juzgar esa sesión, ni se adopta lo que conteste de ella. `test:db` (208)
corre el hook de verdad en cada caso, y falla si algún archivo de la app llama
a `mi_sesion` o `resumen_sesiones` sin esa guarda al lado.

**No saber no es lo mismo que no haber (13/10/2026).** Una lectura que falla
por la señal volvía vacía y se tomaba por "no hay": la hoja de un día entrenado
decía "Sin registrar" y ofrecía el botón que lo borraba de verdad; el despertar
al llegar al gimnasio tomaba "no pude saber quién soy" por "no hay sesión" y no
dejaba ni rastro.
→ **Regla:** de cada lectura que decide algo se mira el `error`. Si falló, no
hay respuesta: no se arma un resumen, no se ofrece corregir, y lo que había
que hacer queda pendiente para reintentarlo (`reintentarLlegadaPendiente`).

**La respuesta que se pierde no es un "no entró" (13/10/2026).** Sin señal una
escritura puede llegar y su respuesta no: la app dice "no se guardó", se toca
de nuevo, y quedaban dos marcas de fuerza iguales o dos fotos del mismo día.
→ **Regla:** toda escritura que se puede reintentar tiene que poder repetirse
sin duplicar: o es idempotente (un nombre de archivo que no cambia entre
intentos, `upsert`), o mira antes si ya está (`guardarMarcaUnaVez`). Y lo que
son dos pedidos que tienen que entrar juntos va en UNA función de la base
(`corregir_dia`), no en dos viajes.

---

## Lo que solo se ve mirando

Estas dos vivieron varias tandas en la app, con los tests en verde, porque
**nadie miraba la pantalla**: el panel de preview del entorno se colgaba y el
QA visual quedaba pendiente. Las encontró la primera corrida de
`npm run capturas`.

**Una letra de más y la sección entera no existe.** `estandares.ts` filtraba
por sexo con `'M'`/`'F'` y la base guarda `'m'`/`'f'` (el check de
`profiles.sexo`). El bloque "Dónde estoy" no se dibujaba nunca: sin error, sin
warning, sin hueco — la condición daba falso y no había nada. Los tests
pasaban porque llamaban a la función con `'M'` directamente.
→ **Regla:** cuando el cliente compara contra un valor que decide la base, el
test tiene que traer el valor **de la base**, no repetirlo.

**Y no era un caso, era una familia.** Hay ocho `check (... in (...))` en el
schema —visibilidad de fotos, unidad de peso, estados de amistad, de reto y de
sesión, tipo de feedback, sexo— más los ids del catálogo de ejercicios. Todos
tenían su copia en el cliente y ninguno estaba comprobado contra nada.
→ **Regla:** las listas viven en `src/lib/tipos.ts`, como **valores** y no solo
como tipos —un tipo se borra al compilar y no se puede comparar contra la
base—, y los tipos se derivan de ellas. La sección 33 de `test:db` le pregunta
a Postgres qué acepta cada check y lo compara. Los módulos que no pueden
importar nada (`dias.ts`, `estandares.ts`) **exportan su literal** para que la
sección 33 lo pinee igual.

Dos detalles del que lo escriba:

- Postgres **no** guarda el `in (...)` que uno tipeó: lo normaliza a
  `= ANY (ARRAY['a'::text, 'b'::text])`. Buscar `IN (` en `pg_get_constraintdef`
  no encuentra nada y el test pasa en verde sin comparar nada.
- Adentro de un template literal, `` `` `` es el carácter de **retroceso**,
  no el borde de palabra del regex. `` new RegExp(`${col}`) `` busca un
  byte 0x08. Van dos barras.

**Un saliente más grande que el margen no es un saliente, es un recorte.** Los
títulos salen del margen izquierdo a propósito (§19.1), con
`margin-left: calc(var(--sangria) * -1)`. Pero `--sangria` era 32px y el margen
lateral de `.pantalla` 20px, así que cada título quedaba 12px afuera de la
pantalla: "STATS" se leía "TATS", en todas las pantallas de la app.
→ **Regla (corregida):** el saliente tiene su propia variable, `--saliente`,
y tiene que ser **menor** que `--sangria`. Y `capturas` ahora mide lo que queda
en x negativo, porque **`scrollWidth` no lo ve**: lo que se va por la izquierda
se recorta y el documento ni se entera. La comprobación de overflow que había
solo miraba la derecha y esto le pasó por al lado.

**La primera regla estaba mal, y estuvo mal seis tandas.** Decir "el saliente y
el margen salen de la MISMA variable" arregla el recorte y crea otro problema:
con saliente igual a margen, los títulos quedan en **x = 0 exacto**, pegados al
borde de la pantalla, sin un píxel de aire. Eso es lo que se veía en Stats, El
año, Sesiones, Álbum y Ranking. Y la foto de perfil de `/yo` nunca se enteró
de la regla: se quedó con `-32px` a mano y siguió cortada todo ese tiempo.
→ **Regla:** una variable propia, `--saliente: 10px`, menor que la sangría, y
**todos** los que se salen la usan — títulos, número de racha y foto de `/yo`.
→ **Y lo que esto enseña de los tests:** la guarda de `capturas` mide `x < 0`,
así que un título en `x = 0` le pasa por al lado y da verde. Un test que busca
"se sale" no encuentra "no respira": son dos cosas distintas, y la segunda solo
la ve un ojo.

**Una herramienta de verificación que no verifica es peor que no tenerla.**
`capturas` sacaba la foto de donde hubiera caído el navegador. `page.goto`
resuelve igual de contento si el middleware te rebotó a `/login`, así que la
herramienta fotografiaba la pantalla de entrada, la guardaba como
`movil-album.png` y la contaba como capturada. Cuatro capturas de una corrida
eran el mismo PNG del login, byte por byte, y el informe decía "sin problemas".
Se descubrió **abriendo los archivos**, no leyendo el informe.
→ **Regla:** después de navegar, comprobar que la página es la que se pidió.
→ **Y la comprobación que más engaño destapa por línea escrita:** si dos
salidas que tienen que ser distintas salen **idénticas**, algo se
fotografió dos veces. No sabe nada del dominio y encontró dos bugs de una — el
rebote al login, y un `previo` que no abría el desplegable y repetía la
pantalla anterior.

**El arreglo de la cascada era la causa de la cascada.** Cuando una pantalla se
caía por timeout, la siguiente moría con "interrupted by another navigation", y
la siguiente, y la siguiente: una pantalla lenta se llevaba cinco. La
recuperación era mandar la página a `about:blank`… que es dejar OTRA navegación
en vuelo. Se había afinado el `waitUntil` para que fuera más rápida, lo que
esconde el problema en vez de sacarlo.
→ **Regla:** para salir de un estado roto, **tirarlo y hacer uno nuevo**, no
navegarlo a otro lado. `page.close()` + `contexto.newPage()` no deja nada en
vuelo, y la sesión aguanta porque las cookies son del contexto, no de la
página.

**`if (existe) hacelo` es una forma de no hacer nada en silencio.** El paso que
abre "Cómo se compara" contaba el botón y, si daba cero, seguía de largo. No
era que el botón no estuviera: era que **todavía** no estaba, porque Ajustes
pide el perfil antes de dibujar nada, y los 3,5 s de espera fija eran una
apuesta.
→ **Regla:** esperar la condición, no dormir un rato y mirar. Y si el paso
previo no pudo hacer lo suyo, que **devuelva el problema**, no `undefined`.

**Lo que flota sin ocupar lugar tapa lo que muevas debajo (2/11).** El globo del +
tiene alto cero y mide 46 px hacia abajo. «Terminar» era un sólido con el centro
más abajo que eso; al volverlo un enlace pegado al +, quedó debajo del globo, y una
cuenta nueva no podía tocarlo hasta cerrarlo. Lo cazaron dos sondas viejas que
tocaban «Terminar» con el globo prendido, entre otras nueve que sí estaban
desactualizadas.
→ **Regla:** después de un cambio de diseño, mirar por qué falla cada sonda antes
de actualizarla. Una que se traba tocando un botón suele ser un bug.

**Lo que se mide contra el motor tiene que esperar a que el motor se vea (3/11).**
Recargada, la vista web tarda de 6 a 10 s en volver a dibujar el motor, y
`probar-contraste` medía Inicio a los 3,5 s: contra el fondo liso, sin planeta. No se
sabe desde cuándo. Lo delató una foto sin estrellas, no una sonda. Rota la placa de
«Anotar peso», la sonda vieja pasaba en verde y la nueva la caza a 1,32:1 sobre el
anillo del agujero negro.
→ **Regla:** antes de medir sobre el motor, esperar a que el lienzo esté entero
(`esperarElMotor`), y mirar una foto de lo que se midió: tiene que verse el cuerpo.

**Las OTA de la 10 salían sin la configuración de Supabase (3/11).** Desde el 23/10
casi todas fallaban al arrancar, y el teléfono volvía a lo anterior para siempre:
expo-updates no reintenta una OTA que falló. Primero se culpó a recargar con la app
en el fondo y se cambió a aplicarla al volver (`nucleo/actualizacion.ts`). La causa
era otra: la OTA de la 10 se exporta desde una copia de la rama sin el commit del
Swift, y esa copia no tiene `movil/.env`, que git no lleva. El paquete salía sin la
dirección ni la llave, y `movil/src/supabase.ts` corta al arrancar. Se vio bajando
del servidor de actualizaciones el paquete que reparte a cada huella: el de la 7
(exportado desde `main`) traía la dirección; el de la 10, el «Faltan
EXPO_PUBLIC_SUPABASE_URL». Que las anteriores salieran igual es deducción: salían de
la misma copia.
→ **Regla:** `revisarPaquete` no deja subir un paquete sin la dirección y la llave, y
toda copia de la que se publica lleva `movil/.env`. Publicada no quiere decir que
llegó: bajar el paquete que reparte el servidor y mirar `update:insights` antes de
decirlo.

**El teléfono se reiniciaba al deslizar entre pestañas (3/11).** Con el desenfoque
afuera no se volvió a apagar (lo contó el dueño el 5/11): la causa la confirma el uso,
no un registro del teléfono.
El primer día que la vuelta grande llegó de verdad a la 10: a veces, deslizando,
la pantalla se apagaba y volvía la de bloqueo. Eso no es la app cayéndose (volvería
al inicio del teléfono): se cayó el compositor de iOS. Desde la app no queda
rastro, ni en `errores_js` ni en `update:insights`. Lo más nuevo y lo más pesado que
le llegaba al compositor era el desenfoque de la barra: un `UIVisualEffectView`
recortado por un círculo de unos 1750 pt (cuatro pantallas de ancho) para que su
borde fuera el arco. Se sacó (`ArcoDeLaBarra.tsx`): lo de abajo del arco va oscuro,
con un degradado de SVG. Lo que lo confirmaría es un `backboardd-…` o un
`JetsamEvent-…` en Datos de análisis del teléfono.
→ **Regla:** nada que necesite al compositor de iOS más grande que la pantalla, y
lo visual nuevo se mira en un iPhone antes de la tienda: la web no tiene compositor
que se caiga.

**Una escena soltada mientras three la sondeaba (5/11).** Con la extensión de
compilación en paralelo (la web y la vista web; el iPhone no la tiene y compila de
una, ver el arreglo del 27/9), `compileAsync` sigue sondeando los programas después
de dibujar. Si llega otro cambio de fondo en esa ventana —al subir de rango vienen
dos seguidos— `soltar()` les borraba los programas y `checkMaterialsReady` tiraba
en el aire: un error en la consola en producción, la pantalla roja en desarrollo.
Lo destapó `test:real` cuando la vista web se puso más lenta: sin arreglo falló 4
de 5 corridas.
→ **Regla:** lo de three que todavía se está usando no se suelta: `soltar()` corta
todo menos los materiales, que se van cuando el sondeo termina (`sondeando`).

---

---

## El publicador no se llama sin orden (14/10/2026)

**Regla:** `supabase/publicar-ota.mjs` no se ejecuta nunca sin una orden
explícita del humano para ESA publicación: ni en simulacro (`--simular`), ni
"de prueba", ni para mirar qué contesta.

Por qué: el 14/10, para revisar una salida, se escribió un comando que volvía a
llamarlo con el mensaje "x" contra `telefono`. Se cortó antes de subir y EAS
confirmó que no salió nada, pero salió de pura suerte: el corte llegó antes que
la subida. Una OTA a `store` llega a todas las cuentas en minutos.

## Apagar los avisos push sin tocar nada más (migración 77)

El aviso de "te quieren agregar" lo manda un disparador en la tabla de
amistades, o sea en el camino de crear una solicitud. Está protegido (si el
aviso falla, la solicitud se crea igual, y hay test), pero si alguien no puede
agregar a un amigo, esto lo descarta en un minuto. Se pega en el SQL Editor.
Apaga los dos avisos (amistad y unirse) y no cambia nada más: ni datos, ni
funciones, ni tokens. La sección 224 de `test:db` corre exactamente estas líneas.

```sql
-- APAGAR LOS AVISOS PUSH
alter table public.friendships disable trigger friendships_avisar;
alter table public.entrenos_compartidos disable trigger entrenos_avisar;
```

```sql
-- PRENDERLOS DE NUEVO
alter table public.friendships enable trigger friendships_avisar;
alter table public.entrenos_compartidos enable trigger entrenos_avisar;
```

## Build y entorno

**Las `NEXT_PUBLIC_*` se incrustan al COMPILAR.** Cambiarlas en Vercel no
cambia nada hasta que se vuelve a desplegar, y todo lo que llevan viaja al
navegador.
→ **Regla:** ahí nunca va un secreto, y después de tocarlas hay que
redesplegar. Ver `src/lib/supabase/client.ts`.

**OneDrive corrompe la caché de `.next`.** Sincroniza los miles de temporales
que Next escribe mientras los escribe: `Cannot find module './543.js'`,
`EINVAL readlink`. Se arreglaba borrando `.next` y volvía a pasar.
→ **Regla:** el proyecto vive fuera de OneDrive (`C:\Users\agusc\ascent`). Si
esos errores reaparecen ahí, es otra cosa.

**`npm run build` con el dev server prendido corrompe `.next`.** Comparten
carpeta. `npm run capturas` levanta su propio `next dev` y caía en lo mismo, así
que corre con `NEXT_DIST_DIR=.next-capturas` y su propio puerto: se puede correr
con el dev server prendido sin tocarle nada.
→ **Regla:** apagar el dev server antes de buildear. Siempre.

**Un `spawn` de taskkill antes de `process.exit()` no llega a correr.** El
script de capturas mataba el dev server con la versión asíncrona y salía en la
línea siguiente: el proceso padre se moría antes, el server quedaba vivo
ocupando el puerto, y la corrida siguiente le habló a ESE servidor —viejo, con
otra carpeta— y se colgó.
→ **Regla:** matar con `spawnSync`, y comprobar que el puerto esté libre antes
de arrancar en vez de dejar que Next se corra solo a otro.

**Una captura de página completa dibuja los elementos `fixed` en el medio.** La
nav y el logo flotante quedaban estampados sobre el contenido —la primera
corrida se comió el número de DOTS— porque `fullPage` estira el alto y lo
`fixed` se queda pegado a la ventana.
→ **Regla:** para la foto larga se los **esconde** (`visibility: hidden`), que
es la única maniobra que no puede mover nada: `fixed` está fuera del flujo, así
que sacarlo no relayoutea la página. Y aparte va una foto del tamaño de la
ventana con todo puesto.

Las otras dos formas se probaron y salieron peor, así que no volver a
intentarlas: con `position: static` cada uno cae donde lo puso el DOM y el logo
terminaba encima del DOTS igual; con `absolute` + `bottom: 0` cae en el medio,
porque se resuelve contra un ancestro del alto de la ventana; y moverlos al
final del `body` **rompió el layout entero** —media pantalla en blanco—, porque
reparentar saca al elemento de donde React lo espera.

**Un `create function` deja EXECUTE a `public`, y `security definer` lo vuelve
grave.** La migración 27 creaba dos funciones nuevas y solo hacía `grant execute
… to authenticated`. Eso NO le saca el permiso a nadie: Postgres se lo da a
`public` por omisión, así que las dos quedaban llamables por `anon` — y las dos
son `security definer`, o sea que corren con los permisos del dueño. Las dos
chequeaban `auth.uid()` y no habrían devuelto nada, pero el que se apoya en eso
es el próximo que agregue una función y se olvide del chequeo.
→ **Regla:** toda función nueva lleva `revoke … from public, anon` ANTES del
`grant`. Lo encontró `test-deriva` comparando la migración contra `schema.sql`,
que es exactamente para lo que está.

**Dos scripts de Playwright contra la misma cuenta al mismo tiempo se pisan.**
Corrí `capturas` y un script suelto en paralelo, los dos entrando con el mismo
usuario. El segundo se colgó 180 s en el login. Las sesiones de Supabase rotan
el refresh token, y dos clientes rotándolo a la vez se invalidan entre ellos.
→ **Regla:** los recorridos de prueba van de a uno. Si hace falta paralelo, cada
uno con su propio usuario descartable, como hace `simular-cuatro-semanas`.

**Cada script que compila necesita SU carpeta en `.gitignore`.** `probar-exif`
buildeaba en `.next-exif` para poder correr con el dev server prendido, y como
esa carpeta no estaba ignorada, un `git add -A` se llevó el build entero adentro
del commit.
→ **Regla:** script nuevo que compile ⇒ su `NEXT_DIST_DIR` va al `.gitignore` en
el mismo commit.

**Una clase CSS de una sola palabra es de todos.** `.descanso` era la PANTALLA
completa del temporizador —`position: fixed`, `inset: 0`, `z-index: 40`, su
degradado— y al mismo tiempo se usaba como estado en `.cal-dia.descanso` y
`.tira-punto.descanso`. El día que le puse `class="descanso"` a un cuadradito de
12 px de una leyenda, ese cuadradito se llevó puesto el overlay entero y salió
como una mancha gigante en el medio de la pantalla. Medido: 56×52 px donde
tenía que haber 12×12.

Y estaba latente desde antes: un día de descanso en el calendario venía
heredando de esa regla el fondo, el z-index y el padding. No se veía porque son
días raros y `.cal-dia.descanso` le ganaba en las dos propiedades que sí
declaraba.
→ **Regla:** lo que es una pantalla lleva nombre de pantalla
(`.pantalla-descanso`). Lo que es un estado va SIEMPRE prefijado por su
elemento (`.cal-hecho`, no `.hecho`). Una palabra suelta como clase es una
colisión esperando el momento.

**Y pasó otra vez, con `.marca`.** Era el nombre de la app arriba de las
pantallas de entrada —centrado, en mayúsculas, medio em de espaciado, 44 px de
aire abajo— y al mismo tiempo cada fila de "Mis marcas" de fuerza. Resultado:
la lista de pesos levantados se veía como cuatro logotipos apilados, con un
agujero de 44 px entre uno y otro. Nadie lo escribió mal: las dos veces la
palabra era la correcta para lo suyo.
→ **Regla, ahora con dos casos:** antes de usar una palabra sola como clase,
buscarla en `globals.css`. Si ya está, el nombre nuevo lleva su contexto
(`.marca-app` contra `.marca`).

**Los andamios se quedan.** Un comentario que dice "esto es provisorio, se saca
cuando llegue X" no saca nada: dentro de dos meses sigue ahí y ya nadie se
acuerda de que era provisorio. El caso que lo estrenó: Inicio nativo NOMBRA el
rango en texto —algo que la app en web no hace nunca, porque descubrir en qué
te convertiste es la recompensa del juego— porque el motor todavía no está
portado.
→ **Regla:** un andamio va en el registro de la sección 62 de `test:db`, con
tres cosas: **dónde** está (una marca que se puede buscar en el archivo), **qué
lo mata** (una condición ejecutable, no una intención) y **cuándo se vence
igual**. El test falla por cualquiera de las tres, incluido el caso de borrar
el código y dejar la entrada. Renovar la fecha es una decisión legítima; lo que
no puede es pasar sola.

**El `listo` de una captura se espera ANTES del `previo`.** Le puse
`.calendario` a un paso cuyo `previo` es justamente el clic que crea el
calendario: sesenta segundos esperando algo imposible y la captura salteada, en
silencio. Me hizo buscarle la culpa a la app un buen rato.
→ **Regla:** `listo` tiene que existir apenas carga la ruta. Lo que aparece
después del clic se comprueba en el `previo`, no ahí.

**El timestamp de `requestAnimationFrame` puede ser ANTERIOR al
`performance.now()` de un instante antes.** Es el tiempo del COMIENZO del
cuadro, no el del momento en que corre el callback. Medido acá: el primer
cuadro llegaba con t = -3 ms.

Costó tres tandas de capturas. El pulso del día calculaba su altura como
`t / subida`, así que con t negativo salía **negativa**: el objeto se
oscurecía un 2% en vez de brillar. Y como la condición de seguir era
`altura > 0`, el bucle se cortaba en el primer cuadro y lo dejaba apagado para
siempre. El pulso existía, llegaba al motor —probado con una marca de
performance— y hacía exactamente lo contrario de lo que decía hacer.
→ **Regla:** acotar el tiempo con `Math.max(0, …)` en el callback, y decidir si
la animación sigue **por el tiempo, nunca por el valor**: el valor vale 0 en el
primer cuadro Y en el último, así que como condición confunde el arranque con
el final. Y la curva va a una función pura, aparte del bucle, donde se puede
probar con números.

**El peso de un PNG no mide brillo.** Comparé capturas por `length` dos veces
para saber si algo se había iluminado, y las dos veces me dio al revés: una
imagen más brillante puede comprimir mejor o peor según el ruido. Y el
`drawImage` de un canvas de WebGL devuelve negro sin `preserveDrawingBuffer`.
→ **Regla:** para medir brillo, la captura de Playwright vuelve al navegador
como `data:` URL, se dibuja en un canvas 2D y se promedian los píxeles. Y
siempre contra una **referencia de deriva**: dos tomas seguidas SIN el efecto,
para saber cuánto se mueve la escena sola.

**Una animación de medio segundo no se puede fotografiar disparándola y
sacando la foto.** `page.screenshot()` tarda más que el efecto.
→ **Regla:** mantenerla encendida —volver a dispararla cada 120 ms— durante la
captura, y soltarla para la foto de control.

**Recortar un bloque de código por índices se lleva lo que había en el medio.**
Al mudar el vigilante del gimnasio fuera de Inicio corté desde `const vigilar`
hasta el final del efecto del intervalo, y en ese rango vivía también el efecto
que detecta "el día entró solo". Quedó una tanda entera con `llegadaNueva`
declarado, usado en el render y **nunca puesto en true**: el mensaje no aparecía
nunca y nadie se enteró.

Ni el compilador ni los tests lo agarran — la variable existe, se usa, y el
booleano en false es un estado legítimo.
→ **Regla:** después de recortar por índices, buscar cada `useState` que quedó y
comprobar que algo todavía lo escribe. `grep -n "setX(" archivo` y ver que haya
más de la declaración.

**Una animación puede quedar colgada del camino que nadie usa.** La animación de
registrar el día se disparaba solo desde la hoja de "Registrar día". En un día
de gimnasio de verdad el día entra por ubicación, así que el momento que se
construyó no ocurría justo los días que importan.
→ **Regla:** cuando algo se dispara "al pasar X", listar TODOS los caminos por
los que X puede pasar. Acá eran dos y estaba enganchado al menos frecuente.

**Un componente que devuelve `null` mientras carga empuja todo lo de abajo
cuando aparece.** `Fondo` esperaba a leer la preferencia del almacenamiento
antes de dibujarse — parecía prolijo, evitaba mostrar una opción y corregirla.
El costo real: la sección aparecía tarde y desplazaba el resto de Ajustes. En
una pantalla llena de plegables eso significa apuntar a uno y tocar otro.

Lo agarró `capturas`, que no pudo hacer clic en "Cómo se compara" —el elemento
estaba visible pero se le movía debajo del cursor, y Playwright espera a que
esté quieto—. Ningún test de lógica lo habría visto.
→ **Regla:** un bloque que va a estar ahí se dibuja desde el primer cuadro, con
su estado vacío adentro. Reservar el lugar es parte de renderizar. `null`
mientras carga solo vale para lo que puede no existir nunca.

**El navegador sin cabeza corre `requestAnimationFrame` a un cuadro por
segundo.** Medido en la sonda de la ventana de vidas: **3 cuadros en 3641 ms**.
O sea que ninguna captura de pantalla puede ver una animación: dos fotos
separadas por un segundo devuelven la misma imagen, y esa imagen es un cuadro
cualquiera. La primera versión del gesto mandaba cada partícula en una dirección
al azar —se veía como la misma nube un poco más grande, no como algo que se
rompe— y las capturas no lo dijeron. Lo dijo mirar los números.

Es la misma trampa que ya había dejado pasar el bug del pulso ("tres tandas de
capturas no encontraron eso").
→ **Regla:** de una animación, `capturas` prueba que MONTÓ y que no tira
errores, nada más. Lo que se mueve se saca a una función pura del tiempo y se
prueba con números: la curva, y también la geometría. Si la cuenta no se puede
probar con números, no está probada.

**`1fr` no es "una parte igual": es `minmax(auto, 1fr)`.** Una columna con `1fr`
nunca se achica más que el contenido mínimo de lo que tiene adentro. En la
grilla de fotos, el pie decía "10 de agosto" y eso no se parte, así que esa
columna crecía: medido, **129 / 102 / 102** en vez de 111 / 111 / 111.

Y eso solo era la mitad. La celda tiene `aspect-ratio: 1`, o sea que su ALTO
sale del ancho de su columna, y el ancho de la columna salía del contenido: el
navegador resuelve esa vuelta y queda inconsistente consigo mismo. Medido: la
grilla declaraba la segunda fila de **147 px** y su propia caja terminaba
**18 px antes** —justo el alto del pie—, así que la última fecha se dibujaba
ENCIMA de los botones de abajo. Eso era "el perfil tiene cosas superpuestas".

Y no se veía con la cuenta de prueba vacía: hacen falta CUATRO fotos, porque
recién ahí hay una segunda fila.
→ **Regla:** en una grilla, `repeat(n, minmax(0, 1fr))` salvo que haya una
razón explícita para lo contrario. Y si adentro hay `aspect-ratio`, no es
opcional: el alto depende del ancho, y el ancho no puede depender del
contenido.

**Una animación de CSS no rompe el movimiento: rompe el layout de sus hijos.**
Los `@keyframes` no se testean —interpola el navegador, no hay cuenta nuestra
que pueda estar mal— pero ya mordieron dos veces, y las dos por lo mismo:
**dónde se aplican**. Un elemento con `transform` (aunque sea la matriz
identidad) o con `will-change: transform` pasa a ser el **bloque contenedor**
de todo `position: fixed` que tenga adentro. Lo fijo deja de estar fijo a la
pantalla y queda fijo a ese elemento.

- `will-change: transform` permanente en `.deslizable`: "Terminar" quedaba en
  y=936, fuera de la pantalla, porque la barra anclada se medía contra la
  pantalla deslizable y no contra la ventana.
- `animation-fill-mode: both` en `.pantalla > *`: al terminar la animación el
  último fotograma (`transform: none` resuelto como identidad) quedaba puesto
  para siempre, y las hojas y el visor —que son `fixed`— se dibujaban mal y los
  clics de `capturas` no llegaban.

Rompieron cosas distintas y no se parecían: una era una posición y la otra un
clic. La causa era la misma.
→ **Regla:** una animación que toca `transform` va con `backwards` (no `both`
ni `forwards`), y `will-change` solo durante el gesto, nunca fijo. Y antes de
animar un contenedor, preguntar si adentro puede haber algo `fixed` —hojas,
barras ancladas, el visor, la ventana del impulso—. Si puede, se anima el hijo
y no el contenedor. Una animación de solo `opacity` no tiene este problema.

## La caza del 15/9/2026

**Cerrar antes de subir lo pendiente.** `confirmar` subía la cola antes de
preguntarle a la base; `terminar` no. Con toda la sesión sin señal —el
subsuelo— y la red volviendo justo al tocar Terminar, la base veía cero
series: la tomaba por un toque sin querer y **borraba el día**, con la sesión
en cascada. Reproducido con la web contra la base real (`test:dos-apps`).
→ **Regla:** toda llamada que decide algo con el estado de la base (cerrar,
preguntar si sigue viva) va DESPUÉS de `vaciar`, y si algo de esa sesión sigue
en la cola, no decide.

**Una respuesta que dice "listo" sin mirar el error.** "Guardar la vida para
después" mostraba "quedó para después" aunque la llamada hubiera fallado; al
cerrar se marcaba vista y, pasados siete días, ya no se podía devolver. La
foto de la nativa: el día entraba, la foto fallaba y la hoja se cerraba igual.
→ **Regla:** una pantalla pasa a "hecho" solo con la respuesta de la base en
la mano. Si falla, se queda donde estaba, con el dato y el aviso.

**Lo guardado en el teléfono no vence solo.** La visita al gimnasio se borraba
recién al ver que te ibas; con la app cerrada al salir, al día siguiente era la
misma visita y el automático no arrancaba nunca más.
→ **Regla:** todo estado del teléfono que describe "algo que está pasando"
lleva un vencimiento, medido con el mismo reloj con que se guardó.

**Una función SECURITY DEFINER con el id de otro.** Las tablas estaban
cerradas; `calcular_racha(id, fecha)`, `descansos_vigentes`, `impulsos_*` y
`son_amigos` no. Con los ids públicos, el calendario de cualquiera se
reconstruía día por día (`probar-privacidad.mjs`, migración 41).
→ **Regla:** una función que recibe `p_user` y lee por encima de la RLS nace
con `revoke ... from public, anon, authenticated`. Si la usa una política, no
se puede cerrar: se acota a que `auth.uid()` sea una de las puntas.

---

## La cuenta probada no es la función probada

El peso recordado por modo (3/10) salió con su prueba en verde y en el teléfono
no proponía nada. La prueba corría la cuenta —`nucleo/pesoRecordado`, pura— y
eso estaba bien. Lo que la usa es `compartido/pesosRecordados`, que para saber de
quién es el historial lee la copia del perfil guardada en el aparato. Esa copia
la escribía la web; **la app nativa no la guardó nunca**. "¿Quién soy?"
contestaba nadie y todo lo demás devolvía vacío, sin un solo error. De paso
estaba muerto el descanso elegido en Ajustes, que lee la misma copia.

Por qué no lo vio nadie: `test:db` solo podía cargar archivos que no importan
nada por alias, o sea la cuenta pura. El archivo del medio —el que junta la
cuenta con el almacenamiento y la base— no se corría en ningún lado.

**La regla:** cuando algo de `compartido/` lee un dato que guardó otro archivo,
la prueba corre ese archivo de verdad con el almacenamiento *como lo deja cada
app*, y mira que las dos apps lo dejen. `supabase/dobles/alias.mjs` resuelve los
alias para eso (sección 175). Y en el informe se dice qué camino quedó sin
probar en el teléfono, en vez de dar la función por hecha.

## Un refresco decide con una foto, y el toque cae en el medio

Dos bugs de la sesión (4/10), los dos de **orden** y ninguno de cuenta: cada
función estaba bien y probada, y el conjunto perdía una serie.

**El refresco que pisaba el `+`.** `confirmar` y `releerCache` leen la caché y la
respuesta de la base, esperan, y recién después escriben la pantalla y la caché.
Un `+` tocado en ese rato no estaba en lo leído: el descanso arrancaba, el punto
y el total volvían atrás, y el `+` siguiente subía el mismo número. En el
teléfono el hueco son las operaciones de AsyncStorage; en la web no existe ese,
pero sí el de la respuesta que llega cuando el toque ya subió y la cola quedó
vacía. De 55 momentos probados alrededor de la respuesta, 42 perdían la serie.

**Los bloques sin dueño.** Vivían en memoria sin saber de qué sesión eran. El
único que los vaciaba era `terminar`, en la instancia que terminaba. Sesión
cerrada sola, o por otra pantalla, u otro aparato: la siguiente nacía con los
bloques de la anterior y al volver al frente se subían a la base.

**Las reglas:**
- Lo que se lee para decidir lleva una marca de **cuándo** se leyó
  (`fotoDeLaCache`, en `compartido/sesionCache`), y antes de escribir se pregunta
  si sigue valiendo. Un cambio local —el toque— se anota en ese reloj **antes
  del primer `await`**, no cuando le llega el turno de guardarse.
- El reloj vive a nivel de módulo y no en el hook: hay dos instancias (la
  pantalla y el vigilante) y una pisaba a la otra a través de la caché.
- Un estado que es de una sesión guarda **de cuál** (`bloquesSonDe`).
- Un bug de orden no se prueba con la función pura. Se corre el hook:
  `supabase/dobles/sesion/` (React, almacenamiento en fila y base de mentira;
  sección 179). Es un sustituto del teléfono: prueba el orden, no lo que se ve.

**Y el tercero de la familia, que se arregló en la tanda 2:** cambiar una clave
de la sesión guardada es leer, mezclar y guardar, y no había fila. Dos cruzados
se pisaban: dos `+` con milisegundos de diferencia dejaban la caché una serie
atrás, y al sacar `marcar` de adelante de `elegirEjercicio` quedó corriendo a
la vez que la propuesta del modo y la marca de actividad no llegaba a guardarse
(media hora después la sesión se daba por cerrada). Lo segundo lo introdujo un
arreglo y lo cazó la revisión de los commits, no las pruebas.
→ **Regla:** un leer-mezclar-guardar va en fila (`turno`, en
`compartido/sesionCache`), igual que la cola.

**Los dos que quedaban se cerraron con el dueño único (15/10).** La respuesta
vieja de "no hay sesión" después de Iniciar y la de "está corriendo" después de
Terminar: empezar y terminar mueven el mismo reloj (`cambioDeSesion`, "la
época"), y la rama "no hay sesión" también pregunta si la foto sigue valiendo.
Y el estado salió de React: vive UNA vez por aparato en
`compartido/sesionViva.ts`, y la pantalla y el vigilante se suscriben
(`useSyncExternalStore`). Los setters y los "refs" de `useSesion` son ventanas
a ese lugar; la caché quedó para sobrevivir a que se cierre la app, no para
hablar entre pantallas.
→ **Reglas:**
- **Nada de la sesión en un `useState` de `useSesion`.** Lo pinea la 228. Lo
  que es de una pantalla —`ocupado`, `aviso`, `cargaConsultada`, `subida`— sí.
- **Todo lo que escribe la caché va en la fila**, también guardar y borrar: un
  actualizar que había leído antes resucitaba la sesión terminada.
- **Releer es todo o nada contra la foto**, la sesión misma incluida.
- **Lo que es solo del teléfono** (bloques, fantasma, primer "Terminar" sin
  señal) se conserva cuando la base confirma la misma sesión
  (`cacheTrasConfirmar`).
- En los dobles, "la app arrancó de nuevo" es `olvidarViva()`: montar otra
  instancia ya no alcanza, porque comparte el dueño.

## Lo que decide una escritura vuelve de la caché al reabrir (cacería del 15/10/2026)

Desde el dueño único, varias cosas viven solo en memoria. Si además deciden qué
se escribe en la base, iOS matando la app las borra y la próxima escritura sale
mal: la marca de "faltan los bloques de allá" (el primer + subía la lista de acá
sola y borraba lo del otro aparato) y la cadena de la rutina del día (dejaba de
proponer).
→ **Regla:** lo que decide una escritura va en la caché de la sesión, se
restaura en `releerCache` dentro de la foto, y `cacheTrasConfirmar` lo conserva
(si no, el primer desbloqueo lo borra de la caché antes del cierre). Y al revés:
si la caché venció pero la base devuelve viva la misma sesión, lo que hay en
memoria ya subió y vale como caché (si no, se une con la base y se duplica).

## La marca de actividad a futuro (cacería del 15/10/2026)

El cronómetro de cardio y el descanso a mano de hasta una hora hicieron que la
app prometa actividad A FUTURO: nadie toca nada y la sesión tiene que seguir
viva. Seis vueltas de cacería encontraron quince formas de romperlo, casi todas
de la misma familia: una promesa que no llega, que llega pisada, que no se
puede achicar, o que se achica cuando no era la suya.
→ **Reglas:**
- **Una promesa se renueva** mientras dure (cada 5 min con la app adelante), y la
  base acepta hasta una hora (la 81). Con el teléfono bloqueado no hay JS: el tope
  de la base es lo que manda.
- **Una promesa se tiene que poder achicar** ("Listo", cortar o acortar el
  descanso): `bajarMarca` con `p_bajar` (la 82). Sin eso, la sesión dejada sin
  Terminar se guardaba con una hora de más.
- **La cola guarda UNA marca por sesión**: la que se encola es la más alta conocida
  (`nueva`, no `iso`), y una bajada pendiente se hereda.
- **Solo se achica la promesa propia**: "Seguir" en un descanso no toca la de la cinta.
- **La renovación no es actividad**: no borra la hora de un Terminar que no salió.

## El doble del servidor tiene que mentir como la base (cacería del 15/10/2026)

Dos bugs de la cacería no se veían porque el servidor de mentira
(`supabase/dobles/sesion/cliente.mjs`) era más amable que la base: pisaba
`ultima_actividad` sin tope ni `greatest`, y fechaba con `new Date()` mientras
los escenarios adelantaban `Date.now()`.
→ **Regla:** cada regla de la base que un escenario necesita (topes, `greatest`,
la versión del esquema) va también en el doble, con el mismo reloj que usan los
escenarios. Un escenario que pasa contra un doble más amable no prueba nada.

## `hay_bloqueo` solo contesta por quien llama (cacería del 16/10/2026)

`hay_bloqueo(a, b)` da `false` si quien llama no es `a` ni `b`. En una función que
puede correr un tercero —a un pedido de grupo lo acepta cualquiera del grupo— el
bloqueo no se ve. Y la 88 miraba el bloqueo contra una sola persona (quien armó, o a
quién se pedía) cuando entrar a un grupo junta con todos. La lista no lo mostraba
porque `usuarios_publicos` esconde a los bloqueados, pero `en_vivo` y
`grupo_miembros` se leían igual.

**Regla:** adentro de funciones que juntan gente, `bloqueo_entre` (interna, sin
mirar quién llama) contra cada uno de los que quedan juntos.

## Corregir el día no devolvía la racha (lo contó un usuario, 5/11/2026)

«Cuando corregís el día no se sigue tu racha, empezás de cero.» Los días hasta la
última pérdida viven en `racha_base`, y `logs_after_change` solo contaba desde
`perdida_fecha`: marcar «Fui» el día que había cobrado la pérdida no cambiaba nada,
y con menos de 10 días la pérdida ya la había dejado en 0. «Recalcular» ponía la
base en 0 y contaba solo desde el último hueco, así que quien había perdido alguna
vez arrancaba de nuevo desde ahí. Los tests fijaban esos números (20, 5, 31) como
buenos: probaban la cuenta del disparador, no la regla de §12.

**Regla:** un cambio en el medio del historial se cuenta con el historial entero
(`estado_de_la_racha`, migración 101), y corregir nunca va en contra de lo que se
hizo. Partir un hueco de tres en dos con un «Fui» serían dos pérdidas donde se
cobró una: poner un día no baja la racha. La sección 331 de `test:db` va por
`corregir_dia`, como el calendario.

## «Crear rutina nueva» guardaba otra cosa que lo entrenado (lo contó el dueño, 6/11/2026)

Cambió el viernes: hizo solo pecho y espalda, en otro orden y con un propio nuevo,
y tocó «Crear rutina nueva». La nueva quedó con el orden y las series de la rutina,
y con el curl, las elevaciones y el tríceps que no hizo. Los dos botones de la
ventana iban por `rutinaConLoHecho`, que es la regla de «Reemplazar» (20/10: cambiar
solo lo nuevo, porque pisar el día borraba lo que quedaba). Para «crear otra rutina
con este entrenamiento», esa regla es justo lo contrario de lo que dice el botón.
Y Stats → Entrenamiento, montado atrás, seguía con la lista vieja: nadie le avisaba.

**Regla:** cada opción de la ventana guarda lo que dice su texto, con su función y
su prueba (`rutinaConElDiaHecho`, sección 332). Una pantalla que se queda montada
escucha lo que se guarda en otro lado (`RUTINA_CAMBIO`), sin volver a pedir lo que
guarda ella misma. `probar-rutina-nueva` lo recorre como él.

## Una lectura que salió antes llega después del guardado (lo contó el dueño, 27/11/2026)

«Cambia la rutina, pero cuando vuelvo a entrar a la lista sigue estando la vieja.» Dos
caminos, el mismo origen —una copia que no se entera de lo que se acaba de guardar—:

- **La copia del teléfono.** «Editar este día» abre dibujado con lo precargado y se toca
  enseguida, con la lectura que salió al abrirlo todavía en viaje. Con la red del gimnasio
  esa lectura (que leyó la rutina de antes) llegaba DESPUÉS del guardado, y
  `cargarMisRutinas` la escribía en el teléfono: «Lo que sigue» volvía a la vieja.
- **Lo precargado** (`rutinaPrecargada`). Nadie le avisaba de lo guardado: el editor
  volvía a abrir con la rutina de antes, y tocar algo ahí guardaba ESA encima. El cambio
  anterior se perdía de la base (en la sonda, la sentadilla quitada volvió).

**Regla:** una lectura nunca pisa un guardado más nuevo. Lo que guarda cuenta
(`guardados`), y la lectura que se cruzó con un guardado no se usa: se pide de nuevo. Una
copia que alimenta el estado inicial de una pantalla escucha lo que se guarda
(`RUTINA_CAMBIO` lleva la rutina guardada). Sección 348 de `test:db`, con una base de
mentira que contesta tarde, y `probar-lista-de-hoy`, con `mis_rutinas` a 4 s.
Los guardados seguidos, que viajaban a la vez, van de a uno desde el 1/12: ver «Dejar de
esperar no es cortar».

## «No se pudo leer» no es «no hay ninguna» (lo contó el dueño, 30/11/2026)

«Hoy me apareció una rutina cualquiera que nunca hice y nunca haría.» No se sabe por cuál camino le pasó; buscando,
aparecieron seis por los que la app muestra una rutina que no toca, y uno por el que repite lo ya hecho:

- **Copiar la de un amigo con la lectura de las tuyas caída** (el que más se parece a lo que contó): `copiarRutina`
  tomaba el `null` de «no se pudo leer» como «no tienes ninguna activa», y la copia quedaba activa en lugar de la tuya.
- **Lo pedido por una cuenta, guardado en otra** (dos caminos: la copia del teléfono y lo precargado): la respuesta
  llegaba después de cambiar de cuenta y quedaba con el dueño nuevo.
- **Un guardado que salía antes de activar otra** y llegaba después volvía a poner la anterior en el teléfono.
- **«Editar este día» sin ninguna activa** abría la primera guardada, que podía ser la del amigo.
- **Inicio miraba la base y la lista la copia del teléfono**: con la activa cambiada en otro aparato decían distinto.
- **En la segunda sesión del día** la lista volvía a poner lo hecho en la primera (el bloque ya no lo proponía). Saca
  solo lo que se hizo de verdad: ver «La regla del bloque no es la de la lista».

**Regla:** un `null` de «no se pudo» corta y lo dice; nunca se toma como «vacío» para decidir. Lo que se escribe en el
teléfono lleva la cuenta que lo PIDIÓ, no la que está cuando llega. Dos pantallas que muestran lo mismo leen lo mismo
o la que lee la base actualiza la copia. Sección 350 de `test:db`, `probar-rutina-activa` (copia de verdad, contra la
base real) y `probar-sesion-siguiente`.
**Sin tocar:** borrar la activa no activa otra (la próxima que se cree o se copie queda activa); «Usar esta» no
pregunta; y la lista no mira `seVe` como el bloque.

## Una prueba que falla a veces puede tener razón (30/11/2026)

La del descanso de una hora corregido a 90 s (sección 237) falló una vez en `test:db`, con la computadora cargada, y
otra en 30 repeticiones; después, ninguna en 120. Parecía la prueba mirando antes de tiempo. Provocando el cruce se
vio que no: `marcar` leía la caché, elegía «la más reciente» y recién después la escribía. Si el reloj estaba
renovando la marca de una hora y en el medio se acortaba el descanso, esa hora volvía a quedar en el teléfono y en la
base: la sesión dejada sin Terminar se guardaba con hasta una hora de más.

**Regla:** lo que se decide mirando lo guardado se decide EN EL TURNO que lo escribe (`actualizarSesionCache` acepta
una función). Y una falla que va y viene se provoca a propósito antes de culpar a la carga: `acortarConElReloj`.

La segunda del mismo día, en `test:real`: se tocó la ✕ de un ejercicio y no se quitó, sin ningún aviso. Pasaba una vez
de cada tantas. Anotando los eventos se vio que el dedo bajaba en la ✕ y se levantaba afuera, en el mismo punto: la
fila que enseña a arrastrar (una vez por instalación) volvía a su lugar, 14 puntos, y la ✕ mide 19. Apretando con la
fila arriba, 4 de 4 perdidos; sin la animación, 4 de 4 bien. Es de la vista web: en el iPhone no se probó.
**Regla:** nada que se pueda tocar se mueve solo con el dedo apoyado (`FilasArrastrables`).

## La regla del bloque no es la de la lista (30/11/2026)

El primer arreglo de la lista en la segunda sesión usaba `pendientesDeHoy`, la regla con la que el bloque elige qué
proponer: un ejercicio de afuera cubre el primero del día sin hacer. Para proponer está bien; en la lista escondía un
ejercicio que no se había hecho. Y la prueba lo daba por bueno: en su primera sesión se hace X en lugar de A, y yo
esperaba que A no estuviera. Lo encontró `probar-subir-peso`, que iba por otra cosa. Nunca se publicó.

**Regla:** lo que se muestra como pendiente es lo que no se hizo, por su id. Y lo que espera una prueba nueva se deriva
de lo que hizo la persona en el guion, no de lo que devuelve el código que se acaba de escribir.

## El fondo cambia en cada arranque (1/12/2026)

`probar-contraste` fallaba algunas veces, la primera el 28/11, y parecía la carga de la computadora. No lo era: el
polvo del rango 1 se arma con `Math.random` en cada arranque (`crearPolvo`), y la prueba medía un solo cielo. Con la
parte clara detrás, la «›» de Inicio bajaba hasta 2,4:1. No se sabe si la del 28/11 fue esta: no quedaron las fotos.

La flecha lleva el color del texto y una sombra suave atrás: 6,2 en el peor de los 13 cielos mirados, y sin
cualquiera de las dos cosas la prueba falla. La sombra de las letras (`HALO`) sola no alcanzaba. La primera sombra
pasaba con 9,3, pero se veía como una mancha: se miró la captura y se suavizó. El «—» y la fecha de las tres marcas
pasaron de `apagado` a `sub`. El «—» bajó una vez a 4,4, y ninguno de 40 cielos lo repite: eso no lo cuida la prueba.

**Regla:** lo que se dibuja al azar se prueba con varios casos fijos y con el peor que se conozca (`__cielo`), no con
el que toque. Y pasar el piso no alcanza para lo visual: se mira la captura.

## Una lámina sin datos se saltea después de calcularla (1/12/2026)

«Mi año» decía «No se pudo traer tu año» a quien registra el día y no anota ninguna serie: `porcientos` repartía el
100 % entre cero grupos y se cortaba. La lámina del favorito se salteaba bien, pero el cálculo corre antes, para todos.
Las dos pruebas del resumen usaban cuentas con sesiones. Lo encontró `probar-novedad-anio`, con 12 días y nada más.

**Regla:** lo que se arma con muchos datos opcionales se prueba también con el mínimo que deja entrar. Sección 349.

## Un loop que en la vista web corre una sola vez (1/12/2026)

La luz de la tarjeta parecía clavada en una esquina. En react-native-web, `Animated.loop` de una sola animación con
`useNativeDriver` cree que la repite el motor nativo (`_startNativeLoop`) y la corre una vez; el final de la luz es donde
empieza. Con un `Animated.sequence` adentro sí se repite. En el teléfono lo repite el motor nativo: no se cambió la app
para la vista web. **Regla:** que algo se mueve se mide en la primera vuelta, con posiciones y no con una captura; y que
se repite es del teléfono y la vista web no lo prueba.

## Tests / proceso

**La consulta que se le pasa al humano se corre antes de pasarla.** El 7/10 se
le dio `select version from public.esquema` para comprobar la migración 63:
esa tabla no existe. La versión se lee con `select version_del_esquema();`.
→ **Regla:** toda consulta que va al SQL Editor se corre primero contra PGlite
(`test:db` tiene la base armada); escrita de memoria no se entrega.

**Un test puede estar defendiendo un error.** El test "y sin pedir permiso de
escritura" EXIGÍA `NSHealthUpdateUsageDescription: false` —justo lo que hizo que
Apple rechazara la build 5 (ITMS-90683)—. El test verde daba una falsa
tranquilidad: no probaba que estuviera bien, protegía la decisión equivocada.
→ **Regla:** cuando algo falla en PRODUCCIÓN, el test que "lo cubre" es
SOSPECHOSO, no coartada. Revisá qué decisión tiene grabada antes de confiar en
que el verde significa que está bien. Ver `spec/build-5-apple.md`.

**Una prueba que exige el texto del código también fija el bug.** La pantalla
del bloque anotaba la serie para la pantalla bloqueada desde un `useEffect`,
con un "+1" que suponía que el descanso arrancaba antes de sumar. El 25/9 el
conteo pasó a moverse primero (62c8cc5) y el "+1" contó dos veces la misma
serie: "serie 4 de 3" en el gimnasio, una semana. El test que lo cubría exigía
el texto `serie: estado.hechas + 1`: comprobaba que el archivo dijera lo que
decía, no lo que le llegaba al teléfono.
→ **Regla:** lo que un camino necesita de otro se le PASA, calculado del estado
que ese camino ve, por una función de `nucleo/` que `test:db` pueda EJECUTAR
(`serieDelDescanso`). Un valor que sale bien o mal según qué corre primero no
se puede probar. Y una regex sobre el fuente sirve para cuidar el cableado,
nunca como única prueba de una conducta.

**Una herramienta que se niega sin decir por qué manda a buscar el error a otro
lado.** El 3/10 el guardián de la OTA dijo "No pude consultar EAS (Command
failed…)" y nada más. La causa estaba en el log de npm: `npx eas-cli`, sin
versión, le pregunta al registro en cada corrida, y esa consulta falló por un
archivo que faltaba en la caché de npm (ENOENT). EAS nunca llegó a correr. Para
ver el motivo se repitió el comando a mano, desde la raíz, y ahí eas-cli
contestó "EAS project not configured": otro error —por la carpeta— que parecía
la causa y no lo era, y que además dejó un `app.json` suelto en la raíz. El
guardián ya corría EAS adentro de `movil/`. Y de paso la CLI había pasado sola
de 24.8 a 24.10.
→ **Regla:** lo que se niega muestra lo que contestó el comando, entero. Lo que
se usa para publicar va con la versión escrita y sin consultarle al registro
(`llamadaAEas` en `supabase/huella.mjs`). `eas-cli` a mano, siempre adentro de
`movil/`, y nunca `eas init`. Y antes de arreglar "la causa", mirar el log
(`%LocalAppData%\npm-cache\_logs`): acá decía otra cosa.

**Un campo que confirma al salir pierde lo escrito si la pantalla se va sin
sacarle el foco.** El campo de peso avisa en `onBlur`. En el teléfono, tocar un
botón con el teclado arriba NO le saca el foco (`keyboardShouldPersistTaps`):
"Anotar" leía el peso viejo con el nuevo a la vista ("ese peso no da"), y
"Listo" cerraba la lista y desmontaba el campo antes de que confirmara. En la
web no pasa: el clic saca el foco primero.
→ **Regla:** quien cierra o guarda con un campo así adentro no espera el
`blur`: o el campo avisa en cada tecla (`enCadaTecla`, donde no hay nada que
escribir en la base por tecla), o entrega su confirmación (`alTeclear`) y el
que cierra la llama antes de irse.

**Dos escrituras sueltas del mismo valor pueden llegar cruzadas, y volver
"a lo de antes" cuando una falla deja la pantalla distinta de la base.** Los
días de descanso se mandan como conjunto entero; dos toques seguidos eran dos
pedidos sin orden entre sí.
→ **Regla:** un valor que se guarda entero va por `escritorEnFila`
(`compartido/enFila.ts`): cada pedido espera al anterior, manda lo último que
se pidió, y si falla la pantalla vuelve a lo último que la base aceptó.

**"Para todos los pesos" recorría solo los que ya andaban.** La prueba de
"salir del campo sin tocarlo no cambia nada" probaba, en libras, kilos que ya
caían justo en la media libra. Lo que la persona tiene guardado son kilos
redondos —60, 100— y esos se corrían (60 → 60,1).
→ **Regla:** un barrido recorre lo que la BASE guarda, visto como lo ve la
persona; no los valores que se eligieron porque dan bien.

**Un componente definido adentro de otro se desmonta y se vuelve a montar en
cada dibujado.** El renglón del selector de ejercicios (`Fila`) vivía adentro
del selector. Con una sesión corriendo la pantalla se redibuja una vez por
segundo, así que los renglones nacían de nuevo cada segundo: un toque que
empezaba en uno y terminaba en su reemplazo se perdía. Era viejo y nadie lo
había visto; lo cazó `test:real`, que a veces tardaba un minuto en poder tocar
"Press de banca" y a veces no podía.
→ **Regla:** los componentes se definen afuera, al nivel del archivo. La guarda
está en `test:db` (sección 195) y la prueba de verdad en la batería, que mira
la hoja abierta durante dos vueltas y falla si algo se monta o se desmonta.

**LA REGLA DEL ARTEFACTO: una publicación se comprueba mirando lo que se
publicó, nunca el comando que lo arma.** Pasó dos veces.
- *El peso por modo* (25/9): se probó la cuenta —qué peso corresponde a cada
  modo— y no el cableado que lo llevaba a la pantalla del teléfono. La cuenta
  daba bien y el teléfono mostraba otra cosa.
- *Diagnóstico en la OTA* (6 y 7/10): el perfil `telefono` de `eas.json` trae
  `EXPO_PUBLIC_DIAGNOSTICO=1`, pero eso es de la BUILD: `eas update` no lo mira
  y arma el JavaScript en la PC. El 6/10 se arregló pasándole la variable al
  comando, con una prueba de que el guardián armaba bien el entorno. La OTA
  salió sin Diagnóstico igual: el empaquetador guarda cada archivo ya
  transformado y NO mira el valor de las variables para decidir si lo rehace,
  así que reusó el de antes. Con la caché al revés pasa lo contrario, y es
  peor: una exportación con la variable seguida de una sin ella (la de `store`)
  reusa la que trae Diagnóstico. Se vio exportando a mano y comparando los
  paquetes, no leyendo el guardián.
→ **Regla:** lo que se comprueba es el ARTEFACTO. Para una OTA: el guardián
exporta él (`llamadaAExportar`, siempre con la caché limpia), lee el paquete que
quedó en `movil/dist` y lo compara con lo que declara el perfil del canal
(`revisarPaquete` en `supabase/huella.mjs`); si falta una variable que tendría
que estar o aparece una que no, NO sube. Para poder leerlo, cada variable de
perfil deja un sello en el paquete (`movil/src/sello.ts`): una variable nueva
en `eas.json` sin su sello hace fallar `test:db`. Y no va en `movil/.env`, que
lo leen los dos canales. En general: una prueba que termina en "el comando
recibió lo correcto" no probó nada de lo que salió.

**LÍMITE CONOCIDO DE LA REGLA DEL ARTEFACTO (13/10/2026): el paquete publicado
no se puede bajar desde la PC.** Al publicar a `store` se intentó bajar lo que
quedó servido para leerle los sellos, y el servidor de archivos de EAS
(`assets.eascdn.net`) contestó 403 "Unauthorized asset request" tres veces, de
dos formas (node y curl, con las cabeceras de la app). Lo que se comprueba es
esto, y no más:
- **SÍ, antes de subir:** el guardián lee el paquete exportado y se niega si
  no trae los sellos del perfil del canal.
- **SÍ, después de subir:** se le pide el manifiesto al servidor de
  actualizaciones COMO LO PIDE LA APP (canal, plataforma y la huella de la
  build) y se mira qué grupo entrega y el `hash` de su paquete. Ese hash se
  compara con el del paquete local que revisó el guardián (`movil/dist`).
- **NO:** leer los sellos en los bytes que baja el teléfono. Que sean los
  mismos se apoya en que EAS entregue el archivo cuyo hash declara. La app sí
  lo verifica al bajarlo: `expo-updates` descarta un paquete que no coincide
  con el hash del manifiesto.
- **Tampoco** dice que un teléfono ya la recibió: eso es Diagnóstico o
  `version_app` en una sugerencia (ver `dia-de-aprobacion.md`).
→ **Regla:** decir "comprobado por hash contra el manifiesto", nunca "bajé el
paquete publicado". Y `movil/dist` se compara ANTES de volver a exportar: la
siguiente publicación lo pisa.

**Un guion que quedó atrás de la pantalla falla por el motivo equivocado.** La
batería de `test:real` esperaba el recorrido en el orden viejo: no lo
terminaba, la tarjeta quedaba abierta todo el guion y tapaba "Terminar". Fallaba
igual con el código de la tanda anterior —se comprobó volviendo a ese commit—,
o sea que no estaba midiendo nada desde que el recorrido cambió de orden.
→ **Regla:** `test:real` se corre en CADA tanda (la del 4/10 se había salteado
en la etapa 1). Y cuando falla, antes de tocar nada se corre contra el commit
anterior: es lo único que separa "lo rompí yo" de "el guion ya venía roto".

**Una migración vieja pegada encima de una nueva baja la versión, sin un solo
error.** El 12/10 casi pasa: con la 67 aplicada, la 66 seguía en el
portapapeles. Su guarda solo frenaba "la base es más VIEJA de lo que necesito";
sobre una más nueva corría entera y dejaba `version_del_esquema()` en 66. En
menos de diez minutos todos los teléfonos la releen y apagan lo que pide 67:
"entrenar con otro" desaparece, y lo único que lo muestra es `test:conexion`.
→ **Regla:** toda migración que mueve la versión EMPIEZA con la guarda
`do $guarda$ … if v > N then raise exception …` con SU número, y sube la
versión solo si es menor (nunca la baja). Las 32 que ya existían la recibieron
el 12/10. `test:db` (sección 204) falla si una migración no la tiene, si el
número no es el suyo o si no está al principio, y prueba que la 66 se frena
sobre la base de hoy. Repetir la MISMA migración sigue pudiéndose.

**Caso real, 13/10/2026: la guarda frenó una.** Con la 70 recién aplicada, el
humano abrió sin querer una pestaña vieja del SQL Editor que tenía la 69 y le
dio Run. La guarda la cortó con su mensaje ("Esta es la migración 69 y la base
ya está en la 70") y la versión no se movió. Es la SEGUNDA vez que una pestaña
o un portapapeles viejo casi baja el esquema (la primera, el 12/10, es la de
arriba, y ahí no había guarda): dejó de ser un riesgo teórico.
→ **Y de paso:** cerrar la pestaña del SQL Editor después de correr cada
migración. La guarda es la red, no el plan.

## Dejar de esperar no es cortar (1/12/2026)

Cada toque en «Tu rutina» guarda la semana entera, y los guardados salían todos juntos: con la red del gimnasio, uno
viejo podía llegar último y pisar al nuevo. Y si uno fallaba, la pantalla volvía a la lista de antes de ESE toque, que
ya no era la guardada. El primer límite de tiempo de la lista lo empeoraba: a los 10 segundos dejaba de esperar y decía
que no se guardó, pero el pedido seguía, y llegando tarde pisaba lo guardado después. No se publicó.

**Regla:** pasado el límite el pedido SE CORTA (`conLimite`, con `abortSignal`). Se guarda de a uno
(`guardarEnOrden`): mientras hay uno en viaje, los que siguen esperan y sale solo el último, que lleva todo lo
anterior. Si falla, esa rutina —solo esa— vuelve a la última que sí entró. La cola vive fuera de la pantalla: salir y
volver mostraba la versión vieja, y editarla borraba lo que estaba en viaje (`conLoQueViaja`). Sección 351.
**Queda:** un pedido cortado pudo haber llegado justo antes. En la base queda guardado aunque se dijo que no; se ve al
volver a leerla. Y si la pantalla se cerró y el guardado falla después, no se avisa: lo muestra la próxima lectura.

## Lo hecho no es solo lo de esta sesión (1/12/2026)

Al armar «todos los lunes», la lista le pasaba a la rutina lo hecho en ESTA sesión y lo pendiente. En la segunda sesión
del día, lo que se había hecho en la primera no estaba en ninguno de los dos, y se borraba de la rutina. Se vio antes
de usarlo. **Regla:** lo hecho es todo lo del día que no está pendiente (`listaDeHoy`), no lo de la sesión.

Otras dos de la misma tanda, tampoco publicadas:

- **«Hacer ahora» cerraba el bloque con «Terminar serie» y después elegía.** Esa función termina saliendo a la red: sin
  señal aparecía la sugerencia, se contaba una serie ahí, y segundos después saltaba de ejercicio. Cambiar de ejercicio
  ya cierra lo contado, antes de cualquier espera. **Regla:** dos pasos de la sesión seguidos son uno solo, o el
  segundo queda atrás de la red (sección 180).
- **El botón que se mantiene quedaba trabado si no se podía terminar** (sin señal, `terminar` devuelve `null` y hay que
  reintentar). **Regla:** lo que se traba al empezar una acción se destraba cuando vuelve, haya salido bien o mal.

## La vista web no lee `accessibilityState` (2/12/2026)

react-native-web 0.21 descarta `accessibilityState`: solo traduce `aria-checked`, `aria-selected`… Una prueba que lee
`aria-checked` del interruptor o `aria-selected` de la píldora de series recibía `null` aunque en pantalla estuvieran
bien (el iPhone lee los dos). **Regla:** lo que una prueba lee del estado va con `aria-*` (React Native 0.81 lo entiende
igual que `accessibilityState`); hoy lo tienen `Interruptor` y la píldora de series de `Bloque`.

## La lámina pasó sola (2/12/2026)

`probar-mi-anio` esperaba un tiempo fijo en cada lámina, sacaba la foto y tocaba para pasar. Con la compu cargada
(`test:real` a la hora de correr) la espera y la foto llegaron a lo que dura «progreso» (8,5 s): la lámina pasó sola a
«marcas» y el toque se la salteó. No era «Mi año»: con 9 s de espera falla siempre. **Regla:** antes de tocar para
pasar, mirar que siga la misma; una prueba que avanza a mano sobre algo que avanza solo compite con el reloj.
