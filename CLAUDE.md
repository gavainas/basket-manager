# CLAUDE.md

## Reglas de shell (obligatorias)

- **Nunca usar `cd`**: la sesión ya está en el directorio del proyecto.
- **Nunca encadenar comandos** con `&&`, `;` ni pipes (`|`).
- **Un solo comando por llamada** a la herramienta de shell.

## Proyecto

Juego de gestión de un club de básquet amateur (React + TypeScript + Vite, sin backend; estado en LocalStorage).

**El juego está pensado para pantalla de PC: el objetivo es publicarlo en Steam.** Diseñar, maquetar y capturar en formato escritorio (~1280 px de ancho o más), no mobile-first.

- `npm run dev` — servidor de desarrollo (http://localhost:5173)
- `npm run build` — chequeo de TypeScript + build a `dist/`
- `npm test` — tests del motor (Vitest, en `tests/`): recorren temporadas enteras por el reducer
- `npm run sim` — harness de balance: simula temporadas y reporta métricas (ver `design/BALANCE.md`)
- `npm run sim:carreralarga` — diez temporadas seguidas con el plantel propio (envejece, se renueva, se ficha): victorias, técnica, caja y divisional por temporada, con un manager mínimo y otro quieto
- `npm run sim:eventos` — una temporada de Partida directa con y sin eventos, con el manager mínimo y el quieto: cuánto mueven la caja, las victorias y los retiros (sólo mide)
- `npm run e2e` — el recorrido en el navegador (Playwright, en `e2e/`): juega la Partida directa una temporada entera hasta la T2 (y en Difícil y en Fácil hasta el cierre), la Carrera (fundar, libreta, inscripción, primera fecha, recargar y retomar), recargar en cada fase de la Partida directa (semana, convocatoria, quinteto, partido antes, en pausa y en el descanso, informe, cierre y pretemporada) a 1440×900 y 1280×720, las siete secciones con sus pestañas y fichas a 1920×1080, 1440×900, 1366×768 y 1280×720, el partido en vivo con la cancha en movimiento (las fichas cambian de lugar con el reloj, y la página no scrollea ni con la barra de cambio abierta, y antes del salto la previa entra entera; con una incidencia en el descanso, la cancha se achica con su proporción y todo entra) a 1920×1080, 1440×900, 1366×768 y 1280×720, la pretemporada en sus tres pestañas (el encabezado en franja en la notebook y tres fichajes enteros en el Mercado) a las mismas cuatro, las voces del vestuario del informe enteras arriba del pie a las mismas cuatro, el Tablero de una Carrera en Difícil con sus avisos sin scrollear a 1280×720, las once acciones de La semana enteras (con su explicación en el pie) a las mismas cuatro, y el teclado a 1280×720. Falla con cualquier error o aviso de consola, scroll horizontal o una pantalla que rompa el marco fijo (un panel que scrollea por dentro, salvo el relato del partido, o el botón naranja del pie cortado); las capturas quedan en `e2e/.resultados/capturas`. Arma la build y levanta `vite preview` solo. En el contenedor de Claude Code, con el Chromium que ya está: `PW_CHROMIUM=/opt/pw-browsers/chromium npm run e2e`
- `npm run fuzz` — juega partidas por el reducer eligiendo al azar (eventos, incidencias, DT, mercado…) y revisa que nada explote, que el guardado no lleve NaN ni undefined y que los textos no tengan errores de armado ("1 jugadores", "de el DT")

Toda la lógica del juego vive en `src/game/` y es independiente de React. Los números de balance están centralizados en `src/game/balance.ts`; antes de ajustarlos, correr `npm run sim` y comparar contra los objetivos de `design/BALANCE.md`. Antes de commitear, `npm run build` y `npm test` tienen que pasar: el CI (`.github/workflows/ci.yml`) corre las dos cosas más las simulaciones en cada push, y en un job aparte `npm run e2e`. Si un cambio toca la UI, correr también `npm run e2e`. Una migración de save nueva lleva su test en `tests/guardado.test.ts`.

Qué sigue está en `ROADMAP.md` (una página); lo hecho, en `CHANGELOG.md`. Al terminar una feature, la entrada va al changelog, no al roadmap.

La versión jugable vive en **https://gavainas.github.io/basket-manager/** (es la build que Gabi prueba, a veces incluso desde el celular, pero el formato objetivo es PC): cada push a `main` la redeploya solo vía GitHub Actions (`.github/workflows/deploy.yml`). Por eso todo trabajo termina commiteado **y pusheado**, con mensaje detallado — cada commit es una versión a la que Gabi puede pedir volver.
