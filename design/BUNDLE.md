# El peso del bundle (P1-13)

Medido el 21/12/2026 sobre `main` + el PR de esa noche. La meta del plan de la V1 era un
chunk inicial bajo 500 kB.

## Qué se hizo

Las pantallas que no hacen falta para abrir la portada viajan en su propio chunk, con
`import()` (`src/ui/diferidas.tsx`): la pretemporada, el cierre de la pretemporada, el
cierre de la temporada, el partido en vivo y la fundación de la Carrera. Se piden todas
apenas la portada está en pantalla (`precargarPantallas`), así ninguna transición espera.
Si un chunk no baja (en la web, una pestaña abierta antes de un deploy pide archivos que
ya no existen), la página se recarga una vez; si sigue sin bajar, la pantalla dice qué
pasó y ofrece recargar, en vez de quedar vacía.

| | Antes | Después |
|---|---|---|
| Chunk del juego (`index-*.js`) | 897 kB (gzip 290) | 803 kB (gzip 262) |
| CSS inicial | 215 kB (gzip 38) | 166 kB (gzip 30) |
| Chunks diferidos | — | PreseasonView 42 kB, PartidoVivo 36, SeasonEndScreen 8, CareerSetup 7, PreseasonEndScreen 6 (+ su CSS, 50 kB) |
| React (aparte desde antes) | 141 kB | 141 kB |

Capturas a 1280×720 antes y después, comparadas píxel a píxel: las cinco pantallas
diferidas, el Tablero, las seis secciones, la Convocatoria y el Informe dan idénticas; la
portada difiere en 82 píxeles de antialiasing del texto bajo "Continuar partida" (no se
distingue a simple vista).

## Por qué no se llega a 500 kB sin partir el motor

Peso minificado de lo que queda en el chunk inicial (esbuild, sin gzip):

| Parte | kB |
|---|---|
| `src/game/` (el motor que usa el reducer) | 462 |
| `src/ui/` que queda (Tablero, secciones, semana, fichas, modales) | ~245 |
| `src/data/` (nombres, mercado, lore de clubes, mundo) | 67 |
| App, persistencia, estado, arte | ~30 |

Sólo el reducer con lo que importa (`src/game/` + `src/data/`) ya pasa los 500 kB, y la
portada lo necesita para "Continuar partida" (cargar, migrar y despachar `LOAD`). Los
archivos más pesados del motor: `events.ts` 117 kB, `match.ts` 58, `preseason.ts` 39,
`data/clubLore.ts` 27, `world.ts` 20, `emotions.ts` 19, `data/market.ts` 19,
`actions.ts` 16.

Para bajar de 500 kB habría que partir el motor: por ejemplo, que los eventos
(`events.ts` y `preseasonEvents.ts`, ~130 kB) se carguen aparte. El reducer los usa al
pasar de semana y al resolver un evento, de forma sincrónica, así que hacerlo obliga a
que esas acciones esperen un `import()` o a precargar el motor entero antes de la primera
acción, que es mover el problema. Queda para decidir (el #54 propuso bajar P1-13 a P2: el
juego de Steam se instala y no descarga nada).
