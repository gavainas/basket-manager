# 🏀 Básquet Manager Amateur

Prototipo web jugable de un juego de gestión de un club de básquet **amateur**. Sos el manager: no alcanza con ganar partidos — el club necesita jugadores motivados que paguen la cuota, buen ambiente, organización y una caja que nunca llegue a cero.

**▶ Jugar online: https://gavainas.github.io/basket-manager/**

(Se deploya automáticamente a GitHub Pages con cada push a `main`.)

## Cómo instalarlo y ejecutarlo

```bash
npm install
npm run dev      # abre en http://localhost:5173
npm run build    # verifica TypeScript y genera dist/
npm test         # tests del motor (recorren temporadas enteras por el reducer)
npm run sim      # harness de balance: simula temporadas y reporta métricas
npm run sim:carreralarga  # diez temporadas seguidas con el plantel propio
npm run fuzz     # partidas al azar por el reducer: que nada explote ni se rompan los textos
```

Sin backend, sin login, sin APIs externas. La partida se guarda automáticamente en LocalStorage, con un respaldo antes de cada cosa que la pisa (migrarla, empezar otra, borrarla, cargar un archivo); desde "Gestionar partida" se baja a un `.json`, se carga desde un archivo y se recupera el respaldo.

En cada push corre el CI (`.github/workflows/ci.yml`): build, tests, las simulaciones (balance, pirámide, Carrera y carrera larga) y el fuzz, en corridas cortas. El deploy a GitHub Pages es aparte y sólo sale de `main`.

## Dos modos

- **Carrera · el club desde cero**: te comiste los cruzados y lo único que te queda del básquet es una libreta con nombres. Fundás el club (nombre y colores), y la primera pretemporada no tiene mercado: tiene 6 a 8 contactos. Fichar es pedir un favor, cada firmado abre su agenda, y necesitás 8 en 4 semanas o no hay temporada.
- **Club en marcha**: arrancás con Atlético El Parque armado, con o sin pretemporada.

## El ciclo del juego

**Pretemporada (4 semanas)**: antes de cada temporada hay que armar el plantel. Los jugadores del año anterior confirman, dudan, no responden, piden condiciones o se retiran. Hay un mercado de fichables con información imperfecta (según cuánto los conozcas), negociaciones con exigencias (becas, titularidad, pases), promesas que quedan registradas, y una fecha límite: al cierre se paga la inscripción, y si no llegás con jugadores o plata, hay consecuencias.

Después, cada turno es una semana (temporada de 9 semanas):

1. **Revisar** el estado del club (Resumen, Plantilla, Finanzas, Liga).
2. **Decidir**: elegir hasta 2 acciones semanales (entrenar, asado, rifa, sponsor, becar, cobrar cuotas, reclutar…).
3. **Eventos**: la mayoría de las semanas pasa algo que exige una decisión con consecuencias.
4. **Quinteto y rotación**: elegir los 5 titulares y hasta 5 de rotación (cuidando posiciones, físico, minutos y egos).
5. **Partido**: simulación con marcador, MVP, claves del resultado y notas de vestuario.
6. **Avanzar**: se cobran cuotas, se pagan gastos, los ánimos evolucionan… y alguno puede irse.

Al final, una evaluación multidimensional: resultado deportivo, salud financiera, retención, prestigio deportivo, prestigio social y momentos memorables. Se puede salir campeón con el vestuario roto, o terminar último con un grupo inolvidable.

**Derrota directa**: la caja cierra en rojo dos semanas seguidas (la primera es un aviso de la comisión), o el plantel se queda sin cinco para jugar.

## Sistemas implementados

- **Pretemporada y fichajes**: continuidad del plantel entre temporadas, mercado de ~30 fichables con conocimiento incompleto (5 niveles, del "muy conocido" al "desconocido"), negociación con exigencias y contraofertas, promesas registradas, becas, fecha límite de inscripción con jugadores de emergencia y aporte extraordinario si no llegás.
- Plantel de 12 jugadores con 8 personalidades (competitivo, social, protagonista, leal, mercenario, cumplidor, veterano, talentoso informal) que afectan su comportamiento.
- **Información imperfecta**: la valoración visible (≈) es una estimación con ruido; el rendimiento real surge de técnica + físico + motivación + confianza + química + posiciones.
- **Rotaciones y minutos**: además del quinteto se elige la rotación (hasta 5); la fuerza del equipo, el desgaste físico y el descontento por minutos dependen de cuántos juegan y cuánto. Sin rotación, los titulares se funden.
- **Entrenamientos con progresión**: la asistencia depende del compromiso, los jóvenes crecen entrenando, los que entrenan toda la temporada evolucionan mejor en el verano y los veteranos que entrenan casi no declinan.
- 10 acciones semanales con costos, beneficios y riesgos (máximo 2 por semana).
- Más de 50 eventos con decisiones y consecuencias visibles (algunos miran el historial del club y otros se encadenan semanas después).
- Economía: cuotas, morosos, becas totales/parciales, sponsor, rifas, alquiler de cancha, libro de movimientos.
- Simulación de partidos con explicación del resultado (nivel, físico, motivación, química, posiciones, suerte).
- Liga de 10 equipos con tabla viva (los rivales juegan entre sí).
- Moral, ambiente social, organización y doble prestigio (deportivo/social).
- Jugadores que se molestan, amenazan con irse y abandonan.
- Guardado automático con respaldo, bajar y cargar la partida a un archivo, y aviso claro si el guardado es viejo, de una versión más nueva o está roto.
- Azar con semilla determinista (reproducible desde un guardado).

## Qué sigue y qué se hizo

- [ROADMAP.md](ROADMAP.md): qué sigue, el plan de la semana y las decisiones pendientes.
- [design/RELEASE_V1_PLAN.md](design/RELEASE_V1_PLAN.md): el plan de cierre de la V1.0 (manda desde oct 2026).
- [CHANGELOG.md](CHANGELOG.md): todo lo hecho, con el porqué de cada cosa.
- [design/DIAGNOSTICO_2026-09.md](design/DIAGNOSTICO_2026-09.md): el estado del juego medido y el plan de acción.

## Estructura del proyecto

```
src/
  game/          Motor del juego (sin UI)
    types.ts       Tipos del estado (serializable a JSON)
    balance.ts     TODOS los números de balance, centralizados
    rng.ts         RNG determinista (mulberry32)
    match.ts       Simulación de partidos y evaluación de quintetos
    economy.ts     Cuotas, gastos fijos, sponsor, morosidad
    actions.ts     Las 10 acciones semanales
    events.ts      Los eventos de la semana con decisiones (y los encadenados)
    week.ts        Nueva partida, confirmación de acciones, avance semanal
    preseason.ts   Pretemporada: continuidad, negociaciones, cierre
    preseasonEvents.ts  Eventos de pretemporada
    evaluation.ts  Evaluación de fin de temporada
    standings.ts   El orden de la tabla y sus desempates
  data/          Datos iniciales (plantel, rivales, reclutas, mercado de fichables)
  state/         Reducer del estado global
  persistence/   Guardado en LocalStorage: migraciones, respaldo, archivo
  ui/            Componentes React (Dashboard, Plantilla, Finanzas, Liga, Semana…)
tests/           Tests del motor (Vitest): juegan por el reducer, sin React
scripts/         Harness de balance, ligas, Carrera, carrera larga y el fuzz (npm run sim, sim:ligas, sim:carrera, sim:carreralarga, fuzz)
design/          Diseño: sistema visual, pipeline de arte, balance, diagnóstico
```

El estado completo del juego es un único objeto JSON; toda la lógica vive en `src/game/` y es independiente de React.
