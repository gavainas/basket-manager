// Harness de la carrera larga (P0-08 del plan de la V1.0): diez temporadas
// seguidas con el plantel propio —envejece, evoluciona, se va, se renueva en la
// pretemporada— por el mismo camino que la UI (gameReducer). Responde la
// pregunta que ningún otro sim mira: ¿el juego aguanta "seguir jugando"? ¿El
// plantel se desarma, se vuelve imbatible, la caja se funde en la T4?
//
// Dos managers, los dos deterministas:
//   - gestion: lo mínimo que haría cualquiera. En la semana cobra las cuotas
//     si un cuarto del plantel debe, busca sponsor si no hay, hace rifa si la
//     caja está corta y si no entrena; en la pretemporada
//     habla con los que dudan y, si el plantel queda corto, ficha del mercado
//     al mejor que pueda pagar; acepta lo que le piden salvo becas (también
//     en los eventos: elige la primera opción que no sea becar). Se queda
//     en su liga.
//   - quieto: no hace nada (ni acciones, ni gestiones). La línea de base.
//
// Reporta por temporada (promedio entre carreras): victorias de la fase
// regular, técnica media y tamaño del plantel al arrancar, caja al cierre, en
// qué nivel de la pirámide juega y cuántas carreras siguen vivas.
//
// Los umbrales son para el manager con gestión, que es el que juega de verdad
// (ver abajo cuáles fallan siempre y cuáles sólo con --estricto).
//
// Uso:  npm run sim:carreralarga                   (12 carreras × 10 temporadas)
//       npm run sim:carreralarga -- 4 10           (más corto, para el CI)
//       npm run sim:carreralarga -- 12 10 --estricto
//       DEBUG_QUIEBRA=1 npm run sim:carreralarga   (el libro de caja de cada quiebra)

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
const { confirmedPlayers } = require(path.join(OUT, 'game', 'preseason.js'));
const { gameReducer } = require(path.join(OUT, 'state', 'gameReducer.js'));
const { cuotaAlDia } = require(path.join(OUT, 'game', 'economy.js'));
const { getEvent } = require(path.join(OUT, 'game', 'events.js'));
const { getPreseasonEvent } = require(path.join(OUT, 'game', 'preseasonEvents.js'));
const { DIVISIONS } = require(path.join(OUT, 'data', 'worldData.js'));

const numeros = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const CARRERAS = Math.max(1, parseInt(numeros[0], 10) || 12);
const TEMPORADAS = Math.max(2, parseInt(numeros[1], 10) || 10);

const paso = (s, a) => {
  const next = gameReducer(s, a);
  if (!next) throw new Error(`el reducer devolvió null ante ${a.type}`);
  return next;
};
const activos = (s) => s.players.filter((p) => !p.leftClub);
const nivel = (s) => DIVISIONS.find((d) => d.id === s.divisionId)?.level ?? 0;
const ligaDe = (s) => DIVISIONS.find((d) => d.id === s.divisionId)?.leagueId ?? '?';

/**
 * La primera opción del evento que no sea becar (dic 2026): el manager con
 * gestión "acepta lo que le piden salvo becas", pero los eventos se resolvían
 * siempre con la primera opción, y en "La figura pide beca" la primera es
 * "Becarlo". Como la beca sigue de una temporada a la otra, a la T7 medio
 * plantel no pagaba cuota y las quiebras eran de eso. El quieto sigue con la
 * primera opción, como antes.
 */
const BECA = /\bbec(a|ar|arlo|arlos)\b/i;
function opcionSinBeca(opciones) {
  const i = opciones.findIndex((o) => !BECA.test(o.label));
  return i >= 0 ? i : 0;
}

function resolverEventos(s, gestion) {
  let guard = 0;
  while (s.pendingEvent || s.eventOutcome) {
    if (++guard > 12) throw new Error('los eventos no terminan');
    if (s.pendingEvent) {
      const ev = s.pendingEvent;
      const i = gestion ? opcionSinBeca(getEvent(ev.defId).options(s, ev)) : 0;
      s = paso(s, { type: 'RESOLVE_EVENT', optionIndex: i });
    }
    if (s.eventOutcome) s = paso(s, { type: 'DISMISS_EVENT_OUTCOME' });
  }
  return s;
}

const disponible = (s, id) => {
  const a = ACTIONS.find((x) => x.id === id);
  return !!a && a.available(s).ok && !s.actionsChosen.includes(id);
};

/** Las decisiones de la semana del manager con gestión: dos como mucho. */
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

function jugarFecha(s, gestion) {
  s = resolverEventos(s, gestion);
  if (s.phase !== 'planning') throw new Error(`esperaba planning y es ${s.phase}`);
  if (gestion) s = accionesDeLaSemana(s);
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = resolverEventos(s, gestion);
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

function jugarTemporada(s, gestion) {
  let guard = 0;
  while (s.phase !== 'seasonEnd' && s.phase !== 'gameOver') {
    if (++guard > 40) throw new Error('la temporada no termina');
    s = jugarFecha(s, gestion);
  }
  return s;
}

/** La pretemporada: el manager con gestión habla y ficha; el quieto sólo avanza. */
function jugarPretemporada(s, gestion) {
  let guard = 0;
  while (s.phase === 'preseason' && ++guard < 80) {
    const ps = s.preseason;
    if (ps.pendingEvent) {
      const ev = ps.pendingEvent;
      const i = gestion ? opcionSinBeca(getPreseasonEvent(ev.defId).options(s, ev.targetIds)) : 0;
      s = paso(s, { type: 'PS_RESOLVE_EVENT', optionIndex: i });
      if (s.preseason && s.preseason.eventOutcome) s = paso(s, { type: 'PS_DISMISS_EVENT_OUTCOME' });
      continue;
    }
    if (ps.negotiation) {
      // Lo que pide: la beca (entera o media) se rechaza, como haría quien
      // cuida la caja; el resto se acepta. El fichable que pide beca y no
      // viene sin ella, no viene.
      const { targetId, isMarket } = ps.negotiation;
      const pide = isMarket ? ps.market.find((m) => m.id === targetId)?.demand : ps.playerDemands[targetId];
      const decision = pide === 'beca' || pide === 'beca_parcial' ? 'reject' : 'accept';
      s = paso(s, { type: 'PS_NEGOTIATE', decision });
      if (s.preseason && s.preseason.actionOutcome) s = paso(s, { type: 'PS_DISMISS_OUTCOME' });
      continue;
    }
    if (ps.actionOutcome) {
      s = paso(s, { type: 'PS_DISMISS_OUTCOME' });
      continue;
    }
    if (gestion && ps.gestionesLeft > 0) {
      const dudan = Object.entries(ps.continuity).filter(([, st]) => st === 'dudando' || st === 'no_respondio' || st === 'quiere_irse');
      const confirmados = confirmedPlayers(s).length;
      if (dudan.length > 0) {
        s = paso(s, { type: 'PS_TALK', id: dudan[0][0] });
        continue;
      }
      if (confirmados < 10) {
        // El mejor del mercado que la caja banque (los de pase libre primero si no hay plata).
        const fichable = ps.market
          .filter((m) => m.status === 'disponible' && (m.signingCost ?? 0) <= Math.max(0, s.club.money - 350))
          .sort((a, b) => (b.sportRep ?? 0) - (a.sportRep ?? 0))[0];
        if (fichable) {
          const antes = s;
          s = paso(s, { type: 'PS_OPEN_NEGOTIATION', id: fichable.id, isMarket: true });
          if (s !== antes) continue;
        }
      }
    }
    s = ps.week < ps.totalWeeks ? paso(s, { type: 'PS_ADVANCE' }) : paso(s, { type: 'PS_CLOSE' });
  }
  if (s.phase === 'preseasonEnd') s = paso(s, { type: 'START_SEASON' });
  return s;
}

function carrera(seed, gestion) {
  let s = paso(null, { type: 'LOAD', state: createNewGame(seed) });
  const filas = [];
  for (let t = 1; t <= TEMPORADAS; t++) {
    const plantel = activos(s);
    const fila = {
      temporada: t,
      plantel: plantel.length,
      tecnica: plantel.reduce((n, p) => n + p.technique, 0) / Math.max(1, plantel.length),
      edad: plantel.reduce((n, p) => n + p.age, 0) / Math.max(1, plantel.length),
      nivel: nivel(s),
      liga: ligaDe(s),
    };
    s = jugarTemporada(s, gestion);
    const row = s.standings.find((r) => r.teamId === 'club');
    fila.victorias = row.wins + row.losses > 0 ? row.wins / (row.wins + row.losses) : 0;
    fila.caja = s.club.money;
    fila.gameOver = s.phase === 'gameOver';
    if (fila.gameOver) fila.motivo = s.gameOverReason ?? '?';
    if (fila.gameOver && process.env.DEBUG_QUIEBRA) {
      console.log(`\n[quiebra] semilla ${seed} T${t} semana ${s.week} caja ${s.club.money}`);
      for (const l of s.ledger.slice(-30)) console.log(`   S${l.week} ${l.amount > 0 ? '+' : ''}${l.amount} ${l.concept}`);
    }
    filas.push(fila);
    if (fila.gameOver) break;
    s = paso(s, { type: 'NEW_SEASON' });
    s = jugarPretemporada(s, gestion);
    if (s.phase === 'gameOver') {
      filas.push({ temporada: t + 1, gameOver: true, enPretemporada: true, motivo: `(pretemporada) ${s.gameOverReason ?? '?'}` });
      break;
    }
  }
  return filas;
}

const pct = (x) => `${Math.round(x * 100)}%`;
const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const prom = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

function reporte(nombre, gestion) {
  const todas = [];
  for (let i = 0; i < CARRERAS; i++) todas.push(carrera(7000 + i * 104729, gestion));
  console.log(`\n=== ${nombre} (${CARRERAS} carreras × ${TEMPORADAS} temporadas) ===`);
  console.log('Temp · vivas · victorias · plantel · técnica media · edad · caja al cierre · nivel (1 = arriba)');
  const porTemporada = [];
  for (let t = 1; t <= TEMPORADAS; t++) {
    const jugadas = todas.map((f) => f.find((x) => x.temporada === t && !x.enPretemporada)).filter(Boolean);
    const vivas = jugadas.length;
    if (vivas === 0) {
      console.log(`T${String(t).padStart(2)} · 0 vivas`);
      porTemporada.push({ t, vivas: 0 });
      continue;
    }
    const fila = {
      t,
      vivas,
      victorias: prom(jugadas.map((x) => x.victorias)),
      plantel: prom(jugadas.map((x) => x.plantel)),
      plantelMin: Math.min(...jugadas.map((x) => x.plantel)),
      tecnica: prom(jugadas.map((x) => x.tecnica)),
      edad: prom(jugadas.map((x) => x.edad)),
      caja: prom(jugadas.map((x) => x.caja)),
      nivel: prom(jugadas.map((x) => x.nivel)),
    };
    porTemporada.push(fila);
    console.log(
      `T${String(t).padStart(2)} · ${String(vivas).padStart(2)}/${CARRERAS} · ${pct(fila.victorias).padStart(4)} · ${r1(fila.plantel).padStart(4)} (mín ${fila.plantelMin}) · ${r1(fila.tecnica)} · ${r1(fila.edad)} · $${Math.round(fila.caja)} · ${r1(fila.nivel)}`
    );
  }
  const terminadas = todas.filter((f) => f.some((x) => x.gameOver)).length;
  console.log(`Carreras terminadas antes de tiempo: ${terminadas}/${CARRERAS}`);
  const motivos = {};
  for (const f of todas) {
    const fin = f.find((x) => x.gameOver);
    if (fin) {
      const k = `T${fin.temporada}: ${String(fin.motivo).slice(0, 110)}`;
      motivos[k] = (motivos[k] || 0) + 1;
    }
  }
  for (const [k, n] of Object.entries(motivos)) console.log(`  · ${n}× ${k}`);
  return { porTemporada, terminadas };
}

console.log(`Carrera larga: ${CARRERAS} carreras × ${TEMPORADAS} temporadas por manager, con el plantel propio.`);
const conGestion = reporte('Con gestión mínima', true);
reporte('Sin gestión (la línea de base)', false);

// --- Umbrales: el manager con gestión ---
//
// Duros (fallan siempre): que el motor no explote (una excepción corta todo),
// que el plantel no quede por debajo de 8 al arrancar una temporada y que la
// técnica media no se vaya de 35–85. Las bandas de §9 del plan (victorias
// 25–75% por temporada, menos de 1 de cada 4 carreras terminadas antes de
// tiempo) son de balance: hoy no se cumplen y ajustarlas es decisión de Gabi,
// así que se avisan y sólo fallan con `--estricto`.
const ESTRICTO = process.argv.includes('--estricto');
const duras = [];
const blandas = [];
for (const f of conGestion.porTemporada) {
  if (!f.vivas) continue;
  if (f.plantelMin < 8) duras.push(`T${f.t}: un plantel arrancó con ${f.plantelMin} (menos de 8)`);
  if (f.tecnica < 35 || f.tecnica > 85) duras.push(`T${f.t}: técnica media ${r1(f.tecnica)} fuera de 35–85`);
  if (f.victorias < 0.25 || f.victorias > 0.75) blandas.push(`T${f.t}: victorias ${pct(f.victorias)} fuera de 25–75%`);
}
if (conGestion.terminadas / CARRERAS >= 0.25) blandas.push(`${conGestion.terminadas}/${CARRERAS} carreras terminaron antes de tiempo (1 de cada 4 o más)`);

console.log('');
if (blandas.length > 0) {
  console.log(`⚠ ${blandas.length} banda(s) de balance fuera de objetivo (§9 del plan; ${ESTRICTO ? 'fallan con --estricto' : 'aviso: con --estricto fallan'}):`);
  for (const f of blandas) console.log(`  - ${f}`);
}
const fallas = [...duras, ...(ESTRICTO ? blandas : [])];
if (fallas.length === 0) {
  console.log('✓ La carrera larga no se rompe: el motor aguanta diez temporadas y el plantel no se desarma.');
} else {
  console.log(`✕ ${fallas.length} umbral(es) fuera de banda:`);
  for (const f of duras) console.log(`  - ${f}`);
  process.exitCode = 1;
}
