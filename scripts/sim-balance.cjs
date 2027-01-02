// Harness de balance: juega temporadas completas (fase regular) con la lógica
// real del juego y reporta victorias por táctica, remontadas, lesiones,
// ausencias y economía. Es una herramienta de desarrollo: no forma parte del
// juego que ve el jugador.
//
// Uso:  npm run sim          (80 temporadas por estrategia)
//       npm run sim -- 30    (menos corridas, más rápido)
//
// Compila src/game + src/data a CommonJS en scripts/.sim-out (git-ignorado)
// y corre la simulación sobre ese código. Cambiaste balance.ts → npm run sim.

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, '.sim-out');

// --- Compilar la lógica del juego (siempre: tarda ~2s y evita usar código viejo) ---
const tscBin = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const tsc = spawnSync(process.execPath, [tscBin, '-p', path.join(__dirname, 'tsconfig.sim.json')], {
  stdio: 'inherit',
});
if (tsc.status !== 0) {
  console.error('La compilación de src/game falló: arreglá los errores de TypeScript primero.');
  process.exit(1);
}
// El package.json raíz declara "type": "module"; este marcador devuelve
// la carpeta compilada a CommonJS para poder usar require().
fs.writeFileSync(path.join(OUT, 'package.json'), '{"type":"commonjs"}\n');

const { createNewGame, confirmActions, advanceWeek } = require(path.join(OUT, 'game', 'week.js'));
const {
  startLiveMatch,
  playQuarter,
  finishLiveMatch,
  applyLineupPreset,
  suggestStarters,
  suggestRotation,
  matchAbsentIds,
  fuerzaPrevia,
  pronostico,
} = require(path.join(OUT, 'game', 'match.js'));

// El pronóstico del Quinteto contra lo que pasó (P0-13): por etiqueta, cuántos
// partidos y cuántas victorias. Las mismas varas que rivalDifficulty (ui/helpers).
const PRONOSTICO = { accesible: [0, 0], parejo: [0, 0], duro: [0, 0], superior: [0, 0] };
// Y los parejos por estrategia: ¿las decisiones los ganan o los pierden?
const PAREJOS = {};
function etiquetaDe(f) {
  const gap = f.rival - f.nuestra;
  if (gap <= -7) return 'accesible';
  if (gap < 5) return 'parejo';
  if (gap < 12) return 'duro';
  return 'superior';
}
const { resolveIncident } = require(path.join(OUT, 'game', 'narrative.js'));
const { fragilityOf } = require(path.join(OUT, 'game', 'injuries.js'));
const { BALANCE } = require(path.join(OUT, 'game', 'balance.js'));
const { Rng } = require(path.join(OUT, 'game', 'rng.js'));

// Estrategias de referencia: si alguna domina por paliza, el balance cojea.
const STRATEGIES = {
  // Con el profe del barrio al mando (DT honorario, directiva "repartir"):
  // el piloto del DT mueve el banco, no el plan. Mide cómo rota un DT que a
  // veces lee la pizarra y a veces no (tactics 45-60).
  conProfe: {
    tactics: () => ({ defense: 'zona', attack: 'equipo' }),
    rotate: null,
    coach: 'profe',
  },
  // Con gestión mínima del vestuario: asado cada semana que la caja lo
  // aguanta y la charla con el más caliente. Mide desde dónde saturan el
  // clima y la moral cuando alguien los atiende (informe de testing: "moral
  // 99 y ambiente 99 sin esfuerzo").
  conAsado: {
    tactics: () => ({ defense: 'zona', attack: 'equipo' }),
    rotate: null,
    gestion: (s) => (s.club.money >= 300 ? ['asado', 'talk'] : ['talk']),
  },
  // Presión a toda cancha rotando piernas frescas (la ex-dominante).
  presionRotate: {
    tactics: () => ({ defense: 'presion', attack: 'equipo' }),
    rotate: 'frescos',
  },
  // Conservadora: zona y ataque de equipo, con el plan de cambios por defecto
  // (desde T4, con banco el partido rota solo: frescos, titulares, cerradores).
  zonaEquipo: {
    tactics: () => ({ defense: 'zona', attack: 'equipo' }),
    rotate: null,
  },
  // Los cinco fijos: zona y equipo, plan a mano y sin tocar el banco nunca.
  // Es lo que antes de T4 pasaba si no tocabas nada; ahora hay que elegirlo.
  cincoFijos: {
    tactics: () => ({ defense: 'zona', attack: 'equipo' }),
    rotate: null,
    plan: 'manual',
  },
  // Mixta: hombre temprano, zona al final, cerradores en el último cuarto.
  mixta: {
    tactics: (s) => ({ defense: s.live.quarters.length < 2 ? 'hombre' : 'zona', attack: 'equipo' }),
    rotate: 'cerradores4',
  },
  // Contra el rival: zona y el plan por defecto (como zonaEquipo), pero el
  // ataque responde "bien" a la defensa del rival en cada cuarto. La
  // diferencia con zonaEquipo mide cuánto vale leer al rival: si pasa de
  // 3-4 puntos, el piedra-papel-o-tijera domina y hay que achicarlo.
  contraRival: {
    tactics: (s) => {
      const def = s.live.rivalDefense || 'zona';
      return { defense: 'zona', attack: def === 'presion' ? 'equipo' : def === 'hombre' ? 'correr' : 'estrella' };
    },
    rotate: null,
  },
  // Gestión mínima: como zonaEquipo, pero cada semana sin sponsor sale a
  // buscar uno. Mide la economía con arco: con esto, las quiebras por caja
  // tienen que desaparecer.
  zonaSponsor: {
    tactics: () => ({ defense: 'zona', attack: 'equipo' }),
    rotate: null,
    gestion: (s) => (s.sponsor || s.sponsorWeeks > 0 ? [] : ['sponsor']),
  },
};

/**
 * `incidencias`: qué hacer con las incidencias del partido. Por defecto (null)
 * se descartan sin efecto, como siempre midió este harness; 'primera' y
 * 'ultima' las resuelven eligiendo esa opción (P1-04: medirlas).
 */
function playSeason(seed, strategy, incidencias = null) {
  let s = createNewGame(seed);
  if (STRATEGIES[strategy].coach) {
    const coach = s.coachMarket.find((c) => c.profile === STRATEGIES[strategy].coach);
    if (coach) s = { ...s, coach: { ...coach }, coachMarket: s.coachMarket.filter((c) => c.id !== coach.id) };
  }
  const st = {
    wins: 0,
    losses: 0,
    forfeits: 0,
    injuries: 0,
    comebacksFor: 0,
    comebacksAgainst: 0,
    trail15: 0,
    lead15: 0,
    comeback15For: 0,
    comeback15Against: 0,
    trailOpps: 0,
    leadOpps: 0,
    absencesByPlayer: {},
    absenceCounts: [],
    moneyEnd: 0,
    gameOver: false,
    playersLeft: 0,
    // Estado emocional al cierre: cuántos quedaron con bronca viva y de qué.
    hotAtEnd: 0,
    burningAtEnd: 0,
    grievanceCauses: {},
    // El desgaste que cruza la fecha: titulares que llegan fundidos al partido.
    exhaustedStarts: 0,
    benchMinutes: 0,
    benchGames: 0,
    // Tramos jugados con una posición natural sin cubrir (el quinteto sin base, sin pívot…).
    tramos: 0,
    tramosSinPuesto: 0,
    // Los diales sociales al cierre: ¿saturan ganando? (informe de testing: "moral 99 y ambiente 99").
    climaEnd: 0,
    moralEnd: 0,
    incidencias: 0,
    // El pronóstico del Quinteto (P0-13): la frase que ve el manager antes del
    // salto ("superior", "parejo", "más fuerte"), y cuántas veces se ganó.
    pronostico: { superior: [0, 0], parejo: [0, 0], inferior: [0, 0] },
    batacazos: 0,
  };

  while (s.phase !== 'gameOver' && s.week <= s.seasonLength) {
    // Sin acciones ni eventos: se mide el piso, sin gestión del manager
    // (salvo la estrategia que declara una gestión mínima).
    const gestion = STRATEGIES[strategy].gestion;
    s = { ...s, pendingEvent: null, actionsChosen: gestion ? gestion(s) : [] };
    s = confirmActions(s);

    const outs = s.callUp.filter((c) => c.status !== 'confirmado');
    st.absenceCounts.push(outs.length);
    for (const c of outs) st.absencesByPlayer[c.playerName] = (st.absencesByPlayer[c.playerName] || 0) + 1;

    const absent = matchAbsentIds(s);
    const starters = suggestStarters(s.players, absent);
    s = { ...s, phase: 'lineup', starters, rotation: suggestRotation(s.players, starters, absent) };
    // La misma cuenta y el mismo corte que el Quinteto (`pronostico`, match.ts).
    const rivalFx = s.rivals.find((r) => r.id === s.schedule[s.week - 1]);
    let pron = null;
    if (rivalFx) {
      pron = pronostico(fuerzaPrevia(s, starters, rivalFx));
    }

    st.exhaustedStarts += s.players.filter(
      (p) => starters.includes(p.id) && p.physical <= BALANCE.callUp.exhaustedThreshold
    ).length;

    let rng = new Rng(s.seed);
    s = startLiveMatch({ ...s, seed: rng.nextSeed() }, rng);

    let etiqueta = null;
    if (s.phase === 'match') {
      const rivalHoy = s.rivals.find((r) => r.id === s.live.rivalId);
      if (rivalHoy) etiqueta = etiquetaDe(fuerzaPrevia(s, starters, rivalHoy));
    }
    if (s.phase === 'match') {
      if (STRATEGIES[strategy].plan) s = { ...s, live: { ...s.live, plan: STRATEGIES[strategy].plan } };
      let trailedBy9 = false;
      let ledBy9 = false;
      let trailedBy15 = false;
      let ledBy15 = false;
      while (s.live && !s.live.finished) {
        const q = s.live.quarters.length;
        const diff =
          s.live.quarters.reduce((t, x) => t + x.for, 0) - s.live.quarters.reduce((t, x) => t + x.against, 0);
        if (q > 0 && diff <= -9) trailedBy9 = true;
        if (q > 0 && diff >= 9) ledBy9 = true;
        if (q > 0 && diff <= -15) trailedBy15 = true;
        if (q > 0 && diff >= 15) ledBy15 = true;
        if (s.live.pendingIncident && incidencias) {
          st.incidencias += 1;
          const n = s.live.pendingIncident.options.length;
          rng = new Rng(s.seed);
          s = resolveIncident({ ...s, seed: rng.nextSeed() }, incidencias === 'primera' ? 0 : n - 1, rng);
          continue;
        }
        s = { ...s, live: { ...s.live, ...STRATEGIES[strategy].tactics(s), pendingIncident: null } };
        const rot = STRATEGIES[strategy].rotate;
        if (rot === 'frescos' && q > 0) s = applyLineupPreset(s, 'frescos');
        if (rot === 'cerradores4' && q === 3) s = applyLineupPreset(s, 'cerradores');
        rng = new Rng(s.seed);
        s = playQuarter({ ...s, seed: rng.nextSeed() }, rng);
      }
      st.injuries += (s.live.injuries || []).length;
      for (const q of s.live.quarters) {
        for (const t of q.tramos || []) {
          st.tramos += 1;
          const positions = new Set(t.onCourt.map((id) => s.players.find((p) => p.id === id)?.position));
          if (positions.size < 5) st.tramosSinPuesto += 1;
        }
      }
      for (const id of s.live.squad) {
        if (starters.includes(id)) continue;
        st.benchMinutes += s.live.minutes[id] || 0;
        st.benchGames += 1;
      }
      rng = new Rng(s.seed);
      s = finishLiveMatch({ ...s, seed: rng.nextSeed() }, rng);
      const m = s.lastMatch;
      if (m) {
        if (trailedBy9) st.trailOpps += 1;
        if (ledBy9) st.leadOpps += 1;
        if (m.won && trailedBy9) st.comebacksFor += 1;
        if (!m.won && ledBy9) st.comebacksAgainst += 1;
        if (trailedBy15) st.trail15 += 1;
        if (ledBy15) st.lead15 += 1;
        if (m.won && trailedBy15) st.comeback15For += 1;
        if (etiqueta) {
          PRONOSTICO[etiqueta][1] += 1;
          if (m.won) PRONOSTICO[etiqueta][0] += 1;
          if (etiqueta === 'parejo') {
            PAREJOS[strategy] = PAREJOS[strategy] || [0, 0];
            PAREJOS[strategy][1] += 1;
            if (m.won) PAREJOS[strategy][0] += 1;
          }
        }
        if (!m.won && ledBy15) st.comeback15Against += 1;
      }
    }

    const m = s.lastMatch;
    if (m && pron && !m.forfeit && m.week === s.week) {
      st.pronostico[pron][1] += 1;
      if (m.won) st.pronostico[pron][0] += 1;
      if (m.effects.some((e) => String(typeof e === 'string' ? e : e.texto).includes('Batacazo'))) st.batacazos += 1;
    }
    if (m) {
      if (m.forfeit) st.forfeits += 1;
      if (m.won) st.wins += 1;
      else st.losses += 1;
    }
    s = advanceWeek(s);
  }

  st.moneyEnd = s.club.money;
  st.climaEnd = s.club.socialClimate;
  const vivos = s.players.filter((p) => !p.leftClub);
  st.moralEnd = vivos.length ? vivos.reduce((t, p) => t + p.motivation, 0) / vivos.length : 0;
  st.gameOver = s.phase === 'gameOver';
  st.playersLeft = s.playersLeftCount;
  for (const p of s.players) {
    if (p.leftClub || !p.grievance) continue;
    if (p.grievance.level >= 3) st.burningAtEnd += 1;
    if (p.grievance.level >= 2) st.hotAtEnd += 1;
    st.grievanceCauses[p.grievance.cause] = (st.grievanceCauses[p.grievance.cause] || 0) + 1;
  }
  return st;
}

const RUNS = Math.max(5, parseInt(process.argv[2], 10) || 80);
console.log(`Simulando ${RUNS} temporadas por estrategia (fase regular, sin acciones del manager)…`);

for (const strat of Object.keys(STRATEGIES)) {
  const a = {
    wins: 0,
    games: 0,
    injuries: 0,
    comebacksFor: 0,
    comebacksAgainst: 0,
    trail15: 0,
    lead15: 0,
    comeback15For: 0,
    comeback15Against: 0,
    trailOpps: 0,
    leadOpps: 0,
    forfeits: 0,
    money: [],
    gameOvers: 0,
    absCounts: {},
    absByPlayer: {},
    seasons: 0,
    playersLeft: 0,
    hotAtEnd: 0,
    burningAtEnd: 0,
    causes: {},
    exhaustedStarts: 0,
    benchMinutes: 0,
    benchGames: 0,
    tramos: 0,
    tramosSinPuesto: 0,
    clima: [],
    moral: [],
    pronostico: { superior: [0, 0], parejo: [0, 0], inferior: [0, 0] },
    batacazos: 0,
  };
  for (let i = 0; i < RUNS; i++) {
    const st = playSeason(1000 + i * 7919, strat);
    a.seasons += 1;
    a.wins += st.wins;
    a.games += st.wins + st.losses;
    a.injuries += st.injuries;
    a.comebacksFor += st.comebacksFor;
    a.comebacksAgainst += st.comebacksAgainst;
    a.trail15 += st.trail15;
    a.lead15 += st.lead15;
    a.comeback15For += st.comeback15For;
    a.comeback15Against += st.comeback15Against;
    a.trailOpps += st.trailOpps;
    a.leadOpps += st.leadOpps;
    a.forfeits += st.forfeits;
    a.money.push(st.moneyEnd);
    if (st.gameOver) a.gameOvers += 1;
    a.playersLeft += st.playersLeft;
    a.hotAtEnd += st.hotAtEnd;
    a.burningAtEnd += st.burningAtEnd;
    a.exhaustedStarts += st.exhaustedStarts;
    a.benchMinutes += st.benchMinutes;
    a.benchGames += st.benchGames;
    a.tramos += st.tramos;
    a.tramosSinPuesto += st.tramosSinPuesto;
    a.clima.push(st.climaEnd);
    a.moral.push(st.moralEnd);
    for (const k of Object.keys(a.pronostico)) {
      a.pronostico[k][0] += st.pronostico[k][0];
      a.pronostico[k][1] += st.pronostico[k][1];
    }
    a.batacazos += st.batacazos;
    for (const [c, n] of Object.entries(st.grievanceCauses)) a.causes[c] = (a.causes[c] || 0) + n;
    for (const n of st.absenceCounts) a.absCounts[n] = (a.absCounts[n] || 0) + 1;
    for (const [name, c] of Object.entries(st.absencesByPlayer)) a.absByPlayer[name] = (a.absByPlayer[name] || 0) + c;
  }

  const winPct = ((a.wins / a.games) * 100).toFixed(1);
  const avgMoney = Math.round(a.money.reduce((x, y) => x + y, 0) / a.money.length);
  console.log(`\n=== ${strat} (${a.seasons} temporadas, ${a.games} partidos) ===`);
  console.log(
    `Victorias: ${winPct}%  ·  Remontadas propias: ${a.comebacksFor}/${a.trailOpps} veces abajo por 9+  ·  Nos remontaron: ${a.comebacksAgainst}/${a.leadOpps} veces arriba por 9+  ·  Remontadas de 15+: ${a.comeback15For}/${a.trail15} propias, ${a.comeback15Against}/${a.lead15} en contra`
  );
  console.log(
    `Lesiones en partido/temporada: ${(a.injuries / a.seasons).toFixed(2)}  ·  Forfeits: ${a.forfeits}  ·  GameOvers (caja): ${a.gameOvers}`
  );
  console.log(`Caja final promedio: $${avgMoney} (arranca en $250, sin recaudar nada)`);
  console.log(`Ausencias por semana:`, JSON.stringify(a.absCounts));
  const top = Object.entries(a.absByPlayer)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 5);
  console.log(`Top faltadores:`, top.map(([n, c]) => `${n}: ${(c / a.seasons).toFixed(1)}/temp`).join('  ·  '));
  // Sin acciones del manager, nadie atiende una sola queja: esto es el techo
  // de bronca posible, no lo esperable en una partida jugada.
  console.log(
    `Abandonos: ${(a.playersLeft / a.seasons).toFixed(2)}/temp  ·  Con bronca al cierre: ${(a.hotAtEnd / a.seasons).toFixed(1)} (al límite: ${(a.burningAtEnd / a.seasons).toFixed(1)})  ·  Motivos:`,
    JSON.stringify(a.causes)
  );
  // El desgaste que cruza la fecha: cuántos titulares por partido llegan con
  // el físico en "fundido", y cuántos minutos promedio suma cada suplente.
  console.log(
    `Titulares que llegan fundidos: ${(a.exhaustedStarts / a.games).toFixed(2)}/partido  ·  Minutos por suplente: ${
      a.benchGames > 0 ? (a.benchMinutes / a.benchGames).toFixed(1) : '0'
    }'  ·  Tramos con un puesto sin cubrir: ${a.tramos > 0 ? ((a.tramosSinPuesto / a.tramos) * 100).toFixed(1) : '0'}%`
  );
  // Los diales sociales al cierre: si ganando saturan en 99, la segunda mitad
  // de la temporada pierde la tensión social (informe de testing).
  const media = (xs) => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : 0);
  const sobre90 = (xs) => xs.filter((x) => x >= 90).length;
  console.log(
    `Clima social al cierre: ${media(a.clima).toFixed(0)} (≥90 en ${sobre90(a.clima)}/${a.clima.length} temporadas)  ·  Moral media al cierre: ${media(a.moral).toFixed(0)} (≥90 en ${sobre90(a.moral)}/${a.moral.length})`
  );
  // El pronóstico del Quinteto contra el resultado (P0-13): "superior" tiene
  // que ganar al menos 60% de las veces, y "más fuerte" (el rival) perder más.
  const pr = (k) => {
    const [w, n] = a.pronostico[k];
    return `${k} ${n > 0 ? ((w / n) * 100).toFixed(0) : '–'}% (${n})`;
  };
  console.log(
    `Pronóstico del Quinteto → victorias: ${pr('superior')}  ·  ${pr('parejo')}  ·  ${pr('inferior')}  ·  Batacazos: ${(a.batacazos / a.seasons).toFixed(2)}/temp`
  );
}

// El pronóstico del Quinteto, medido (P0-13): "Se lo ve accesible" tiene
// que ganar 60% o más, y cada etiqueta menos que la anterior.
console.log('\n=== El pronóstico del Quinteto contra el resultado (todas las estrategias) ===');
for (const [k, [w, n]] of Object.entries(PRONOSTICO)) {
  console.log(`${k.padEnd(10)} ${String(n).padStart(5)} partidos · gana ${n ? ((w / n) * 100).toFixed(1) : '—'}%`);
}

console.log('Los "Rival parejo", según cómo se maneja el equipo:');
for (const [k, [w, n]] of Object.entries(PAREJOS)) {
  console.log(`  ${k.padEnd(14)} ${String(n).padStart(4)} parejos · gana ${n ? ((w / n) * 100).toFixed(1) : '—'}%`);
}

// Las incidencias del partido, medidas (P1-04, dic 2026): el resto del
// reporte las descarta sin efecto; acá se juega lo mismo resolviéndolas con la
// primera opción (la "prudente" de casi todas) y con la última.
console.log('\n=== Incidencias del partido: descartadas, con la 1ª opción, con la última ===');
for (const strat of ['zonaEquipo', 'mixta']) {
  for (const modo of [null, 'primera', 'ultima']) {
    let wins = 0, games = 0, injuries = 0, inc = 0, cf = 0, to = 0, ca = 0, lo = 0, left = 0;
    for (let i = 0; i < RUNS; i++) {
      const st = playSeason(1000 + i * 7919, strat, modo);
      wins += st.wins; games += st.wins + st.losses; injuries += st.injuries; inc += st.incidencias;
      cf += st.comebacksFor; to += st.trailOpps; ca += st.comebacksAgainst; lo += st.leadOpps; left += st.playersLeft;
    }
    console.log(
      `${strat.padEnd(10)} · ${(modo ?? 'descartadas').padEnd(11)} · victorias ${((wins / games) * 100).toFixed(1)}%  ·  incidencias/partido ${(inc / games).toFixed(2)}  ·  lesiones/temp ${(injuries / RUNS).toFixed(2)}  ·  remontadas ${cf}/${to}, nos remontaron ${ca}/${lo}  ·  abandonos/temp ${(left / RUNS).toFixed(2)}`
    );
  }
}

// Fragilidad del plantel inicial: sirve para calibrar la pista de la ficha.
const s0 = createNewGame(42);
console.log('\n=== Fragilidad del plantel inicial ===');
for (const p of s0.players) console.log(`${p.name} (${p.age}): ${fragilityOf(p)}`);
