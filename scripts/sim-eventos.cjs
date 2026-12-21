// Cuánto mueven los eventos una temporada (medición para D-04 / P0-03, dic 2026).
//
// `npm run sim` no juega eventos ni acciones del manager. Esto juega una
// temporada de Partida directa por el reducer, como la UI, con los dos
// managers de la carrera larga (`sim-carreralarga.cjs`), y cada uno dos veces
// con las mismas semillas: con los eventos que salen y sin ninguno (el harness
// los descarta antes de resolverlos). La diferencia es lo que mueven los
// eventos: en la caja al cierre, en las victorias y en los retiros por caja.
// También suma, evento por evento, la plata que entra o sale al resolverlos
// (el efecto directo; lo que dejan después —un sponsor que sube, un jugador
// que se va— queda en la diferencia entre las dos corridas).
//
//   - gestion: cobra las cuotas si un cuarto debe, busca sponsor, rifa si la
//     caja está corta, si no entrena; en los eventos, la primera opción que
//     no sea becar.
//   - quieto: no hace nada; en los eventos, la primera opción.
//
// Sólo mide: no cambia el juego.
//
// Uso:  npm run sim:eventos            (60 temporadas por variante)
//       npm run sim:eventos -- 20

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, '.sim-out');

const tscBin = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const tsc = spawnSync(process.execPath, [tscBin, '-p', path.join(__dirname, 'tsconfig.sim.json')], { stdio: 'inherit' });
if (tsc.status !== 0) {
  console.error('La compilación de src/game falló: arreglá los errores de TypeScript primero.');
  process.exit(1);
}
fs.writeFileSync(path.join(OUT, 'package.json'), '{"type":"commonjs"}\n');

const { createNewGame } = require(path.join(OUT, 'game', 'week.js'));
const { ACTIONS } = require(path.join(OUT, 'game', 'actions.js'));
const { gameReducer } = require(path.join(OUT, 'state', 'gameReducer.js'));
const { cuotaAlDia } = require(path.join(OUT, 'game', 'economy.js'));
const { getEvent } = require(path.join(OUT, 'game', 'events.js'));

const N = Math.max(1, parseInt(process.argv[2], 10) || 60);

const paso = (s, a) => {
  const next = gameReducer(s, a);
  if (!next) throw new Error(`el reducer devolvió null ante ${a.type}`);
  return next;
};
const activos = (s) => s.players.filter((p) => !p.leftClub);

// La misma regla que el manager con gestión de la carrera larga.
const BECA = /\bbec(a|ar|arlo|arlos)\b/i;
function opcionSinBeca(opciones) {
  const i = opciones.findIndex((o) => !BECA.test(o.label));
  return i >= 0 ? i : 0;
}

/** Resuelve (o descarta) lo pendiente y anota lo que movió cada evento en la caja. */
function eventos(s, v, reg) {
  let guard = 0;
  while (s.pendingEvent || s.eventOutcome) {
    if (++guard > 12) throw new Error('los eventos no terminan');
    if (s.pendingEvent && !v.eventos) {
      // Sin eventos: se descarta como si no hubiera salido (y los encadenados no quedan).
      s = { ...s, pendingEvent: null, scheduledEvents: [] };
      continue;
    }
    if (s.pendingEvent) {
      const ev = s.pendingEvent;
      const i = v.gestion ? opcionSinBeca(getEvent(ev.defId).options(s, ev)) : 0;
      const antes = s.club.money;
      s = paso(s, { type: 'RESOLVE_EVENT', optionIndex: i });
      const delta = s.club.money - antes;
      reg.eventos += 1;
      if (delta > 0) reg.entra += delta;
      if (delta < 0) reg.sale += -delta;
      const k = ev.defId;
      reg.porEvento[k] = reg.porEvento[k] ?? { veces: 0, neto: 0 };
      reg.porEvento[k].veces += 1;
      reg.porEvento[k].neto += delta;
    }
    if (s.eventOutcome) s = paso(s, { type: 'DISMISS_EVENT_OUTCOME' });
  }
  return s;
}

const disponible = (s, id) => {
  const a = ACTIONS.find((x) => x.id === id);
  return !!a && a.available(s).ok && !s.actionsChosen.includes(id);
};

function accionesDeLaSemana(s) {
  const quiero = [];
  const plantel = activos(s);
  if (plantel.filter(cuotaAlDia).length < plantel.length * 0.75) quiero.push('collect');
  if (!s.sponsor && !(s.sponsorWeeks > 0)) quiero.push('sponsor');
  if (s.club.money < 200) quiero.push('raffle');
  quiero.push('training');
  for (const id of quiero) {
    if (s.actionsChosen.length >= 2) break;
    if (disponible(s, id)) s = paso(s, { type: 'TOGGLE_ACTION', id });
  }
  return s;
}

function jugarFecha(s, v, reg) {
  s = eventos(s, v, reg);
  if (s.phase !== 'planning') throw new Error(`esperaba planning y es ${s.phase}`);
  if (v.gestion) s = accionesDeLaSemana(s);
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = eventos(s, v, reg);
  if (s.phase === 'gameOver') return s;
  s = paso(s, { type: 'PROCEED_TO_LINEUP' });
  s = paso(s, { type: 'AUTO_LINEUP' });
  s = paso(s, { type: 'START_MATCH' });
  if (s.phase === 'match') {
    let guard = 0;
    while (s.live && !s.live.finished) {
      if (++guard > 60) throw new Error('el partido no termina');
      if (s.live.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
      else s = paso(s, { type: 'PLAY_QUARTER' });
    }
    s = paso(s, { type: 'FINISH_MATCH' });
  }
  if (s.phase !== 'matchResult') throw new Error(`esperaba matchResult y es ${s.phase}`);
  return paso(s, { type: 'NEXT_WEEK' });
}

function temporada(seed, v) {
  const reg = { eventos: 0, entra: 0, sale: 0, porEvento: {} };
  let s = paso(null, { type: 'LOAD', state: createNewGame(seed) });
  let guard = 0;
  while (s.phase !== 'seasonEnd' && s.phase !== 'gameOver') {
    if (++guard > 40) throw new Error('la temporada no termina');
    s = jugarFecha(s, v, reg);
  }
  const row = s.standings.find((r) => r.teamId === 'club');
  return {
    victorias: row.wins / Math.max(1, row.wins + row.losses),
    caja: s.club.money,
    retiro: s.phase === 'gameOver',
    semanaRetiro: s.phase === 'gameOver' ? s.week : null,
    plantel: activos(s).length,
    abandonos: s.playersLeftCount,
    reg,
  };
}

const prom = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const pesos = (x) => `${x < 0 ? '-' : ''}$${Math.abs(Math.round(x))}`;

const VARIANTES = [
  { nombre: 'gestión · con eventos', gestion: true, eventos: true },
  { nombre: 'gestión · sin eventos', gestion: true, eventos: false },
  { nombre: 'quieto  · con eventos', gestion: false, eventos: true },
  { nombre: 'quieto  · sin eventos', gestion: false, eventos: false },
];

console.log(`Una temporada de Partida directa por variante, ${N} semillas (las mismas en las cuatro).\n`);
console.log('Variante                | victorias | caja al cierre (mediana) | retiros por caja | abandonos | plantel al cierre | eventos | plata que entra / sale al resolverlos');
const resultados = {};
for (const v of VARIANTES) {
  const rs = [];
  for (let i = 0; i < N; i++) rs.push(temporada(9100 + i * 7919, v));
  resultados[v.nombre] = rs;
  const cajas = rs.map((r) => r.caja).sort((a, b) => a - b);
  const vivas = rs.filter((r) => !r.retiro);
  console.log(
    `${v.nombre} | ${pct(prom(vivas.map((r) => r.victorias))).padStart(9)} | ${pesos(prom(rs.map((r) => r.caja))).padStart(6)} (${pesos(cajas[Math.floor(cajas.length / 2)])}) | ${String(rs.filter((r) => r.retiro).length).padStart(3)}/${N} | ${prom(rs.map((r) => r.abandonos)).toFixed(2)} | ${prom(rs.map((r) => r.plantel)).toFixed(1)} | ${prom(rs.map((r) => r.reg.eventos)).toFixed(1)} | +${pesos(prom(rs.map((r) => r.reg.entra)))} / -${pesos(prom(rs.map((r) => r.reg.sale)))}`
  );
}

// Lo que mueve cada evento en la caja al resolverlo, con el manager con gestión.
const tabla = {};
for (const r of resultados['gestión · con eventos']) {
  for (const [k, x] of Object.entries(r.reg.porEvento)) {
    tabla[k] = tabla[k] ?? { veces: 0, neto: 0 };
    tabla[k].veces += x.veces;
    tabla[k].neto += x.neto;
  }
}
const filas = Object.entries(tabla).sort((a, b) => Math.abs(b[1].neto) - Math.abs(a[1].neto));
console.log(`\nLos eventos que más plata mueven al resolverlos (gestión, total en ${N} temporadas):`);
for (const [k, x] of filas.slice(0, 12)) console.log(`  ${k.padEnd(24)} ${String(x.veces).padStart(4)} veces · neto ${pesos(x.neto).padStart(7)} · ${pesos(x.neto / x.veces)} por vez`);

const dif = (a, b, f) => prom(resultados[a].map(f)) - prom(resultados[b].map(f));
console.log('\nLo que mueven los eventos (con eventos − sin eventos, mismas semillas):');
for (const m of ['gestión', 'quieto ']) {
  const con = `${m} · con eventos`;
  const sin = `${m} · sin eventos`;
  console.log(
    `  ${m.trim()}: caja al cierre ${pesos(dif(con, sin, (r) => r.caja))}, victorias ${(dif(con, sin, (r) => r.victorias) * 100).toFixed(1)} puntos, retiros ${resultados[con].filter((r) => r.retiro).length - resultados[sin].filter((r) => r.retiro).length}, abandonos ${dif(con, sin, (r) => r.abandonos).toFixed(2)}`
  );
}
