# Balance de jugabilidad

Cómo está balanceado el juego, qué se ajustó en la 1ª pasada (julio 2026) y en
la 2ª (agosto 2026, la nota del partido), y cómo probar cualquier cambio con
datos antes de tocar números.

**Regla de oro**: todos los números viven en [`src/game/balance.ts`](../src/game/balance.ts).
La lógica de `src/game/` es pura (sin React ni browser), así que se puede
simular desde Node.

## Cómo probar el balance

```
npm run sim          # 80 temporadas por estrategia (~1 min)
npm run sim -- 30    # menos corridas, más rápido
npm run sim:notas    # distribución de la nota del partido (1-10) por minutos
npm run sim:carrera  # modo Carrera: cuántas pretemporadas del club desde cero llegan a inscribirse
```

Ojo con comparar corridas entre versiones: cualquier cambio que consuma tiradas
del RNG (una nota nueva del relato alcanza) corre todo el stream, así que
"mismas seeds" deja de significar "mismos partidos". Para medir un cambio de
balance, corridas largas (100+) y mirar el intervalo, no la décima.

El harness ([`scripts/sim-balance.cjs`](../scripts/sim-balance.cjs)) compila
`src/game` + `src/data` y juega temporadas completas de fase regular con tres
estrategias de referencia, **sin acciones del manager** (mide el piso):

- `presionRotate`: presión a toda cancha + rotar piernas frescas (la ex-dominante).
- `zonaEquipo`: zona pasiva con el plan de cambios por defecto (desde T4, con banco el
  partido rota solo: frescos en el 2°, titulares en el 3°, cerradores al final).
- `cincoFijos`: zona pasiva, plan a mano y sin tocar el banco nunca. Es lo que antes de T4
  pasaba si no tocabas nada; ahora hay que elegirlo.
- `mixta`: hombre temprano, zona al final, cerradores en el último cuarto.
- `conProfe`: zona y equipo con el profe del barrio al mando (DT honorario, directiva
  "repartir", lectura de juego 45-60): mide cómo rota el piloto del DT.
- `conAsado`: zona y equipo con la gestión mínima del vestuario (asado cada semana que la
  caja lo aguanta, charla con el más caliente): mide desde dónde saturan el clima y la moral.
- `contraRival`: como `zonaEquipo`, pero el ataque responde a la defensa del rival (mide cuánto vale leerlo).
- `zonaSponsor`: como `zonaEquipo`, con la gestión mínima: busca sponsor cada semana que no tiene.

Reporta: % de victorias, remontadas (concretadas / oportunidades), lesiones en
partido por temporada, distribución de ausencias por semana y por jugador, caja
final, quiebras, **abandonos por temporada** y **cuántos quedan con bronca viva
al cierre** (con el motivo). Flujo de trabajo: tocar `balance.ts` → `npm run sim`
→ mirar si los objetivos de abajo se sostienen.

Las dos últimas métricas son el termómetro del estado emocional (`mood.ts`):
como el harness juega **sin acciones del manager**, nadie atiende una sola
queja en toda la temporada. Es el techo de bronca posible, no lo esperable en
una partida jugada de verdad.

## Objetivos de balance (qué mirar en el reporte)

| Métrica | Objetivo | Última corrida (3ª pasada, 240 temp.) |
|---|---|---|
| Mejor táctica vs zona | La agresiva la mejor, pero no dominante (~7-10 pts sobre zona) | 7ª pasada (120 temp., defensa del rival): 52.8% (presión) / 60.9% (mixta) vs 49.0% (zona) · 39.7% cinco fijos |
| Leer al rival (`contraRival` vs `zonaEquipo`) | Que responder bien a su defensa valga puntos, no partidos: ≤ 3-4 pts | 7ª pasada: +1.0 (50.0% vs 49.0%) |
| Remontadas propias (9+ abajo) | Raras pero reales (~5%) | 8/366 (2.2% — quedó corta: vigilar en la próxima pasada) |
| Nos remontan (9+ arriba) | Ninguna ventaja sellada (~7-10%) | 44/551 (8%) |
| Lesiones en partido / temporada | 1-2 | 1.3 |
| Semanas sin ausencias | ~1/3 (que "vinieron todos" sea noticia) | ~35% |
| Top faltador vs resto | Tato ~2/temp, resto ~0.7 (no siempre el mismo) | ✓ |
| Caja final sin recaudar | Deriva leve, con riesgo real de quiebre | 8ª pasada (economía con arco, 60 temp.): $430-540 y 2-5% de quiebras según estrategia (antes $310-390 y ~10%). 11ª pasada (sep 2026, la quiebra en dos pasos: `semanasEnRojoParaQuebrar` 2, el primer rojo es aviso): 1/160 a 20 temp. por estrategia (antes 3/160 con el mismo motor) |
| Quiebras con gestión mínima (`zonaSponsor`) | Cero: un sponsor alcanza para no quebrar | 8ª pasada: 0/60, caja final $1.200 |
| Abandonos / temporada (sin gestión) | Castigar ignorar al plantel, no ser una masacre | 0.00 rotando · 1.78 sin tocar el banco (5ª pasada, T4: 0.15 con el plan por defecto · 1.50 con cinco fijos) |
| Motivos de bronca al cierre (sin gestión) | Que no sean 100% 'minutos' (T4) | 5ª pasada: minutos 62 · plata 67 · grupo 11 (`zonaEquipo`, 60 temp.) |
| Titulares que llegan fundidos | Que jugar con cinco se pague la semana siguiente | 5ª pasada: 0.42/partido con cinco fijos · 0.00 rotando |
| Nota del partido (titulares 30'+) | Media ~6.5-7, banda 1-5 viva (~15%), 9-10 raro (<10%) | media 6.88 · 1-5: 15.6% · 9-10: 7.7% |
| Tramos con un puesto sin cubrir | Cerca del piso de las ausencias (~11% con cinco fijos): que rotar no deje huecos | 10ª pasada (sep 2026, el banco sugerido cubre los puestos): 15% plan por defecto · 28% frescos · 40% con el profe (9ª: 25 · 45 · 35; antes 49 · 67 · 53) |

Nota de la 2ª pasada: el piso de victorias bajó ~5 pts respecto de la 1ª
(59.8% → 52.4% la presión). No es una regresión accidental: es la consecuencia
directa de matar el **trinquete de confianza** (antes `lastRating ≥ 7` se
cumplía casi siempre y la confianza de todo el plantel subía sola hasta 100,
inflando la fuerza propia contra rivales estáticos toda la temporada). El
gradiente que importa se mantiene: la mejor táctica le saca ~10 pts a la peor,
y rotar sigue costando 0 abandonos contra ~1.7 sin tocar el banco. Una partida
jugada con gestión queda ahora más lejos del piso, que es donde tiene que estar.

Nota de la 3ª pasada: con los planteles rivales persistentes el piso quedó en
~50-51 para las tácticas agresivas y el gradiente sobre zona en ~7-8 pts (ver
`rivalModRecenter` más abajo: sin el recentrado, los planteles con arquetipos
bajaban el piso otros ~2 pts sin que nadie lo decidiera). Presión y mixta
quedaron parejas entre sí — "la mejor pero no dominante" se cumple mejor que
nunca. Las remontadas propias midieron 2.2% (objetivo ~5%): anotado para
vigilar en la próxima pasada de balance.

Nota de la 6ª pasada (sep 2026, el motor por tramos): el cuarto pasó a simularse
en cinco tramos de dos minutos, con el ataque, la defensa, el desgaste y las
lesiones calculados en cada tramo con los cinco y las piernas de ese momento
(`playTramo` en `match.ts`; `playQuarter` juega los tramos que faltan y es lo que
usa este harness). Medido a 120 temporadas contra la versión anterior, mismas
seeds: presión 49.9% → 51.4%, zona 45.9% → 47.6%, cinco fijos 42.8% → 40.5%,
mixta 56.2% → 59.4%. Las que rotan suben ~1,5 puntos y los cinco fijos bajan
~2: ahora el cansancio pega dentro del cuarto y no recién en el siguiente, que
es lo que se buscaba en T4. Lesiones (1.4 / 0.9 / 1.0 / 1.0 por temporada),
abandonos (0.00 / 0.16 / 1.59 / 0.10) y minutos por suplente no se movieron. El
rival pide minuto solo (`timeoutRun`, `timeoutCut`) cuando le metemos un
parcial; el harness no pide los nuestros (mide el piso sin manager). Queda
anotado que mixta le saca 11.8 a la zona, un poco por encima de la banda.

Nota de la 7ª pasada (sep 2026, la defensa del rival): el rival cambia de
defensa durante el partido con reglas que no miran la nuestra
(`rivalDecideDefensa`), y su defensa pega en nuestro ataque según cómo
respondemos (`rivalDefenseFactor`, ±10% como mucho, con la respuesta buena
condicionada a las piernas y a la mano de la referencia). La estrategia
`contraRival` del harness responde siempre bien: le saca 1.0 punto a
`zonaEquipo` (50.0% vs 49.0%), dentro del tope de 3-4 acordado con Gabi para
que no sea un piedra-papel-o-tijera. En la misma pasada se apagó el minuto
pedido del rival (`rivalPideMinuto: false`): todas las estrategias suben
~1,5 puntos respecto de la 6ª por eso, y el gradiente no se mueve (presión
+3.8 y mixta +11.9 sobre zona). Lesiones, abandonos y minutos del banco
iguales.

Nota de la 8ª pasada (sep 2026, la economía con arco): dos cosas que pasan
solas bajan la quiebra sin gestión —el moroso que se pone al día por su
cuenta (`morosoPagaSolo`) y el imprevisto que sin caja se arregla con
alambre (`alambreColchon`)—, y el sponsor pasó a ser un contrato con
condiciones que renueva si cumplís (`sponsors.ts`). A 60 temporadas: sin
gestión, 1/60, 1/60, 3/60, 2/60 y 1/60 quiebras según estrategia (antes
~10%), caja final $430-540 (antes $310-390); con `zonaSponsor` (busca sponsor
cada semana que no tiene), 0/60 y $1.200. Con `morosoPagaSolo` en 0.18 y dos
semanas de pago la quiebra desaparecía sin gestión y la caja terminaba en
$700: se bajó a 0.08 y una semana. La deriva quedó algo por encima de "leve":
anotado para vigilar. El sponsor con renovaciones es un ingreso grande
(~$100/semana sostenidos): si en una partida jugada la plata deja de
importar, el lugar para tocar es `sponsorRenewBonus` o las metas de las
condiciones, no el aporte base.

## Sistemas de la 1ª pasada

### Partido en vivo (`liveMatch` en balance.ts, lógica en `match.ts`)

- **Rachas** (`rachaChance` 15%/cuarto por equipo): parciales de +3..7 puntos con
  nota en el relato. Cola gorda que genera y borra ventajas — es lo que hace
  posibles las remontadas de verdad.
- **Empuje del que va abajo** (`comebackDeficit`/`comebackFactor`/`comebackMaxPoints`):
  perdiendo por 9+ al arrancar un cuarto, hasta +3 puntos de empuje proporcional
  al déficit; el que va cómodo sufre el efecto inverso.
- **La presión es una apuesta** (`presionBreakBase` + fuerza del rival + estilo
  corredor): aún con piernas, el rival puede romperla ese cuarto (multiplicador
  1.1 en vez de 0.84). Contra rivales fuertes la rompe ~1 de cada 3 cuartos.
- **El rival se adapta** (`aggressiveAdapt`): cada cuarto previo de defensa
  agresiva (hombre/presión) le enseña a salir (+3% acumulativo).
- Más azar: `luckPerQuarter` 3→5 y `rivalDayVariance` ±10% por cuarto.

### Lesiones (`src/game/injuries.ts`)

- **Fragilidad** (0-100): rasgo fijo derivado del id del jugador + edad
  (`fragilityOf`). No se guarda en el save: se deriva siempre igual, así que no
  hubo migración. La ficha (pestaña Deportiva → "Durabilidad") da la pista:
  🪨 cuerpo noble / ✔️ confiable / ⚠️ se resiente / 🩹 de cristal.
- **En pleno partido** (`matchInjuryBase` 0.6%/cuarto, escalado por fragilidad,
  ×1.8 con piernas <35, ×1.25 defendiendo agresivo): sale de la cancha con
  cambio forzado, queda 1-3 semanas afuera (los frágiles, más), parte en el
  informe y noticia.
- **En el entrenamiento**: el lesionado se sortea pesado por fragilidad
  (`pickByFragility`), ya no parejo.
- **Jugando en otro lado** (convocatoria): base 2% para todos + extra por poco
  compromiso, todo escalado por fragilidad. Nadie está exento.

### Ausencias (`callup.ts` + `absences.ts`)

- **Imprevistos de la vida** (`lifeChance` 5%/semana, parejo para todo el
  plantel): enfermedad, viaje o guardia laboral, con excusas propias. Enfermo y
  viaje no tienen acción posible (solo aceptar); la guardia admite "que venga
  al segundo tiempo".
- Las **excusas flojas** siguen dependiendo del compromiso (los de <60 fallan
  más, el talentoso informal suma extra), pero ya no son la única fuente.
- `maxOut` 2→3: existen las semanas negras de 3 bajas (~7% de las semanas).

### Estado emocional unificado (`src/game/mood.ts`)

La queja activa (causa + nivel 1-3 + reincidencia) escala sola si el motivo se
repite. Los números salieron de medir, no de intuición:

- **Umbrales de escalada** (`HITS_TO_LEVEL2` 3, `HITS_TO_LEVEL3` 6): con 2 y 4
  el plantel al que nunca le das minutos perdía **2.39 jugadores por temporada**
  (contra 0.39 antes del sistema) y arrastraba la economía: la caja de `zona`
  caía de $350 a $231 y las quiebras subían de 8 a 17 sobre 80 temporadas.
  Con 3 y 6, los abandonos quedan en 1.63 y las quiebras vuelven a 7.
- **Golpe de motivación por nivel** (`LEVEL_HIT` 0 / 0 / -4 / -6): el nivel 1 no
  toca ningún número a propósito — una molestia es una anotación en la ficha,
  no un castigo. Recién cuando se hace costumbre pesa en el ánimo, y siempre
  va **encima** de lo que ya descuenta el banco cada fecha.
- **Irse con la bronca al tope**: un jugador con motivación alta pero queja
  nivel 3 puede irse igual, con menos probabilidad (15% por semana estando al
  borde, contra el 30% del que además está desmotivado).

El gradiente resultante es el que se buscaba: rotando el banco no se va nadie
(0.00/temp), sin tocarlo nunca se va gente en serio (1.63/temp) — y eso último
midiéndolo sin que el manager hable una sola vez con nadie.

### Economía (`economy` en balance.ts, lógica en `economy.ts`)

- Alquiler $140→165 y árbitros $60→80: los gastos fijos ya no se cubren solos
  con las cuotas.
- **Imprevistos** (`mishapChance` 25%/semana, $30-90): multas de la liga,
  reflectores quemados, plomero. Con noticia y asiento en el libro.
- Rifa: cuesta $30 y rinde $30-170 (antes $25 → $60-190). Sigue siendo negocio,
  pero ya no es plata gratis.

## Sistemas de la 2ª pasada (agosto 2026)

### La nota del partido (`rating` en balance.ts, lógica en `rating.ts`)

El problema (medido con `sim:notas` antes de tocar nada): media de titulares
**8.21**, notas 1-4 **inexistentes** (0.0%), notas 9-10 el **42%**. La causa es
estructural: toda la producción del equipo se reparte entre los 5 en cancha,
así que la producción por minuto de cualquiera que juegue tocaba el tope viejo
(0.78) casi siempre. Consecuencias en cadena: "decepcionado" no disparaba
nunca, la confianza era un trinquete (`≥7` era casi automático) y un 9 no
significaba nada.

- **Fórmula recalibrada** (`BALANCE.rating`): tope por minuto 0.78 → 1.0 (el 10
  existe pero exige partido de leyenda), base 3.0 → 2.4, pendiente 7.2 → 5.6.
  Medido después: media 6.87, banda 4-5 con vida (17.5%), 9 = partidazo (8.2%).
- **Confianza sin trinquete**: titulares suben con ≥7 y bajan con ≤4 (antes el
  ≤3 era inalcanzable); el banco se mide con la vara de su rol (≥6 suma, con
  pocos minutos la nota ancla más abajo por diseño).
- **Techo blando del ánimo** (`moraleSoftcapSpan`/`MinFactor`): el empujón
  positivo del resultado rinde menos cuanto más arriba está la motivación
  (a 90 de motivación rinde la mitad). Ganar seguido ya no clava al plantel en
  🔥99; las derrotas pegan enteras, sin amortiguador.
- **Claves coherentes**: cada clave del informe declara qué explica (pro/contra)
  y se filtra por resultado — nunca más una derrota con tres elogios.
- **Relato sin eco** (`freshLiveNote`): las notas de color del vivo salen de
  pools de 2-3 variantes y no se repiten dentro del mismo partido.

## Sistemas de la 3ª pasada (agosto 2026, el meta cobra)

- **Objetivos con dientes** (`objectives.ts`): al cierre de temporada cada
  objetivo cumplido da +2 de prestigio social y +1 deportivo; cada fallado
  resta 3 y 1, con noticia y asiento en la historia del club. En la semana 5
  la comisión avisa cómo vienen. No toca el partido: el sim no se mueve.
- **Egos que crecen ganando** (`advanceWeek`): con racha de 3 victorias, un
  protagonista con <20' en el último partido (50%) o un mercenario que paga
  cuota completa (30%) abre queja de minutos/plata. Máximo uno por semana.
  En el piso sin gestión casi no dispara (los protagonistas del sim juegan
  30'+ y el mercenario suele deber la cuota), así que los abandonos del
  harness quedan igual (0.00 rotando / 1.76 sin tocar el banco, 120 temp.);
  en una partida jugada con racha real es tensión nueva.
- **Ausencia laboral** (`injuryReason`): mecánicamente sigue siendo una baja
  de 1 semana; solo cambia cómo se cuenta (no infla el ranking de lesiones).
- **Personas en el mundo** (Sprint 5, `world.ts`): los planteles rivales
  persisten entre temporadas (ids de persona de por vida, `clubName` como
  vínculo), el verano los rota ~15-20% (retiros, pases, juveniles) y cada club
  tiene un arquetipo de plantel (juvenil/veterano/estrella/parejo). Efecto
  medido en el piso: los planteles con arquetipos son más parejos y se
  degradan menos al faltar gente — el multiplicador de convocatoria rival
  subió de 0.959 a 0.970 (+1.1% de fuerza rival en todos los partidos) y el
  piso de presión caía a ~48%. `BALANCE.world.rivalModRecenter` (0.989) lo
  devuelve a la media calibrada; ver la tabla de arriba para la corrida de
  validación. Los egos, objetivos y `timesFaced` no tocan el partido.

## Sistemas de la 4ª pasada (agosto 2026, la pirámide)

- **Ligas, divisionales y ascensos** (`pyramid.ts`, ver
  [`LIGAS.md`](LIGAS.md)): el mundo pasó de 2 divisionales a 8 y el club puede
  subir, bajar y cambiar de liga. **No toca el partido**: la composición de la
  Divisional B (donde arranca el club) es la misma de siempre, y la vida del
  resto del mundo corre con su propia tirada de azar (`worldRng`) para no
  correr el hilo de la temporada del usuario.
- **Control contra la versión anterior**, 200 temporadas por estrategia con las
  mismas semillas (el mundo nuevo vs. `234244f`):

  | Métrica | Antes | Con la pirámide |
  |---|---|---|
  | Victorias (presión / zona / mixta) | 50.0% / 43.1% / 51.1% | 50.2% / 44.0% / 51.9% |
  | Lesiones en partido por temporada | 1.31 / 1.20 / 1.28 | 1.28 / 1.21 / 1.29 |
  | Abandonos por temporada | 0.00 / 1.42 / 0.68 | 0.00 / 1.54 / 0.66 |
  | Semanas sin ausencias (presión) | 26.7% | 28.1% |

  Todo dentro del ruido de la muestra: la pirámide no movió el balance del
  partido. (De paso queda medido que "semanas sin ausencias" hoy ronda el 27%,
  no el ~35% que dice la tabla de objetivos de arriba: la bajaron los
  **momentos del mundo** de la semana viva, no este cambio. Anotado para la
  próxima pasada — o se acepta el 27% como el nuevo normal, o los momentos
  necesitan un cupo más chico.)
- **El nivel por categoría no se licúa**: al moverse entre divisionales, la
  fuerza de cada equipo se encaja en la banda de su nueva categoría (mínimo y
  máximo de su composición original, ±3). Sin eso, diez temporadas de deriva
  aleatoria terminan con todas las divisionales en el mismo nivel.
- **Torneos cortos**: `seasonLength` sale de la cantidad de rivales, así que
  una liga de 8 equipos son 7 fechas. Menos fechas = menos cuotas cobradas
  (~2 semanas de ingreso), compensado con el premio del podio de esa liga
  ($400 / $200 / $100). Los objetivos de la comisión se recortan al torneo.
- **Fin de semana sin horarios**: la penalización por "solo llega a los de
  22:00" no aplica sábado ni domingo. Eso hace que la plaza y el Comercio
  sean, de verdad, las ligas donde viene todo el mundo.

## Sistemas de la 5ª pasada (septiembre 2026, T4: jugar con cinco deja de ser el default)

Corrida de 60 temporadas por estrategia, antes y después.

| | Antes (zona sin tocar el banco) | `zonaEquipo` con el plan por defecto | `cincoFijos` |
| --- | --- | --- | --- |
| Victorias | 43.9% | 43.1% | 42.3% |
| Abandonos / temporada | 1.59 | 0.15 | 1.50 |
| Motivos de bronca al cierre | `{minutos: 138}` | `{minutos: 62, plata: 67, grupo: 11}` | `{minutos: 107, plata: 67, grupo: 13}` |
| Titulares que llegan fundidos / partido | (no se medía) | 0.00 | 0.42 |
| Minutos por suplente | (no se medía) | 13.7' | 0.4' |

Rotar no regala partidos (la diferencia de victorias está dentro del ruido): jugar con
cinco se paga en el vestuario y en las piernas de la semana siguiente, no en el marcador.
Es el gradiente que se buscaba.

- **El plan de cambios** (`live.plan`, `match.ts`): sin DT y con dos o más en el banco
  (`PLAN_MIN_BENCH`), el partido arranca en `'rotar'`: la unidad "Piernas frescas" en el 2°
  cuarto, los titulares en el 3°, los cerradores en el 4°. Un cambio a mano en el descanso
  frena el plan por ese cuarto (`manualBreak`) y el siguiente vuelve a rotar. `'manual'`
  deja los cinco hasta que el manager los mueva. Con DT al mando el plan no toca nada.
- **El DT que juega a ganar también mueve el banco** al entretiempo si la ventaja es de
  `coachRestLead` (10) o más.
- **Las otras broncas** (`BALANCE.broncas`, `weeklyGrievanceTriggers` en `week.ts`), una por
  semana como máximo: *plata* para el que paga la cuota y pierde tres seguidas
  (`plataRachaChance` 0.25, mercenario/competitivo/protagonista) o carga con el equipo (25'+)
  mientras a otro lo becan (`plataBecaChance` 0.12); *grupo* para el que menos cariño recibe
  del vestuario, si está por debajo de 50 de afinidad media (`grupoChance` 0.12), y para el
  'social' cuando el clima está por debajo de 35 (`grupoClimaChance` 0.2). Y *trato*, ya
  caliente (nivel 2), para el que avisó que llegaba fundido, lo jugaron igual y se rompió.
  En el harness la afinidad media recibida va de 48 a 67, así que 'grupo' es la menos
  frecuente de las tres sin gestión (11-13 sobre 60 temporadas); los eventos de
  vestuario, que el harness no juega, la alimentan en una partida de verdad.
- **El desgaste que cruza la fecha** ya estaba (40' son -14 de físico contra +8 de
  recuperación semanal); lo que faltaba era medirlo: `Titulares que llegan fundidos`
  (físico ≤ 46 al salto inicial) y `Minutos por suplente` en el reporte del harness.
- De paso, un bug latente de determinismo: `createRecruit` usaba un contador global del
  módulo para el id y el nombre, así que el mismo estado daba un recluta distinto según
  cuántos se habían creado antes en la sesión (y la misma semilla, dos temporadas
  distintas). Ahora el id sale del RNG y el nombre, del RNG y de los nombres ya en uso.

## La rotación mira la pizarra (septiembre 2026, lo que quedaba del informe de testing)

El informe de testing vio al DT dejar "al equipo sin base dos cuartos seguidos". Medido
con la métrica nueva del harness, **Tramos con un puesto sin cubrir** (tramos jugados
con alguna posición natural sin nadie en cancha), el problema era del plan de cambios y
de las unidades, no sólo del DT: sin tocar nada, `zonaEquipo` (el plan por defecto)
jugaba el 49% de los tramos con un hueco, y `presionRotate` ("Piernas frescas" en cada
descanso) el 67%. El piso, con los cinco fijos, es 11%: lo que dejan las ausencias
cuando faltan los dos del puesto.

Corrida de 60 temporadas, antes y después:

| | Tramos con un puesto sin cubrir | Victorias | Titulares fundidos / partido |
| --- | --- | --- | --- |
| `presionRotate` | 67.2% → 44.5% | 54.5% → 54.2% | 0.10 → 0.15 |
| `zonaEquipo` | 49.2% → 25.4% | 50.4% → 50.8% | 0.00 → 0.00 |
| `conProfe` (nueva) | 53.0% → 35.2% | 35.7% → 38.1% | 0.07 → 0.06 |
| `cincoFijos` | 10.9% → 10.9% | 39.4% → 39.4% | 0.44 → 0.44 |

- **Las unidades cubren los puestos** (`conCobertura` en `presetFive`): "Piernas frescas",
  "2da unidad" y "Cerradores" arman los cinco del orden de siempre, pero si queda una
  posición sin cubrir y entre los tres siguientes hay uno del puesto, sale el último cuya
  posición está repetida y entra ese. "Titulares" no se toca: son los que elegiste. Se
  probó buscar en todo el banco y se descartó: el hueco lo tapaba el titular fundido y
  eso se pagaba en piernas (0.59 titulares fundidos por partido contra 0.10, cinco puntos
  menos de victorias en `presionRotate`). Con tres, la mitad de los huecos desaparece
  sin mover nada más.
- **El DT lee la pizarra si sabe leerla** (`coachReadsGame`, 55 de `tactics`): al cambiar
  a un fundido que era el único en su puesto, entra uno del puesto con piernas si lo hay;
  con la directiva "juegan todos", el que no jugó entra por el más jugado de su mismo
  puesto. El profe del barrio (45-60) a veces sí y a veces no; el proyecto (65-80)
  siempre. **Y el que no lee, se lee**: el relato dice "Quedamos sin base natural, y a
  Larrosa no le quita el sueño"; el que sí lee y no tiene recambio del puesto, "no había
  recambio del puesto con piernas".
- Lo que queda como decisión: con "juegan todos" entran dos fríos por descanso, así que
  en un plantel de once uno o dos no juegan. Subirlo a tres reparte de verdad pero deja a
  los titulares en 10-20' y suma ~40 broncas de minutos por 60 temporadas: el profe pasa
  a ser un DT que enoja a los protagonistas, que es su estilo, pero conviene que lo decida
  Gabi jugando.

## Los diales sociales al cierre (septiembre 2026, el clima ya no se clava en 99)

El informe de testing vio terminar una temporada ganadora con "moral 99 y ambiente 99 sin
esfuerzo". El harness reporta desde ahora **clima social y moral media al cierre**, y tiene
una estrategia que gestiona, `conAsado` (asado cada semana que la caja lo aguanta, charla
con el más caliente). Medido a 30 temporadas:

| | Clima al cierre | Temporadas con clima ≥ 90 | Moral media |
| --- | --- | --- | --- |
| Sin gestión (`zonaEquipo` … `mixta`) | 55-69 | 0/30 | 50-67 |
| `conAsado`, antes | 83 | **10/30** | 68 |
| `conAsado`, ahora | 74 | 0/30 | 65 |

Sin gestión nunca saturaba: el motor ya derivaba el clima hacia 55 y `moraleSoftcap*` ya
frenaba el ánimo. Lo que saturaba era el asado semanal: +12 (+16 con fiestón) contra -1 de
deriva. Dos frenos, los dos en `balance.ts`:

- **Techo blando del clima en el asado** (`asado.climateSoftcapSpan` 40,
  `climateSoftcapMinFactor` 0.25): la mesa llena rinde menos cuanto más alto está el
  ambiente, igual que la alegría con el ánimo. A 60 rinde entero, a 80 la mitad, a 90 un
  cuarto.
- **La deriva aprieta arriba** (`weekly.climateGravityOver70` 2, `climateGravityOver85` 3):
  a 99 el clima no se queda sin que alguien lo alimente.

Con el asado semanal el clima se mantiene alto (74) sin clavarse: el asado sigue valiendo
la plata (`conAsado` gana 52-55% contra 50-52% de `zonaEquipo`: la química empuja, dentro
del ruido de 30 temporadas) y la segunda mitad de la
temporada no pierde la tensión social. La moral no estaba saturando (65-68) y no se tocó.

## El modo Carrera (septiembre 2026, lo que quedaba de T3)

El harness [`scripts/sim-carrera.cjs`](../scripts/sim-carrera.cjs) juega la primera
pretemporada del club desde cero (la libreta, el favor, la bola de nieve, el corte de
los ocho en cuatro semanas) con cuatro políticas de pedir favores, y reporta cuántas
carreras llegan a inscribirse. El roadmap pedía medirlo "sin gestión", pero en la
Carrera sin gestión no hay club: nadie firma si no le pedís. Por eso el piso se mide
con políticas mecánicas.

| Política (60 carreras, dificultad medio) | Llegan | Plantel al cierre |
| --- | --- | --- |
| `sinGestion`: no llamás a nadie | 0% | 0 |
| `soloLibreta`: sólo la libreta del arranque, sin la bola de nieve | 10% | 5.9 |
| `pedirATodos`: a cualquiera disponible, en cualquier orden | 90% | 9.6 |
| `conCabeza`: el íntimo primero, después los que ya tienen a su amigo adentro | 100% | 11.2 |

Lo que dice: **la bola de nieve es el juego** (sin ella no se llega: 10%), y **el orden
importa** (con cabeza se dice que no 6% de las veces; al azar, 18%). El criterio de
salida de T3 —"se puede perder la pretemporada"— se cumple para el que llama al azar;
al que usa las doce gestiones con cabeza no se le escapa ninguna y cierra con 11.
**Es una decisión de Gabi si eso está bien** (la primera pretemporada como tutorial
de la red, con la tensión en llegar con un plantel largo y no corto) **o si tiene que
apretar** (menos gestiones por semana en la libreta, `favorBase` más bajo o menos
contactos por agenda). El CI corre 20 carreras por política y falla si sin gestión
llega alguna, si pidiendo a todos se llega siempre, o si con cabeza se llega en 20%
o menos.

De paso: en las tres políticas que llegan, la inscripción sale de fiado (50 de 54,
57 de 60) porque los $200 del arranque no alcanzan para la ficha, que es lo que se
buscaba en T3.

### La primera temporada de la Carrera (nov 2026, medida por primera vez)

Desde el 30/11 `sim:carrera` también juega **la T1 que sigue** a la pretemporada, por el
reducer, con los clubes que se inscribieron "con cabeza" y tres políticas de caja
(sin gestión, una rifa por semana, rifa y sponsor por semana). Hasta ahora nadie la
medía: la quiebra en dos pasos (sep 2026) se midió en el club en marcha, y el changelog
de entonces ya decía que `sim:carrera` "no cambia (mide la pretemporada, no la
temporada)".

| 40 clubes inscriptos (dificultad medio) | Se retiran por caja en la T1 | Cuándo |
| --- | --- | --- |
| Sin gestión | 83% | 17 de 33 en la fecha 2 |
| Una rifa por semana | 83% | ídem |
| Rifa y sponsor todas las semanas | 23% | repartido |

Por qué: la entrega a cuenta del fiado se lleva toda la caja (arranca en $0), el margen
semanal es finito (diez fichas a $30, con becas y medias cuotas de la libreta, contra
$245 de cancha y árbitros), y con un moroso o un imprevisto la semana cierra en rojo; dos
seguidas y el club se retira. La rifa no salva: con organización 35 sale "un caos" el
40% de las veces y repetida todas las semanas el barrio se cansa.

Tres variantes probadas y **no aplicadas** (cambian el balance; es una decisión, ver el
roadmap): dejarle al club una semana de gastos en caja al fiarle la ficha corre el retiro
de la fecha 2 a la 6 pero no lo baja (83%); sumarle cobrar la cuota del fiado sólo si
después queda esa semana en caja lo baja a 60% sin gestión y 18% con rifa y sponsor; una
cancha de $120 en vez de $165 (medida para todos los clubes del harness, que en la Carrera
son todos de la T1) lo baja a 38% sin gestión, 30% con rifa y 3% con rifa y sponsor. El
club en marcha, con gestión mínima, quiebra 0 de 60.

*Comprobado el 20/12/2026* (después de encontrar que la carrera larga quebraba por un sesgo
del harness): esta medición **no** está inflada por los eventos. El harness los resuelve con
la primera opción, y en 14 de los 57 eventos la primera es paga (una ronda, el vestuario,
la clínica). Con la primera opción gratis de cada evento, 60 carreras sobre la combinación
de #59–#64 dan lo mismo dentro del ruido: sin gestión 45 → 50 de 59 se retiran, con rifa
49 → 47, con rifa y sponsor 8 → 10; y 28 de 59 caen en la fecha 3 en los dos casos. La
quiebra de la T1 de la Carrera es estructural (caja en $0 y margen semanal finito), no del
manager del harness.

### La libreta trae de todos los puestos (dic 2026)

El motor resta `positionMissingPenalty` (5,5%) por cada posición natural que el quinteto
no cubre, y la libreta del arranque sorteaba el puesto de cada contacto por separado: el
77% de las libretas no tenía algún puesto y el 25% no tenía base. Desde el 9/12 los
contactos sin cuerpo escrito en su "por qué" toman el puesto de una bolsa con los cinco
(la libreta tiene 6 a 8, así que trae todos); la bola de nieve sigue al azar.
`sim:carrera` reporta ahora cuántos planteles inscriptos arrancan la T1 con algún puesto
sin nadie (con la política "con cabeza", que no mira puestos):

| 150 carreras (dificultad medio) | Planteles con un puesto vacío | Inscriptos con cabeza | Retiro T1 sin gestión / rifa y sponsor |
| --- | --- | --- | --- |
| Antes (puesto sorteado) | 50% | 99% | 75% / 22% |
| Con la bolsa | 33% | 99% | 77% / 20% |

El resto del reporte no se mueve fuera del ruido. Lo que queda de huecos depende de quién
dice que sí y de a quién se llama: es decisión del jugador.

## El banco sugerido cubre los puestos (septiembre 2026, 10ª pasada)

De jugarlo: con once confirmados y diez lugares, "Sugerir" armaba el banco con los cinco
mejores a secas y dejaba afuera al único suplente de un puesto; el plan de cambios no
podía descansar a ese titular ("Viera jugó todo el partido: terminó fundido" con el plan
por defecto, en la fecha 1). Ahora `suggestRotation` hace lo mismo que `suggestStarters`:
primero un recambio por puesto, después los mejores que sobren. Y `sanitizeLineup`
vuelve a llenar el banco cuando pierde a alguien (una baja de último momento, un fundido
mandado a descansar) con los que vinieron y quedaban mirando, sin sacar a los elegidos.

Corrida de 60 temporadas, mismas seeds, antes → después:

| | Tramos con un puesto sin cubrir | Victorias |
| --- | --- | --- |
| `zonaEquipo` (plan por defecto) | 26.0% → 15.4% | 47.0% → 48.3% |
| `conAsado` | 23.9% → 15.5% | 54.5% → 54.8% |
| `presionRotate` | 44.9% → 27.7% | 53.5% → 52.8% |
| `mixta` | 28.2% → 18.7% | 61.9% → 60.7% |
| `contraRival` | 25.7% → 16.4% | 53.3% → 53.9% |
| `zonaSponsor` | 25.5% → 16.3% | 45.9% → 46.1% |
| `cincoFijos` | 12.0% → 12.0% | 41.6% → 41.9% |
| `conProfe` | 36.8% → 39.8% | 36.6% → 33.6% |

Con el plan por defecto los huecos quedan a cuatro puntos del piso de las ausencias (11-12%),
que era el objetivo de la fila de arriba, y las victorias no se mueven (todo dentro de ±1.3,
el ruido de 60 temporadas). **La excepción es el profe** (`conProfe`: DT honorario con
"juegan todos", que a veces lee la pizarra y a veces no): -3 de victorias y +3 de huecos.
Un banco elegido por cobertura es un banco un poco más flojo, y el DT que reparte minutos
entre todos lo juega entero; y cuando no lee la pizarra, el frío que mete no respeta el
puesto, así que la cobertura no lo ayuda. Está dentro del ruido (1.4σ en las dos cifras)
pero las dos van para el mismo lado: anotado para vigilar. Abandonos, lesiones y minutos
por suplente no se movieron.

## La lectura del quinteto al cierre de la pretemporada (dic 2026)

"Cómo arrancamos" decía "El quinteto de arriba tiene nivel para pelear la liga" si el
promedio visible de los cinco mejores llegaba a 66, sin mirar la liga. El plantel de
arranque promedia ~73, así que la frase salía casi siempre: también al club recién
ascendido que terminó 0-9 en la Divisional A. Medido en 40 temporadas del plantel de
arranque en la Divisional B (rivales de 48 a 78, mediana 62): termina en promedio a mitad
de tabla (4,7 victorias de 9), o sea que **un promedio visible de ~73 rinde como un rival
de ~62**. Esa diferencia es `BALANCE.preseason.quintetoVsRival` (11): el cierre resta eso
al promedio de los cinco y lo compara con la fuerza de los rivales de la divisional donde
se anotó. En el tercio de arriba, "tiene nivel para pelear arriba en esta liga"; en el de
abajo, "luce flojo para esta liga: la mayoría de los rivales tiene más"; en el medio, nada
(es la mitad de la tabla). Dentro del mismo plantel el promedio no predice el puesto (es
azar de la temporada), así que es una lectura de escala, no un pronóstico. No toca el
motor: `npm run sim` no cambia.

## Los eventos del historial pasan adelante (dic 2026)

`BALANCE.weekly.situacionalChance` (0,7). Los eventos marcados `situacional` en
`events.ts` (la comisión tras tres derrotas, la racha de tres victorias, los
finales perdidos por tres o menos) miran el historial y se pueden dar pocas
semanas por temporada; con su peso común competían con unos 164 puntos de peso
elegible por semana y salían en 0-3 de cada 100 temporadas. Ahora, si alguno se
puede dar y no está en enfriamiento, es el evento de la semana con esa chance
(dentro del 65% de semanas con evento). Medido en 100 temporadas de Partida
directa: la comisión y la racha en 24, los finales en 7. `npm run sim -- 20`
antes y después: victorias, abandonos y caja dentro del ruido en las nueve
estrategias. Si se sienten repetidos, la perilla es esa; si se sienten raros,
subirla a 0,9.

## La carrera larga (dic 2026, P0-08, medida por primera vez)

`npm run sim:carreralarga` juega diez temporadas seguidas por el reducer con el plantel propio
(envejece, evoluciona, se va y se renueva en la pretemporada), con dos managers deterministas:
uno con **gestión mínima** (cobra cuotas si un cuarto debe, busca sponsor si no hay, rifa con la
caja corta y si no entrena; en la pretemporada habla con los que dudan, ficha si quedan menos de
10 y rechaza las becas) y uno **quieto**. En el CI corre 4 × 10 (≈16 s).

Primera medición (12 carreras × 10 temporadas, 08/12/2026):

| | T1 | T2 | T3 | T5 | T10 |
|---|---|---|---|---|---|
| Gestión mínima · victorias | 69% | 45% | 74% | 57% | 68% |
| Gestión mínima · técnica media del plantel | 63.7 | 66.7 | 69.7 | 72.7 | 74.2 |
| Gestión mínima · carreras vivas | 12/12 | 12/12 | 12/12 | 11/12 | 9/12 |
| Quieto · carreras vivas | 12/12 | 12/12 | 3/12 | 0/12 | 0/12 |

Lo que dice:

- **El motor y el plantel aguantan**: diez temporadas sin excepciones, ningún plantel arranca
  con menos de 8 y la edad media sube despacio (27 → 31).
- **La técnica sube sin techo visible** (63.7 → 74): con entrenamiento todas las semanas el club
  se vuelve más fuerte temporada a temporada y juega casi siempre en el nivel 1 (la Divisional A).
  Las victorias se quedan en banda porque la liga de arriba es más dura, pero la tendencia es la
  del riesgo "el club arrasa" de §10 del plan.
- **La caja es lo que corta las carreras**: 5 de 12 con gestión mínima terminan antes de la T10
  por dos semanas seguidas en rojo, aun con una caja media de $1.100–1.500 al cierre (la varianza
  es grande: inscripción de fiado + pocas cuotas al día + un imprevisto). Sin gestión, el club en
  marcha quiebra en la T2 o la T3 en las doce carreras.
- Umbrales: los duros (plantel ≥ 8 al arrancar, técnica media 35–85, sin excepciones) fallan el
  CI; las bandas de §9 (victorias 25–75% por temporada, menos de 1 de cada 4 carreras terminadas
  antes de tiempo) son de balance y hoy se avisan: fallan sólo con `--estricto`, hasta que Gabi
  decida (D-04 y la economía de la carrera larga).

**Corrección del 20/12/2026: las quiebras eran del harness.** El manager con gestión "rechaza
las becas" en las negociaciones, pero resolvía todos los eventos con la primera opción, y en
"La figura pide beca" (pretemporada, peso 10) la primera es **Becarlo**. Como la beca sigue de
una temporada a la otra (en el verano sólo se limpia la cuota pendiente), las becas se
juntaban: en las temporadas que terminaban en quiebra había 4,9 becados en un plantel de ~10
(2,4 en las que seguían), las cuotas rendían $126 por semana contra $228, y la quiebra caía
temprano (fecha 4 de media), con la cuota del fiado encima. Desde el 20/12 el manager elige en
cada evento la primera opción que no sea becar (el quieto sigue con la primera). Con 40
carreras × 10 temporadas sobre la combinación de #59–#64:

| Gestión mínima | T1 | T2 | T4 | T6 | T8 | T10 | Terminadas antes |
|---|---|---|---|---|---|---|---|
| Antes (becaba en los eventos) · caja al cierre | $1230 | $1304 | $1317 | $1466 | $1561 | $1363 | **13/40** |
| Ahora (rechaza la beca también ahí) · caja al cierre | $1230 | $1570 | $2391 | $3514 | $4774 | $5761 | **0/40** |
| Ahora · victorias | 68% | 52% | 64% | 59% | 64% | 64% | |

Lo que cambia para las decisiones abiertas:

- **D-04 (quiebra en el cierre / aporte de la comisión):** con gestión mínima el club en marcha
  ya no quiebra en diez temporadas; la caja crece sola (~$500 por temporada). La pregunta deja
  de ser "cómo no quebrar" y pasa a ser si la caja **sobra** (¿en qué se gasta la plata en la T5?).
  Sin gestión sigue quebrando en la T2–T3 (40 de 40), que es lo buscado.
- **Las becas son para siempre**, y eso sí es del juego: una figura becada en la pretemporada
  de la T2 sigue becada en la T10, aunque la promesa que se anota ("No pagar cuota (beca
  total)") lleva la temporada. Becando a todos los que lo pedían, un tercio de las carreras
  quebraba entre la T5 y la T10. Pregunta para Gabi en el `ROADMAP.md`.
- Las bandas de victorias del CI (4 carreras) siguen avisando a veces (T7 89%): con 40 carreras
  todas las temporadas quedan entre 52% y 68%. Es ruido de muestras chicas.
- La medición del 20/12 que atribuía al commit `e1e977b` (#60, "la queja de plata es del que
  está al día") un salto de 14/40 a 21/40 quiebras también era ruido de esta varianza: con la
  combinación completa daba 13/40.

## Cuánto mueven los eventos una temporada (dic 2026, medición para D-04)

`npm run sim` no juega eventos ni acciones del manager. `npm run sim:eventos` (nuevo, sólo
mide) juega una temporada de Partida directa por el reducer con los dos managers de la carrera
larga y las mismas semillas, con los eventos que salen y sin ninguno (el harness los descarta
antes de resolverlos). Medido el 21/12/2026 con 150 temporadas por variante:

| Variante | Victorias | Caja al cierre (media / mediana) | Retiros por caja | Abandonos | Eventos | Plata al resolverlos (entra / sale) |
|---|---|---|---|---|---|---|
| Gestión mínima · con eventos | 68,1% | $1308 / $1289 | 0/150 | 0,23 | 6,5 | +$115 / −$49 |
| Gestión mínima · sin eventos | 66,4% | $1161 / $1152 | 0/150 | 0,14 | — | — |
| Sin gestión · con eventos | 48,3% | $533 / $507 | 1/150 | 0,37 | 5,9 | +$78 / −$57 |
| Sin gestión · sin eventos | 47,1% | $513 / $544 | 6/150 | 0,39 | — | — |

Lectura:

- **La caja**: con gestión mínima los eventos dejan **~$150 más por temporada** (el efecto
  directo al resolverlos es +$66 neto; el resto llega después: un sponsor del barrio, la cena,
  el torneo relámpago). Sin gestión dejan ~$20: lo que entra lo come lo que se paga sin elegir.
  Los que más plata ponen: el sponsor del barrio ($120 por vez), la cena show (~$275 la noche,
  menos los $50 de arrancarla), el torneo relámpago ($90), la donación ($80) y la cuota impaga
  cobrada ($50). Los que más sacan: la camiseta perdida, la mudanza, la figura del rival que
  queda libre, el ranking de canchas y el préstamo ($40–80 cada uno).
- **Las victorias no se mueven**: la diferencia cambia de signo entre 60 semillas (−2,6
  puntos) y 150 (+1,6): es ruido de muestra (los eventos consumen azar y los partidos salen
  distintos). Los abandonos suben apenas con gestión (+0,09 por temporada).
- **La quiebra**: en la primera temporada del club en marcha, sin gestión, los eventos la
  evitan más de lo que la causan (6 retiros sin eventos contra 1 con eventos, de 150).
- **Para D-04**: los eventos no cambian la conclusión del 20/12 (la carrera larga con gestión
  mínima no quiebra y la caja crece). En la T1 de Partida directa la caja con gestión termina
  en ~$1300 y los eventos suman ~$150 de eso: un aporte de la comisión por temporada sería
  plata que hoy, con gestión mínima, no hace falta. La pregunta abierta sigue siendo la de la
  T1 de la Carrera (que arranca con la caja en cero), no la del club en marcha.

## Las incidencias del partido, medidas (dic 2026, P1-04)

El reporte de `npm run sim` descarta las incidencias sin efecto (así midió siempre). Desde dic
2026 cierra con una tabla que juega lo mismo resolviéndolas con la primera opción y con la
última. Con 40 temporadas (08/12/2026): salen ~0,7 por partido; con `zonaEquipo` las
victorias van de 51,9% (descartadas) a 50,3% (la primera) y 51,9% (la última); con `mixta`,
de 63,3% a 64,2% y 66,4%. Lesiones y abandonos se mueven dentro del ruido. Lectura: las
incidencias pesan, pero ninguna opción fija es dominante ni rompe el balance.

## El minuto pedido y el suplementario por tramos (dic 2026, P0-14 y P1-02, medidos)

Medido el 14/12/2026 con un script temporal por el reducer (fecha 1 de Partida directa,
quinteto sugerido, incidencias con la primera opción).

**El minuto que pedís vos** (`liveMatch.timeoutCutPropio`). Se compara la misma pelota muerta
con y sin minuto (mismo azar), pedido en el tramo 2, 7, 12 o 17; la cifra es la diferencia
de puntos del tramo que sigue (dos minutos), en 300 partidos por valor:

| `timeoutCutPropio` | Puntos que vale | Mejora el tramo | Igual | Lo empeora |
|---|---|---|---|---|
| 0.92 (el del rival, el valor viejo) | 0,25 | 74 | 226 | 0 |
| 0.75 | 0,69 | 205 | 95 | 0 |
| **0.6 (el de hoy)** | **1,16** | 299 | 1 | 0 |
| 0.5 | 1,44 | 300 | 0 | 0 |

Con 0.6 el minuto se nota (algo más de un punto, el objetivo de P0-14: corta un parcial
sin dar vuelta un partido) y quedan dos por partido. Ojo de diseño: con el mismo azar el
minuto **nunca empeora** el tramo, así que pedirlo siempre conviene; lo que lo limita es el
tope de dos. `npm run sim` no pide minutos: no se mueve.

**El suplementario por tramos** (`liveMatch.otMinutes: 5`, cinco tramos de un minuto con la
mitad de puntos, rebotes, desgaste y chance de lesión de un cuarto). En 800 partidos:

- Hay suplementario en el **4,0%** (32 partidos); uno de ellos fue doble.
- Se juegan **17,1 puntos** por suplementario entre los dos equipos.
- Lo gana el club **26 de 32** (81%), contra el 83% de esos mismos 800 partidos: el
  suplementario lo decide la misma diferencia de fuerza que el partido, no una moneda (el
  sorteo viejo de 5 a 10 puntos por lado era 50%). Margen final medio: 2,9 puntos.

## El checklist de salida, medido (28/12/2026, §9 de `RELEASE_V1_PLAN.md`)

Sólo medición: no se tocó ningún número. Corridas del 28/12 sobre `main` + el fuzz por ligas
(que no cambia el motor): `npm run sim` (80 temporadas por estrategia), `npm run sim:notas`
(30 temporadas) y `node scripts/sim-carreralarga.cjs 40 10` (40 carreras × 10 temporadas por
manager; el default de 12 da lo mismo con más ruido: T5 77%, que con 40 baja a 69%).

**Los criterios de §9 que se pueden medir:**

| Criterio | Hoy | ¿Cumple? |
|---|---|---|
| Victorias por temporada dentro de 25–75% (10 temporadas) | Gestión mínima: 51–73% en las diez (T1 73%, T2 51%, T10 60%). Quieto, mientras vive: 38–50%. `sim` (una temporada, ocho estrategias): 37,0% (con profe) a 60,7% (mixta) | **Sí** con 40 carreras. Con 12 una temporada se escapa a veces (T5 77%): ruido de muestra, como ya decía la medición del 20/12 |
| Quiebras sin gestión < 5% | Por temporada: 1 de 40 carreras quietas quiebra en la T1 (2,5%); `sim`: 0 o 1 de 80 por estrategia (≤ 1,3%). En diez temporadas: **las 40 carreras quietas quiebran** (1 en la T1, 25 en la T2, 13 en la T3, 1 en la T4) | **Sí por temporada; no en la carrera**. El 20/12 se dejó escrito que quebrar en la T2–T3 sin gestión "es lo buscado". §9 no dice si el 5% es por temporada o por carrera: pregunta para Gabi (abajo) |
| El plantel no se desarma | Gestión mínima: plantel medio 10,2–10,7 al arrancar cada temporada, mínimo 8 (T3 y T10), nadie con menos de 8; edad 27,1 → 31,0 | **Sí** |
| El plantel no se vuelve imbatible | Técnica media 63,7 → 74,1 en la T5 y ahí se planta (74,3–74,8 de la T6 a la T10); juega casi siempre arriba (nivel medio 1,1) y gana 59–63% | **Sí**: la técnica que el 08/12 "subía sin techo" tiene techo en ~75 desde la T5, y en la Divisional A las victorias quedan en banda |
| (no es de §9, pero sale) La caja | Gestión mínima: $1.269 al cierre de la T1 → $6.351 en la T10, sin una carrera terminada antes | Sigue la pregunta del 20/12: con gestión mínima la plata **sobra** desde la T3 |

**Los objetivos de la tabla de arriba**, con las mismas corridas (`sim`, 80 temporadas):

| Métrica | Objetivo | 28/12 | ¿En banda? |
|---|---|---|---|
| Mejor táctica vs zona | La agresiva la mejor, ~7–10 pts sobre zona | Zona 49,7% · presión (rotando) 55,1% (+5,4) · mixta 60,7% (+11,0) · cinco fijos 43,1% | **Fuera por los dos lados**: presión queda corta y mixta pasa apenas (+11; el 7ª pasada medía +11,9 y quedó "anotado") |
| Leer al rival (`contraRival` vs `zonaEquipo`) | ≤ 3–4 pts | 52,6% vs 49,7% (+2,9) | Sí |
| Remontadas propias (9+ abajo) | ~5% | 30 de 1.219 veces abajo por 9+ entre las ocho estrategias (2,5%); zona 1,7%, presión 6,0% | **Fuera (corta)**, igual que en la 3ª pasada (2,2%) |
| Nos remontan (9+ arriba) | ~7–10% | 60 de 1.199 (5,0%); zona 2,3%, presión 6,3% | **Fuera (baja)**: en la 3ª pasada era 8%. Las ventajas de 9 se sostienen más que lo buscado |
| Lesiones en partido por temporada | 1–2 | 1,15–1,52 | Sí |
| Semanas sin ausencias | ~1/3 | 21,5% (cinco fijos) a 27,5% (presión); zona 26,9% | **Fuera (bajo)**: una de cada cuatro, no una de cada tres |
| Top faltador vs resto | Tato ~2/temp, resto ~0,7 | Tato 2,1–2,6 · los que siguen 0,9–1,2 | **Al borde**: Tato bien; el resto falta un poco más que lo buscado y no siempre es el mismo (sí se cumple) |
| Caja final sin recaudar | Deriva leve, con riesgo real | Arranca en $250: termina $222 (con asado) a $516 (mixta); 0–1 quiebras de 80 | Sí |
| Quiebras con gestión mínima (`zonaSponsor`) | Cero | 0 de 80, caja final $1.152 | Sí |
| Abandonos por temporada (sin gestión) | Castigar ignorar al plantel, sin masacre | 0,00 rotando · 0,34 zona · 1,35 con profe · 1,41 cinco fijos | Sí |
| Motivos de bronca al cierre | Que no sean 100% minutos | Zona: minutos 133 · plata 67 · grupo 11 | Sí |
| Titulares que llegan fundidos | Que jugar con cinco se pague | 0,43 por partido con cinco fijos · 0,00–0,16 rotando | Sí |
| Nota del partido (titulares 30'+) | Media ~6,5–7, 1–5 ~15%, 9–10 < 10% | Media 6,71 · 1–5: 17,7% · 9–10: 5,4% (`sim:notas`, 1.093 actuaciones) | Sí |
| Tramos con un puesto sin cubrir | Cerca del piso de las ausencias (~11% con cinco fijos) | Cinco fijos 12,5% · zona (plan por defecto) 20,4% · presión rotando 28,6% · con profe 41,5% | **Peor que la 10ª pasada** en el plan por defecto (15% → 20%); frescos y profe, parecidos (28 y 40) |

**Fuera de banda, para decidir (ninguno se tocó):** la mejor táctica (presión corta, mixta un
punto arriba), las remontadas en los dos sentidos (propias 2,5%, en contra 5%), las semanas sin
ausencias (~25%) y los tramos sin cubrir del plan por defecto (20%). Los cuatro son de `balance.ts`
y ninguno rompe una partida; la pregunta a Gabi es si se ajustan para la V1.0 o se registran como
decididos así (el §9 pide "en banda o con una decisión registrada").

**El guardado (§9, "un save de la versión publicada hoy carga en la V1.0"):** desde el 28/12 hay
un save v24 armado con el código que publicó la v24 (`tests/saves/v24-partido.json`); el test lo
carga, termina el partido y juega una fecha. Cumple.

## Pendiente (ver ROADMAP)

- Niveles de dificultad seleccionables (fácil/normal/difícil) como presets
  sobre `balance.ts`.
- Afinar con datos de partidas reales de Gabi (el harness mide el piso sin
  gestión; una partida jugada bien debería estar cómodamente arriba de eso).
- Lesiones: recuperación progresiva y gravedad más fina.
