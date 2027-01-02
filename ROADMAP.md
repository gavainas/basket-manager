# Roadmap

Una página: **qué sigue y en qué orden**. Lo hecho vive en [`CHANGELOG.md`](CHANGELOG.md);
el estado del juego medido y el plan de acción completo, en
[`design/DIAGNOSTICO_2026-09.md`](design/DIAGNOSTICO_2026-09.md).

> **Desde el 15/10/2026 manda [`design/RELEASE_V1_PLAN.md`](design/RELEASE_V1_PLAN.md)**: la
> auditoría del estado real y el plan de cierre de la V1.0 (alcance, backlog P0–P2, etapas,
> inventario de assets y decisiones abiertas). Lo de abajo queda como contexto hasta que se
> reescriba esta página en la Etapa 0 del plan.

## Plan de la semana (28/12/2026 al 3/1/2027)

> **28/12: Gabi delegó las decisiones abiertas** ("hacé todas las que entiendas que son
> mejores para que el juego se sienta real y el mundo esté vivo"). Claude las tomó y las
> implementó el mismo día (detalle y mediciones en el `CHANGELOG.md`, entrada del 28/12).
> **Cuentan como contestadas**: la caja de la T1 de la Carrera (el galpón del barrio),
> D-04/P0-03, D-05/P0-04 (tope 15 y "Darle la baja"), D-06/P0-07 (saves desde v20; los
> anteriores con respaldo y aviso, que ya estaban), el moroso, las becas, el pase del
> fichaje, el cierre con el fiado, el forfeit 20-0, P1-08 (no entrenar), P1-09 (colores),
> P1-17 (fixture y asamblea por partida), las ocho (a–h) de "Eventos que prometen algo",
> las once opciones que no convenían nunca, el clásico del barrio, `oferta_rival` con club,
> el turno de las 22:00, los tres del informe, los cuatro de la ficha, la bronca del
> campeón y las pantallas grandes (zoom desde 2400×1300). **Siguen abiertas:** D-03 (en
> pausa a pedido de Gabi), D-01 (web o Steam), las dependencias con avisos de seguridad,
> P1-13 segunda parte, el techo de la técnica y la lista "Confirmar o revertir" de abajo.
> La tarea del martes (P0-23) parte de esto: lo de esta lista se tacha como resuelto.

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
| Mar 29 | ~~**Las preguntas a Gabi, en una sola lista (P0-23)**~~ *Hecho el 28/12: 36 preguntas numeradas (37 con la que salió ese mismo día) (las diez que más destraban arriba), las repetidas unidas y diez resueltas tachadas con cómo quedaron; fuera los "Bloque autónomo" de nov y dic y las cifras viejas. "Decisiones que están en la cancha de Gabi" queda como registro de lo decidido.* **Las preguntas a Gabi, en una sola lista (P0-23)**. Hoy hay unas cuarenta repartidas entre este bloque y "Decisiones que están en la cancha de Gabi", varias repetidas y varias ya resueltas en el código (el sponsor que cruza el verano, la multa con seis, el que se va al rival, el nombre de la comisión en la T1, el quinteto sugerido y las promesas, el cierre del segundo equipo). Comprobar cada una en el código, tachar las resueltas diciendo cómo quedaron, unir las repetidas y dejar una sola lista ordenada por lo que destraba, con las diez primeras arriba. De paso, sacar de esta página los "Bloque autónomo del …" de noviembre y diciembre (ya están en el changelog) y las cifras viejas ("61 tests", "115 tests"). Sólo `ROADMAP.md`, de "Backlog P0" para abajo: el plan, las reglas y la tabla no se tocan. No se contesta ninguna pregunta ni se cambia código. *Adelantado el 27/12 (Claude, revisando el código; falta unir y reescribir):* **resueltas** el sponsor que cruza el verano (`sponsors.ts`, P0-02), el cierre del segundo equipo, la multa con seis, el nombre de la comisión en la T1, el quinteto sugerido con las promesas (P1-18), la Carrera que abre en La libreta con el plantel vacío y "el tercer tiempo de ellos" (Los Cardales, de la Divisional B, tiene `tercer_tiempo`). **A medias:** el que se va a un rival con nombre (sí en `dt_rival_tienta`; `oferta_rival` lo sigue mandando a un club al azar) y el "exige lo que ya iba a hacer" del mercado (la media cuota ya no sale; "no piensa pagar · exige beca" sí). **Siguen abiertas tal cual** las demás de esta página, incluidas las ocho (a–h) de "Eventos que prometen algo", las once "opciones que no convienen nunca", el clásico del barrio, la asamblea siempre igual, Unión Vecinal primero, el cierre que no mira el fiado, la promesa "no entrenar", el pase del fichaje, el moroso, las becas, los tres del informe, los cuatro de la ficha, la bronca del campeón, el techo de la técnica, el forfeit y las pantallas grandes |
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
- **28/12: P0-03, P0-04 y P0-07 hechas** (decididas por delegación de Gabi, ver arriba):
  24 de 27.
- **30/12: P0-11 hecha** (D-03 contestada por Gabi: el día cuenta). **31/12: P0-13 hecha**
  (el batacazo con la fuerza al salto y el corte del Quinteto; la tabla del pronóstico en
  `npm run sim`; ver el changelog).
- **31/12: P0-15 hecha** con Gabi (remontadas con sentido, desde 15 abajo; ver el
  changelog): **27 de 27**. El backlog P0 está completo.
- Del P1 ya están: P1-02, P1-03, P1-04, P1-07, P1-11, P1-12, P1-14, P1-15, P1-16, P1-18,
  P1-19 y P1-20 (12 de 20). Sin bloqueo no queda ninguna: P1-13 tiene hecha la primera parte
  (#66) y la segunda espera a Gabi (pregunta abajo; el chunk del juego mide 816 kB el 27/12).
  Bloqueadas: P1-08, P1-09 y P1-17 (preguntas abajo), P1-01 (la 39: ya no espera a P0-11, pero es regla nueva), P1-05 y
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

**Las preguntas a Gabi, en una sola lista (P0-23, 28/12/2026).** Hasta el 27/12 había unas
cuarenta repartidas entre este bloque y "Decisiones que están en la cancha de Gabi", varias
repetidas y varias ya resueltas. El 28/12 se comprobó cada una en el código: las resueltas
están tachadas al final (con cómo quedaron), las repetidas van juntas y el orden es por lo
que destraba. Para contestar alcanza con el número y la letra ("3: 15 y cuesta clima", "8:
todas van"). Lo que está acá no se implementa hasta que conteste (regla de la tarea nocturna).

> **Ojo (29/12): la lista se armó el 28/12 a la madrugada, antes de que Gabi delegara las
> decisiones ese mismo día** (ver arriba). Cuentan como contestadas y hechas, con cómo
> quedaron en el `CHANGELOG.md` (entrada del 28/12): **2** (el galpón, perilla b), **3**
> (tope 15 y "Darle la baja"), **4**, **5**, **9**, **10** entera (a–i), **11** (a), **12**
> (la beca dura la temporada), **13** (sigue debiendo), **14**, **15** (20-0 y papelón),
> **17** (los que pusieron plata), **18**, **19**, **20**, **23**, **24**, **25**, **26**,
> **27** (zoom desde 2400×1300) y la primera de la **31** (el turno de las 22:00 cubre las
> 23:00). **Siguen abiertas:** 1, 6, 7, 8, 16, 21, 22, 28, 29, 30, el resto de la 31, 32 a
> 40 (la 38 es del 29/12, la 39 del 31/12 y la 40 del 1/1). Los números no se renumeran, para que las respuestas sigan valiendo.

*Las diez que más destraban*

1. ~~**D-03: ¿el "día" del jugador entra en la fuerza o sale de la UI?**~~ **Contestada el
   30/12: el día cuenta**, con poco peso ("no le daría TANTA importancia"), oculto antes del
   salto, con una lectura con error en la planilla, rango por personalidad y fijo los 40
   minutos. **P0-11 hecha** (ver el changelog). **P0-15 hecha** el 31/12 (remontadas con sentido, desde 15 abajo; ver el changelog). **P0-13 hecha** (el pronóstico medido contra el motor: en `main` el 1/1 y, por otro camino, en el #76; `npm run sim` trae las dos tablas). Las 27 P0 del plan, hechas.
2. **La caja de la primera temporada de la Carrera** (la más urgente para jugar). Sin gestión
   se retiran por caja 48 de 59 clubes (13/12, con la libreta nueva); no es un sesgo del
   harness (eligiendo la opción gratis de cada evento: 50 de 59) y pasa por la interfaz (tres
   Carreras sin gestión, retiradas entre la fecha 2 y la 6). La entrega a cuenta del fiado
   deja la caja en $0 y diez fichas a $30 con becas apenas tocan los $245 de cancha y
   árbitros. Perillas medidas (40 clubes; sin gestión / rifa semanal / rifa y sponsor):
   (a) que la liga deje una semana de gastos al fiar y cobre la cuota del fiado sólo si
   después queda esa semana: 60% / 60% / 18% de retiros; (b) cancha más barata para el club
   recién fundado en su T1 (el "galpón del barrio", $120 en vez de $165): 38% / 30% / 3%;
   (c) más plata de arranque (sin medir: el fiado se la lleva). **Recomendación: (b)**, una
   perilla en `BALANCE.carrera`. Desde el #65 el cierre de la lista avisa cuando la caja
   arranca justa.
3. **D-05 → P0-04 (liberar jugador): ¿tope de plantel 14, 15 (el de "Reclutar") o sin tope?
   ¿Y liberar a uno cuesta clima, prestigio social o nada?** El 22/9 se decidió "sin tope,
   por ahora" (aceptando todo se cierra con 21 fichas y la tira del Tablero se desborda);
   P0-04 lo vuelve a necesitar.
4. **D-04 → P0-03 (quiebra en el cierre): ¿un aporte de la comisión por temporada, y el
   segundo rojo seguido quiebra también en el cierre?** Datos nuevos: con gestión mínima la
   carrera larga no quiebra (0 de 40) y la caja **sobra**, de $1.269 en la T1 a $6.351 en la
   T10 (28/12, `design/BALANCE.md`); los eventos suman ~$150 por temporada. Puede que la
   pregunta ya no sea cómo no quebrar sino en qué se gasta la plata que sobra.
5. **D-06 → P0-07: ¿soporte de saves desde v20, y los anteriores sólo con respaldo y aviso?**
   El respaldo y el aviso ya están; desde el 28/12 un save v24 de verdad (del código de
   agosto) carga y se juega en los tests.
6. **D-01: ¿la V1.0 es la versión web o ya el build de Steam?** De esto dependen el audio
   (D-11) y la pantalla completa nativa; las Opciones (P0-22) ya sirven en los dos casos.
7. **El checklist de salida (28/12): ¿qué se hace con lo que quedó fuera de banda?** Medido
   en `design/BALANCE.md` ("El checklist de salida, medido"). (a) "Quiebras sin gestión
   < 5%": por temporada da 2,5%, pero en la carrera larga las 40 carreras quietas quiebran
   entre la T1 y la T4 (el 20/12 se dijo que eso era lo buscado): ¿el criterio es por
   temporada (cumple) o por carrera? (b) Cinco objetivos fuera: la mejor táctica (presión
   +5,4 sobre zona, mixta +11), remontadas propias 2,5% (~5%), nos remontan 5% (7–10%),
   semanas sin ausencias ~25% (~1/3) y tramos sin cubrir del plan por defecto 20% (era 15%).
   ¿Se ajustan en `balance.ts` o se registran como decididos así? Recomendación: registrar
   las remontadas y las ausencias, y mirar aparte los tramos sin cubrir, que empeoraron.
8. **Confirmar o revertir las reglas que ya entraron con una salida elegida.** Cada una vive
   en su commit: si alguna no va, alcanza con decir cuál y se revierte sola. Del 20/12 (la
   lista de arriba): eventos sin plata, promesa con el jugador ausente, cierre del segundo
   equipo, multa con seis ($20), el que se va a un rival con nombre juega ahí, segunda
   técnica = expulsión y "los que pusieron plata" en la T1. De la semana del 21/12: la
   cancha y los árbitros sin caja dejan en rojo y la multa duplicada sin plata anota al club
   entre los deudores (#66); la salud financiera del cierre se mide contra la inscripción si
   es mayor que la caja inicial (#66); el Día de la Madre y la final del Mundialito una vez
   por año (#68); **los de emergencia cubren primero el puesto vacío** (#70: antes, puesto
   al azar; se fueron los tres bases y llegaron un alero y dos pívots); el que entra en el
   descanso juega el cuarto siguiente (#71). Del 27/12: el Día de la Madre sólo la semana del
   segundo domingo de mayo, en las ligas que juegan el lunes siguiente (`d6d74c8`; si se
   quiere también en las otras, es otra regla). Y sin pregunta previa pero con regla y
   medición: los tanteos de los partidos ajenos, las broncas de plata sólo del que está al
   día, las ventanas de dos eventos y la cena que se hace aunque se vaya el organizador.
   Del 31/12 (P0-13): **el batacazo es ganarle a uno que el Quinteto daba "más fuerte"**
   (fuerza al salto, más de 6 arriba). Antes comparaba la técnica de los titulares con el
   nivel del rival y no coincidía con el pronóstico. Sale más seguido: 0,23–0,96 por
   temporada según la forma de jugar (antes 0,09–0,38); si es mucho, se sube el corte
   (`BALANCE.match.pronosticoMargen` mueve también la frase del Quinteto) o se le da al
   batacazo un corte propio.
   Del 1/1 (#77): **con la partida terminada antes del cierre (quiebra), los objetivos que
   piden terminar la temporada quedan incumplidos** en la pantalla de fin ("Terminar
   entre…", "Cerrar la temporada con…", "Terminar con un plantel de…"); los demás se juzgan
   con lo que había al quebrar. Antes, un club retirado en la fecha 4 yendo 4° leía
   "Terminar entre los 5 primeros: Cumplido". Sólo cambia esa pantalla (`settleObjectives`
   no corre en la quiebra). Cada objetivo lo marca `pideElCierre` en `objectives.ts`.
9. **Las once opciones de eventos que no convienen nunca** (05/12, revisión de `events.ts` y
   `preseasonEvents.ts`; cuatro ya se arreglaron). Una opción es igual o peor en todo que
   otra del mismo evento, así que no hay decisión: `quiere_abandonar` ("Dejarlo ir"),
   `dos_mercenarios`, `grupo_caliente` ("que se desahoguen"), `amigo_talentoso` ("no hay
   lugar"), `racha_factura` con la promesa rota ("hacerse el distraído"), `bronca_fuerte`
   ("mirar para otro lado"), `sponsor_hijo` ("decir que no"), `multa_duplicada` y
   `multa_liga` (no pagar), y en la pretemporada `ps_rifa_urgente` ("no hay tiempo") y
   `ps_confirmado_desaparece` ("darle espacio"). **Recomendación:** darle a cada una lo que
   su texto promete (ahorrar plata, trabajo o riesgo) con números chicos. ¿Va?
10. **Lo que un evento o una opción promete y el motor no hace.** Juntas las de la auditoría
    del 03/12, la del 18/12 y las del partido del 26/12:
    (a) "El juez que viene" / `arbitro_de_la_fecha`: "hoy ni una palabra con el juez", "va a
    jugar con la boca cerrada" o ir a saludarlo no cambian la chance de técnica. ¿Que la
    elección la baje o la suba para ese jugador ese partido?
    (b) "Votar los árbitros pagos" en la asamblea cobra $40 a todos y no cambia a los
    árbitros, y "la liga se pone seria" no hace nada. ¿Que con árbitros pagos no toque el
    "casero" el resto de la temporada?
    (c) La comisión "sigue hablando en dos fechas" y no vuelve: ¿segunda visita o se saca la
    frase?
    (d) En la Carrera, el contacto bajado de la libreta por malas referencias ("queda
    descartado") puede volver como "el que en el verano te dijo que no": ¿no vuelve, o
    vuelve con su propio texto?
    (e) "El dúo de amigos" no mira la regla de la plaza ("las figuras ni te atienden") y, si
    no alcanza la plata, "sigue esperando" pero no vuelve y se los puede fichar de a uno:
    ¿se respeta la plaza y se cierra la oferta?
    (f) **El que decidiste dejar en cancha y el plan de cambios**: "llegó a cuatro faltas…
    una más y se va", "Bancarlo y calmarlo", "Usar la bronca", "Que siga si aguanta" dejan
    el riesgo sólo para el cuarto siguiente y sólo si arranca en cancha; con "Rota solo",
    en 66 de 134 incidencias del descanso (300 partidos, 26/12) el plan lo sienta, y la
    decisión sale gratis (y el costo de "con cuidado" sí corre). ¿(A) la incidencia elige
    entre los cinco que juegan el cuarto que viene, (B) el riesgo queda pendiente hasta que
    vuelva, (C) el que dejaste en cancha queda fijo ese cuarto, o (D) se deja y la pista lo
    dice? (A) mueve el azar; (D) es sólo texto.
    (g) Los momentos de la semana dicen "el que viene, viene con cara de no haber dormido"
    (parciales) o "llegan con la siesta encima" (Día de la Madre), pero sólo sacan gente:
    ¿que los que vienen lleguen con menos piernas?
    (h) El encargo "N asados con más de la mitad del grupo" cuenta recién con el 55% (con 11,
    6 no alcanzan): ¿umbral a la mitad o se cambia el texto?
    (i) **A medias desde el #63:** el que se va con el DT rival (`dt_rival_tienta`) ya juega
    en ese club al año siguiente, pero `oferta_rival` ("Un rival tienta a tu figura", "se
    fue al rival que lo tentó") lo sigue mandando a un club al azar. ¿Que también vaya a un
    rival con nombre?

*Economía y plantel*

11. **¿Quién paga el pase de un fichaje?** El club paga siempre el pase; el que pide "que el
    club pague su pase" no pide nada nuevo, y si le decís "vení sin condiciones" y acepta,
    el pase lo paga él (`preseason.ts`: costo 0). O sea, el que pone esa condición sale más
    barato que el que no pone ninguna. (a) El pase lo paga el jugador salvo que pida lo
    contrario (abarata el mercado: medir); (b) la condición pasa a costar algo más.
    **Recomendación: (a).** Va con lo mismo en las becas: en el mercado sigue saliendo "no
    piensa pagar cuota · exige beca" (aceptar no cuesta nada; la media cuota ya se arregló).
12. **Las becas son para siempre**: una beca dada en cualquier pretemporada sigue todas las
    temporadas (el verano sólo limpia la cuota pendiente), aunque la promesa anotada lleva la
    temporada. Becando a todos los que la piden, un tercio de las carreras largas quebraba
    entre la T5 y la T10. ¿La beca dura una temporada y se renegocia, o es para siempre (y
    la ficha lo dice)?
13. **¿Al moroso que paga solo se le perdona el resto?** Paga una semana
    (`morosoPagaMaxSemanas: 1`) y el resto de la deuda se borra; desde el #69 el libro lo
    dice. ¿Así, o sigue debiendo lo que falta? (Mueve la caja: habría que medir.)
14. **El cierre no mira el fiado**: "Cerrar la temporada con al menos $X" y la "Salud
    financiera" se juzgan con la caja cruda (`evaluation.ts`), y la deuda de la inscripción
    se cobra en la temporada siguiente: se puede leer "Cumplido" con $400 y arrancar el
    verano con $160. ¿La caja del cierre descuenta lo que se debe? Recomendación: sí, y que
    lo diga.
15. **El forfeit**: el que no junta cinco pierde 20-60 (`forfeitScore`), el informe lo
    muestra como un partido y la tabla le suma +40 de diferencia al rival (que desempata).
    FIBA da 20-0. ¿Se pasa a 0-20? Y el sponsor "sin papelón" no cuenta el forfeit: ¿debería
    cortar el contrato? (Raro: 0 en 120 temporadas.)
16. **¿La pretemporada de la Carrera tiene que apretar?** Pidiendo favores al azar se llega a
    inscribirse el 90% de las veces y con cabeza el 100%. Si la primera pretemporada es un
    tutorial de la red, no se toca; si no, las perillas están en `BALANCE.carrera`.
17. **"La comisión pide explicaciones" en la Carrera T1**: el resto ya dice "los que pusieron
    plata" en la primera temporada, pero este evento nombra a los tres de la comisión y la
    sede, y sale con tres derrotas al hilo también ahí. ¿No sale en la T1, o sale con los que
    pusieron plata (texto nuevo, mismo efecto)?
18. **P1-08, la promesa "no entrenar seguido"** (también es una condición del mercado, "No
    entrenar regularmente"): hoy no tiene efecto, el jugador entrena y mejora igual. ¿Que
    falte a los entrenamientos sin que nadie se queje, que la rompa el club si lo obliga, o
    se saca la condición?

*El partido, el informe y la ficha*

19. **Tres del informe**: (a) "jugó todo el partido: terminó fundido" sale de todo el que
    jugó los 40, y con zona y colectivo termina con ~54 de piernas (fundido es ≤ 46): ¿el
    texto mira las piernas reales o jugar los 40 funde de verdad? (b) **Dos escalas para
    "quién es más fuerte"**: el Quinteto compara la fuerza con físico y ánimo y el informe
    la técnica pura ("la diferencia de nivel estuvo a favor nuestro" sale en el 81% de las
    victorias, también contra "Rival duro"), y el panel del rival muestra niveles de ~45-60
    contra los ~71-83 nuestros, aunque contra "Rival parejo" se gana el 67%. Recomendación:
    los dos equipos en la misma escala en las tres pantallas (presentación, sin tocar el
    motor). (c) El desgaste de la defensa agresiva se reparte entre todos según sus minutos,
    no entre los que la corrieron, como dice el texto.
20. **Tres de la ficha**: (a) "Lleva N semanas sin ser titular" cuenta las semanas sin jugar
    un minuto (`weeksBenched` vuelve a 0 con cualquier minuto): ¿se cambia el texto ("sin
    entrar") o el contador? (b) "Al borde: una semana más así y busca otro club" es una
    chance por semana, y con la bronca enfriada puede quedar al borde para siempre. (c)
    "Movidas del grupo" cuenta también peleas y reclamos, y "ausencias" cuenta las que se
    dieron vuelta con una gestión.
21. **"Menos movimiento" deja sin minuto pedido**: "Jugar el cuarto" lo juega entero, sin
    pelota muerta a mitad de cuarto. ¿Se deja así, o con menos movimiento "Jugar" avanza de a
    un tramo con "Pedir minuto"?
22. **¿Tantos "se ven titulares"?** Con el plantel de arranque 6 a 8 de 12 esperan ser
    titulares, y el aviso de bronca por minutos queda casi permanente en el Tablero. Si
    molesta, la perilla es `expectedRole`; si no, no se toca.
23. **¿Salir campeón afloja las broncas por minutos?** Después de ganar la Copa de Plata, dos
    siguieron "masticando bronca" en el informe de la final. Si va, es un `easeGrievance`
    chico al ganar una final.

*El mundo*

24. **P1-17: el mundo distinto entre partidas.** El club en marcha arranca siempre contra
    Unión Vecinal, y en la asamblea de delegados el voto de cada club sale del nombre y la
    temporada (en la T1 de la Divisional B, siempre sale el horario y nunca la multa). ¿Es a
    propósito o se sortea por partida?
25. **El clásico del barrio no sale en la liga del arranque** (0 en 100 temporadas): el club
    es de Parque Batlle y ningún rival de la Divisional B lo es (Bohemios del Parque es de
    Parque Rodó). ¿Bohemios pasa a Parque Batlle, o el clásico queda para las otras ligas?
26. **P1-09, colores únicos dentro de cada liga**: con diez pares y ligas de diez, obliga a que
    el club cambie de camiseta según la liga. ¿Más pares, o se acepta repetir entre rivales
    (ya no con el club)?

*La interfaz*

27. **Pantallas grandes**: a 2560×1440 el juego es una columna de ~1360 px en el medio, con
    letra de 13-16 px. ¿Se escala desde 2400 px de ancho (por ejemplo, un 33%) o se deja? (A
    1920×1080, desde el 28/12 en el e2e, está bien armado, con mucho aire en el Tablero.)
28. **Espacio en el cierre de la temporada** sigue a la pretemporada sin confirmación, como el
    botón naranja. ¿Bien así, o el cierre se pasa sólo con el mouse?
29. **La barra de secciones de la maqueta v4** (texto con subrayado, sin íconos ni teclas,
    `UI_V2_PENDIENTES.md` §2): cambia el chrome de todo el juego y saca las teclas y avisos.
    ¿Va, o se queda la de ahora?
30. **La convocatoria en planilla**: sus filas son historia y gestiones, no cifras; la placa
    de la dirección D le sumaría materia pero no columnas. Si se la quiere uniforme, es una
    sesión corta.
31. **Chicas**: el que "solo llega a los partidos de 22:00" llega tarde a uno de las 23:00
    (hoy sí); en Barlow la tilde de la "í" casi no se distingue a 13–18 px ("Pagaría",
    "Pívot"); y una opción de velocidad del reloj del partido en Opciones (hoy un cuarto
    tarda ~16 s), propuesta sin hacer.

*Herramientas*

32. **`npm audit`**: 12 avisos (3 críticos), todos en herramientas de desarrollo
    (`--omit=dev` da 0). ¿Se actualizan ya (con build, tests y e2e) o en la Etapa 7?
33. **P1-13, segunda parte**: el chunk del juego mide 816 kB; bajar de 500 obliga a partir
    el motor. ¿Se hace, P1-13 baja a P2 (Steam se instala), o alcanza?
34. **ESLint con `react-hooks`**: suma una dependencia de desarrollo. Hoy `npm run build`
    corre `tsc` y los tests (572 el 28/12) pasan por el reducer, pero nadie chequea las
    dependencias de los efectos.

*Arte*

35. **El brief de la lámina** (Puerta 3,
    [`design/arte/BRIEFS/2026-09-08-puerta3-lamina-por-capas.md`](design/arte/BRIEFS/2026-09-08-puerta3-lamina-por-capas.md)):
    ¿va la prueba de registro (1 base, 3 pelos, 2 barbas, ≈12 créditos)? Hasta entonces no
    se genera nada. La rama `art/72-player-portraits-preview` espera aprobación visual.
36. **Registrar la maqueta del Tablero como aprobación** en `ART_PIPELINE.md`, con fecha,
    alcance y qué queda fuera.

*Agregada el 28/12, después de unir la lista*

37. **El que llega para el segundo tiempo con el plan "A mano"** (28/12, Carrera en Difícil por
    la interfaz): con un solo suplente el plan del partido arranca "A mano"
    (`defaultMatchPlan`), así que si simulás, el que llegó tarde no entra nunca y los cinco
    juegan los 40 y terminan fundidos, aunque el relato avise "Llegó Esteban Da Silva para el
    segundo tiempo: ya está para entrar" (y el informe diga "no entró"). ¿(A) El plan pasa a
    "Rota solo" cuando llega, (B) entra solo por el más cansado al arrancar el 3er cuarto, o
    (C) se deja así (es "A mano") y el aviso del descanso lo dice más fuerte? (A) y (B) son
    regla del partido; (C), texto.

*Agregada el 29/12*

38. **¿El quinteto sugerido mira la química?** Desde el 29/12 los pares del quinteto pesan
    (amigos +1,2% cada par, los que no se bancan −1%) y el Quinteto ya lo dice antes de salir,
    pero "Sugerir" (y el quinteto con que arranca la semana) arma sólo por puesto y nivel: en
    la T1 de la semilla 3 pone juntos a Fernández y Viera, que no se bancan. (A) Que el
    sugerido evite los pares que restan cuando hay un reemplazo parejo del mismo puesto
    (mueve las victorias del manager quieto: habría que medir con `npm run sim`); (B) se deja:
    armar el grupo es decisión del manager, y ahora la pizarra lo avisa. Recomendación: (B),
    salvo que jugando se sienta que el sugerido "se equivoca".

*Agregada el 31/12*

39. **P1-01, las decisiones del 4° cuarto: ¿va con esta forma?** Ya no espera a P0-11 (hecha
    el 30/12), pero es una regla nueva del partido y la tabla no la pide, así que no se
    implementó. Propuesta, reusando el panel de las incidencias: antes del último tramo del
    4° cuarto (los dos minutos finales), si el partido está a 6 puntos o menos, el juego para
    y pregunta una vez. **Arriba:** "hacer correr el reloj" (posesiones largas: menos puntos
    para los dos, el rival necesita más suerte) o "seguir jugando" (igual que hoy).
    **Abajo:** "falta para parar el reloj" (más posesiones: más puntos para los dos y tiros
    libres del rival; sirve si estás a 3 o 4) o "seguir jugando". **Empatados o a un
    punto:** "la última para la referencia" (sus puntos pesan más ese tramo, si tiene el
    día) o "la pelota circula" (como hoy). Cada opción con su línea en el relato ("Hacemos
    correr el reloj: 18-16 en el último minuto…") y medida en `npm run sim` (cuánto mueve
    las victorias en partidos cerrados y las remontadas, que es la 7 (b)). (A) Así; (B)
    otras opciones; (C) no para la V1.0.

*Agregada el 1/1*

40. **La semana y el Quinteto en la notebook: ¿se compactan lo que todavía scrollea?** El
    1/1 (#77) la planilla de acciones de La semana pasó a entrar entera (la explicación de
    cada acción va al pie). Lo que sigue scrolleando a 1280×720, medido en nueve fechas:
    **La semana**, la columna izquierda cuando se pica la previa o hay asado (0–370 px; las
    voces de "La previa se pica" y quién confirma el asado), con el botón naranja arriba;
    **el Quinteto**, la columna de notas (88–284 px: la baja de último momento, los puestos,
    la química, el plan de cambios, los que miran desde afuera, el recambio, y abajo el
    scouting), y el pie corta la última nota a mitad de frase. Todas son notas vivas, así
    que achicarlas es elegir qué se ve primero. (A) La previa plegada en una línea ("3 voces
    de la previa ▾") y las notas del Quinteto con el mismo "+ N más" del Tablero; (B) se deja
    así: son pantallas de lectura abajo de la decisión, y el botón siempre está a la vista.
    Recomendación: (A) para el Quinteto (es la decisión del partido) y (B) para La semana.

*Resueltas (comprobado en el código el 27 y el 28/12): no hace falta contestarlas*

- ~~El sponsor se pierde en el verano~~: cruza el verano y renueva o no según su condición
  (`sponsors.ts`, P0-02; el fuzz lo vigila).
- ~~El segundo equipo anotado tarde no termina su torneo~~: la inscripción cierra cuando el
  torneo ya no entra (#62).
- ~~La asamblea aprueba la multa con seis y nadie la cobra~~: $20 al que presenta seis (#63).
- ~~¿Cómo se llama "la comisión" en la T1 de la Carrera?~~: "los que pusieron plata", y
  desde la T2 "la comisión" (#65, `src/game/comision.ts`).
- ~~¿El quinteto sugerido respeta las promesas de titularidad?~~: sí (P1-18).
- ~~La Carrera arranca en "Inscripción" con 0 confirmados~~: abre en La libreta mientras
  no haya nadie.
- ~~"El tercer tiempo de ellos" no sale en la Partida directa~~: Los Cardales, de la
  Divisional B, tiene `tercer_tiempo`.
- ~~El que se va con el DT rival "lo vas a tener enfrente" y va a un club al azar~~: va a
  ese club (#63). Queda `oferta_rival`: es la 10 (i).
- ~~El primo que "pagaría media cuota · exige pagar media cuota"~~: ya no sale; queda la
  beca (en la 11).
- ~~La técnica del plantel sube sin techo~~: medido el 28/12 con 40 carreras, se planta en
  ~75 desde la T5 y las victorias quedan en banda. Si igual se quiere más bajo, es otra
  pregunta.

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
reproducible; lo que falta son aprobaciones de Gabi. El motor tiene build limpio, tests
que recorren temporadas enteras por el reducer (572 el 28/12) y un harness de balance con los números en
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

Los bloques autónomos de noviembre y diciembre (PR #42 a #56) están en el changelog.

**Pendiente del celular**: la lista del Plantel se desliza de costado dentro de su planilla
(tiene diez columnas): anda, pero se podría pensar una versión en tarjetas.

## Decisiones que están en la cancha de Gabi

Desde el 28/12 las preguntas abiertas viven en una sola lista, arriba ("Las preguntas a Gabi,
en una sola lista"). Acá queda el registro de lo que Gabi ya decidió:

- **Sin tope de plantel, por ahora (22/9).** Que lo regulen el pase y la bronca por minutos.
  P0-04 (liberar jugador) lo vuelve a preguntar: es la 3 de la lista.
- **La Carrera no quiebra en el primer rojo (22/9).** El primer rojo es aviso de la comisión y
  la quiebra llega con el segundo seguido, en los dos modos (hecho el 23/9).
- **"Sentar a los dos que no se bancan" como acción de la semana (22/9).** Hecho el 23/9.
- **El banco que cubre los puestos y el profe (22/9): se deja así.** El DT honorario con
  "juegan todos" no mira nada y todos juegan minutos; es malo, y ese es su estilo.
- **El héroe de cuerpo entero** se agrega cuando haya más arte; el hueco que lo espera es la
  ficha del jugador.
- **D-02, Playwright para el e2e (20/12): sí.** Entró con P0-09 (`npm run e2e`).
- **D-03, en pausa (20/12):** Gabi se inclina por que el día cuente en la fuerza, pero no se
  implementa hasta que lo confirme.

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
