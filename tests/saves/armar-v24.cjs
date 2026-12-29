// Cómo se armó `v24-partido.json`: un guardado real de la v24, hecho con el
// código del commit que la publicó (89b9cd7, "La pirámide", 24/8/2026), no
// con el de hoy disfrazado. Lo carga `tests/guardado.test.ts`.
//
// No corre en el CI ni hace falta volver a correrlo. Para rehacerlo:
//
//   git worktree add --detach <dir>/v24 89b9cd7
//   (un tsconfig en <dir>/gen con module CommonJS, rootDir ../v24/src, outDir ./out,
//    noEmitOnError false, que incluya src/game, src/data, src/state y src/persistence)
//   node node_modules/typescript/bin/tsc -p <dir>/gen/tsconfig.json
//   cp tests/saves/armar-v24.cjs <dir>/gen/ && node <dir>/gen/armar-v24.cjs tests/saves
//
// La Partida directa con semilla 2408, tres fechas jugadas con la primera
// opción de cada evento y el quinteto sugerido, y el guardado en el descanso
// del partido de la fecha 4: lleva semana, informe anterior, relato a medio
// armar, mundo y pirámide, que es lo que más migraciones atraviesa.
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'out');
fs.writeFileSync(path.join(OUT, 'package.json'), '{"type":"commonjs"}\n');
const { createNewGame } = require(path.join(OUT, 'game', 'week.js'));
const { gameReducer } = require(path.join(OUT, 'state', 'gameReducer.js'));
const destino = process.argv[2];

const r = (s, a) => {
  const n = gameReducer(s, a);
  if (!n) throw new Error(`null ante ${a.type}`);
  return n;
};

function resolverEventos(s) {
  let g = 0;
  while ((s.pendingEvent || s.eventOutcome) && g++ < 12) {
    if (s.pendingEvent) s = r(s, { type: 'RESOLVE_EVENT', optionIndex: 0 });
    if (s.eventOutcome) s = r(s, { type: 'DISMISS_EVENT_OUTCOME' });
  }
  return s;
}

function hastaElPartido(s) {
  s = resolverEventos(s);
  s = r(s, { type: 'CONFIRM_ACTIONS' });
  s = resolverEventos(s);
  s = r(s, { type: 'PROCEED_TO_LINEUP' });
  s = r(s, { type: 'AUTO_LINEUP' });
  return r(s, { type: 'START_MATCH' });
}

function jugarFecha(s) {
  s = hastaElPartido(s);
  let g = 0;
  while (s.live && !s.live.finished && g++ < 40) {
    s = s.live.pendingIncident ? r(s, { type: 'INCIDENT_CHOICE', index: 0 }) : r(s, { type: 'PLAY_QUARTER' });
  }
  s = r(s, { type: 'FINISH_MATCH' });
  return r(s, { type: 'NEXT_WEEK' });
}

let s = r(null, { type: 'LOAD', state: createNewGame(2408) });
for (let i = 0; i < 3; i++) s = jugarFecha(s);
let m = hastaElPartido(s);
let g = 0;
while (m.live && m.live.quarters.length < 2 && g++ < 20) {
  m = m.live.pendingIncident ? r(m, { type: 'INCIDENT_CHOICE', index: 0 }) : r(m, { type: 'PLAY_QUARTER' });
}
if (m.saveVersion !== 24 || m.phase !== 'match' || !m.live || m.live.finished) throw new Error(`esperaba v24 con partido en curso: v${m.saveVersion} ${m.phase}`);
fs.writeFileSync(path.join(destino, 'v24-partido.json'), JSON.stringify(m));
console.log(`v24-partido.json: fecha ${m.week}, ${m.live.quarters.length} cuartos jugados, ${JSON.stringify(m).length} bytes`);
