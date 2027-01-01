import { describe, expect, it } from 'vitest';
import { clubGamesPlayed, clubPosition, clubRecord, desgasteDefensivo } from '../src/game/match';
import { aporteEnPlanilla } from '../src/game/rating';
import { jugarFecha, jugarPartidoEntero, jugarTemporada, partidaNueva, paso, resolverEventos } from './jugar';
import { textoNota, tipoNota } from '../src/game/notas';
import { Rng } from '../src/game/rng';

/** Una partida nueva llevada hasta el salto inicial de la fecha 1. */
function hastaElPartido(seed = 11) {
  let s = resolverEventos(partidaNueva(seed));
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = paso(s, { type: 'PROCEED_TO_LINEUP' });
  s = paso(s, { type: 'AUTO_LINEUP' });
  return paso(s, { type: 'START_MATCH' });
}

describe('el récord y la posición que ve el jugador (T1)', () => {
  it('sin fechas jugadas no hay posición ni récord', () => {
    const s = partidaNueva(11);
    expect(clubGamesPlayed(s)).toBe(0);
    expect(clubRecord(s)).toEqual({ wins: 0, losses: 0, today: null });
  });

  it('antes del primer cuarto el partido de hoy todavía no cuenta', () => {
    const s = hastaElPartido();
    expect(s.phase).toBe('match');
    expect(clubRecord(s).today).toBeNull();
  });

  it('con cuartos jugados el récord trae el marcador en curso, sin sumarlo todavía', () => {
    let s = hastaElPartido();
    s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
    s = paso(s, { type: 'PLAY_QUARTER' });
    const r = clubRecord(s);
    expect(r.wins + r.losses).toBe(0);
    expect(r.today).not.toBeNull();
    expect(r.today!.finished).toBe(false);
    expect(r.today!.scoreFor + r.today!.scoreAgainst).toBeGreaterThan(0);
  });

  it('con el partido terminado el récord ya cuenta el de hoy, y la tabla recién con el informe', () => {
    let s = jugarPartidoEntero(hastaElPartido());
    expect(s.phase).toBe('match');
    expect(s.live!.finished).toBe(true);

    const antes = clubRecord(s);
    expect(antes.today!.finished).toBe(true);
    expect(antes.wins + antes.losses).toBe(1);
    const gano = antes.today!.scoreFor > antes.today!.scoreAgainst;
    expect(antes.wins).toBe(gano ? 1 : 0);
    // La tabla todavía no se enteró: eso es exactamente lo que la barra tapaba.
    expect(clubGamesPlayed(s)).toBe(0);

    s = paso(s, { type: 'FINISH_MATCH' });
    expect(s.phase).toBe('matchResult');
    expect(s.live).toBeNull();
    const despues = clubRecord(s);
    expect(despues.today).toBeNull();
    expect(despues.wins).toBe(antes.wins);
    expect(despues.losses).toBe(antes.losses);
    expect(clubGamesPlayed(s)).toBe(1);
    expect(s.lastMatch!.won).toBe(gano);
    expect(s.lastMatch!.scoreFor).toBe(antes.today!.scoreFor);
    expect(s.lastMatch!.scoreAgainst).toBe(antes.today!.scoreAgainst);
    expect(clubPosition(s)).toBeGreaterThanOrEqual(1);
    expect(clubPosition(s)).toBeLessThanOrEqual(s.standings.length);
  });

  it('el informe guarda la planilla del rival: quién les anotó suma exactamente su marcador (sep 2026)', () => {
    let s = jugarPartidoEntero(hastaElPartido());
    s = paso(s, { type: 'FINISH_MATCH' });
    const m = s.lastMatch!;
    const rivalBox = m.rivalBox ?? [];
    expect(rivalBox.length).toBeGreaterThanOrEqual(5);

    const quinteto = rivalBox.filter((l) => l.starter);
    expect(quinteto.length).toBe(5);
    expect(quinteto.reduce((t, l) => t + l.points, 0)).toBe(m.scoreAgainst);
    // Ordenados por puntos, y los del banco al final sin puntos.
    for (let i = 1; i < quinteto.length; i++) expect(quinteto[i - 1].points).toBeGreaterThanOrEqual(quinteto[i].points);
    for (const l of rivalBox.filter((x) => !x.starter)) expect(l.points).toBe(0);
    // Son personas del mundo: cada renglón abre una ficha.
    for (const l of rivalBox) expect(s.world.players.some((p) => p.id === l.playerId)).toBe(true);
    // Y el relato del informe nombra al goleador de ellos.
    expect(m.highlights.some((h) => h.includes(quinteto[0].name) && h.includes(`${quinteto[0].points} puntos`))).toBe(true);
  });

  it('en playoffs el partido de hoy no suma al récord de la fase regular', () => {
    const base = jugarPartidoEntero(hastaElPartido());
    const enPlayoffs = { ...base, week: base.seasonLength + 1 };
    const r = clubRecord(enPlayoffs);
    expect(r.wins + r.losses).toBe(0);
    expect(r.today!.finished).toBe(true);
  });
});

describe('el informe nombra a los que vinieron y no entraron (sep 2026)', () => {
  it('con más citados que jugadores con minutos, la línea de Minutos dice quiénes se quedaron en el banco', () => {
    let nombrados = 0;
    for (const seed of [7, 11, 21, 33]) {
      let s = jugarPartidoEntero(hastaElPartido(seed));
      const live = s.live!;
      const sinEntrar = s.players.filter((p) => live.squad.includes(p.id) && !(live.minutes[p.id] > 0) && p.status !== 'lesionado');
      s = paso(s, { type: 'FINISH_MATCH' });
      const linea = s.lastMatch!.effects.find((e) => e.startsWith('Minutos: '))!;
      expect(linea).toBeDefined();
      if (sinEntrar.length === 0) {
        expect(linea).not.toMatch(/no entr/);
        continue;
      }
      nombrados += 1;
      expect(linea).toMatch(sinEntrar.length > 1 ? / no entraron\.$/ : / no entró\.$/);
      for (const p of sinEntrar) expect(linea).toContain(p.name);
      // Ningún "A, B, C": el último va con "y".
      if (sinEntrar.length > 1) expect(linea).toMatch(/ y [^,]+ no entraron\.$/);
    }
    expect(nombrados).toBeGreaterThan(0);
  });
});

describe('los momentos clave son del partido (nov 2026)', () => {
  it('la presentación del juez queda en el relato, no en "Momentos clave"', () => {
    let s = jugarPartidoEntero(hastaElPartido(11));
    // El relato sí la tiene: es la previa.
    expect(s.live!.quarters[0].notes.some((n) => n.startsWith('Dirige '))).toBe(true);
    s = paso(s, { type: 'FINISH_MATCH' });
    const m = s.history[s.history.length - 1];
    expect(m.highlights.some((h) => /: Dirige /.test(h))).toBe(false);
  });
});

describe('los momentos clave cuentan el partido (nov 2026)', () => {
  it('sin cambios de rutina del plan, y en un partido parejo con la canasta que lo definió', () => {
    let parejos = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = paso(jugarPartidoEntero(hastaElPartido(seed)), { type: 'FINISH_MATCH' });
      const m = s.lastMatch!;
      // "1er cuarto: ↺ Plan de cambios: …" pasa todos los partidos: no es un momento clave.
      expect(m.highlights.some((h) => /: ↺/.test(h))).toBe(false);
      // El puesto sin cubrir, una vez por partido.
      expect(m.highlights.filter((h) => /natural y se nota|de oficio en cancha/.test(h)).length).toBeLessThanOrEqual(1);
      const decisivas = m.highlights.filter((h) => /(Fue la que (lo ganó|nos ganó)|Desde ahí no (nos|los) alcanza(ron|mos) más)\.$/.test(h));
      if (Math.abs(m.scoreFor - m.scoreAgainst) <= 3) {
        parejos++;
        expect(decisivas).toHaveLength(1);
        expect(decisivas[0]).toMatch(m.won ? /lo ganó|nos alcanzaron/ : /nos ganó|los alcanzamos/);
        // El marcador de esa canasta deja adelante al ganador.
        const [, f, a] = decisivas[0].match(/, (\d+)-(\d+)\./)!.map(Number);
        expect(m.won ? f > a : a > f).toBe(true);
      } else {
        expect(decisivas).toHaveLength(0);
      }
    }
    expect(parejos).toBeGreaterThan(0);
  });
});

describe('la figura es el que más aportó en la planilla (nov 2026)', () => {
  it('nadie del plantel aportó más que la figura (puntos, rebotes y asistencias por puesto)', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = paso(jugarPartidoEntero(hastaElPartido(seed)), { type: 'FINISH_MATCH' });
      const m = s.lastMatch!;
      const pos = (id: string) => s.players.find((p) => p.id === id)!.position;
      const aporte = (b: (typeof m.box)[number]) => Math.round(aporteEnPlanilla(pos(b.playerId), b.points, b.rebounds, b.assists));
      const figura = m.box.find((b) => b.mvp)!;
      expect(figura).toBeDefined();
      // La figura está entre los que más aportaron (dentro del 10% del mejor)…
      const mejor = Math.max(...m.box.map(aporte));
      expect(aporte(figura), `semilla ${seed}`).toBeGreaterThanOrEqual(mejor * 0.9 - 1);
      // …y ninguno de ellos tiene mejor nota que ella (dic 2026).
      for (const b of m.box) {
        if (aporte(b) >= mejor * 0.9) expect(b.rating, `semilla ${seed}: ${b.name}`).toBeLessThanOrEqual(figura.rating);
      }
    }
  });
});

describe('el vestuario habla de los que estuvieron (nov 2026)', () => {
  it('las pizzas post partido no las organiza uno que faltó', () => {
    for (let seed = 1; seed <= 80; seed++) {
      let s = resolverEventos(partidaNueva(seed));
      s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      const social = s.players.find((p) => !p.leftClub && p.personality === 'social');
      if (!social) continue;
      // El social del plantel avisa que no viene.
      s = {
        ...s,
        callUp: s.callUp.map((c) => (c.playerId === social.id ? { ...c, status: 'ausente' as const, note: 'Gripe.', reasonId: undefined } : c)),
      };
      s = paso(s, { type: 'PROCEED_TO_LINEUP' });
      s = paso(s, { type: 'AUTO_LINEUP' });
      const m = paso(jugarPartidoEntero(paso(s, { type: 'START_MATCH' })), { type: 'FINISH_MATCH' }).lastMatch!;
      expect(m.lockerRoom.some((n) => n.startsWith(`${social.name} organizó unas pizzas`))).toBe(false);
    }
  });
});

describe('el vestuario nunca queda mudo (dic 2026)', () => {
  it('todo partido deja al menos una línea, y la de un partido sin historia no contradice el resultado', () => {
    let tranquilos = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const m = paso(jugarPartidoEntero(hastaElPartido(seed)), { type: 'FINISH_MATCH' }).lastMatch!;
      expect(m.lockerRoom.length, `semilla ${seed}`).toBeGreaterThan(0);
      if (/Festejo corto|Se ganó sin|Vestuario contento/.test(m.lockerRoom[0])) {
        tranquilos++;
        expect(m.won).toBe(true);
      }
      if (/Se escapó por poco|se perdió por poco|Bolsos al hombro|Derrota sin drama|Autocrítica/.test(m.lockerRoom[0])) {
        tranquilos++;
        expect(m.won).toBe(false);
      }
    }
    expect(tranquilos).toBeGreaterThan(0);
  });
});

describe('el aplauso a la figura no contradice su comentario (nov 2026)', () => {
  it('si la figura fue "lo mejor de un partido sin brillos", el vestuario no dice "partidazo"', () => {
    let sinBrillo = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const m = paso(jugarPartidoEntero(hastaElPartido(seed)), { type: 'FINISH_MATCH' }).lastMatch!;
      const figura = m.box.find((b) => b.mvp);
      if (!m.won || !figura || !/^Lo mejor de /.test(figura.comment ?? '')) continue;
      sinBrillo++;
      expect(m.lockerRoom.some((n) => /partidazo/.test(n))).toBe(false);
    }
    expect(sinBrillo).toBeGreaterThan(0);
  });
});

describe('el "por qué" no llama parejo a una paliza (nov 2026)', () => {
  it('"se escapó por detalles" / "se definió por detalles" sólo con 6 puntos o menos', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const m = paso(jugarPartidoEntero(hastaElPartido(seed)), { type: 'FINISH_MATCH' }).lastMatch!;
      if (Math.abs(m.scoreFor - m.scoreAgainst) > 6) expect(m.reasons.join(' ')).not.toMatch(/por detalles/);
    }
  });
});

describe('la chicana del vestuario es para el que faltó por flojo (nov 2026)', () => {
  it('"para el picado nunca falta" no se dice del que estaba enfermo', () => {
    for (const [reasonId, puede] of [['enfermo', false], ['vago', true]] as const) {
      let dicho = 0;
      for (let seed = 1; seed <= 60; seed++) {
        let s = resolverEventos(partidaNueva(seed));
        s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
        const p = s.players.find((x) => !x.leftClub && !s.starters.includes(x.id) && x.status !== 'lesionado')!;
        s = { ...s, callUp: s.callUp.map((c) => (c.playerId === p.id ? { ...c, status: 'ausente' as const, note: 'x', reasonId } : c)) };
        s = paso(s, { type: 'PROCEED_TO_LINEUP' });
        s = paso(s, { type: 'AUTO_LINEUP' });
        const m = paso(jugarPartidoEntero(paso(s, { type: 'START_MATCH' })), { type: 'FINISH_MATCH' }).lastMatch!;
        if (m.lockerRoom.some((n) => n.includes(`la ausencia de ${p.name}`))) dicho++;
      }
      if (puede) expect(dicho).toBeGreaterThan(0);
      else expect(dicho).toBe(0);
    }
  });

  it('del momento de la semana, sólo si faltar fue elegir otra cosa: el recital sí, el parcial no (dic 2026)', () => {
    for (const [momento, puede] of [['parciales', false], ['paro', false], ['recital', true]] as const) {
      let dicho = 0;
      for (let seed = 1; seed <= 60; seed++) {
        let s = resolverEventos(partidaNueva(seed));
        s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
        const p = s.players.find((x) => !x.leftClub && !s.starters.includes(x.id) && x.status !== 'lesionado')!;
        s = {
          ...s,
          weekMoment: { id: momento, title: momento, text: 'x', day: 'lunes' },
          callUp: s.callUp.map((c) => (c.playerId === p.id ? { ...c, status: 'ausente' as const, note: 'x', reasonId: 'momento' } : c)),
        };
        s = paso(s, { type: 'PROCEED_TO_LINEUP' });
        s = paso(s, { type: 'AUTO_LINEUP' });
        const m = paso(jugarPartidoEntero(paso(s, { type: 'START_MATCH' })), { type: 'FINISH_MATCH' }).lastMatch!;
        if (m.lockerRoom.some((n) => n.includes(`la ausencia de ${p.name}`))) dicho++;
      }
      if (puede) expect(dicho, momento).toBeGreaterThan(0);
      else expect(dicho, momento).toBe(0);
    }
  });
});

describe('lo de la previa no es del 1er cuarto (nov 2026)', () => {
  it('los momentos clave nombran "La previa" para la revancha, el rival corto y el que arranca corto', () => {
    const DE_PREVIA = /llega corto|refuerza al rival|también les sacó|Arrancamos con \d/;
    let vistos = 0;
    for (const seed of [3, 8, 21, 34]) {
      let s = partidaNueva(seed);
      s = { ...s, club: { ...s.club, money: 3000 } };
      for (let i = 0; i < 9 && s.phase === 'planning'; i++) {
        s = jugarFecha(s);
        for (const h of s.lastMatch?.highlights ?? []) {
          const [etiqueta, ...resto] = textoNota(h).split(': ');
          // La revancha es la nota de tipo 'rivalidad' (antes, "🔥" adelante).
          if (tipoNota(h) !== 'rivalidad' && !DE_PREVIA.test(resto.join(': '))) continue;
          vistos++;
          expect(etiqueta).toBe('La previa');
        }
      }
    }
    expect(vistos).toBeGreaterThan(0);
  });
});

describe('el informe dice lo que pasó (dic 2026)', () => {
  it('los "por qué" de un cuarto no contradicen ese cuarto, y la moral del informe es la que se movió', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const antes = hastaElPartido(seed);
      const s = paso(jugarPartidoEntero(antes), { type: 'FINISH_MATCH' });
      const m = s.lastMatch ?? s.history[s.history.length - 1];
      const q = m.quarters;
      if (m.reasons.some((r) => /frescura física se notó en el último cuarto/.test(r))) {
        expect(q[q.length - 1].for).toBeGreaterThanOrEqual(q[q.length - 1].against);
      }
      if (m.reasons.some((r) => /salió enchufado desde el arranque/.test(r))) {
        expect(q[0].for).toBeGreaterThanOrEqual(q[0].against);
      }
      // "De punta a punta" sólo si el que ganó no perdió ningún cuarto (dic 2026).
      if (m.reasons.some((r) => /de punta a punta/.test(r))) {
        for (const c of q) {
          if (m.won) expect(c.for).toBeGreaterThanOrEqual(c.against);
          else expect(c.against).toBeGreaterThanOrEqual(c.for);
        }
      }
      const linea = m.effects.find((e) => e.startsWith('Motivación del plantel'));
      expect(linea).toMatch(/en promedio/);
      // Paliza: el resumen y la moral usan el mismo umbral.
      if (/paliza/.test(linea ?? '')) expect(m.summary).toMatch(/amplia/);
      if (/amplia/.test(m.summary)) expect(linea).toMatch(/paliza/);
    }
  });
});

describe('la remontada que no fue no es un momento clave (dic 2026)', () => {
  it('"achica el partido a pura garra" sólo queda en el informe si el que iba abajo ganó ese cuarto', () => {
    const remontada = (rival: string) => [
      'Abajo en el marcador, el equipo salió con otra cara',
      'La desventaja despertó al equipo',
      'Nadie quiere irse con esta derrota',
      `${rival} no se entrega`,
      `${rival} achica el partido a pura garra`,
      `Del otro banco piden una más: ${rival}`,
    ];
    let vistas = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const jugado = jugarPartidoEntero(hastaElPartido(seed));
      const s = paso(jugado, { type: 'FINISH_MATCH' });
      const m = s.lastMatch ?? s.history[s.history.length - 1];
      const frases = remontada(m.rivalName);
      jugado.live!.quarters.forEach((q, i) => {
        for (const n of q.notes.map(textoNota)) {
          const k = frases.findIndex((f) => n.startsWith(f));
          if (k < 0) continue;
          vistas++;
          const ganoElDeAbajo = k < 3 ? q.for > q.against : q.against > q.for;
          const enElInforme = m.highlights.some((h) => textoNota(h).includes(n));
          if (!ganoElDeAbajo) expect(enElInforme, `semilla ${seed}, cuarto ${i + 1} (${q.for}-${q.against}): ${n}`).toBe(false);
        }
      });
    }
    expect(vistas).toBeGreaterThan(0);
  });
});

describe('"de punta a punta" es de punta a punta (dic 2026)', () => {
  it('la clave genérica no dice "de punta a punta" si el que perdió ganó algún cuarto', () => {
    let vistas = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = jugarTemporada(partidaNueva(seed));
      for (const m of s.history) {
        if (!m.reasons.some((r) => /^Sin una clave sola/.test(r))) continue;
        vistas++;
        if (m.reasons.some((r) => /de punta a punta/.test(r))) {
          for (const c of m.quarters) {
            if (m.won) expect(c.for, `semilla ${seed}`).toBeGreaterThanOrEqual(c.against);
            else expect(c.against, `semilla ${seed}`).toBeGreaterThanOrEqual(c.for);
          }
        }
      }
    }
    expect(vistas).toBeGreaterThan(0);
  });
});

describe('las piernas frescas no conviven con el que jugó los 40 (dic 2026)', () => {
  it('"Los cambios mantuvieron piernas frescas" no sale si el informe dice que alguno terminó fundido', () => {
    let fundidos = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = jugarTemporada(partidaNueva(seed));
      for (const m of s.history) {
        // Desde dic 2026 el que jugó los 40 con piernas lo dice distinto ("jugó
        // los 40, y le quedan piernas"): el test mira las dos frases.
        const fundido = m.effects.some((e) => /jugó todo el partido|jugaron todo el partido|jugó los \d+|jugaron los \d+/.test(e));
        if (!fundido) continue;
        fundidos++;
        expect(m.reasons.join(' '), `semilla ${seed}`).not.toMatch(/piernas frescas hasta el final/);
      }
    }
    expect(fundidos).toBeGreaterThan(0);
  });
});

describe('la lesión del partido cuesta las fechas que dice (dic 2026)', () => {
  it('"1 semana de baja" en el partido es perderse la fecha que viene', () => {
    let s = hastaElPartido(4);
    s = paso(jugarPartidoEntero(s), { type: 'FINISH_MATCH' });
    // Uno que jugó se rompe en el partido, una semana.
    const p = s.players.find((x) => !x.leftClub && s.starters.includes(x.id))!;
    s = {
      ...s,
      players: s.players.map((x) =>
        x.id === p.id
          ? { ...x, status: 'lesionado' as const, injuryWeeks: 1, timeline: [...x.timeline, { season: s.seasonNumber, week: s.week, kind: 'lesion' as const, text: 'Se lesionó en pleno partido: prueba.' }] }
          : x
      ),
    };
    const siguiente = paso(s, { type: 'NEXT_WEEK' });
    const q = siguiente.players.find((x) => x.id === p.id)!;
    expect(q.status).toBe('lesionado');
    expect(q.injuryWeeks).toBe(1);
    // Y una semana después, el alta.
    const despues = jugarFecha(siguiente);
    expect(despues.players.find((x) => x.id === p.id)!.status).not.toBe('lesionado');
  });
});

describe('el "por qué" nombra la defensa que se jugó (dic 2026)', () => {
  it('cuatro cuartos en hombre no se cuentan como "la presión constante"', () => {
    let nombrada = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let s = paso(hastaElPartido(seed), { type: 'SET_TACTIC', defense: 'hombre' });
      let guard = 0;
      while (s.live && !s.live.finished) {
        if (++guard > 40) throw new Error('el partido no termina nunca');
        s = s.live.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : paso(s, { type: 'PLAY_QUARTER' });
        if (s.live && !s.live.finished && s.live.defense !== 'hombre') s = paso(s, { type: 'SET_TACTIC', defense: 'hombre' });
      }
      const m = paso(s, { type: 'FINISH_MATCH' }).lastMatch!;
      const motivos = m.reasons.join(' ');
      expect(motivos).not.toMatch(/presión/i);
      if (/marca hombre a hombre/.test(motivos)) nombrada++;
    }
    expect(nombrada).toBeGreaterThan(0);
  });
});

describe('el que se lesionó en el partido está en el vestuario (dic 2026)', () => {
  it('aparece en el informe como lesionado, con una frase del cuerpo y no de sus minutos', () => {
    let vistos = 0;
    for (let seed = 1; seed <= 150 && vistos < 12; seed++) {
      const fin = jugarPartidoEntero(hastaElPartido(seed));
      const heridos = fin.live?.injuries ?? [];
      if (heridos.length === 0) continue;
      const m = paso(fin, { type: 'FINISH_MATCH' }).lastMatch!;
      for (const h of heridos) {
        const mood = (m.moods ?? []).find((x) => x.playerId === h.playerId);
        expect(mood, `${h.name} no está en el vestuario (semilla ${seed})`).toBeDefined();
        expect(mood!.emotion).toBe('lesionado');
        expect(mood!.text).not.toMatch(/minutos|banco|no jugué/i);
        // Lo que dice que le falta es lo que le falta.
        if (h.weeks === 1) expect(mood!.text).not.toMatch(/par de semanas|para largo/);
        if (h.weeks >= 3) expect(mood!.text).not.toMatch(/par de semanas|una fecha|unos días/);
        vistos++;
      }
    }
    expect(vistos).toBeGreaterThan(0);
  });
});

describe('el goleador rival según el resultado (dic 2026)', () => {
  it('ganando, nadie "nos lastimó"; perdiendo, sí', () => {
    let ganados = 0;
    let perdidos = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = paso(jugarPartidoEntero(hastaElPartido(seed)), { type: 'FINISH_MATCH' }).lastMatch!;
      const linea = m.highlights.find((h) => /el que más (nos lastimó|nos complicó|sumó) fue/i.test(h));
      if (!linea) continue;
      if (m.won) {
        ganados++;
        expect(linea).not.toMatch(/lastimó/);
      } else {
        perdidos++;
        expect(linea).toMatch(/lastimó/);
      }
    }
    expect(ganados).toBeGreaterThan(0);
    expect(perdidos).toBeGreaterThan(0);
  });
});

describe('la planilla del rival reparte como la nuestra (dic 2026)', () => {
  it('con una figura de 85 y cuatro de 30, la figura no se lleva todo ni quedan titulares en cero', async () => {
    // Desde la T4 salían planillas rivales como "51, 0, 0, 0, 0" y un
    // goleador con 48 de 76 en la final: el peso era "nivel − 30".
    const { buildRivalBox, rivalLineup } = await import('../src/game/match');
    let partidos = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = jugarPartidoEntero(hastaElPartido(seed));
      const live = s.live!;
      const { court } = rivalLineup(s, live);
      if (court.length < 5) continue;
      const niveles = new Map(court.map((p, i) => [p.id, i === 0 ? 85 : 30]));
      const desparejo = { ...s, world: { ...s.world, players: s.world.players.map((p) => (niveles.has(p.id) ? { ...p, level: niveles.get(p.id)! } : p)) } };
      const box = buildRivalBox(desparejo, live).filter((b) => b.starter);
      const total = box.reduce((t, b) => t + b.points, 0);
      if (total < 40) continue;
      partidos++;
      expect(box[0].points / total, JSON.stringify(box.map((b) => b.points))).toBeLessThan(0.6);
      expect(box.filter((b) => b.points === 0).length, JSON.stringify(box.map((b) => b.points))).toBeLessThanOrEqual(1);
    }
    expect(partidos).toBeGreaterThan(0);
  });
});

describe('el titular contento no habla como suplente (dic 2026)', () => {
  it('con 25 minutos o más nadie dice "Entré, defendí" ni "los minutos que me dieron"', () => {
    let titulares = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = paso(jugarPartidoEntero(hastaElPartido(seed)), { type: 'FINISH_MATCH' }).lastMatch!;
      const min = new Map(m.box.map((b) => [b.playerId, b.minutes]));
      for (const mood of m.moods ?? []) {
        if (mood.emotion !== 'contento' || (min.get(mood.playerId) ?? 0) < 25) continue;
        titulares++;
        expect(mood.text).not.toMatch(/Entré,|minutos que me dieron|Sumé mis minutos|De a poco me voy soltando/);
      }
    }
    expect(titulares).toBeGreaterThan(0);
  });
});

describe('la lesión de la última jugada no inventa un cambio (dic 2026)', () => {
  it('"Entra X en su lugar" sólo si X llega a jugar; sobre la chicharra se dice así', () => {
    // El recorrido del barrido que lo encontró: incidencias y modo de cambios al azar,
    // tramos y cuartos mezclados. Semillas 12 y 16: las dos lesiones en el último tramo.
    const malos: string[] = [];
    let chicharra = 0;
    // Semillas de sobra: la lesión sobre la chicharra es rara y depende del
    // azar del partido (cambió con las remontadas de P0-15, dic 2026).
    for (let seed = 1; seed <= 60; seed++) {
      if (chicharra > 0 && seed > 16) break;
      const r = new Rng(seed * 7);
      let s = partidaNueva(seed);
      for (let fecha = 0; fecha < 9 && s.phase === 'planning'; fecha++) {
        s = resolverEventos(s);
        s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
        s = paso(s, { type: 'PROCEED_TO_LINEUP' });
        s = paso(s, { type: 'AUTO_LINEUP' });
        s = paso(s, { type: 'START_MATCH' });
        if (s.phase !== 'match') { s = paso(s, { type: 'NEXT_WEEK' }); continue; }
        const modo = r.int(0, 2);
        if (modo === 1) s = paso(s, { type: 'SET_AUTO_ROTATION', on: true });
        if (modo === 2) s = paso(s, { type: 'SET_MATCH_PLAN', plan: 'manual' });
        let g = 0;
        while (s.live && !s.live.finished && g++ < 60) {
          if (s.live.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: r.int(0, s.live.pendingIncident.options.length - 1) });
          else s = paso(s, r.chance(0.5) ? { type: 'PLAY_TRAMO' } : { type: 'PLAY_QUARTER' });
        }
        const live = s.live!;
        for (const q of live.quarters) for (const n of q.notes) {
          const t = textoNota(n);
          if (t.includes('sobre la chicharra')) chicharra++;
          const m = /Entra (.+) en su lugar\./.exec(t);
          const p = m && s.players.find((x) => x.name === m[1]);
          if (p && (live.minutes[p.id] ?? 0) === 0) malos.push(`semilla ${seed}, fecha ${fecha + 1}: ${t}`);
        }
        s = paso(s, { type: 'FINISH_MATCH' });
        s = paso(s, { type: 'NEXT_WEEK' });
      }
    }
    expect(malos).toEqual([]);
    expect(chicharra).toBeGreaterThan(0);
  });
});

describe('"terminó fundido" es el físico que le quedó, no los minutos (dic 2026)', () => {
  /** Un partido jugado entero, con uno que jugó los 40 y el físico que se le pida antes del cierre. */
  function conUnoDe40(fisico: number) {
    let s = jugarPartidoEntero(hastaElPartido(11));
    const id = s.live!.onCourt[0];
    s = {
      ...s,
      players: s.players.map((p) => (p.id === id ? { ...p, physical: fisico } : p)),
      live: { ...s.live!, minutes: { ...s.live!.minutes, [id]: 40 } },
    };
    const name = s.players.find((p) => p.id === id)!.name;
    const fin = paso(s, { type: 'FINISH_MATCH' });
    // El renglón de los que jugaron todo, el que lo nombra (puede ir con otros).
    const linea = fin.lastMatch!.effects.map((e) => textoNota(e)).filter((t) => !t.startsWith('Minutos:')).find((t) => t.includes(name)) ?? '';
    return { linea, despues: fin.players.find((p) => p.id === id)!.physical };
  }

  it('con piernas de sobra jugó los 40, sin "fundido"', () => {
    const { linea, despues } = conUnoDe40(95);
    expect(despues).toBeGreaterThan(46);
    expect(linea).toMatch(/jugaron? los 40, y les? quedan piernas/);
    expect(linea).not.toMatch(/fundido/);
  });

  it('si el físico quedó en el umbral de la convocatoria o abajo, terminó fundido', () => {
    const { linea, despues } = conUnoDe40(52);
    expect(despues).toBeLessThanOrEqual(46);
    expect(linea).toMatch(/todo el partido: (terminó fundido|terminaron fundidos)/);
    expect(linea).not.toMatch(/los 40/);
  });
});

describe('la defensa agresiva la pagan los que la corrieron (dic 2026)', () => {
  it('presión en el 1° cuarto: el que jugó sólo los otros tres en zona no paga nada; el del 1° entero paga 2', () => {
    let s = paso(hastaElPartido(11), { type: 'SET_MATCH_PLAN', plan: 'manual' });
    s = paso(s, { type: 'SET_TACTIC', defense: 'presion' });
    s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
    s = paso(s, { type: 'PLAY_QUARTER' });
    if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
    const delPrimero = s.live!.quarters[0].tramos!.filter((t) => t.onCourt.length > 0);
    const entero = s.live!.onCourt.find((id) => delPrimero.every((t) => t.onCourt.includes(id)))!;
    const entra = s.live!.squad.find((id) => !s.live!.onCourt.includes(id) && (s.live!.minutes[id] ?? 0) === 0 && !(s.live!.fueraDelPartido ?? []).includes(id))!;
    s = paso(s, { type: 'SUBSTITUTE', outId: entero, inId: entra });
    s = paso(s, { type: 'SET_TACTIC', defense: 'zona' });
    s = jugarPartidoEntero(s);
    expect(desgasteDefensivo(s.live!, entero)).toBeCloseTo(2, 5);
    expect(desgasteDefensivo(s.live!, entra)).toBe(0);
    // El total es el de un cuarto de presión para cinco: nadie paga lo que no corrió.
    const total = s.live!.squad.reduce((t, id) => t + desgasteDefensivo(s.live!, id), 0);
    const enCanchaQ1 = delPrimero.reduce((t, tr) => t + tr.onCourt.length, 0) / delPrimero.length;
    expect(total).toBeCloseTo(2 * enCanchaQ1, 5);
  });
});
