# Sistema visual — dirección "club de barrio"

Sistema extraído de la referencia aprobada del 2026-08-16 (tablero de Club Atlético
Barrio Sur). Reemplaza la dirección cálida (madera y papel) y la dirección AAA oscura,
que quedan registradas como exploraciones descartadas.

**Kit navegable**: [`kit-sistema-visual.html`](kit-sistema-visual.html) — publicado en
<https://claude.ai/code/artifact/a1ef8b7b-cfee-440d-ac98-3bbe1fe62fae>. Está construido
con los tokens de este documento, así que es la referencia viva: si algo no cierra ahí,
no cierra.

> **Estado: candidato a Puerta 2, NO aprobado como arte final.**
> Ver [ART_PIPELINE.md](ART_PIPELINE.md). Mientras no esté aprobado rige la regla de
> desarrollo con arte pendiente: componentes reemplazables, sin variaciones masivas,
> sin propagar a pantallas nuevas salvo prueba controlada.

## De dónde sale

Una referencia generada en Higgsfield, elegida entre varias por comparación directa.
Lo que la hizo ganar:

- El **chrome es neutro** (grafito), así que el personaje y los datos se despegan.
- Cada área del juego tiene **su color**, repetido en la pestaña y en el cabezal del panel.
- El naranja quedó **reservado** para la acción.
- La densidad es de manager: siete columnas en la tabla, leyenda de playoffs y descenso.
- Está en castellano y la ficción es de barrio, no de programa universitario yanqui.

Los valores hex de abajo están sacados a ojo del render: son el punto de partida, se
afinan al pasarlos a `styles.css`.

## Principios

1. **El chrome es neutro; el color es dato.** La interfaz nunca lleva los colores de un
   club, porque en cuanto abrís la ficha de un rival se pelean. El azul de tu camiseta
   vive en la camiseta, el escudo y tu fila en la tabla — nunca en una barra.
2. **El color de sección es señalización, no decoración.** Sirve para que sepas dónde
   estás sin leer. Si un color no responde "¿en qué parte del juego estoy?", sobra.
3. **Un solo color para actuar.** El naranja significa "acá se toca" o "este es el número
   que importa". Si aparece cinco veces, deja de significar.
4. **Densidad con jerarquía.** Mucha información por pantalla — es un manager — pero
   siempre con cabezal, valor grande y subtexto.
5. **Lo que escala con los datos es procedural.** Ver [Reglas de assets](#reglas-de-assets).

## Tokens

> **Manda el código.** Los nombres canónicos son los del `:root` de
> [`src/styles.css`](../src/styles.css); esta tabla los refleja, no al revés. Los nombres
> que este documento usaba antes (`--lienzo`, `--tinta`, `--naranja`, `--radio`…) quedaron
> como alias en el kit para no romperlo, pero no se usan en código nuevo.

| Token | Valor | Uso |
| --- | --- | --- |
| `--chrome` | `#32353a` | Barra superior y barra de recursos |
| `--chrome-alto` | `#3d4147` | Pestaña activa, superficies elevadas del chrome |
| `--bg` | `#d8d4cc` | Campo detrás de los paneles |
| `--bg-soft` | `#e6e3dd` | Pistas de barra, filas hundidas |
| `--panel` | `#f6f4f1` | Cuerpo de panel |
| `--panel-2` | `#eceae6` | Bloque interno, fila alterna |
| `--border` | `#d2cec8` | Filetes y bordes |
| `--text` | `#25282c` | Texto principal |
| `--text-dim` | `#6a6f76` | Texto secundario |
| `--text-faint` | `#9a9fa6` | Etiquetas, texto deshabilitado |
| `--text-light` | `#f6f4f1` | Sobre chrome y sobre la cancha |
| `--accent` | `#e07a2a` | **Reservado**: acción y dato clave |
| `--on-accent` | `#2a1a08` | Tinta sobre naranja (5:1, pasa AA en texto chico) |
| `--radius` | `4px` | Radio estándar — esta dirección es cuadrada |

### Escalas

Antes había 18 tamaños de fuente distintos y 82 de las 133 declaraciones caían entre 0.6 y
0.9rem: nada era grande, nada era chico. El sistema promete "densidad con jerarquía" y el
CSS solo entregaba la densidad. Nueve pasos, la razón se abre hacia arriba porque los tres
últimos son display y necesitan aire entre sí para leerse como escalones.

| Token | Valor | Uso |
| --- | --- | --- |
| `--fs-2xs` | `0.62rem` | Etiqueta mayúscula mínima |
| `--fs-xs` | `0.72rem` | Chip, sub-etiqueta |
| `--fs-sm` | `0.82rem` | Texto secundario, tabla densa |
| `--fs-base` | `0.95rem` | Cuerpo |
| `--fs-md` | `1.15rem` | Subtítulo, dato de ficha |
| `--fs-lg` | `1.5rem` | Título grande |
| `--fs-xl` | `2rem` | Cifra destacada |
| `--fs-2xl` | `2.6rem` | Marcador en vivo |
| `--fs-3xl` | `3rem` | Marcador final |

Espaciado: `--sp-1` `0.25rem` · `--sp-2` `0.5rem` · `--sp-3` `0.75rem` · `--sp-4` `1rem` ·
`--sp-5` `1.5rem` · `--sp-6` `2.25rem`.

### Medidas del shell

| Token | Valor | Uso |
| --- | --- | --- |
| `--u` | `clamp(12px, 1.15vh + 0.25vw, 19px)` | **La unidad del juego** (sep 2026): crece con el alto de la ventana, que es el recurso escaso |
| `--ancho-app` | `clamp(1200px, var(--u) * 96, 1760px)` | Lo comparten el contenido y las dos barras de chrome |
| `--topbar-alto` | `55px` | Medido. Ya no reserva hueco (la barra es una fila); lo usan cálculos de alto de adentro |
| `--recursos-alto` | `68px` | Ídem |

`--ancho-app` era `1360px` fijo: a 1920 sobraban 560 px de fondo a los costados y a 1280
apretaba. Ahora sigue al viewport con piso (para que a 1280 no se angoste) y techo (para
que una tabla de diez filas no quede de punta a punta en un monitor de 2560). Las alturas
de las dos barras siguen fijas **a propósito**: su contenido —cifras grandes, iconos— no es
fluido todavía, y achicar la caja sin achicar lo que lleva adentro rompe.

El radio de `10px` de la dirección anterior y los `14px` de la cálida no aplican: los
paneles de esta dirección son casi rectos. Es parte de lo que la hace leer como manager
y no como app.

### Semáforo

Separado del acento y de los colores de sección. Vive **dentro** de los datos (chips,
barras, puntos de noticia), nunca en un cabezal.

| Token | Valor | Uso |
| --- | --- | --- |
| `--bien` | `#4a9160` | Positivo |
| `--ojo` | `#c69320` | Alerta |
| `--mal` | `#b8443a` | Negativo |

`--bien` es más claro y más saturado que el verde de sección a propósito: si se parecen,
el jugador lee "sección liga" donde dice "está todo bien".

## Los siete colores de sección

Tintas impresas apagadas, nunca neón. Cada uno aparece en exactamente dos lugares: el
punto de su pestaña en la barra superior y la banda del cabezal de sus paneles.

| Sección | Token | Valor |
| --- | --- | --- |
| Tablero | `--sec-tablero` | `#2f6b4f` verde pino |
| Partidos | `--sec-partidos` | `#2d5c8a` azul |
| Vestuario | `--sec-vestuario` | `#9d3b3b` bordó |
| Plantel | `--sec-plantel` | `#b07f27` mostaza |
| Finanzas | `--sec-finanzas` | `#6a4a86` violeta |
| Scouting | `--sec-scouting` | `#456470` pizarra |
| Ajustes | `--sec-ajustes` | `#565b62` gris |

Siete es el techo. Si aparece un área nueva, entra compartiendo color con la más cercana
o se replantea el mapa entero — no se agrega un octavo.

Las secciones del juego actual se mapean así: Historia y Noticias van con Tablero;
Pretemporada y Mercado van con Plantel; Liga, Calendario y Rivales van con Partidos.

## La regla del naranja

Máximo **dos apariciones por pantalla**:

1. El botón primario (uno solo por pantalla).
2. El dato que la pantalla existe para mostrar.

Todo lo demás usa tinta, color de sección o semáforo. Si necesitás destacar una tercera
cosa, la jerarquía está mal resuelta y el naranja no la va a arreglar.

## Tipografía

| Rol | Familia | Uso |
| --- | --- | --- |
| Display | condensada pesada, mayúsculas | Cabezales, pestañas, cifras grandes, nombres de club |
| Cuerpo | sans humanista | Frases, notas, diálogo del vestuario |
| Datos | cuerpo con `tabular-nums` | Toda columna numérica |

Las etiquetas chicas van en mayúsculas con `letter-spacing` amplio y `--tinta-suave`.

**Pendiente técnico**: la maqueta usa Bahnschrift, que existe en Windows y no en Linux
ni en Mac. Para publicar en Steam hay que empaquetar una condensada real con licencia
(Oswald, Barlow Condensed o similar) y dejar de depender de la fuente del sistema.

## Anatomía de panel

```
┌─────────────────────────────────────┐
│ ▦ CABEZAL              banda color  │  40px, título display mayúscula
├─────────────────────────────────────┤
│                                     │
│   cuerpo --panel                    │  padding 16px
│                                     │
└─────────────────────────────────────┘
```

- Cabezal: fondo del color de la sección, texto `--panel`, ícono a la izquierda.
- Cuerpo: `--panel`, filete `--linea` cuando hay filas.
- **El panel tiene relieve** (sep 2026): `--grano` de chapa esmaltada, `--relieve` de luz
  arriba y sombra abajo, y sombra proyectada. Los pozos donde va un dato —pistas de
  medidor, celdas hundidas— llevan `--hundido`.
- Tu fila en una tabla se marca con fondo tenue y el número en `--naranja`.

> **Cambio de regla, sep 2026.** Hasta acá este documento decía *"sombra mínima, un solo
> nivel; sin biseles, sin degradados"*. Eso era exactamente lo que hacía que todo panel
> fuera el mismo rectángulo liso — la queja que abrió la
> [dirección D](#relieve-y-planilla-la-dirección-d-sep-2026), aprobada el 2026-09-01. La
> regla vieja queda registrada acá para que se entienda qué cambió y por qué; no rige más.
> Lo que **no** cambió: la sombra sigue siendo de un solo nivel y no hay degradados de
> color. El relieve es luz y sombra, no decoración.

## Anatomía de pantalla: el marco fijo (sep 2026)

> El juego es una **ventana**, no una página. Detalle y tandas en
> [`PLAN_MARCO_FIJO.md`](PLAN_MARCO_FIJO.md).

La app ocupa exactamente el alto del viewport y se reparte en tres filas: **barra superior ·
contenido · barra de recursos**. Las dos barras no son `sticky` ni `fixed`: son filas, y por
eso no pueden taparle el pie a ninguna pantalla ni cortar una fila del partido a la mitad.

**Resolución de diseño: piso 1280×720** (cubre Steam Deck a 1280×800 y el portátil típico a
1366×768). Presupuesto de alto útil ahí: ~604 px de contenido.

### La regla

- **Pantalla con acción** —el camino semanal entero, Tablero, Plantel, Liga, Pretemporada—
  **entra**. Si desborda es un bug: el botón que continúa el juego no puede quedar fuera de
  alcance.
- **Pantalla de lectura** —Rankings, Calendario, Finanzas, Historia, Noticias— puede
  scrollear su cuerpo. Son listas largas por naturaleza; paginarlas a la fuerza sería peor.
  Su chrome tampoco se mueve.

Lo que se fue no es el scroll: es el **scroll de página**. Football Manager nunca scrollea la
pantalla, scrollea la tabla.

**Una regla más, de septiembre: una pantalla scrollea en UN solo lugar.** El quinteto llegó a
tener tres barras a la vez —el plantel, la pizarra y la propia cabecera— y son las dos
mitades de la misma tarea: no se podía ver a quién elegías y dónde lo ponías al mismo tiempo.
Apretar las dos para que entraran tampoco sirvió: la cancha quedó tan baja que los nombres de
los puestos se pisaban con los jugadores.

Cuando el cuerpo no entra, el que scrollea es **el cuerpo entero**, una vez, con la cabecera
y la barra de acción quietas. Dos paneles hermanos con barra propia es siempre un error de
diseño, no una solución: el que mira tiene que elegir cuál de los dos mover.

### Primitivas

| Clase | Qué hace |
| --- | --- |
| `.marco` | Grilla `auto 1fr auto` de alto de viewport, `overflow: hidden` |
| `.app-shell` | La fila del medio: `min-height: 0` + `overflow-y: auto` + grilla de una fila |
| `.pantalla` | Una pantalla de alto completo que no scrollea: lo hacen sus paneles |
| `.pane` / `.pane-body` | Panel con cabezal quieto y cuerpo que scrollea |

### Tres trampas, aprendidas rompiéndolas

1. **`min-height: 0`** en todo hijo de grilla que tenga que encoger. Sin eso la fila `1fr`
   se estira y vuelve el scroll de página: el bug se ve como "hice todo bien y sigue
   scrolleando".
2. **Los caps de alto van en `vh`, no en `%`.** Un porcentaje contra una fila `auto` es una
   referencia circular y deja la card con el cuerpo en cero.
3. **Las columnas que scrollean van en flex con `flex: none` en los hijos.** En grilla con
   `min-height: 0` los hijos aceptan achicarse por debajo de su contenido y las cards se
   recortan a la mitad.

## La portada: menú central (sep 2026)

Composición aprobada por Gabi (`design/arte/fuentes/portada-menu-central/README.md`): la
ilustración del asado a sangre, un velo oscuro aparte (`--portada-velo`, ajustable sin
tocar la imagen), el título centrado arriba en texto, dos accesos grandes en el medio y
uno chico debajo. Los accesos son **imagen + etiqueta, sin caja**: el fondo se ve entre
medio, y el estado se cuenta con el subrayado naranja a pincel (hover y foco) y la sombra
proyectada. Sin partida guardada la carpeta queda apagada pero reconocible.

"Nueva partida" abre un segundo paso en un panel oscuro translúcido con las tres
modalidades y el selector de faltas y lesiones; "Gestionar partida", otro con el estado
del guardado y el borrar con confirmación. Escape vuelve al menú. Entra sin scrollear a
1280×720 y 1920×1080; en el celular los accesos se apilan y la página scrollea. Vive en
`src/ui/Portada.tsx` y en el bloque "La portada" de `src/styles.css`; la fundación del
club (Carrera) sigue con el layout partido en dos de `.menu-screen`.

## Barra superior

Identidad del club a la izquierda — escudo, nombre, año de fundación — y después las
siete secciones, cada una con su punto de color, su ícono y su nombre. La activa lleva
fondo `--chrome-alto` y filete inferior del color de su sección.

## Barra de recursos

Fija abajo, `--chrome`. Módulos separados por filete: ícono, etiqueta chica en
mayúsculas, valor grande tabular, sub-etiqueta. A la derecha el botón de avanzar semana,
que es el único naranja de la barra.

Los módulos son los recursos que mirás siempre: semana, caja del club, cuotas al día,
alquiler del gimnasio, próximo asado.

## El héroe y los arquetipos

El personaje grande de la izquierda **no es un jugador cualquiera: es el arquetipo de tu
figura**. El juego ya tiene ocho personalidades en `types.ts` (`competitivo`, `social`,
`protagonista`, `leal`, `mercenario`, `cumplidor`, `veterano`, `talentoso_informal`), así
que son ocho ilustraciones, no ciento veinte. Y el tipo que te mira desde el tablero
cambia según quién sea el referente del plantel, que es donde aparece la vida.

Reglas de estilo, para que el generador SVG pueda alcanzarlo después:

- Relleno plano, **sin contorno**. Las formas se definen por color.
- Dos tonos de sombra por forma como máximo. Sin degradados, sin textura, sin 3D.
- Cabeza levemente agrandada, caricatura cálida, persona específica.
- Cuerpo entero, de pie, peso en una pierna, mirando apenas fuera de eje.
- Fondo de gimnasio desaturado y desenfocado: el personaje es lo único nítido.

## La ficha del jugador (sep 2026)

Dos columnas: **la persona a la izquierda, sus datos a la derecha**. El retrato pasó de
58 px a media ficha — es la cara del tipo del que estás decidiendo si juega, no un ícono
de fila — y a su lado van las pestañas con todo lo demás.

- La columna izquierda lleva retrato, puesto/edad/altura, nombre, **la valoración como
  único naranja de la pantalla**, y los chips de estado que tengan algo que decir (el de
  cuota sólo aparece si no está al día).
- El retrato **crece con la ficha**: con una pestaña larga se agranda en vez de dejar un
  palmo de fondo vacío. En ventana angosta pasa a apaisado y con techo, para no empujar
  los datos abajo del pliegue.
- El hueco está pensado para **la ilustración de cuerpo entero de la maqueta**. Hasta que
  exista y se apruebe (Puerta 3 de [ART_PIPELINE.md](ART_PIPELINE.md)) lo llena el retrato
  de arquetipo, que ya está aprobado y en uso. Cuando llegue, cambia el contenido de
  `.profile-retrato`, no la grilla.

Es el mismo hueco que tenía el Tablero y que se sacó de ahí: en el Tablero la cara era del
"referente" que ninguna acción cambiaba; acá es el jugador que abriste vos.

## Reglas de assets

> **Lo que escala con los datos es procedural. Lo que es poco y fijo se genera.**

| Asset | Cantidad | Cómo |
| --- | --- | --- |
| Retratos de jugadores | 120+ y crece | Procedural — ya existe ([AVATAR_SYSTEM.md](AVATAR_SYSTEM.md)) |
| Escudos de club | 30+ y crece | Procedural — ya existe (`game/crest.ts`) |
| Camisetas | por club | Procedural, derivado del color |
| Fondos de gimnasio | 4-6 | Generado |
| Cancha para la pizarra | 1-2 | Generado |
| Héroes por arquetipo | 8 | Generado |
| Ilustraciones de evento | ~6 familias | Generado |
| Key art / portada Steam | 1-2 | Generado |

Ninguna IA te va a dar diez escudos consistentes entre sí, y menos treinta: por eso el
generador de escudos (`game/crest.ts` + `ui/Crest.tsx`) es hermano del de retratos —
seed = id del club, un hash por capa, todo SVG dibujado por código.

Lo que reemplazó: los escudos eran emoji de un bolillero de diez, y tres eran mascotas
(águila, lobo, león) — justo lo que este documento decía no tomar. Las iniciales salen
del **nombre del club**, no del azar: "Atlético El Parque" → EP, y las palabras de
relleno (Club, Atlético, Deportivo, Social, de, la…) no cuentan, porque si contaran media
liga tendría las mismas.

**La restricción que manda el diseño es el tamaño.** El escudo vive en la fila de una
tabla de diez equipos (18px) y en la ficha de un club (96px). A 18px lo único que se lee
es silueta + dos colores + una partición: una pelota con costuras ahí es puré. Así que el
detalle entra por umbral — abajo de 28px solo la silueta, arriba suma medallón, iniciales
y estrellas. Validar en `/#escudos`, que es la pantalla hermana de `/#retratos`.

Dos cosas que solo aparecieron al ver la galería, y que valen como advertencia para
cualquier capa nueva:

1. **El clipPath recorta el campo, no el contenido.** Las figuras y las iniciales se
   desbordaban en el rombo y el círculo. Cada silueta declara ahora su caja segura
   (`SAFE` en `Crest.tsx`) y el contenido se dibuja siempre en coordenadas locales.
2. **Tinta clara sobre partición clara desaparece.** No hay forma de saber de antemano qué
   partición le tocó a cada club, así que la figura va sobre un medallón del color de
   campo y las iniciales llevan contorno con `paint-order: stroke`.

**No pedir assets hasta que el shell exista.** Sin el marco no se conocen las medidas,
las proporciones ni el recorte del héroe.

## Qué NO tomamos de la referencia

La referencia tiene errores que no son parte del sistema:

- **La escala del dinero.** Mostraba $1.245.870 de caja. El juego maneja cuotas de $30
  por semana: la caja va en miles.
- **Marcas reales.** Las zapatillas tenían el swoosh de Nike. Fuera, siempre.
- **`$ $` duplicado** en el módulo de alquiler.
- **Diálogo genérico.** "Buen laburo en la semana, muchachos" es de molde. El motor ya
  escribe mejor que eso ("se me rompió la suela", "laburo hasta las 8"): la UI muestra
  lo que genera `voices.ts`, no frases de relleno.
- **Naranja diluido.** Aparecía cinco veces. Ver [la regla del naranja](#la-regla-del-naranja).
- **Mascotas de escudo.** Un lobo dibujado es de liga universitaria de EEUU. Los clubes
  de barrio van con escudo, franja, estrella e iniciales.

## Estado de implementación

**Paso 3 hecho** (shell): `src/styles.css` cambió de tema oscuro azul a este sistema.
Los nombres de token viejos se conservaron, así que las ~2200 líneas de componentes
siguieron funcionando sin tocarlas: lo único que cambió es a qué apuntan.

Además del cambio de tokens hubo que arreglar a mano lo que asumía fondo oscuro:

- La **pizarra del quinteto** es ahora la única superficie oscura del sistema — una
  cancha pintada de azul, como la del gimnasio. Todo lo que va encima lleva tinta clara
  explícita, porque hereda `--text` y en claro sería ilegible.
- Sombras, scrim del modal y tintes de resultado, recalculados para fondo claro.
- El azul de rotación `#4ea8de`, que `DESIGN.md` marcaba como "candidato a token",
  pasó a ser `--sec-partidos`.

**Pasada de la regla del naranja.** Al verlo corriendo aparecieron cinco naranjas por
pantalla. Lo que se corrigió, y por qué cada uno no era ni acción ni dato clave:

| Antes | Ahora | Razón |
| --- | --- | --- |
| `.chip.accent` naranja | pizarra | Un chip informativo no es una acción |
| `.step.active` naranja | azul de Partidos | El paso en curso es señalización |
| `.watch-card` borde naranja | franja verde Tablero | Es el resumen de la sección |
| Aro de `.avatar` naranja | filete neutro | Doce caras se comen el color de acción |
| `.slot-avatar` naranja | aro claro | Sobre la cancha azul se recorta mejor |
| Camiseta por defecto naranja | azul de cancha | Ídem, multiplicado por plantel |
| Botón de la barra en la semana | secundario | Dos primarios competían en pantalla |

**Mapa de secciones → pantallas.** Liga, Agenda y Rankings comparten el azul de Partidos
porque son la misma área: el color responde "¿qué parte del juego es esta?", no "¿qué
botón toqué?". `semana` no es una pantalla más — es la acción.

### El inicio como menú (ago 2026) — **parcialmente superado en sep 2026**

> Lo de abajo describe agosto. La barra de pestañas **volvió** en el marco fijo (ver "El
> marco fijo" más abajo): el Tablero es ahora *una* de las siete secciones, así que el menú
> de tiles sigue vivo y además hay acceso directo. Todo lo demás de esta sección —el tile
> como botón, el estado colgado del tile, el naranja— sigue vigente.

La barra de pestañas se retiró: el inicio (`src/ui/Hub.tsx`) es la navegación, con cuatro
bloques de tiles, el escudo y la fecha que viene en el medio, y la tira del plantel abajo.
La barra superior quedó mínima — club, nombre de la pantalla actual con el filete de su
área, **Inicio** y **Salir** —, y en el inicio la barra de recursos se oculta porque el
centro ya dice semana, caja y récord.

Reglas que esto agrega al sistema:

- **Un tile es un botón de pantalla, no una card**: ícono en cuadro, nombre en display y
  una línea de estado de hasta dos renglones. Sin sombra propia: la superficie es el bloque.
- **La izquierda es lo que se toca; la derecha, lo que se consulta** (sep 2026). La columna
  de la izquierda lleva *La semana* y *El plantel* —lo que hay que hacer y quiénes lo
  hacen, todas las semanas— y la derecha *La liga* y *La caja*. El orden del array de
  `blocks()` en `Hub.tsx` **es** el orden de lectura: los dos primeros van a la izquierda.
- **El estado se cuelga del tile que lo resuelve.** El semáforo vive en el texto y en un
  punto de 8 px a la derecha; nunca en el cabezal del bloque ni en el ícono.
- **El naranja sigue siendo dos por pantalla**: la caja del club y el botón de avanzar. El
  foco del teclado usa el color de área, no el acento.
- `.tabs` sigue documentado en el kit como componente, aunque el shell ya no lo use.

**Paso 4 hecho**: las cards llevan banda de color (ver `.vista .card > h3` en
`styles.css`). El `h3` que abre una card se pinta con el color de su área; si la card
arranca con otra cosa, se declara con la clase `card-band`.

### La pretemporada entra al sistema (sep 2026)

La pretemporada era la única pantalla del juego **fuera** del sistema: sin barra superior,
sin escudo, sin color de área y sin barra de recursos. Se leía como otra aplicación pegada
adelante del juego — y el propio mapa de secciones de este documento ya decía que
"Pretemporada y Mercado van con Plantel". Ahora lo cumple:

- Barra superior con escudo y nombre del club, y `--sec-plantel` como color de área.
- La barra de recursos fija abajo, con los mismos módulos que en temporada (semana,
  confirmados, caja, cuotas contra gastos, gestiones) y el botón de avanzar como único
  naranja. Antes esos siete números eran siete chips del mismo tamaño arriba de todo: al
  ser todos iguales, ninguno se leía primero.
- Tres pestañas (Inscripción · Plantel · Mercado) en vez de tres metros de scroll: **3105
  px medidos pasaron a 1002 / 905 / 1806**.
- Pasada de la regla del naranja, que ahí estaba rota del todo: había **quince** botones
  naranjas en una pantalla. "Anotarse acá" y "Contactar" pasaron al color del área; la
  liga elegida queda en `--good`. Queda uno solo: avanzar la semana.

Dos arreglos de sistema que salieron de ahí y valen para todo el juego:

- **`.hint` no tenía estilo propio.** Sólo existía dentro de `.confirm-bar`, así que la
  letra chica de las otras veinte pantallas salía con el mismo cuerpo que el texto
  principal. Ahora es `--fs-sm` en `--text-dim`, como corresponde a la letra chica.
- **`.band-right` y `.band-btn`**: el contador y el botón de plegar que van del lado
  derecho de una banda de cabezal, con la tinta apagada que pide el fondo de color.

**Y las acciones del club volvieron a existir.** No es diseño, es una regresión que costó
media mecánica: desde el commit de la semana estilo PC Fútbol, las diez acciones
(entrenar, asado, rifa, **buscar sponsor**, becar, cobrar cuotas, camisetas, descansar,
reclutar) arrancaban colapsadas todas las semanas detrás de un botón gris chico al lado de
"Pasarla sobre la hora". Gabi las buscó y concluyó que el sponsor ya no se podía. Ahora son
una card con su banda de sección, abierta de entrada, ocupando el medio metro de fondo
vacío que quedaba abajo del calendario.

## Relieve y planilla: la dirección D (sep 2026)

> **Estado: APROBADA por Gabi el 2026-09-01.** Canvas:
> <https://claude.ai/code/artifact/8f61cad0-5265-4bfc-a5a3-0bed93a14876>; fuentes en
> [`canvas/`](canvas/); registro en [ART_PIPELINE.md](ART_PIPELINE.md). Se implementa por
> tandas: ver [estado](#estado-de-implementación-de-d) al final de esta sección.

Gabi dijo que "todos los paneles lisos parece un juego hecho con Claude e IA". Medido en
`src/styles.css`: **6 transiciones, 2 animaciones y cero texturas o gradientes en los
paneles**, sobre 3304 líneas. El problema no es el arte —`public/arte/` tiene carácter—
es que el 95% de los píxeles son rectángulos crema iguales.

De tres tratamientos comparados sobre la pantalla de Plantel, Gabi eligió dos, y resultó
que no competían: uno era **estructura** y el otro **relieve**. La propuesta los compone.

**Lo que cambiaría. La paleta no está en esta lista:** sigue siendo la aprobada.

| | Hoy | Propuesta |
| --- | --- | --- |
| Superficie | `--panel` plano, borde 1px, sombra de un nivel | Chapa esmaltada: grano fino, `inset` claro arriba, línea de sombra abajo y sombra proyectada. Se apoya sobre la cancha en vez de flotar |
| Lista de jugadores | Una card por jugador | Una sola planilla con renglones: las cifras quedan en columna y se comparan de arriba abajo |
| Diales | Cuatro barras iguales por card | Cifra tabular + medidor de cinco segmentos con la pista hundida |
| Semáforo | En las cuatro barras siempre | Sólo cuando el dato está mal. El resto es tinta |
| Densidad | 4 jugadores por pantalla | 8 en la misma altura |
| Detalle físico | ninguno | Tornillos en las esquinas de la placa |

Nada de esto contradice los cinco principios: el chrome sigue neutro, el color sigue
siendo dato, el naranja sigue siendo uno solo por pantalla (la valoración) y la densidad
sube sin perder jerarquía. **Sí contradice** "sin biseles, sin degradados" de
[Anatomía de panel](#anatomía-de-panel) — es el punto de la propuesta, y por eso hay que
aprobarla o rechazarla en vez de aplicarla de a poco.

Queda **fuera**, aunque el boceto original lo tenía: la paleta oscura. El canvas guarda
esa versión (`DPizarron`) sólo para mostrar que la paleta es un eje aparte. El papel claro
está aprobado y no se reabre.

### Estado de implementación de D

**Tanda 1 — la materia: hecha.** Tres tokens nuevos en el `:root` de `src/styles.css`, para
que ninguna pantalla se invente la suya:

| Token | Qué es |
| --- | --- |
| `--grano` | Chapa esmaltada. Va con `background-blend-mode: multiply` sobre el color del panel; la opacidad está elegida para que `--panel` siga leyéndose como `--panel` |
| `--relieve` | Luz arriba, línea de sombra abajo y sombra proyectada. Una superficie apoyada, no un borde dibujado |
| `--hundido` | Lo contrario, para pistas y pozos donde va un dato |
| `--segmentos` | La máscara de cinco bloques que convierte cualquier barra en un medidor de tablero |

Aplicados a `.card` y `.player-card`. Y **las barras pasaron a medidores segmentados**: la
segmentación se recorta con `mask-image` y no se pinta con un overlay de color, porque la
barra vive sobre `--panel`, sobre `--panel-2` (la hover-card del partido) y sobre la
cancha, y con un color fijo los huecos cantaban en dos de los tres. El relleno sigue siendo
continuo, así que un 82 muestra cuatro bloques y un pedacito del quinto — más honesto que
redondear al bloque — y no hubo que tocar `Bar.tsx`, que lo usa medio juego.

**Tanda 2 — la planilla: hecha.** `ui/RosterList.tsx`: el plantel es una sola placa con
renglones, con las cifras en columna (comparables de arriba abajo), el retrato de 52 px, la
frase del jugador bajo el nombre, **el "por qué" en su propia columna** —la nota humana que
antes sólo estaba en la card— el rol previsto, y la valoración como único naranja. Los
cuatro tornillos van en el DOM y no en un gradiente, para no pelearse con el grano.

Entran doce jugadores donde antes entraban cuatro. Por debajo de 1180 px la columna del
vestuario es la primera que se cae: sin ella la fila sigue contestando "quién es y cómo
está".

El toggle de la pantalla pasó a **"Plantel"** (esta planilla) y **"Estadísticas"** (la tabla
densa y ordenable de `RosterSheet`, sin cambios: minutos, faltas, último partido). Son dos
preguntas distintas y las dos valen.

`ui/PlayerCard.tsx` se borró: era el único lugar que lo usaba, y una card de jugador sin
pantalla que la muestre es código muerto que el próximo que pase va a tener que leer para
descubrir que no corre. Sigue en la historia de git si alguna vez hace falta.

**Tanda 3 — el mercado: hecha (sep 2026).** `PreseasonView.tsx` (`MarketSection`): los
fichables y la libreta de la Carrera son una `.planilla.planilla-mercado` con sus propias
columnas —foto · quién (nombre, puesto · edad · cm, la frase de origen o el "por qué
vendría") · nivel · físico · lo que se sabe (chips) · acción—. Las cifras estimadas van sin
medidor: "71–85" o "★★★☆☆" ya dicen cuánto se sabe, y en tinta, porque el naranja de esa
pantalla es la acción. Los que ya no están van apagados (`.planilla-fila.dimmed`) en su
propia placa. El plantel de la pretemporada ("¿quiénes siguen?", `RosterRow`) es la misma
placa con menos columnas (`.planilla-plantel-ps`: quién · valoración · cómo viene · acción);
las filas `.ps-row` se borraron. Las tablas de la Liga (`LeagueView.tsx`: posiciones,
fixture, pirámide, segundo equipo) son `table.planilla`, la hoja de papel de mesa de control
de la planilla del informe. Sigue en cards la elección de liga: son tres o cuatro opciones
que se comparan de a una, no una lista. **Queda** la convocatoria, y es una decisión: sus
filas son historia y gestiones, no cifras (ver `ROADMAP.md`).

## El marco fijo (sep 2026) — implementado

Cinco tandas, una por commit, a pedido de Gabi después de mandar una maqueta de tablero y
preguntar "cuándo se pasa a eso" y "cómo hacemos para que no scrollee para abajo".

**El hallazgo que ordenó todo: la maqueta no era una dirección nueva.** Este documento ya
especificaba, desde agosto, la **barra de siete secciones** (ver "Barra superior") y **el
héroe de la izquierda** (ver "El héroe y los arquetipos"). Lo que había pasado es que el
código se separó del documento: en agosto se retiró la barra de pestañas y el héroe nunca se
construyó. O sea que la maqueta pedía volver al sistema, no cambiarlo.

| Tanda | Qué |
| --- | --- |
| A | El marco: las dos barras pasan de `sticky`/`fixed` a filas de la grilla. `--u` y `--ancho-app` fluido |
| B | Vuelve la barra de siete secciones. Tablero en tres columnas con héroe. Semana en dos |
| C | Quinteto (la pizarra deja de estar abajo del pliegue) y Partido en tres columnas |
| D | Informe en tres columnas; Plantel en cuatro pestañas (el DT deja de abrir la pantalla) |
| E | Liga en tres pestañas, pretemporada con cabecera quieta, y la regla final |

**Medido**: 22 pantallas × 3 resoluciones (1920×1080, 1366×768, 1280×720) = 66 chequeos, 0
fallos. Antes: 8 de 13 pantallas scrolleaban a 1080p y 11 de 13 a 1366×768.

### Lo que se sacó, y por qué

- **La tira de 5 cartas del quinteto** (`QuintetoStrip`): mostraba puesto, cara, nombre,
  altura, barra de físico y media de **los mismos cinco que la pizarra muestra justo
  abajo**. 180 de los 530 px que hay a 720p, y con ella la pizarra no entraba. La altura, su
  único dato propio, se mudó a la línea de cada puesto en la cancha.
- **El bloque CSS `.tabs`**: era el de las pestañas retiradas en agosto y hacía un mes que
  no lo renderizaba nadie. Su lugar lo ocupa `.secciones`.

### Lo que NO se hizo

La **ilustración de cuerpo entero** del héroe (la de la maqueta, y la que describe "El héroe
y los arquetipos") **no se generó**: se propuso y Gabi lo rechazó. La columna del Tablero
usó mientras tanto el retrato de arquetipo mostrando al referente del vestuario, y **el 5 de
septiembre se sacó**: ninguna acción del juego la cambiaba (ver "La ficha del jugador").
**Decisión de Gabi (sep 2026): el héroe se agrega cuando haya más arte.** El hueco que lo
espera es ahora la columna izquierda de la ficha del jugador (`.profile-retrato`).

## La conducta en palabras (T2, sep 2026)

El compromiso dejó de ser una cifra: es **una frase con el color del veredicto** y los
hechos al lado. En la planilla es la versión corta ("Está siempre", "Cuando quiere", "No
sabemos todavía") en la columna que era la cifra, con los hechos en el tooltip; en la
ficha, la frase entera como chip y los hechos debajo en letra chica (`ui/Conducta.tsx`).
Sin evidencia va en tinta apagada, sin chip de color: que el juego no sepa se tiene que
ver como no saber, no como un valor bajo. En el mercado, la fila "Referencias" lleva quién
habla en versalita chica y la cita entre comillas: es una voz, no un dato.

## Modo celular (sep 2026)

El marco fijo es para PC. Debajo de **900 px de ancho** el juego vuelve a ser una página:
el marco deja de medir el alto de la ventana, las dos barras se pegan arriba y abajo con
`position: sticky` (ocupan su lugar: no tapan nada), todo panel que scrolleaba por dentro
pasa a scrollear con la página, y las pantallas de dos y tres columnas quedan en una. La
barra de recursos se compacta (cuatro cifras en una fila, sin la letra chica; el botón
abajo) y la de secciones queda en íconos. Vive en un solo bloque al final de
`src/styles.css` y **no rediseña ninguna pantalla**: apaga el encierro, nada más. La regla
de que una pantalla con acción tiene que entrar sin scrollear sigue valiendo en escritorio.

Dos cosas aprendidas ahí que valen para todo el juego: una pantalla en grilla implícita
mide por el hijo más ancho (`grid-template-columns: minmax(0, 1fr)` y `min-width: 0` en
los hijos lo evitan), y para recortar a lo ancho sin convertir al contenedor en scroll
—que rompería el `sticky`— va `overflow-x: clip`, no `hidden`.

## Movimiento (T5, sep 2026)

Cinco animaciones, y ninguna más. La regla: **el movimiento cuenta algo que pasó** (un
número que subió, una lista que llegó, una pantalla que cambió); nada se mueve por decorar,
y todo dura menos que un parpadeo largo. Viven en un bloque propio de `src/styles.css`
("Movimiento") y en `ui/CountUp.tsx`:

| # | Qué | Cuánto |
| --- | --- | --- |
| 1 | El marcador sube número a número y late una vez mientras cuenta (`CountUp`, clase `contando`) | 600 ms, curva cúbica |
| 2 | Las filas de la planilla entran escalonadas (`--fila` en cada renglón) | 220 ms + 28 ms por fila |
| 3 | Fundido entre pantallas (`.vista`; la Semana remonta también entre etapas) | 120 ms |
| 4 | La barra segmentada se llena desde la izquierda (`.bar-fill`, `.mini-medidor i`) | 480 ms |
| 5 | El modal entra con escala y el velo con fundido (`.modal-backdrop > *`) | 160 / 120 ms |

Con `prefers-reduced-motion: reduce` **todo se apaga**: estas cinco, el pop del marcador,
las alertas y las transiciones de hover (bloque al final de la sección). El contador lo
consulta por su cuenta y salta directo al valor.

## El partido en vivo: la anatomía de la referencia (sep 2026)

Referencia armada por Gabi y aprobada el 2026-09-09
(`design/arte/referencias/2026-09-09-partido.png`), implementada en `src/ui/PartidoVivo.tsx`
y el bloque "El partido en vivo" de `src/styles.css`. Tres franjas: **la cabecera** (contexto
· nuestro escudo y nombre · marcador oscuro en chrome con el momento debajo · escudo y
nombre del rival · parciales), **el cuerpo** en tres columnas —nuestro equipo con el cambio
preparado, la cancha con los diez y el relato con filtros, el tablero táctico y el rival— y
**el pie** con el botón del cuarto. Las bandas de las dos cards de equipo llevan el color
del club (es dato: qué equipo es), la cancha es CSS y SVG, los escudos son procedurales.
Reglas que deja: el tablero táctico va arriba del rival porque es acción; la cancha es lo
que se achica con la ventana (`clamp(120px, 21vh, 250px)`); no se dibuja un control que
el motor no tenga.

### El reloj en vivo (sep 2026)

El cuarto se cuenta en tiempo: diez minutos del partido en unos quince segundos
(`SEGUNDOS_POR_CUARTO` en `PartidoVivo.tsx`), y todo lo que la pantalla muestra es **el
partido hasta ese minuto**: marcador, parciales, puntos por jugador, relato. Lo que el
motor ya sabe del resto del cuarto no se ve. Tres señales y ninguna más: el momento bajo
el marcador ("2do cuarto · 7'", con "· pausado"), la etiqueta roja **● en juego** en el
cuarto del relato, y la ficha del que acaba de anotar latiendo una vez en la cancha
(`.pv-ficha.anoto`, 0,9 minutos de partido). La última jugada entra con un fundido de 260 ms
(`.rj.nueva`) y el panel del relato se desplaza hasta ella; se desplaza el panel, nunca la
página. El pie cambia de forma mientras corre: Pausar/Seguir, Pedir minuto y Saltar al final
del cuarto; sin reloj, Jugar el cuarto y Simular el partido. Todo se apaga con
`prefers-reduced-motion`.

**La pelota muerta (segundo paso, sep 2026).** El motor simula por tramos de dos minutos y el
reloj pide el siguiente cuando llega al final del último jugado: lo que hacés con el reloj
corriendo (un cambio, la táctica, pedir minuto) entra en la próxima pelota muerta, y el relato
lo anota en su minuto como una fila más tenue, sin el punto de color (`.rj.cambio`,
`.rj.nota`), con el ícono de cambio o un punto. El texto de ayuda lo dice en los dos lugares
donde se decide: el pie ("entran en la próxima pelota muerta") y el tablero táctico ("Entra en
la próxima pelota muerta" mientras corre; "Se aplica desde el próximo cuarto" en el descanso).
Si el cuarto queda a mitad (una recarga), el momento dice "2do cuarto · 6' · pelota muerta" y
el botón, "Seguir el 2do cuarto".

**La defensa del rival (sep 2026).** En la columna del rival, debajo de las piernas, una línea
"Defienden · HOMBRE" con la pista de qué hacer contra eso (`.pv-defensa-rival`). Muestra la
defensa que le *viste*: con el reloj corriendo es la del último tramo terminado, y el cambio
entra al relato como nota al final de su tramo ("🛡 Unión Vecinal pasa a presionar la salida").
No se dibuja la pizarra del rival: lo que sabés de ellos es lo que se ve desde el banco.

## La franja del partido (sep 2026)

Regla nueva, salida de medir la pantalla del partido con la ventana de Gabi (815 px de
página): **una cabecera no puede pasar de ~90 px** en una pantalla con acción abajo. El
marcador grande y la tabla de cuartos eran la misma pregunta dos veces (213 px); ahora son
`.partido-franja`: quién (rival y chips) · el marcador con los parciales en una línea ·
cómo va (resumen, goleador, rachas, lesión). La usan el partido y el informe. Con la franja,
la pizarra compacta (`.pizarra-viva`: botones con etiqueta a la izquierda, una línea de
pista, las piernas adentro) y las filas de cambios de 27 px, el partido **no scrollea en
nada a 1920×815**; a 1366×660 sólo scrollean la lista de cambios y el relato. Antes del
salto el relato es "La previa" con la consigna de qué hacer, y la incidencia arbitral vive
en esa misma columna, no en el pie.

## T1: que el juego no se contradiga (sep 2026)

Tres reglas de sistema que salieron de cerrar la tanda T1 del
[diagnóstico](DIAGNOSTICO_2026-09.md):

- **La barra de recursos cuenta el partido de hoy.** El récord sale de `clubRecord()`, no
  de la tabla: la tabla se entera con el informe, y la barra no puede decir 0-0 con el
  partido ganado. Debajo del récord va el marcador en curso ("en juego 14-15") o el final
  ("hoy 68-58"); el resto del tiempo, "en la liga". La consigna de la fase también cambia
  al terminar: "Terminó el partido: mirá el informe".
- **Sin fechas jugadas, la posición es "—".** Una tabla de ceros no ordena nada, y "1°"
  antes de jugar es una mentira chica que se lee como bug. Vale para el Tablero, el tile
  de Tabla ("10 equipos · sin fechas jugadas") y la ficha del rival.
- **El plantel se cuenta una sola vez y se llama "en el plantel".** Barra de recursos,
  Tablero, El club, Historia y convocatoria usan el mismo denominador (`activePlayers`) y
  la misma palabra. "Confirmados" es de la pretemporada (los que siguen la temporada) y
  "Inscriptos" queda reservado para el multi-liga.

Y la **cabecera de la pretemporada es una línea**: `.ps-estado` pasó de card de 160 px a
tira de ~40, con la liga a la izquierda y los riesgos como chips (`.chip.warn`) con el
porqué en el `title`. Las cifras que el panel repetía —confirmados, caja, cuotas— ya viven
en la barra de recursos de abajo; en la cabecera sólo va lo que está mal.

## Cómo volver atrás

Cada paso queda en un commit propio. El arte
anterior no se borra:

- La dirección cálida sigue viva en su artifact y en la maqueta HTML de las 24 pantallas.
- Para volver al tema oscuro azul: `git checkout main -- src/styles.css src/App.tsx
  src/ui/Avatar.tsx`. El motor no se tocó en ningún momento.
- Para empezar el arte de cero además: `git checkout main -- design/` y estos documentos
  desaparecen sin dejar rastro.
