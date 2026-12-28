# Roadmap

Una página: **qué sigue y en qué orden**. Lo hecho vive en [`CHANGELOG.md`](CHANGELOG.md);
el estado del juego medido y el plan de acción completo, en
[`design/DIAGNOSTICO_2026-09.md`](design/DIAGNOSTICO_2026-09.md).

> **Desde el 15/10/2026 manda [`design/RELEASE_V1_PLAN.md`](design/RELEASE_V1_PLAN.md)**: la
> auditoría del estado real y el plan de cierre de la V1.0 (alcance, backlog P0–P2, etapas,
> inventario de assets y decisiones abiertas). Lo de abajo queda como contexto hasta que se
> reescriba esta página en la Etapa 0 del plan.

## Plan de la semana (28/12/2026 al 3/1/2027)

Desde el 7/12 la jefatura de proyecto la lleva Claude: revisa los PR de los agentes (Claude
y Codex), integra a `main` lo que pasa build, tests, fuzz y sim, y renueva este bloque cada
domingo. Gabi revisa cada tanto.

**Revisión del domingo 27/12.** Había un solo PR abierto, el **#72** (el bloque de la tarea
nocturna de esa misma madrugada: una pasada por la interfaz en Difícil, Fácil y 1920×1080,
14 commits), y se **integró** a `main` con un merge. Motivo: sin conflictos, todo en verde y
dentro del alcance de una pasada de coherencia. Verificado con el PR mergeado sobre `main`:
`npm ci`, build, **566 tests**, fuzz (0 problemas, 0 textos rotos), `npm run sim` con y sin
el PR (victorias dentro de ±1,5 puntos y caja dentro de ±$27, como declaraba), `npm run e2e`
6/6 y capturas propias a 1366×768 y 1280×720 del diario de la pretemporada y del informe con
un suplementario. Leído el diff entero: sin dependencias, sin arte, sin migraciones de
guardado, `balance.ts` sin tocar. Trae una regla declarada en su commit (el Día de la Madre
en su domingo), que va a la lista "Confirmar o revertir". No verificado en pantalla: PR1 y
PR2 con dos suplementarios, la fila del mercado y el pedido de cuota en la libreta (no
salieron en las partidas capturadas). No se devolvió nada y no hay ramas de Codex nuevas
(las dos `codex/*` no tienen PR ni commits de esta semana).

**Antes, el 27/12 a la madrugada y a pedido de Gabi**, habían entrado por fast-forward los
seis PR de la semana, **#66 a #71**, que venían apilados como pide la regla (build, 558
tests, fuzz, e2e y las simulaciones del CI; una migración v26 → v27 con su test). El detalle
de cada bloque está en el [`CHANGELOG.md`](CHANGELOG.md).

**Cómo vino la tarea nocturna.** Cumple el plan y el orden: la tabla entera salió la primera
noche (#66), los PR vinieron apilados y sin chocar (el desvío de la semana anterior quedó
corregido) y nada de lo preguntado a Gabi se implementó. El desvío que queda es más fino:
con la tabla agotada, seis de los siete bloques fueron pasadas de coherencia, y cinco de los
siete dejaron una regla nueva "declarada" (#66, #68, #70, #71 y #72). Cada una es chica y
está medida, pero la lista de "Confirmar o revertir" ya tiene trece salidas sin respuesta y
crece más rápido de lo que Gabi la puede mirar. Por eso esta semana la tabla trae cinco
tareas de herramienta y documento que no dependen de él, y la regla de abajo se ajusta: en
una pasada de coherencia, una regla nueva se anota como pregunta y no se implementa.

**Reglas para la tarea nocturna:**

- **De dónde partir:** si no hay PR propios abiertos, de `main` actualizado. Si hay alguno
  abierto sin integrar, **apilar sobre la rama del más reciente** y decirlo en la
  descripción ("va encima del #N"), así no chocan entre sí y la revisión los integra en
  fila. Un PR por noche, contra `main`.
- **Qué tomar:** la tarea del día de la tabla antes que pulido de textos. Si está hecha o
  bloqueada, la siguiente de la tabla; si se terminó la tabla, pasada de coherencia jugando
  por la interfaz **sin cambiar reglas**.
- **Lo que está preguntado a Gabi no se implementa** hasta que conteste, aunque haya una
  recomendación escrita. Si un arreglo obliga a elegir entre las opciones de una pregunta
  abierta, se anota y se deja.
- **Reglas nuevas (ajustado el 27/12):** un cambio de regla del motor o de la economía sólo
  entra si lo pide la tarea del día, declarado en el PR con su medición y en su propio
  commit. En una pasada de coherencia no: si un texto y el motor se contradicen y arreglarlo
  obliga a cambiar cuándo o cómo pasa algo, se corrige el texto si alcanza o se anota la
  pregunta acá abajo, con la medición, y se deja. Arreglar un error (algo que el motor hace
  distinto de lo que su propio código y sus tests dicen) no es una regla nueva.
- **El domingo no hay tarea nocturna de revisión:** la revisión semanal y este bloque los
  hace la rutina del domingo. Si la tarea nocturna corre un domingo, sigue con la tarea más
  vieja sin hacer de la tabla; no combina PR ni reescribe el plan.
- Lo hecho va al changelog; acá sólo bloqueos y preguntas. Nada de arte ni de dependencias
  nuevas (actualizar una que ya está también espera a Gabi). Una migración de guardado
  lleva su test.

El backlog P0 y P1 sin bloqueo está agotado (ver abajo), así que la tabla toma lo que pide
el checklist de salida (`RELEASE_V1_PLAN.md` §9) y P0-23, que no necesitan una decisión:

| Día | Tarea (id de `RELEASE_V1_PLAN.md` cuando lo tiene) |
|---|---|
| Mar 29 | **Las preguntas a Gabi, en una sola lista (P0-23)**. Hoy hay unas cuarenta repartidas entre este bloque y "Decisiones que están en la cancha de Gabi", varias repetidas y varias ya resueltas en el código (el sponsor que cruza el verano, la multa con seis, el que se va al rival, el nombre de la comisión en la T1, el quinteto sugerido y las promesas, el cierre del segundo equipo). Comprobar cada una en el código, tachar las resueltas diciendo cómo quedaron, unir las repetidas y dejar una sola lista ordenada por lo que destraba, con las diez primeras arriba. De paso, sacar de esta página los "Bloque autónomo del …" de noviembre y diciembre (ya están en el changelog) y las cifras viejas ("61 tests", "115 tests"). Sólo `ROADMAP.md`, de "Backlog P0" para abajo: el plan, las reglas y la tabla no se tocan. No se contesta ninguna pregunta ni se cambia código. *Adelantado el 27/12 (Claude, revisando el código; falta unir y reescribir):* **resueltas** el sponsor que cruza el verano (`sponsors.ts`, P0-02), el cierre del segundo equipo, la multa con seis, el nombre de la comisión en la T1, el quinteto sugerido con las promesas (P1-18), la Carrera que abre en La libreta con el plantel vacío y "el tercer tiempo de ellos" (Los Cardales, de la Divisional B, tiene `tercer_tiempo`). **A medias:** el que se va a un rival con nombre (sí en `dt_rival_tienta`; `oferta_rival` lo sigue mandando a un club al azar) y el "exige lo que ya iba a hacer" del mercado (la media cuota ya no sale; "no piensa pagar · exige beca" sí). **Siguen abiertas tal cual** las demás de esta página, incluidas las ocho (a–h) de "Eventos que prometen algo", las once "opciones que no convienen nunca", el clásico del barrio, la asamblea siempre igual, Unión Vecinal primero, el cierre que no mira el fiado, la promesa "no entrenar", el pase del fichaje, el moroso, las becas, los tres del informe, los cuatro de la ficha, la bronca del campeón, el techo de la técnica, el forfeit y las pantallas grandes |
| Mié 30 | ~~**El marco fijo, vigilado por el e2e**~~ *Hecho el 27/12 (ver el changelog): la captura de cada pantalla lo chequea, en las siete secciones a 1440, 1366 y 1280 y en el recorrido de recarga (todas las fases del partido) a 1440 y 1280; no había nada roto. La tarea de esta noche pasa a la del jueves.* **El marco fijo, vigilado por el e2e** (lo que quedaba de `check:pantallas`, ver `design/PLAN_MARCO_FIJO.md`): en `e2e/secciones.spec.ts` y en el recorrido de la Partida directa, comprobar a 1366×768 y 1280×720 que ningún panel scrollea por dentro (salvo el relato del partido) y que el botón naranja del pie está entero a la vista en cada pantalla. Sin dependencias nuevas. Lo que falle se arregla si es maquetado; si pide rediseñar una pantalla, se anota |
| Jue 31 | ~~**El checklist de salida, medido (§9)**~~ *Hecho el 28/12 (ver el changelog y `design/BALANCE.md`, "El checklist de salida, medido"): victorias y plantel cumplen; cinco objetivos fuera de banda y una pregunta nueva abajo. El save v24 de verdad carga y juega.* **El checklist de salida, medido (§9)**. Con `npm run sim:carreralarga` y `npm run sim`, anotar en `design/BALANCE.md` cómo está hoy cada criterio que se puede medir: victorias por temporada dentro de 25–75%, quiebras sin gestión bajo 5%, el plantel que no se desarma ni se vuelve imbatible, y cada objetivo de `BALANCE.md` en banda o fuera. Y el del guardado: un test en `tests/guardado.test.ts` que cargue un save de muestra v24 (armado con el código del commit que publicó la v24, guardado como archivo en `tests/`) y juegue una fecha. Sólo medición, documento y test: no se toca ningún número |
| Vie 1 | ~~**Los textos en ligas que no juegan el lunes**~~ *Hecho el 28/12 (ver el changelog): el fuzz juega la mitad de las directas en el Comercio, la C, la Plaza y la Segunda del Centro, y marca citas, llamadas, entrenamientos y franjas que no van con el fixture; salieron y se arreglaron (sólo texto) la comisión y el delegado en la liga de los martes, el corte de luz "a la tarde" con partido de noche, el hijo del sponsor y cuatro frases del vestuario. La de los jueves no entra: sólo la juega el segundo equipo.* **Los textos en ligas que no juegan el lunes**. El #72 encontró a mano tres textos con "el lunes" escrito y un torneo "el domingo" en la liga de los domingos. Hacerlo sistemático: que `npm run fuzz` juegue también partidas en una liga de otro día y otra franja (la de los jueves, la de los domingos a la mañana) y marque como texto roto cualquier día de la semana o momento del día ("a la noche", "el finde") que no coincida con la fecha del fixture. Arreglar lo que salga si es sólo texto |
| Sáb 2 | *Adelantado el 28/12 lo de "si no hay ninguna" (no había respuestas): el e2e juega la Partida directa en Difícil y en Fácil hasta el cierre y mira las siete secciones a 1920×1080 (1280×720 ya estaba). Si el sábado hay respuesta de Gabi, la tarea sigue siendo hacer la que más destrabe.* **Lo que Gabi haya contestado**: si hay respuesta a alguna pregunta, hacer la que más destrabe, con su test (D-03 no: sigue en pausa hasta que la confirme). Si no hay ninguna: sumar al e2e lo que el #72 recorrió a mano y hoy no vigila nadie (la Partida directa en Difícil y en Fácil hasta el cierre, y las siete secciones a 1920×1080 y 1280×720) |

El domingo 3/1 es la revisión semanal (no es tarea nocturna).

Antes de empezar cada tarea, comprobar en el código que no esté ya hecha.

**Backlog P0 de la V1 (comprobado el 27/12): 21 hechas de 27.** Igual que el 20/12: en la
semana no entró ninguna de las seis que faltan ni contestó Gabi ninguna de sus decisiones.
(Comprobado el 27/12: no existe la acción de liberar jugador, P0-04; los tests de migración
arrancan en v20, no en v2, P0-07; y ningún commit de la semana toca P0-03, P0-11, P0-13 ni
P0-15. Las 21 hechas no se volvieron a revisar una por una: siguen cubiertas por sus tests,
que pasan.)

- Hechas: P0-01, P0-02, P0-05, P0-06, P0-08, P0-09, P0-10, P0-12, P0-14, P0-16, P0-17,
  P0-18, P0-19, P0-20, P0-21, P0-22, P0-23, P0-24, P0-25, P0-26 y P0-27 (P0-20 sin
  arte nuevo, con una capa de prueba hecha en código).
  P0-09 (el recorrido en el navegador, `npm run e2e`) entró el 20/12 con el visto bueno de
  Gabi a D-02, en la rama `claude/nice-archimedes-pbfs6i`.
- Sin bloqueo: ninguna.
- Bloqueadas por una decisión de Gabi (las seis que faltan): P0-03 (D-04), P0-04 (D-05),
  P0-07 (D-06), P0-11 (D-03) y, detrás de P0-11, P0-13 y P0-15. **D-03 está en pausa a
  pedido de Gabi (20/12)**: prefiere la opción A (que el día cuente en la fuerza), pero no
  es para decidir a la ligera. No se implementa hasta que lo confirme.
- Del P1 ya están: P1-02, P1-03, P1-04, P1-07, P1-11, P1-12, P1-14, P1-15, P1-16, P1-18,
  P1-19 y P1-20 (12 de 20). Sin bloqueo no queda ninguna: P1-13 tiene hecha la primera parte
  (#66) y la segunda espera a Gabi (pregunta abajo; el chunk del juego mide 816 kB el 27/12).
  Bloqueadas: P1-08, P1-09 y P1-17 (preguntas abajo), P1-01 (detrás de P0-11), P1-05 y
  P1-06 (D-07). P1-10 (escenas en `image-set()`) ya no tiene dependencia de código, pero
  necesita las escenas a 2560: si no existen es arte y espera a Gabi.

**Integrado el 20/12 con una salida elegida en algo que estaba preguntado a Gabi.** Entraron
porque cada uno hace que el motor cumpla lo que el texto del juego ya decía, está declarado
y medido en su PR y vive en su propio commit; si preferís la otra salida, se revierte ese
commit y nada más:

- **Eventos sin plata** (#59): si la caja no alcanza, la opción no cobra a medias y tiene un
  desenlace propio con efectos chicos. Medido: 1 de 916 eventos cae ahí.
- **Promesa de titularidad** (#59): no se evalúa la semana en que el jugador no estuvo
  disponible. Medido: no cambia nada en 120 temporadas.
- **Segundo equipo** (#62): la inscripción cierra cuando su torneo ya no entra (hasta la
  fecha 3 en una temporada de 9).
- **Multa por planilla con seis, $20** (#63), **el que se va a un rival con nombre juega ahí
  al año siguiente** (#63) y **segunda técnica del partido = expulsión** (#63).
- **"Los que pusieron plata" en la T1 de la Carrera** (#65): el nombre que faltaba decidir
  quedó en el que ya usaban la noticia del arranque y `objectives.ts`; desde la T2 es "la
  comisión". Vive en un solo archivo (`src/game/comision.ts`): cambiarlo es una línea.
- También entraron, sin estar preguntados pero con regla nueva y medición: los tanteos de
  los partidos ajenos (ganador 61-78, margen 1-15; no cambia quién gana, sí algún
  desempate), las broncas de plata sólo del que está al día, las ventanas de dos eventos y
  la cena que se hace aunque se vaya el organizador.

**Bloqueado, esperando a Gabi** (preguntas concretas, las más importantes primero):

- **(28/12) El checklist de salida: ¿qué se hace con lo que quedó fuera de banda?** Medido en
  `design/BALANCE.md` ("El checklist de salida, medido"). Dos cosas para decidir, sin tocar
  nada hasta que contestes: (1) "quiebras sin gestión < 5%": por temporada da 2,5%, pero en la
  carrera larga las 40 carreras quietas quiebran entre la T1 y la T4 (el 20/12 se dijo que eso
  era lo buscado); ¿el criterio es por temporada (cumple) o por carrera (no cumple, y habría que
  cambiar el criterio o el juego)? (2) Cinco objetivos fuera de banda: la mejor táctica (presión
  +5,4 sobre zona, mixta +11), remontadas propias 2,5% (objetivo ~5%), nos remontan 5%
  (objetivo 7–10%), semanas sin ausencias ~25% (objetivo ~1/3) y tramos sin cubrir del plan
  por defecto 20% (era 15%). ¿Se ajustan en `balance.ts` para la V1.0, o se registran como
  decididos así? Recomendación: registrar como decididos los dos de remontadas y las semanas
  sin ausencias (ninguno se siente jugando), y mirar en una sesión aparte los tramos sin cubrir,
  que empeoraron desde septiembre.

- **La caja de la primera temporada de la Carrera** (la más urgente; el detalle y las
  perillas medidas están en "Decisiones que están en la cancha de Gabi", más abajo). Medido
  de nuevo el 13/12 con la libreta nueva: se retiran por caja 48 de 59 clubes sin gestión.
  Comprobado el 20/12 que no es un sesgo del harness (eligiendo la opción gratis de cada
  evento da lo mismo: 50 de 59) y que pasa jugando por la interfaz: tres Carreras sin
  gestión se retiraron entre la fecha 2 y la 6. Desde el #65 el cierre de la lista al menos
  avisa cuando la caja arranca justa.
- **D-03 → P0-11, P0-13 y P0-15**: ¿el "día" del jugador entra en la fuerza o sale de la UI?
  Es la que más backlog destraba (tres P0). *En pausa (20/12): Gabi se inclina por la A
  ("si el día no cuenta no tiene sentido la decisión") pero lo quiere pensar.*
- **D-05 → P0-04** (liberar jugador): ¿tope de plantel 14, 15 (el de "Reclutar") o sin tope?
  ¿Y liberar a uno cuesta clima, prestigio social o nada?
- **D-04 → P0-03** (quiebra en el cierre): ¿un aporte de la comisión por temporada, y el
  segundo rojo seguido quiebra también en el cierre? **Dato nuevo (20/12):** las quiebras de
  la carrera larga con gestión mínima eran del harness (becaba en los eventos). Corregido,
  0 de 40 carreras quiebran y la caja crece ~$500 por temporada; sin gestión, el club en
  marcha sigue quebrando en la T2–T3 (`design/BALANCE.md`). Puede que la pregunta ya no sea
  cómo no quebrar sino en qué se gasta la plata que sobra.
- **¿Al moroso que paga solo se le perdona el resto?** (del 24/12, PR #69): paga una sola
  semana (`morosoPagaMaxSemanas: 1`) y el resto de la deuda se borra. Desde el #69 el libro
  lo dice ("pagó una de las 5 cuotas que debía; el resto se le perdonó"). ¿Así, o debería
  seguir debiendo lo que falta? (Mueve la caja: habría que medir con `npm run sim`.)
- **¿Los de emergencia cubren el puesto vacío?** (del 25/12, PR #70, regla declarada en su
  commit): cuando la comisión sale a buscar jugadores para llegar a 8, ahora cada uno toma un
  puesto que no tenga nadie (antes, puesto al azar: se fueron los tres bases y llegaron un
  alero y dos pívots). Medido: con gestión, nada cambia; sin gestión, ruido. Si no va, se
  revierte ese commit solo.
- **Las becas son para siempre** (del 20/12): una beca dada en cualquier pretemporada sigue
  todas las temporadas que siguen (el verano sólo limpia la cuota pendiente), aunque la
  promesa anotada ("No pagar cuota (beca total)") lleva la temporada. "La figura pide beca"
  sale en cada pretemporada: becando a todos, un tercio de las carreras largas quebraba entre
  la T5 y la T10. ¿La beca dura una temporada y se renegocia en el verano, o es para siempre
  (y conviene que la ficha lo diga)?
- **Dependencias de desarrollo con avisos de seguridad** (del 27/12): `npm audit` marca 12
  (3 críticas, 4 altas, 5 moderadas), todas en herramientas de desarrollo: con
  `npm audit --omit=dev` da 0, así que no viajan al juego. El plan las deja para la Etapa 7.
  ¿Se actualizan ya (con build, tests y e2e) o se espera al release candidate?
- **P1-13, segunda parte** (del 21/12): el chunk del juego quedó en 803 kB partiendo las
  pantallas. Bajar de 500 obliga a partir el motor (por ejemplo, cargar los eventos aparte, con
  el reducer esperando un `import()` al pasar de semana). ¿Se hace, se baja P1-13 a P2 (el
  juego de Steam se instala), o alcanza con esto?
- **D-06 → P0-07**: ¿soporte de saves desde v20 y los anteriores sólo con respaldo y aviso?
  (El respaldo y el aviso de "save viejo" ya están.)
- **Confirmar o revertir lo integrado el 20/12 con salida elegida** (la lista de arriba:
  eventos sin plata, promesa con el jugador ausente, cierre del segundo equipo, multa con
  seis, destino del que se va, segunda técnica y "los que pusieron plata"). Si alguna no va,
  alcanza con decir cuál. **Y las de la semana del 21/12** (integradas el 27/12, cada una en
  su commit): la cancha/árbitros sin caja dejan en rojo y la multa duplicada sin plata anota
  al club entre los deudores (#66); la salud financiera del cierre se mide contra la
  inscripción si es mayor que la caja inicial (#66); el Día de la Madre y la final del
  Mundialito, una vez por año (#68); los de emergencia cubren primero el puesto vacío (#70,
  regla nueva); y el que entra en el descanso juega el cuarto siguiente (#71, mueve un poco
  el azar del reparto). **Y la del 27/12** (#72, integrada el 27/12; commit `d6d74c8`):
  el Día de la Madre sólo sale la semana del segundo domingo de mayo, en las ligas que
  juegan el lunes siguiente (salía en abril y "el miércoles"); esa semana, si hay momento,
  es ése. Las otras ligas ya no lo tienen: si se prefiere que salga también en ellas (con
  el almuerzo dos o tres días antes del partido), es otra regla.
- **D-01**: ¿la V1.0 es la versión web o ya el build de Steam? Las Opciones (P0-22) entraron
  porque sirven igual en los dos casos; el audio (D-11) y la pantalla completa nativa
  dependen de esta respuesta.
- **P1-08** (promesa "no entrenar seguido"): el plan dice "si entrena con la promesa, se
  rompe", pero ir a entrenar lo decide el jugador. ¿La promesa debería hacer que falte a los
  entrenamientos sin que nadie se queje, o que la rompa el club si lo obliga?
- **P1-09** (colores únicos dentro de cada liga): con diez pares y ligas de diez, cumplirlo
  obliga a que el club cambie de camiseta según la liga donde caiga, y hoy la identidad sale
  del nombre. ¿Más pares de colores, o se acepta repetir entre rivales (ya no con el club)?
- **P1-17** (mundo distinto entre carreras): el club en marcha arranca siempre contra Unión
  Vecinal. ¿Es a propósito (primer partido conocido) o se sortea el fixture por partida?
  Va con esto (del bloque del 18/12): en la asamblea de delegados el voto de cada club sale
  del nombre y la temporada, así que en la T1 de la Divisional B el resultado es siempre el
  mismo (sale el horario; la multa por planilla con seis no sale ni con tu voto). ¿Se sortea
  también por partida?
- **Pantallas grandes** (del 18/12): a 2560×1440 el juego ocupa una columna de ~1360 px en el
  medio, con letra de 13-16 px y el resto vacío. ¿Se escala la interfaz en monitores de 1440p
  en adelante (por ejemplo, todo un 33% más grande desde 2400 px de ancho) o se deja así?
- **"El tercer tiempo de ellos"** (del 18/12): como el clásico del barrio, no sale nunca en
  Partida directa: ningún rival de la Divisional B tiene cantina ni tercer tiempo en su
  ficha. ¿Se le da ese rasgo a uno (Bohemios del Parque o Unión Vecinal) o queda para otras
  ligas?
- **Eventos que prometen algo que el partido no hace** (auditoría del 18/12; las que se
  arreglaban sin decidir ya están en el #63): (a) "El juez que viene": "Hoy ni una palabra
  con el juez" o ir a saludarlo no cambian nada en el partido (la técnica la sortea el
  relato entre los calentones en cancha). ¿Que la elección baje o suba la chance de técnica
  de ese jugador? (b) "Votar los árbitros pagos" cuesta $40 y no cambia a los árbitros.
  ¿Que con árbitros pagos no toque el "casero" el resto de la temporada? (c) La comisión
  "sigue hablando en dos fechas" y no vuelve. ¿Se agrega esa segunda visita o se saca la
  frase? (d) En la Carrera, el contacto que bajás de la libreta por malas referencias
  ("queda descartado") puede volver a mitad de temporada como "el que en el verano te dijo
  que no". ¿El descartado no vuelve, o vuelve con su propio texto? (e) "El dúo de amigos"
  (los fichás a los dos o a ninguno) no mira la regla de la plaza ("las figuras ni te
  atienden") y, si no alcanza la plata, "sigue esperando" pero no vuelve y se los puede
  fichar de a uno. ¿Se respeta la regla de la plaza y se cierra la oferta? (f) En el
  partido, "llegó a cuatro faltas… una más y se va" deja el riesgo de la quinta sólo para
  el cuarto siguiente: después del descanso, o si el plan lo saca y vuelve, ya no corre.
  ¿Las faltas se arrastran todo el partido? (g) Los momentos de la semana dicen "el que
  viene, viene con cara de no haber dormido" (parciales) o "llegan con la siesta encima"
  (Día de la Madre), pero sólo sacan gente: los que vienen llegan frescos. ¿Que lleguen con
  menos piernas? (h) El encargo "N asados con más de la mitad del grupo" cuenta un asado
  recién con el 55% (con 11 en el plantel, 6 no alcanzan). ¿Se baja el umbral a la mitad o
  se cambia el texto?
- **La incidencia del descanso cae en uno que el plan va a sentar** (del 26/12, jugando
  partidos a mano): con "Rota solo", la técnica, el roce o las cuatro faltas al final del
  1er cuarto le tocan casi siempre a un titular que el plan manda al banco en el 2°. El
  riesgo de "Bancarlo y calmarlo" o "Usar la bronca" sólo corre si está en cancha al
  arrancar el cuarto, así que la decisión sale gratis (y "Usar la bronca" da la intensidad
  sin riesgo). Medido por el reducer en 300 partidos: de 134 incidencias del descanso con
  un jugador, en **66** el plan lo sienta en el cuarto siguiente. Es la (f) de arriba, más
  general. ¿(A) la incidencia elige entre los cinco que juegan el cuarto que viene, (B) el
  riesgo queda pendiente hasta que vuelva a la cancha, o (C) se deja y la pista lo dice
  ("igual sale al 2° por el plan")? (A) cambia a quién le toca y mueve el azar; (C) es
  sólo texto.
- **"Menos movimiento" deja sin minuto pedido** (del 26/12): con esa opción, "Jugar el
  cuarto" lo juega entero de una (sin reloj), así que nunca hay pelota muerta a mitad de
  cuarto: no aparece "Pedir minuto" (P0-14) ni se puede cambiar en el medio. ¿Se deja así
  (es una opción de accesibilidad y el cuarto entero es lo que promete), o con menos
  movimiento "Jugar" avanza de a un tramo (dos minutos, sin animación) con "Pedir minuto"
  en cada pelota muerta?
- **"La comisión pide explicaciones" en la Carrera T1** (del 20/12): el resto de los textos
  ya dicen "los que pusieron plata" en la primera temporada de la Carrera, pero este evento
  nombra a los tres de la comisión y la sede, y sale con tres derrotas al hilo también ahí.
  ¿No sale en la T1 de la Carrera, o sale con los que pusieron plata (texto nuevo, mismo
  efecto)?
- **Balance de la carrera larga**: la técnica del plantel sube sin techo con entrenamiento
  semanal (63.7 → 74 en diez temporadas). ¿Se acepta o se busca un techo?
- **Espacio en el cierre de la temporada** (del #56): sigue a la pretemporada sin
  confirmación, como el botón naranja. ¿Está bien, o el cierre se pasa sólo con el mouse?
- **El clásico del barrio** (del #62): el evento `clasico_barrio` pide un rival del mismo
  barrio y en la Partida directa no hay ninguno (el club está en Parque Batlle; ningún rival
  de la Divisional B): 0 veces en 80 temporadas. ¿Bohemios del Parque pasa a Parque Batlle,
  o el clásico queda para la Carrera y las otras ligas?
- **Sponsor "sin papelón" y el forfeit** (del #62): no cuenta el forfeit (20-60). Es raro
  (0 en 120 temporadas medidas), pero ¿debería cortar el contrato?
- **El tanteo del forfeit** (del #64): el que no junta cinco pierde 20-60
  (`forfeitScore` en `balance.ts`), el informe y el fixture lo muestran como un partido y
  la tabla le suma +40 de diferencia al rival (en una partida jugada, Bohemios quedó 3° con
  +42, 40 de ese forfeit; la diferencia desempata). El reglamento FIBA da 20-0. ¿Se pasa a
  0-20, o el 20-60 es a propósito?

**Preguntas chicas de la semana** (del #60 y el #61): el que "solo llega a los partidos de
22:00", ¿llega tarde a uno de las 23:00? Hoy sí (la Liga del Centro juega 21:30 y 23:00 y
lo avisa en los dos horarios). Y de arte, sin tocar: en Barlow la tilde de la "í" casi no
se distingue del punto a 13–18 px ("Pagaría", "día", "Pívot" se leen sin tilde); si
molesta, es cambiar o ajustar la fuente del texto corrido. Propuesta sin hacer: una opción
de velocidad del reloj del partido en Opciones (hoy un cuarto tarda unos 16 s).

**Sin verificar todavía:** Esc con una pantalla completa real (el navegador sin pantalla no
la activa; se comprobó que el bloqueo de teclado se pide y se obtiene).

**Después, en orden:** lo que destraben las decisiones de arriba (P0-11 primero); P1-13 si
no baja a P2; P1-10 (escenas en `image-set()`); arte definitivo (Etapa 5) y armado para Steam.

**Arte:** no entra en la tarea nocturna. Nada de arte nuevo se integra sin aprobación
visual de Gabi; la rama `art/72-player-portraits-preview` espera esa aprobación.

## Dónde estamos (sep 2026)

El juego no está flojo de contenido: tiene liga viva con pirámide de 8 divisionales, mundo
con personas persistentes, pretemporada con mercado y elección de liga, partido cuarto a
cuarto con informe, vestuario con voces por arquetipo y una economía con cuotas, sponsor y
fiado. Está flojo de **coherencia, foco y acabado**, y eso es lo que ordena esta lista.

Del plan de septiembre ya están cerradas **T0** (esta página, los tests y el CI), **T1**
(el juego no se contradice), **T2** (el compromiso se descubre: el número salió de la UI
y en su lugar está la ficha de conducta), **T3** (el modo Carrera: el club desde cero,
con la intro en tres escenas, la libreta de contactos, el favor, la bola de nieve y el
corte de los ocho) y **T4** (jugar con cinco dejó de ser el default: el partido rota solo
si hay banco, la pizarra avisa, y las broncas ya no son sólo por minutos), además del
**marco fijo** (las dos barras y el botón de seguir quietos; el contenido scrollea como un
solo bloque y ningún panel por dentro, desde que Gabi lo jugó en la notebook), la
**dirección D** (relieve y planilla) y **las cinco animaciones**.
De **T5** (el salto de arte) está hecho lo que era código: el brief de la lámina, escrito y
reproducible; lo que falta son aprobaciones de Gabi. El motor tiene build limpio, 61 tests
que recorren temporadas enteras por el reducer y un harness de balance con los números en
objetivo.

## Las próximas cosas

La **economía con arco** salió (sep 2026, ver el changelog): el sponsor es un contrato con
condiciones, la rifa tiene historia, la dificultad también es de caja, y sin gestión el
club quiebra la mitad de las veces que antes. Lo que sigue:

1. **T5 · El salto de arte** (gobernado por
   [`design/ART_PIPELINE.md`](design/ART_PIPELINE.md); depende de Gabi, no de código). El
   brief está en [`design/arte/BRIEFS/`](design/arte/BRIEFS/LEEME.md): el retrato deja de
   ser un archivo y pasa a ser una receta de capas (base × expresión × pelo × barba ×
   camiseta) compuestas en runtime por la `appearance` del jugador, en dos pasos para no
   gastar de más (prueba de registro ≈12 créditos, lámina de 12 caras ≈60). *Sale cuando:*
   dos jugadores del mismo arquetipo en la misma pantalla no se ven iguales.

2. **UI V2: arte, polish y personalidad** (depende de arte y de Gabi). La **UI V1** está
   hecha (sep 2026, ver el changelog): todo el juego habla el idioma del Tablero aprobado, con
   escenas provisionales. Lo que sigue está ordenado en
   [`design/UI_V2_PENDIENTES.md`](design/UI_V2_PENDIENTES.md): primero las escenas propias de
   cada pantalla (fichas en el registro de assets), después los retratos por capas (T5), el
   polish de composición y el motion. *Sale cuando:* ninguna pantalla usa arte prestado de
   otra. (La dirección D y la convocatoria en planilla quedaron absorbidas por la V1.)

3. **Programación** (1 sesión). ESLint con `react-hooks` (suma una dependencia de
   desarrollo: decisión de Gabi, como el Playwright de `check:pantallas`). *`WeekView.tsx`
   ya está partido* (20/9): cada etapa vive en `src/ui/semana/` (La semana, Convocatoria,
   Quinteto, Informe; el partido en vivo ya tenía su archivo) y `WeekView.tsx` sólo elige
   cuál mostrar. *El code-splitting está* (sep 2026): el juego, React y las galerías de
   desarrollo son tres archivos, así que un deploy nuevo no vuelve a bajar React. Lo que
   queda ahí es partir el chunk del juego (627 kB), que pide separar el reducer para que la
   pretemporada no viaje con el partido.

4. **Decidido por Gabi el 22/9, pendiente de hacer** (dos sesiones cortas, sin más
   preguntas):
   - ~~**La Carrera no quiebra en el primer rojo.**~~ *Hecho (23/9, ver el changelog):* el
     primer rojo es un aviso de la comisión y la quiebra llega con el segundo seguido, en
     los dos modos; el radar distingue los dos pasos. Medido: las quiebras sin gestión
     bajan de 3 a 1 en 160 temporadas.
   - ~~**"Sentar a los dos que no se bancan"**~~ *Hecho (23/9, ver el changelog):* la acción
     sienta a la pareja con roce con la chance de la mediación; si sale bien el roce deja
     de serlo, si sale mal alguno se pudre. El radar del roce lleva a La semana.

   Con eso el punto 4 está cerrado.

Lo que quedaba de T2 y T3 salió (sep 2026, ver el changelog): la charla y el compañero
escriben en la ficha, el inicio avisa al que pasa a "aparece cuando quiere", la libreta
sigue viva en la temporada y la Carrera tiene su `npm run sim:carrera`.

**Orden:** el punto 4 salió (23/9) y la UI V1 (28/9) absorbió la dirección D; lo que sigue
es el arte cuando Gabi diga (la prueba de registro destraba T5 y la UI V2), y mientras
tanto coherencia, contenido o partir el chunk del juego (701 kB en oct 2026).

**Bloque autónomo del 27/11/2026** (PR #42, para revisar): nombres sin confusión entre
rivales y con el plantel, la final ganada que se celebra, atajos numéricos en todas las
decisiones, coherencia de Finanzas y de la Liga después de la fase regular (detalle en el
changelog). Quedó anotado y sin hacer: la pregunta del vestuario campeón (abajo).

**Bloque autónomo del 28/11/2026** (PR #43, apilado sobre #42, para revisar): jugando
temporadas enteras en el navegador. El cierre que nombra el descenso y la **figura del año**
(cierre y vitrina, de `UI_V2_PENDIENTES.md` §3); la incidencia del partido que entra entera
a 1366×768 y 1280×720; el evento que avisa si la caja no alcanza; el juez casero que no
perjudica al local; los playoffs que nombran su copa y su destino; dos del plantel con el
mismo apellido que se distinguen (y la libreta de la Carrera que ya no arma planteles con
tres "Alejo"); la crónica de la Historia recortada; y una tanda de textos (dos puntos
encadenados, plurales, artículos, decimales con coma, el "conforme" que decía "bien" tras
perder una final). El fuzz encontró una negociación sin salida en el motor, arreglada.
Detalle en el changelog.

**Bloque autónomo del 29/11/2026** (PR #44, apilado sobre #43, para revisar): cuatro
temporadas de "Armá el plantel" (subcampeón y ascenso, descenso desde la A, campeón de
Plata, quiebra en la T4) y dos de Partida directa, jugadas por la interfaz. El partido: el
que llega para el segundo tiempo juega, sacar al resentido no frena el plan de cambios y el
que diste vuelta en la convocatoria entra al banco. El informe: momentos clave sin los
cambios de rutina y con la canasta que definió un partido parejo (visible aunque esté
plegado), la figura es la que más aportó en la planilla, "parejo" y "demoledor" según el
margen. El vestuario no le hace decir "no jugué" al que jugó diez minutos, ni masticar
bronca al que salió resentido, ni organizar las pizzas al que faltó, ni chicanear al que
estaba enfermo. La espina clavada recuerda al club (los ids de rival se reasignan cada
verano), el ascenso sin título es un momento memorable y el club que quebró no "desciende".
Y textos: "−$55" en vez de "$-55", sponsor en minúscula, ningún sábado de más, plurales.
Detalle en el changelog.

**Bloque autónomo del 30/11/2026** (PR #45, apilado sobre #44, para revisar): la Carrera
jugada más allá de la intro (libreta, inscripción, la T1 y la T2), una T2 de Partida directa
con segundo equipo y una temporada en la Liga de la Plaza, por la interfaz. Lo más grande es
una **medición**: la primera temporada de la Carrera se pierde por caja el 83% de las veces
sin gestión (decisión arriba de todo, con perillas medidas). Lo arreglado: la Convocatoria
muestra la fila entera a 1280×720 (el pie tapaba nombres y "2° tiempo"), el banco del
partido dice quién todavía no llegó, el que "no falla" casi no se cae a último momento, el
mercado de la T2 no inventa historias con el mundo ni repite frases, el vestuario no dice
dos cosas del mismo jugador y lleva caras en sus frases, nadie dice "semana que viene"
después del último partido, el cierre nombra al segundo equipo, lo de la previa no es del
1er cuarto, y la Carrera no tiene "históricos" ni "exjugadores". Detalle en el changelog.

**Bloque autónomo del 01/12/2026** (PR #46, apilado sobre #45, para revisar): una T1 y una
T2 de Partida directa (subcampeón y ascenso; después 0-9 en la Divisional A), la
pretemporada de la T2 y la T3, partidos con DT y a mano, y un barrido automático de
desbordes por todas las pantallas a 1280×720, 1366×768 y 412×900. Lo más visible: **el
relato del partido ya no queda tapado por la consola** en la notebook (la última jugada a la
vista), el partido **avisa el puesto sin cubrir** antes del cuarto, Espacio también en el
Tablero, y el cierre de la pretemporada lee al quinteto contra la liga elegida (perilla
nueva medida). Coherencia: la figura rival que falta con su motivo real, peleas y reclamos
de entrenamiento sin lesionados, el veredicto del jugador a prueba que ya no se pierde en el
verano, nombres casi iguales. Y el celular: Tablero, la semana, Plantel, Liga, Finanzas, El
club, Historia y la pretemporada en una columna, el marcador y el relato del partido. Del
§3 de la UI V2: el que pasa a titular entra con un paso y el marcador late. Detalle en el changelog.

**Bloque autónomo del 02/12/2026** (PR #47, apilado sobre #46, para revisar): una T1 y una
T2 de "Armá el plantel" en difícil (pretemporadas de la T1, T2 y T3 incluidas), una T1 de
Partida directa y la fundación de la Carrera, por la interfaz, más una lectura de los
textos del fuzz. Lo más visible: **negociar con uno del plantel** ya no se come la gestión
al dejarla pendiente ni le hace pedir la media beca que ya tiene; **cerrar la lista avisa a
quién se deja afuera**; **El club dice cómo va cada encargo** ("3 de 5"); el lesionado del
partido queda marcado en el banco; firmarle el cambio de día al delegado **mueve el partido**;
"Sentar a los dos que no se bancan" sienta a los que mostró La semana aunque también haya
asado; el vestuario del informe nunca queda mudo y los momentos clave llevan su cuándo como
rótulo; el cierre no dice "caja sana" si la caja bajó; el diálogo de cierre de la
pretemporada lista un riesgo por renglón. Y el celular: lo que quedaba
pendiente (cabecera de la pretemporada, fixture del Calendario, "Pasarla sobre la hora").
Detalle en el changelog.

**Bloque autónomo del 03/12/2026** (PR #48, apilado sobre #47, para revisar): Partidas
directas en medio y fácil hasta el cierre, "Armá el plantel" con la Liga del Comercio y la
fundación de la Carrera, por la interfaz, y cuatro revisiones de "el texto promete algo que
el motor no hace" (eventos; acciones, bajas e incidencias; pretemporada y cierre; radar y
Finanzas). Lo más visible: **la charla ya no cura lesiones**, **la gorra no borra la deuda**,
**"Salir campeones" es ganar la copa**, la asamblea que adelanta el horario **corre el
fixture**, el acto escolar y el rival inundado **mudan la cancha**, el roce con juez severo
es **roja directa** (no una "segunda técnica" inventada), el radar y Finanzas **cuentan el
fiado atrasado**, la Convocatoria **avisa la baja tapada** por el plantel de pie, y el
partido simulado se lee hasta la chicharra. Lo que pide decisión quedó abajo, con fecha
03/12. Detalle en el changelog.

**Bloque autónomo del 04/12/2026** (PR #49, apilado sobre #48, para revisar): Partida
directa (T1 y T2) y "Armá el plantel" jugadas por la interfaz con un bot que elige al azar,
más mediciones de qué se repite y qué no sale nunca. Lo más visible: **el Tablero avisa el
momento del mundo** (el recital, el paro) con los que más chances tienen de faltar, y
**pasar el partido de día lo esquiva**; **los eventos del historial salen** (la comisión y
la racha del barrio pasan de 0-3 a 24 de cada 100 temporadas, con una perilla nueva) y el
**"Reclamo de minutos" vuelve** (no salía nunca); un evento nuevo, **"Los finales que se
escapan"**; **nadie repite su frase del vestuario en la temporada** (eran ~15 repeticiones
por temporada) y la previa, el vestuario y las noticias tienen más de una voz; **un rival de
cada seis** (era uno de cada cuatro) se apellida como los nuestros; "Silva **e** Ignacio
Suárez"; el panel del rival no corta nombres a 1280. Medido: el guardado ronda los 500 kB
después de quince temporadas. Lo que pide decisión, abajo (la escala de los niveles del
rival). Detalle en el changelog.

**Bloque autónomo del 05/12/2026** (PR #50, apilado sobre #49, para revisar): Partida
directa (una temporada entera y partidos con el reloj corriendo) y la pretemporada de la
Carrera jugadas por la interfaz con un bot. Lo más visible: **la incidencia del partido con
el reloj corriendo entra entera** (a 1280×720 la tercera opción quedaba debajo de la
consola: React reusaba el `<div>` del relato y le dejaba su alto); **evento nuevo del
historial, "Después de la paliza"**; **los amigos de afuera reciben respuesta según el
arquetipo**; **el encargo de caja mira hacia dónde va la caja** (no "viene flojo" en la
fecha 3 si a ese ritmo se llega); el pie de la pretemporada dice lo que cuesta pasar de
semana; **cinco decisiones con una opción que no convenía nunca** ahora tienen precio (la
donación, la figura rival libre, la foto del almacén, la nota del barrio, el gimnasio
prestado; el resto, abajo, para decidir); y coherencia ("Se muda de ciudad" ya no promete
una última semana, la bronca con el arbitraje sólo tras una derrota ajustada, nadie pide
cambiar "y rápido" después de la final, la lesión de la semana con sus semanas en la
Convocatoria). Detalle en el changelog.

**Bloque autónomo del 06/12/2026** (PR #51, apilado sobre #50, para revisar): Partida
directa, "Armá el plantel" y la Carrera jugadas por la interfaz con un bot, más mediciones
de qué queda tapado en la notebook. Lo más visible: **los mandos del DT (Cambios, Plan,
Unidad, Referencia) entran enteros** a 1280×720, 1366×768 y 1536×864 (quedaban detrás de la
consola), también entre cuartos; **lo que dejaron tus decisiones se lee en la
Convocatoria** (la crónica del entrenamiento y el asado quedaba debajo de la fila de pie);
**la pizarra del Quinteto en proporción** (círculos ovalados, `UI_V2_PENDIENTES` §1);
**evento nuevo del historial, "La figura del momento"**; **sin emoji de colores** en la
crónica, el relato, el informe y la ficha (íconos de línea); la final de Plata perdida queda
entre los momentos memorables; después de una incidencia en el descanso el relato muestra
cómo terminó el cuarto; el fixture del Calendario no se sale de su mes; y la conducta ya no
dice "Recién llega" del plantel de siempre. Detalle en el changelog.

**Bloque autónomo del 07/12/2026** (PR #52, apilado sobre #51, para revisar): Partida directa
(en medio y en difícil, a 1280×720 y 1366×768), "Armá el plantel" y la Carrera jugadas por la
interfaz con un bot, temporadas enteras con cierre y T2, más guardados inyectados para los
casos raros. Lo más visible: **la decisión de una incidencia tiene respuesta enseguida** (lo
que pasó con tu elección aparece debajo de la última jugada, "Para el 3er cuarto"; antes
quedaba guardado hasta el cuarto siguiente); **la previa muestra primero lo de esta noche**;
**la figura del partido no tiene menos nota que un compañero que aportó lo mismo**; **"Hablar
con un jugador molesto" dice por qué todavía no** y **los avisos de bronca llevan a La
semana**; **los avisos del Tablero tienen título corto** (el de la caja en rojo cortaba al
tercero; un test lo vigila); **evento nuevo del historial, "Algunos vienen cuando hay sol"**;
y coherencia de textos (la figura del momento que "nos viene salvando" con una de tres, la
paliza que se da, títulos repetidos que ahora vigila el fuzz, la figura de una temporada
cortada, la cancha del rival en el acto escolar). Lo que pide decisión, abajo (el clásico del
barrio). Detalle en el changelog.

**Bloque autónomo del 11/12/2026** (PR #56, contra `main`, no apila sobre #53–#55): la tarea del día
(P0-11 y P0-13) sigue bloqueada por D-03 y la del sábado (P0-05, P0-02) ya está en el #53, así
que se tomó **P0-22: menú de Opciones** (pantalla completa, menos movimiento, atajos de teclado
y volver al menú) desde la barra de arriba y la portada, y **P1-14** en lo que faltaba (Espacio en la
pretemporada y los cierres), más el aviso de las gestiones que se pierden al cerrar la lista.
Lo del audio queda para D-11; P0-11/P0-13 siguen esperando D-03 y P0-04 espera D-05. Detalle en
el changelog.

**Pendiente del celular**: la lista del Plantel se desliza de costado dentro de su planilla
(tiene diez columnas): anda, pero se podría pensar una versión en tarjetas.

## Decisiones que están en la cancha de Gabi

- **"El clásico del barrio" no sale nunca en la liga del arranque** (07/12/2026, medido en 100
  temporadas de Partida directa). El evento pide un rival del mismo barrio que el club (Parque
  Batlle), y en la Liga Universitaria · Divisional B no hay ninguno (Bohemios del Parque es de
  Parque Rodó): sólo puede salir si el club se muda de liga (en la Nocturna, la Plaza o
  Veteranos hay clubes de Parque Batlle). ¿Se le da un vecino al club en la B (por ejemplo,
  pasar a Bohemios del Parque a Parque Batlle, que el nombre ya lo pide) o el clásico queda para
  cuando el club cambie de liga? Es un dato de `clubLore.ts`, de la revisión del mundo de
  octubre: por eso no lo toqué. (Los otros que no salieron, `dos_mercenarios` y `sponsor_hijo`,
  piden dos mercenarios o un sponsor, y `libreta_vuelve` es de la Carrera: están bien.)

- **Opciones de eventos que no convienen nunca** (05/12/2026, de una revisión de `events.ts`
  y `preseasonEvents.ts`; cuatro ya salieron, ver el changelog). En estas, una opción es igual
  o peor en todo que otra del mismo evento, así que la decisión no es tal: `quiere_abandonar`
  ("Dejarlo ir" se va igual y baja el clima; convencerlo, en el peor caso, se va sin bajarlo),
  `dos_mercenarios`, `grupo_caliente` ("que se desahoguen" sólo resta), `amigo_talentoso`
  ("no hay lugar" pierde contra probarlo y descartarlo después), `racha_factura` con la
  promesa rota ("hacerse el distraído"), `bronca_fuerte` ("mirar para otro lado" es peor que
  el peor resultado de la reunión), `sponsor_hijo` ("decir que no"), `multa_duplicada` y
  `multa_liga` (no pagar sale más caro y no posterga nada), y en la pretemporada
  `ps_rifa_urgente` ("no hay tiempo" no ahorra nada) y `ps_confirmado_desaparece` ("darle
  espacio"). Además, en `asamblea_liga` los "árbitros pagos" cobran los $40 a todos y "la liga
  se pone seria" no hace nada. Algunas pueden ser a propósito (la salida cómoda que es peor),
  pero hoy ni siquiera son cómodas: no ahorran plata, gestión ni riesgo. Recomiendo darle a
  cada una lo que su texto promete (ahorrar plata, trabajo o el riesgo) con números chicos,
  como se hizo con las cuatro de este bloque. ¿Va?

- **Eventos que prometen algo que el motor no hace** (03/12/2026, de una revisión de
  `events.ts`; lo que era arreglo directo ya salió, ver el changelog: el horario de la
  asamblea, las canchas mudadas, el préstamo que vuelve, el bono que pasó a reconocimiento).
  Quedan tres que piden elegir entre hacer la mecánica o cambiar el texto: (1) la asamblea
  de delegados aprueba "multa al que juega con seis" y nadie la cobra nunca; (2) el jugador
  que se va con el DT rival (`dt_rival_tienta`, `oferta_rival`) "lo vas a tener enfrente",
  pero no pasa al plantel de ese club (el verano lo manda a uno al azar); (3) en
  `arbitro_de_la_fecha`, "va a jugar con la boca cerrada" no baja sus chances de técnica.
  Recomiendo hacer las tres mecánicas, que son chicas y coherentes: multa de $20 al que
  presenta seis, mudar al que se va al plantel del rival, sacarlo del sorteo de técnicas
  ese partido. (1) y (3) piden un dato nuevo en el guardado (con su migración y su test).

- **Dos que encontró la revisión de acciones e incidencias** (03/12/2026; lo directo ya
  salió, ver el changelog). (a) **El sponsor se pierde en el verano** aunque haya renovado:
  la temporada nueva arranca sin contrato y sin noticia. ¿El contrato cruza el verano (y
  se renueva o no según la condición), o el verano lo corta y alcanza con decirlo en el
  cierre? Recomiendo que cruce: "cumplilo y renueva" es la promesa de la acción.
  (b) **"Que siga en cancha" contra el plan de cambios**: en las incidencias, "Hablarle desde
  el banco", "Bancarlo y calmarlo", "Dejarlo, que juegue con cuidado" o "Que siga si aguanta"
  lo dejan en cancha, pero con "Rota solo" el plan lo puede sacar al cuarto siguiente y el
  riesgo (técnica, quinta, lesión) no corre, mientras que el costo de "con cuidado" (la
  defensa más floja) sí. ¿El que decidiste dejar en cancha queda fijo ese cuarto, o se
  aclara en la opción que el plan manda? Recomiendo lo primero.

- **Dos de la revisión de pretemporada y cierre** (03/12/2026; lo directo ya salió).
  (a) **El cierre no mira el fiado**: "Cerrar la temporada con al menos $X en caja" y la
  nota de "Salud financiera" se juzgan con la caja cruda, y la deuda de la inscripción se
  cobra recién al abrir la pretemporada: se puede leer "Cumplido" con $400 y arrancar el
  verano con $160. ¿La caja del cierre descuenta lo que se debe? Recomiendo que sí, y que
  el cierre lo diga ("$400 en caja, $240 después de saldar la ficha"). (b) **La promesa "No entrenar regularmente"** (una condición del mercado)
  no tiene efecto: el jugador entrena y mejora igual y entrenarlo no cuesta nada. ¿Se
  cumple (no suma con el entrenamiento y se queja si lo hacés ir) o la condición se saca?

- **Tres del informe del partido** (03/12/2026; lo directo ya salió). (a) **"Terminó
  fundido"**: el informe lo dice de todo el que jugó los 40, y el Quinteto avisa que "llegan
  fundidos al final", pero con zona y colectivo termina con ~54 de piernas y la convocatoria
  siguiente no lo marca (fundido es ≤46). ¿El texto mira las piernas reales o jugar los 40
  tiene que fundir de verdad? (b) **Dos escalas para "quién es más fuerte"**: el Quinteto
  compara la fuerza ya descontada por físico y ánimo ("el rival parece más fuerte") y el
  informe la técnica pura ("la diferencia de nivel estuvo a favor nuestro", y el batacazo):
  se pueden contradecir en el mismo partido. Recomiendo que el informe use la misma que
  el Quinteto. *Medido el 04/12:* en 180 partidos de Partida directa, "la diferencia de
  nivel estuvo a favor nuestro" sale en el 81% de las victorias, también contra "Rival
  duro" (la técnica de los nuestros, ~75, contra la fuerza del rival, ~58, siempre da más
  de 7 de diferencia). Y hay **una tercera escala a la vista en el partido**: el panel del
  rival muestra el nivel de sus jugadores (≈45-60 contra un "Rival parejo") y el Quinteto
  el de los nuestros (≈71-83), así que todo rival parece muy inferior; sin embargo, contra
  "Rival parejo" se gana el 67%, contra "Rival duro" el 47% y contra "Candidato" el 15%
  (las etiquetas están bien calibradas; los números no). Recomiendo mostrar los dos
  equipos en la misma escala (la de la fuerza en cancha, con físico y ánimo) en el
  Quinteto, el panel del rival y el informe; es un cambio de presentación, sin tocar el
  motor ni el balance. (c) **El desgaste de la defensa agresiva** se cuenta por la defensa del
  arranque de cada cuarto y se reparte entre todos según sus minutos, no entre los que la
  corrieron, como dice el texto.

- **Cuatro de la ficha y el segundo equipo** (03/12/2026; la lesión del partido ya salió).
  (a) "Lleva N semanas **sin ser titular**" cuenta en realidad las semanas **sin jugar un
  minuto**: el que entra 10' del banco nunca tiene la nota. ¿Se cambia el texto ("sin
  entrar") o el contador? (b) "**Al borde: una semana más así y busca otro club**": se va
  seguro sólo con la motivación bajo 18; si no, es una chance por semana, y si la bronca
  se enfría puede quedar "al borde" para siempre. (c) La ficha cuenta como "**movidas del
  grupo**" cualquier cosa social (también peleas y reclamos) y como **ausencias** las que
  se dieron vuelta con una gestión. (d) **El segundo equipo** "juega toda la temporada",
  pero su torneo es de 7 fechas sin fecha límite de inscripción: anotado en la semana 4 de
  9, no termina (sin podio ni prestigio). ¿Se cierra la inscripción o el torneo se ajusta?

- **La primera temporada de la Carrera se pierde por caja casi siempre** (30/11/2026, la más
  urgente). Medido por primera vez (`npm run sim:carrera`, ver
  [`design/BALANCE.md`](design/BALANCE.md#la-primera-temporada-de-la-carrera-nov-2026-medida-por-primera-vez)):
  de 40 clubes que se inscriben bien, **33 se retiran por caja en la T1 sin gestión, 17 de
  ellos en la fecha 2**; con una rifa por semana, igual; con rifa y sponsor todas las semanas,
  9. Jugándolo en el navegador pasó lo mismo: inscripto con $38 y la fecha 2 fue la última.
  La quiebra en dos pasos (22/9) se decidió justamente por "una Carrera que perdía el club en
  la fecha 2 por dos pesos", pero el motivo de fondo sigue: la entrega a cuenta del fiado deja
  la caja en $0 y diez fichas a $30 con becas y medias cuotas apenas tocan los $245 de cancha
  y árbitros. ¿Cuánto tiene que apretar la caja en la Carrera? Si la respuesta es "que se
  pueda sobrevivir haciendo algo", las perillas medidas (40 clubes, sin gestión / rifa
  semanal / rifa y sponsor) son: (a) que la liga deje una semana de gastos en caja al fiar y
  cobre la cuota del fiado sólo si después queda esa semana: 60% / 60% / 18%; (b) una cancha
  más barata para el club recién fundado en su primera temporada (el "galpón del barrio",
  $120 en vez de $165): 38% / 30% / 3%; (c) más plata de arranque (no medida: el fiado se la
  lleva). Recomiendo (b): sin hacer nada todavía se pierde más de un tercio de las veces,
  pero el que busca sponsor y hace la rifa se salva, como en el club en marcha (0 de 60
  quiebras con gestión mínima). Es una perilla nueva en `BALANCE.carrera` y una línea en la
  economía semanal.

- **¿Quién paga el pase de un fichaje?** (01/12/2026) En el mercado, el club paga siempre el
  pase del que ficha ("Ficharlo ($140)"). Algunos piden como condición "que el club pague su
  pase" (`fichaje_pagado`), que entonces no pide nada nuevo; y al revés: si le decís "vení
  igual, sin condiciones" y acepta, el pase lo paga él y el club no pone un peso. O sea, el
  que pone esa condición sale **más barato** que el que no pone ninguna. Visto jugando la
  pretemporada de la T3 (Walter Giménez, base, pase de $110). Dos salidas: (a) el pase lo
  paga el jugador salvo que pida lo contrario: sin condición el fichaje no le cuesta pase al
  club, y "que el club pague su pase" pasa a ser una condición de verdad (abarata el mercado:
  hay que medirlo con `npm run sim` y en la pretemporada); (b) la condición pasa a ser otra
  cosa que sí cueste (por ejemplo, el pase y además la cuota becada) y el "sin condiciones"
  sigue pagando el club. Recomiendo (a), que es lo que dice la palabra, midiendo la caja de
  la pretemporada antes y después.
  *Lo mismo con las becas (02/12/2026):* en el mercado y la libreta hay quienes "exigen" lo
  que ya iban a hacer: el primo de la Carrera "pagaría media cuota · exige pagar media
  cuota", y varios del mercado "no piensan pagar cuota · exigen no pagar cuota". Aceptar no
  cuesta nada y negarse los puede ofender. En el plantel propio ya se arregló (el de media
  beca pide la entera); en el mercado conviene decidirlo junto con el pase: o la actitud
  pasa a ser "pagaría entera" cuando la condición es la beca (la condición cuesta), o la
  condición se va y queda sólo la actitud.

- **¿Cómo se llama "la comisión" en la primera temporada de la Carrera?** (30/11/2026) El
  diseño dice que el club recién fundado "no tiene una comisión: tiene a los que pusieron
  plata" (`objectives.ts`, y así lo dice la noticia del arranque), pero el resto del juego
  sigue diciendo comisión: "Lo que pide la comisión" en El club, "La nota de la comisión" en
  el cierre, "La comisión ya avisó" en el radar de la caja (que en la Carrera sale casi
  siempre, ver la decisión de arriba) y "La comisión ya había avisado" en la quiebra. Son una
  docena de textos; el cambio es mecánico, lo que falta es el nombre. "Los que pusieron
  plata" obliga a pasar los verbos a plural ("ya avisaron"); un colectivo en singular ("la
  barra fundadora", "la mesa chica") los deja como están. ¿Cuál va? ¿Y en la T2 ya hay
  comisión?

- **¿El quinteto sugerido respeta las promesas de titularidad?** (29/11/2026) Cada semana,
  al largar la lista, el juego vuelve a armar el quinteto por nivel y no mira lo prometido.
  Jugando la T1, a Ferrari se le prometió ser titular en la pretemporada; Techera (≈73) le
  gana el puesto de escolta (≈70), así que cada semana la Convocatoria lo deja en el banco
  y el Quinteto avisa "Le prometiste titularidad a Nico Ferrari y hoy no arranca". Si no lo
  cambiás a mano todas las semanas, la promesa se rompe sola ("sigue con la promesa
  incumplida atragantada"), y lo que armaste la semana anterior no se guarda. Dos salidas:
  (a) la sugerencia pone de titular al prometido si está disponible y puede arrancar (romper
  la promesa pasa a ser algo que hacés a propósito); (b) se deja como está y la decisión
  sigue siendo semanal. Recomiendo (a): la tensión de la promesa sigue (el prometido puede
  ser peor que el otro), pero deja de ser un trámite que se olvida.

- **¿Tantos "se ven titulares"?** (28/11/2026) Con el plantel de arranque, 6 a 8 de 12 se
  ven titulares, en cancha entran 5, y en cada temporada jugada en el navegador hubo 2 o 3
  "masticando bronca por sus minutos" de punta a punta (Pereyra llegó a 6 semanas). Es
  coherente con el diseño (la bronca regula el plantel largo), pero hace que el aviso sea
  casi permanente en el Tablero. Si se quiere menos ruido, la perilla es cuántos esperan
  ser titulares (`expectedRole`), no la bronca; si está bien así, no se toca.

- **La barra de secciones de la maqueta v4** (texto con subrayado naranja, sin íconos ni
  teclas) sigue pendiente en `UI_V2_PENDIENTES.md` §2. No la hice: cambia el chrome de todo
  el juego y saca las teclas y los avisos de cada sección. ¿Va como en la maqueta, o se
  queda la de ahora?

- **La Carrera arranca en "Inscripción"**: la semana 1 abre en "¿Dónde jugamos?" con 0
  confirmados, y lo que hay que hacer primero es abrir la libreta. ¿Que la Carrera abra en
  La libreta mientras no haya nadie confirmado? (Es un cambio de una línea.)

- **¿Salir campeón tiene que aflojar las broncas por minutos?** (27/11/2026) Después de
  ganar la Copa de Plata, dos del plantel siguieron "masticando bronca por sus minutos" en
  el informe de la final. Es coherente con el motor (la bronca es por minutos, no por
  resultado), pero se lee frío en el mejor momento de la temporada. Si va, es un
  `easeGrievance` chico para los que tienen bronca por `minutos` al ganar una final; si no,
  queda así.

- **¿La pretemporada de la Carrera tiene que apretar?** `npm run sim:carrera` mide que
  pidiendo favores al azar se llega a inscribirse el 90% de las veces, y con cabeza (el
  íntimo primero, después los que ya tienen a su amigo adentro) el 100%, con 11 de
  plantel. Se puede perder, pero al jugador atento no se le escapa ninguna. Si eso está
  bien (la primera pretemporada como tutorial de la red), no se toca; si tiene que
  apretar, las perillas están en `BALANCE.carrera` (ver
  [`design/BALANCE.md`](design/BALANCE.md#el-modo-carrera-septiembre-2026-lo-que-quedaba-de-t3)).

- ~~**¿Hay tope de plantel?**~~ **Decidido (22/9): no hay tope, por ahora.** Se deja que el
  pase y la bronca por minutos lo regulen. (Contexto: aceptando todas las negociaciones se
  cierra con 21 fichas, y con 21 la tira del tablero se desborda: si algún día molesta, es
  un tope de 14 o 15 con "el plantel está cerrado" en el mercado y la libreta.)

- ~~**¿La Carrera tiene que quebrar en la fecha 2?**~~ **Decidido (22/9): no puede quebrar en
  el primer aviso.** El primer rojo es aviso de la comisión y la quiebra recién con el
  segundo. Está en el punto 4 de "Las próximas cosas".

- **El brief de la lámina** (Puerta 3,
  [`design/arte/BRIEFS/2026-09-08-puerta3-lamina-por-capas.md`](design/arte/BRIEFS/2026-09-08-puerta3-lamina-por-capas.md)):
  leerlo y decir si va la **prueba de registro** (1 base, 3 pelos, 2 barbas, ≈12 créditos).
  Hasta entonces no se genera nada.
- **La convocatoria, ¿pasa a la planilla?** (sep 2026, lo único que quedó del punto 2). El
  mercado, la libreta, el plantel de la pretemporada y las tablas de la Liga ya son la
  placa de la dirección D. La convocatoria no: sus filas son **historia y gestiones** ("se
  cayó a última hora: el nene con fiebre", y tres botones para resolverlo), no cifras
  comparables de arriba abajo. La placa le sumaría materia pero no columnas. Si igual la
  querés uniforme, es una sesión corta.
- **ESLint con `react-hooks`** (lo que queda del punto 3, ahora que `WeekView.tsx` está partido):
  suma una dependencia de desarrollo (como Playwright, que ya entró el 20/12). Hoy hay una
  red parcial —`npm run build` corre `tsc` y los 115 tests pasan por el reducer—, pero
  nadie chequea las dependencias de los efectos. *(De paso: el 15/9 apareció uno de esos
  bugs de hooks —dos `return` condicionales antes de la mitad de los hooks de `App`— y se
  corrigió con el code-splitting.)*
- **Registrar la maqueta del tablero como aprobación** en `ART_PIPELINE.md`, con fecha,
  alcance y qué queda fuera.
- **El banco que cubre los puestos y el profe** (sep 2026, ver
  [`design/BALANCE.md`](design/BALANCE.md#el-banco-sugerido-cubre-los-puestos-septiembre-2026-10ª-pasada)):
  "Sugerir" arma el banco con un recambio por puesto y con el plan por defecto los
  tramos con un hueco bajan de 26% a 15%, sin mover las victorias. La excepción es el
  DT honorario con "juegan todos" (-3 de victorias, +3 de huecos, dentro del ruido pero
  las dos para el mismo lado): un banco elegido por cobertura es un poco más flojo y él
  lo juega entero, y cuando no lee la pizarra mete al frío sin mirar el puesto.
  **Decidido (22/9): se deja así.** El profe con "juegan todos" no mira nada, hace
  cualquier cosa y todos juegan minutos; es malo, y ese es su estilo. No se toca.
- ~~**"Sentar a los dos que no se bancan" como acción de la semana**~~ **Decidido (22/9):
  va.** Está en el punto 4 de "Las próximas cosas".
- Decidido: **el héroe de cuerpo entero se agrega cuando haya más arte**; el hueco que lo
  espera es la ficha del jugador.

## Después, sin orden fijo

- **Multi-liga humana y etapa 7 (doble partido y fatiga).** Un jugador puede jugar dos
  ligas, o jugar en contra tuya en la otra; el cansancio y los horarios cruzan entre
  ligas; partidos del segundo equipo jugables; el conocimiento de la persona cruza ligas.
- **Lo que quedaba del informe de testing salió en sep 2026** (ver el changelog): el DT que
  respeta fatiga y posiciones con sesgos que se leen como estilo, el freno a la saturación
  del clima con un asado por semana, y la memoria entre temporadas completa (el título y la
  bronca cruzan el verano, no sólo la promesa rota). Lo que queda de ese informe son ideas
  de diseño más grandes: objetivos de comisión que compitan entre sí, un objetivo personal
  elegido por el jugador, y el feed conversacional en tres hilos.
- **Más voces por arquetipo** en los mensajes de amigos de afuera y las respuestas a
  eventos. Regla: voz donde el contraste se lee, no por completar la matriz. *En el
  vestuario ya está* (sep 2026): a las cinco emociones que tenían pool se sumaron la figura
  del partido y el que se comió la noche; lo que queda ahí —contento, conforme,
  indiferente— es donde el contraste no se lee y el genérico alcanza.
- **Más eventos**: cadenas de 3+ eslabones y más eventos que dependan del historial del
  club. Ligas que cobren por fecha o aparezcan y desaparezcan según el año. *Los dos
  primeros del historial ya están* (sep 2026): la comisión pide explicaciones con tres
  derrotas al hilo, y con tres victorias el barrio se entera y, si te agrandás en la nota,
  te la cobra tres fechas después mirando lo que pasó desde entonces (`fromWeek` en los
  eventos encadenados: el molde para un eslabón que juzga el historial). Esa cadena ya es
  de largo abierto (se redobla mientras el club gane). *La de tres eslabones con decisiones
  distintas ya está* (23/9): la cena del club (quién la lleva → qué hacer con las tarjetas →
  cómo cerrar la noche), con lo decidido viajando en `payload`; los números son de
  primera mano y están en `CENA` (`events.ts`) por si a Gabi le parecen fuertes o flojos.
  *Del historial ya hay seis* (dic 2026): a la comisión y la racha del barrio se sumaron
  los finales que se escapan, la paliza, la figura del momento (11 de cada 100 temporadas) y
  el que falta seguido (15 de cada 100).
- **Mediano plazo**: clima liviano (suspensiones, público, recaudación), más profundidad
  táctica (matchups, ritmo), lesiones con recuperación progresiva, influencias entre
  jugadores (un líder que se va arrastra amigos), sponsors y actividades sociales.
- **Largo plazo**: historias emergentes desde los datos, versión móvil, reskin fútbol 5.
- **Programación, lo que no entra en la sesión de arriba**: que cada migración de save
  nueva llegue con su test en `tests/guardado.test.ts`. *Desde sep 2026 hay un fuzz*
  (`npm run fuzz`, en el CI) que juega partidas eligiendo al azar y vigila que ninguna
  decisión rompa el guardado ni los textos; cuando aparezca un patrón de texto nuevo que
  valga la pena vigilar, la lista está en `scripts/fuzz.cjs`. *Desde el 24/9 también
  vigila que ningún rival se llame igual que uno de los nuestros* (y con eso encontró
  al dúo de la pretemporada que quedaba duplicado en el mundo, ver el changelog).

## Diseño

El design system vive en el repo ([`design/SISTEMA_VISUAL.md`](design/SISTEMA_VISUAL.md))
y tiene un espejo visual en el proyecto **"Basket Manager UI"** de
[claude.ai/design](https://claude.ai/design), que sirve para explorar y comparar estilos
sin tocar el código. `npm run design:sync` regenera las cards en `design/cards/` desde
`src/styles.css`; la subida al proyecto la hace Claude (pedirle "sincronizá el design
system" en una sesión del repo). El repositorio es siempre la fuente de verdad.
