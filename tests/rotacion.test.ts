import { describe, expect, it } from 'vitest';
import { defaultMatchPlan, isSelectable, PLAN_MIN_BENCH, posicionesSinCubrir, suggestStarters, suggestStartersFor, titularesSinRecambio } from '../src/game/match';
import { lineupPromiseWarnings } from '../src/game/promises';
import { Rng } from '../src/game/rng';
import { weeklyGrievanceTriggers } from '../src/game/week';
import type { GameState, Position } from '../src/game/types';
import { cincoDelDT, planDelProximoCuarto } from '../src/game/match';
import { jugarFecha, jugarPartidoEntero, partidaNueva, paso, resolverEventos } from './jugar';

/** Una partida nueva llevada hasta el salto inicial de la fecha 1, con el quinteto sugerido. */
function hastaElPartido(seed: number) {
  let s = resolverEventos(partidaNueva(seed));
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = paso(s, { type: 'PROCEED_TO_LINEUP' });
  s = paso(s, { type: 'AUTO_LINEUP' });
  return paso(s, { type: 'START_MATCH' });
}

function cuarto(s: GameState) {
  s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
  return paso(s, { type: 'PLAY_QUARTER' });
}

describe('T4 · jugar con cinco dejó de ser el default', () => {
  it('el plan por defecto rota si hay banco, y queda a mano si no', () => {
    expect(defaultMatchPlan(0)).toBe('manual');
    expect(defaultMatchPlan(PLAN_MIN_BENCH - 1)).toBe('manual');
    expect(defaultMatchPlan(PLAN_MIN_BENCH)).toBe('rotar');
    expect(defaultMatchPlan(5)).toBe('rotar');
  });

  it('sin DT y con banco, el partido arranca con el plan "rotar" y el banco suma minutos', () => {
    const inicio = hastaElPartido(11);
    expect(inicio.phase).toBe('match');
    expect(inicio.coach).toBeNull();
    const banco = inicio.live!.squad.filter((id) => !inicio.live!.onCourt.includes(id));
    expect(banco.length).toBeGreaterThanOrEqual(PLAN_MIN_BENCH);
    expect(inicio.live!.plan).toBe('rotar');

    // 1er cuarto: el arranque es tuyo. 2° cuarto: entra la unidad de piernas frescas.
    let s = cuarto(inicio);
    expect(s.live!.onCourt).toEqual(inicio.live!.onCourt);
    s = cuarto(s);
    expect(s.live!.quarters[1].notes.some((n) => /Plan de cambios/.test(n))).toBe(true);
    expect(banco.some((id) => (s.live!.minutes[id] ?? 0) > 0)).toBe(true);

    // Al final del partido, los del arranque con recambio de su puesto en el
    // banco no jugaron los 40 minutos. El que no tiene recambio puede jugarlos
    // (es lo que avisa la pizarra: "o juega casi los 40").
    s = jugarPartidoEntero(s);
    const titulares = inicio.live!.onCourt;
    const sinRecambio = titularesSinRecambio(inicio.players, titulares, inicio.live!.squad).map((p) => p.id);
    const conRecambio = titulares.filter((id) => !sinRecambio.includes(id));
    expect(conRecambio.length).toBeGreaterThan(0);
    expect(conRecambio.every((id) => s.live!.minutes[id] < 40)).toBe(true);
    expect(banco.reduce((t, id) => t + (s.live!.minutes[id] ?? 0), 0)).toBeGreaterThan(0);
  });

  it('con el plan "a mano" los cinco se quedan hasta que vos los muevas', () => {
    let s = hastaElPartido(11);
    s = paso(s, { type: 'SET_MATCH_PLAN', plan: 'manual' });
    expect(s.live!.plan).toBe('manual');
    const arranque = s.live!.onCourt;
    s = cuarto(s);
    s = cuarto(s);
    if (!(s.live!.injuries ?? []).length) {
      expect(s.live!.onCourt).toEqual(arranque);
      expect(s.live!.quarters[1].notes.some((n) => /Plan de cambios/.test(n))).toBe(false);
    }
  });

  it('un cambio a mano en el descanso frena el plan por ese cuarto, y el siguiente vuelve a rotar', () => {
    let s = hastaElPartido(11);
    s = cuarto(s);
    const sale = s.live!.onCourt[0];
    const entra = s.live!.squad.find((id) => !s.live!.onCourt.includes(id))!;
    s = paso(s, { type: 'SUBSTITUTE', outId: sale, inId: entra });
    expect(s.live!.onCourt).toContain(entra);
    expect(s.live!.manualBreak).toBe(true);
    s = cuarto(s);
    // El 2° cuarto se jugó con el quinteto que dejaste, no con "frescos".
    expect(s.live!.quarters[1].notes.some((n) => /respeta los cambios/.test(n))).toBe(true);
    expect(s.live!.quarters[1].notes.some((n) => /Plan de cambios/.test(n))).toBe(false);
    expect(s.live!.manualBreak).toBe(false);
    // El 3° cuarto vuelve al plan: titulares.
    s = cuarto(s);
    expect(s.live!.quarters[2].notes.some((n) => /Plan de cambios: vuelven los titulares/.test(n))).toBe(true);
  });

  it('un cambio a mano en una pelota muerta, con el cuarto en juego, no frena el plan del siguiente (P0-12)', () => {
    let s = hastaElPartido(11);
    // Se juega el 1er cuarto hasta el tercer tramo y ahí se hace un cambio.
    for (let i = 0; i < 3; i++) {
      if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
      s = paso(s, { type: 'PLAY_TRAMO' });
    }
    expect(s.live!.enCurso).toBeTruthy();
    const sale = s.live!.onCourt[0];
    const entra = s.live!.squad.find((id) => !s.live!.onCourt.includes(id))!;
    s = paso(s, { type: 'SUBSTITUTE', outId: sale, inId: entra });
    expect(s.live!.onCourt).toContain(entra);
    expect(s.live!.manualBreak).toBe(false);
    // Termina el 1er cuarto y arranca el 2°: entra la unidad de piernas frescas.
    let guard = 0;
    while (s.live!.quarters.length < 2) {
      if (++guard > 20) throw new Error('el cuarto no termina');
      if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
      else s = paso(s, { type: 'PLAY_TRAMO' });
    }
    expect(s.live!.quarters[1].notes.some((n) => /respeta los cambios/.test(n))).toBe(false);
    expect(s.live!.quarters[1].notes.some((n) => /Plan de cambios/.test(n))).toBe(true);
  });
});

describe('el descanso dice qué va a hacer el plan (dic 2026)', () => {
  it('los cinco que anuncia el descanso son los que arrancan el cuarto', () => {
    let anunciados = 0;
    let conCambio = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let s = hastaElPartido(seed);
      let guard = 0;
      while (s.live && !s.live.finished && ++guard < 40) {
        if (s.live.pendingIncident) {
          s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
          continue;
        }
        const plan = planDelProximoCuarto(s, s.live);
        if (!plan || plan.frenado || plan.five.length < 5) {
          s = paso(s, { type: 'PLAY_QUARTER' });
          continue;
        }
        anunciados++;
        if (plan.five.some((id) => !s.live!.onCourt.includes(id))) conCambio++;
        // El primer tramo arranca el cuarto: el plan ya corrió y el cuarto guarda con quiénes salió.
        s = paso(s, { type: 'PLAY_TRAMO' });
        expect([...s.live!.enCurso!.onCourt].sort()).toEqual([...plan.five].sort());
        s = paso(s, { type: 'PLAY_QUARTER' });
      }
    }
    expect(anunciados).toBeGreaterThan(60);
    expect(conCambio).toBeGreaterThan(30);
  });

  it('con un cambio a mano en el descanso, el anuncio dice que el plan queda en pausa', () => {
    let s = cuarto(hastaElPartido(11));
    expect(planDelProximoCuarto(s, s.live!)?.frenado).toBe(false);
    const sale = s.live!.onCourt[0];
    const entra = s.live!.squad.find((id) => !s.live!.onCourt.includes(id))!;
    s = paso(s, { type: 'SUBSTITUTE', outId: sale, inId: entra });
    expect(planDelProximoCuarto(s, s.live!)).toMatchObject({ qIndex: 1, frenado: true });
  });

  it('con el DT al mando, los cinco que anuncia el descanso son los que arrancan', () => {
    let conCambio = 0;
    for (let seed = 1; seed <= 30; seed++) {
      let s = paso(hastaElPartido(seed), { type: 'SET_AUTO_ROTATION', on: true, directive: seed % 2 ? 'ganar' : 'repartir' });
      let guard = 0;
      while (s.live && !s.live.finished && ++guard < 40) {
        if (s.live.pendingIncident) {
          s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
          continue;
        }
        const antes = [...s.live.onCourt];
        const cinco = cincoDelDT(s, s.live);
        // Anunciar no toca nada: el descanso sigue con los mismos cinco.
        expect(s.live.onCourt).toEqual(antes);
        if (!cinco) {
          s = paso(s, { type: 'PLAY_QUARTER' });
          continue;
        }
        expect(planDelProximoCuarto(s, s.live)).toBeNull();
        if (cinco.some((id) => !s.live!.onCourt.includes(id))) conCambio++;
        s = paso(s, { type: 'PLAY_TRAMO' });
        expect([...s.live!.enCurso!.onCourt].sort()).toEqual([...cinco].sort());
        s = paso(s, { type: 'PLAY_QUARTER' });
      }
    }
    expect(conCambio).toBeGreaterThan(20);
  });

  it('a mano, con el DT o después del 4° cuarto, no hay nada que anunciar', () => {
    let s = hastaElPartido(11);
    expect(planDelProximoCuarto(s, s.live!)).toBeNull(); // el arranque es tuyo
    s = cuarto(s);
    expect(planDelProximoCuarto(s, s.live!)).not.toBeNull();
    const aMano = paso(s, { type: 'SET_MATCH_PLAN', plan: 'manual' });
    expect(planDelProximoCuarto(aMano, aMano.live!)).toBeNull();
    const conDT = paso(s, { type: 'SET_AUTO_ROTATION', on: true });
    expect(planDelProximoCuarto(conDT, conDT.live!)).toBeNull();
  });
});

const POSICIONES: Position[] = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];

/** Los que pueden entrar en este partido, en cancha y en el banco. */
function cancha(s: GameState) {
  const live = s.live!;
  const puede = (id: string) => isSelectable(s.players.find((p) => p.id === id)!) && !(live.fueraDelPartido ?? []).includes(id);
  return {
    enCancha: live.onCourt.filter(puede),
    banco: live.squad.filter((id) => !live.onCourt.includes(id) && puede(id)),
  };
}

const jugador = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;

describe('la rotación respeta las posiciones (lo que quedaba del informe de testing)', () => {
  it('"Piernas frescas" no deja un puesto sin cubrir si hay con quién cubrirlo', () => {
    // Primer cuarto jugado; en el descanso el plan manda a los frescos.
    const s = cuarto(hastaElPartido(11));
    const { enCancha, banco } = cancha(s);
    if (enCancha.length < 5 || banco.length < 5) return;
    // Los cinco del banco son los más frescos, pero son dos bases y ningún
    // pívot; el pívot con piernas es un titular. Ingenuamente, "frescos" lo
    // dejaría afuera.
    const posBanco: Position[] = ['Base', 'Base', 'Escolta', 'Alero', 'Ala-Pívot'];
    banco.forEach((id, i) => {
      jugador(s, id).position = posBanco[i] ?? 'Alero';
      s.live!.playerFresh[id] = 95 - i;
    });
    enCancha.forEach((id, i) => {
      jugador(s, id).position = POSICIONES[i];
      s.live!.playerFresh[id] = i === 4 ? 70 : 30;
    });
    const s2 = cuarto(s);
    expect(s2.live!.quarters[1].notes.some((n) => /Piernas frescas/.test(n))).toBe(true);
    const cinco = s2.live!.quarters[1].onCourt!.map((id) => jugador(s2, id));
    expect(posicionesSinCubrir(cinco)).toEqual([]);
    expect(cinco.some((p) => p.id === enCancha[4])).toBe(true);
  });

  it('el DT que lee el juego cambia a un fundido por uno de su puesto; el que no, mete al más fresco y el relato lo dice', () => {
    const conDT = (tactics: number) => {
      const base = cuarto(hastaElPartido(11));
      const profe = base.coachMarket.find((c) => c.profile === 'profe')!;
      const s: GameState = { ...base, coach: { ...profe, tactics, directive: 'ganar' }, live: { ...base.live!, autoRotation: true, plan: 'manual' } };
      const { enCancha, banco } = cancha(s);
      if (enCancha.length < 5 || banco.length < 2) return null;
      // El base en cancha está fundido y es el único base; en el banco hay un
      // base con piernas y un alero todavía más fresco.
      enCancha.forEach((id, i) => {
        jugador(s, id).position = POSICIONES[i];
        s.live!.playerFresh[id] = i === 0 ? 10 : 90;
      });
      banco.forEach((id, i) => {
        jugador(s, id).position = i === 0 ? 'Base' : 'Alero';
        s.live!.playerFresh[id] = i === 0 ? 80 : 95;
      });
      const s2 = cuarto(s);
      return { s2, saliente: enCancha[0], baseDelBanco: banco[0], aleroFresco: banco[1] };
    };

    const lee = conDT(75);
    if (lee) {
      const notas = lee.s2.live!.quarters[1].notes;
      expect(notas.some((n) => /Cambio de .*: entra/.test(n))).toBe(true);
      expect(lee.s2.live!.quarters[1].onCourt).toContain(lee.baseDelBanco);
      expect(lee.s2.live!.quarters[1].onCourt).not.toContain(lee.saliente);
      expect(notas.some((n) => /Quedamos sin base/.test(n))).toBe(false);
    }

    const noLee = conDT(40);
    if (noLee) {
      const notas = noLee.s2.live!.quarters[1].notes;
      expect(noLee.s2.live!.quarters[1].onCourt).toContain(noLee.aleroFresco);
      expect(noLee.s2.live!.quarters[1].onCourt).not.toContain(noLee.saliente);
      expect(notas.some((n) => /Quedamos sin base natural, y a .* no le quita el sueño/.test(n))).toBe(true);
    }
    expect(lee ?? noLee).not.toBeNull();
  });
});

describe('los cambios sin DT contratado (sep 2026)', () => {
  it('el relato dice "Cambio del DT" y "al DT no le quita el sueño", no "de el DT"', () => {
    // El botón "DT" del tablero táctico se ofrece aunque no haya DT: quien
    // cambia es "el DT", y con artículo hay que declinarlo.
    const base = cuarto(hastaElPartido(11));
    const s: GameState = { ...base, coach: null, live: { ...base.live!, autoRotation: true, plan: 'manual' } };
    const { enCancha, banco } = cancha(s);
    if (enCancha.length < 5 || banco.length < 2) return;
    enCancha.forEach((id, i) => {
      jugador(s, id).position = POSICIONES[i];
      s.live!.playerFresh[id] = i === 0 ? 10 : 90;
    });
    banco.forEach((id, i) => {
      jugador(s, id).position = i === 0 ? 'Base' : 'Alero';
      s.live!.playerFresh[id] = i === 0 ? 80 : 95;
    });
    const s2 = cuarto(s);
    const notas = s2.live!.quarters[1].notes;
    expect(notas.some((n) => /^Cambio del DT: entra/.test(n))).toBe(true);
    for (const n of notas) {
      expect(n).not.toMatch(/de el DT|a el DT/);
      expect(n).not.toMatch(/^el DT/);
    }
  });
});

describe('la directiva "repartir" del DT', () => {
  it('mete de a dos a los que no jugaron, y el que lee el juego los cambia por el más jugado de su puesto', () => {
    const base = cuarto(hastaElPartido(11));
    const profe = base.coachMarket.find((c) => c.profile === 'profe')!;
    const s: GameState = {
      ...base,
      coach: { ...profe, tactics: 75, directive: 'repartir' },
      live: { ...base.live!, autoRotation: true, directive: 'repartir', plan: 'manual' },
    };
    const { enCancha, banco } = cancha(s);
    if (enCancha.length < 5 || banco.length < 3) return;
    // El banco espeja los puestos de la cancha: cada frío tiene a quién reemplazar.
    enCancha.forEach((id, i) => {
      jugador(s, id).position = POSICIONES[i];
    });
    banco.forEach((id, i) => {
      jugador(s, id).position = POSICIONES[i % 5];
      s.live!.minutes[id] = 0;
    });
    const s2 = cuarto(s);
    const nota = s2.live!.quarters[1].notes.find((n) => /movió el banco: entran/.test(n));
    expect(nota).toBeDefined();
    expect(nota!.split(' por ').length - 1).toBe(2);
    const cinco = s2.live!.quarters[1].onCourt!.map((id) => jugador(s2, id));
    expect(posicionesSinCubrir(cinco)).toEqual([]);
    expect(banco.slice(0, 2).every((id) => s2.live!.quarters[1].onCourt!.includes(id))).toBe(true);
  });
});

describe('T4 · las otras broncas tienen gatillo', () => {
  /** Tres fechas jugadas, y la historia reescrita como tres derrotas seguidas. */
  function conRachaPerdedora(seed: number): GameState {
    let s = partidaNueva(seed);
    for (let i = 0; i < 3; i++) s = jugarFecha(s);
    const history = s.history.map((m) => ({ ...m, won: false }));
    return { ...s, history, lastMatch: { ...s.lastMatch!, won: false } };
  }

  it('el que paga la cuota y pierde seguido termina quejándose por la plata (en alguna semana)', () => {
    const base = conRachaPerdedora(5);
    const pagan = base.players.filter(
      (p) => !p.leftClub && (p.personality === 'mercenario' || p.personality === 'competitivo' || p.personality === 'protagonista')
    );
    expect(pagan.length).toBeGreaterThan(0);
    let plata = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = structuredClone(base);
      weeklyGrievanceTriggers(s, new Rng(seed));
      if (s.players.some((p) => p.grievance?.cause === 'plata')) plata += 1;
    }
    expect(plata).toBeGreaterThan(0);
  });

  it('con el clima por el piso, el "social" se queja del grupo', () => {
    const base = partidaNueva(5);
    const social = base.players.find((p) => p.personality === 'social');
    if (!social) return;
    base.club.socialClimate = 20;
    let grupo = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = structuredClone(base);
      weeklyGrievanceTriggers(s, new Rng(seed));
      if (s.players.some((p) => p.grievance?.cause === 'grupo')) grupo += 1;
    }
    expect(grupo).toBeGreaterThan(0);
  });

  it('nunca dispara más de una bronca por semana', () => {
    const base = conRachaPerdedora(5);
    base.club.socialClimate = 20;
    for (let seed = 1; seed <= 20; seed++) {
      const s = structuredClone(base);
      const antes = s.players.filter((p) => p.grievance).length;
      weeklyGrievanceTriggers(s, new Rng(seed));
      const despues = s.players.filter((p) => p.grievance).length;
      expect(despues - antes).toBeLessThanOrEqual(1);
    }
  });

  it('el que debe la cuota no dice "pago para perder" ni "yo pago entera" (dic 2026)', () => {
    const base = conRachaPerdedora(5);
    // Todos competitivos, a la mitad le falta pagar hace semanas, y hay un becado.
    const activos = base.players.filter((p) => !p.leftClub);
    activos.forEach((p, i) => {
      p.personality = 'competitivo';
      p.feeStatus = i % 2 === 0 ? 'pendiente' : 'pagada';
      p.weeksUnpaid = i % 2 === 0 ? 3 : 0;
    });
    activos[1].feeStatus = 'beca_parcial';
    const morosos = new Set(activos.filter((p) => p.feeStatus === 'pendiente').map((p) => p.id));
    let deAlDia = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = structuredClone(base);
      weeklyGrievanceTriggers(s, new Rng(seed));
      for (const p of s.players) {
        if (p.grievance?.cause !== 'plata' || base.players.find((b) => b.id === p.id)!.grievance) continue;
        expect(morosos.has(p.id), `${p.name} debe la cuota y se quejó: ${s.news[0]?.text}`).toBe(false);
        deAlDia += 1;
      }
    }
    expect(deAlDia).toBeGreaterThan(0);
  });
});

describe('el banco sugerido cubre los puestos (sep 2026)', () => {
  it('con once para diez lugares, el único recambio de un puesto entra aunque sea el más flojo', async () => {
    const { suggestRotation, suggestStarters, playerEffective } = await import('../src/game/match');
    for (const seed of [1, 5, 9, 21]) {
      const s = partidaNueva(seed);
      const players = s.players.filter((p) => !p.leftClub);
      const starters = suggestStarters(players);
      const startersPos = new Set(players.filter((p) => starters.includes(p.id)).map((p) => p.position));
      // El banco propuesto, con la regla: por cada puesto con recambio disponible, hay uno.
      const bench = suggestRotation(players, starters).map((id) => players.find((p) => p.id === id)!);
      expect(bench.length).toBeLessThanOrEqual(5);
      expect(bench.some((p) => starters.includes(p.id))).toBe(false);
      const disponibles = players.filter((p) => !starters.includes(p.id));
      for (const pos of startersPos) {
        const hayRecambio = disponibles.some((p) => p.position === pos);
        if (hayRecambio) expect(bench.some((p) => p.position === pos)).toBe(true);
      }
      // Y el más flojo del plantel, si es el único de su puesto fuera del quinteto, igual entra.
      const flojo = [...disponibles].sort((a, b) => playerEffective(a) - playerEffective(b))[0];
      const unicoDeSuPuesto = disponibles.filter((p) => p.position === flojo.position).length === 1;
      if (unicoDeSuPuesto) expect(bench.some((p) => p.id === flojo.id)).toBe(true);
    }
  });

  it('un recambio por puesto primero, y los mejores después: nunca dos del mismo puesto antes de cubrir otro con recambio', async () => {
    const { suggestRotation, suggestStarters } = await import('../src/game/match');
    const s = partidaNueva(3);
    const players = s.players.filter((p) => !p.leftClub);
    // Un pívot suplente muy flojo y dos escoltas buenos fuera del quinteto.
    const starters = suggestStarters(players);
    const fuera = players.filter((p) => !starters.includes(p.id));
    const pivots = fuera.filter((p) => p.position === 'Pívot');
    if (pivots.length === 1) {
      pivots[0].technique = 20;
      pivots[0].visibleRating = 20;
      const bench = suggestRotation(players, starters);
      expect(bench).toContain(pivots[0].id);
    }
  });
});

describe('el banco se vuelve a llenar cuando pierde a alguien (sep 2026)', () => {
  it('una baja en el banco después de armarlo trae al que quedaba mirando, sin tocar a los elegidos', async () => {
    const { sanitizeLineup } = await import('../src/game/match');
    let hallado = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let s = resolverEventos(partidaNueva(seed));
      s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      const activos = s.players.filter((p) => !p.leftClub);
      const disponibles = activos.filter((p) => s.callUp.some((c) => c.playerId === p.id && c.status === 'confirmado') && p.status !== 'lesionado');
      // Hace falta alguien que vino y no entró ni en el quinteto ni en el banco.
      const afuera = disponibles.filter((p) => !s.starters.includes(p.id) && !s.rotation.includes(p.id));
      if (afuera.length === 0 || s.rotation.length < 5) continue;
      hallado += 1;
      const clon: GameState = structuredClone(s);
      const baja = clon.rotation[0];
      const c = clon.callUp.find((x) => x.playerId === baja)!;
      c.status = 'ausente';
      const quedan = clon.rotation.slice(1);
      sanitizeLineup(clon);
      expect(clon.rotation).not.toContain(baja);
      for (const id of quedan) expect(clon.rotation).toContain(id);
      expect(clon.rotation.length).toBe(5);
      expect(afuera.map((p) => p.id)).toContain(clon.rotation[4]);
    }
    expect(hallado).toBeGreaterThan(0);
  });

  it('si el banco quedó corto porque vos sacaste a alguien, no se rellena solo', async () => {
    const { sanitizeLineup } = await import('../src/game/match');
    let s = resolverEventos(partidaNueva(2));
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    if (s.rotation.length === 5) {
      const sacado = s.rotation[0];
      s = paso(s, { type: 'TOGGLE_ROTATION', id: sacado });
      expect(s.rotation).not.toContain(sacado);
      const clon: GameState = structuredClone(s);
      sanitizeLineup(clon);
      expect(clon.rotation).toEqual(s.rotation);
    }
  });
});

describe('el quinteto avisa qué titular no tiene recambio en el banco (sep 2026)', () => {
  it('es el titular de un puesto sin nadie del mismo puesto en el banco', async () => {
    const { titularesSinRecambio } = await import('../src/game/match');
    const s = partidaNueva(7);
    const players = s.players.filter((p) => !p.leftClub);
    const [t1, t2, t3, t4, t5, b1, b2, b3, b4, b5, afuera] = players;
    [t1, t2, t3, t4, t5].forEach((p, i) => (p.position = POSICIONES[i]));
    // El banco cubre todo menos el base: dos aleros.
    [b1, b2, b3, b4, b5].forEach((p, i) => (p.position = (['Alero', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'] as Position[])[i]));
    afuera.position = 'Base';
    const starters = [t1, t2, t3, t4, t5].map((p) => p.id);
    const banco = [b1, b2, b3, b4, b5].map((p) => p.id);
    expect(titularesSinRecambio(players, starters, banco).map((p) => p.id)).toEqual([t1.id]);
    // Con un base en el banco, nadie queda sin recambio.
    b3.position = 'Base';
    expect(titularesSinRecambio(players, starters, banco)).toEqual([]);
    // Un titular en la lista del banco no cuenta como recambio de sí mismo.
    expect(titularesSinRecambio(players, starters, [...banco, t1.id])).toEqual([]);
    b3.position = 'Alero';
    expect(titularesSinRecambio(players, starters, [...banco, t1.id]).map((p) => p.id)).toEqual([t1.id]);
  });

  it('con el banco sugerido, sólo queda sin recambio el puesto que no tiene a nadie más en la planilla', async () => {
    const { suggestRotation, suggestStarters, titularesSinRecambio } = await import('../src/game/match');
    for (const seed of [1, 5, 7, 21]) {
      const s = partidaNueva(seed);
      const players = s.players.filter((p) => !p.leftClub);
      const starters = suggestStarters(players);
      const banco = suggestRotation(players, starters);
      for (const t of titularesSinRecambio(players, starters, banco)) {
        expect(players.some((p) => !starters.includes(p.id) && p.position === t.position)).toBe(false);
      }
    }
  });
});

describe('el que llega para el segundo tiempo juega (nov 2026)', () => {
  it('con "Rota solo", entra con los titulares del 3° cuarto por el de su puesto', () => {
    let jugaron = 0;
    let conColega = 0;
    for (let seed = 1; seed <= 30; seed++) {
      let s = resolverEventos(partidaNueva(seed));
      s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      s = paso(s, { type: 'PROCEED_TO_LINEUP' });
      s = paso(s, { type: 'AUTO_LINEUP' });
      const late = s.rotation[0];
      if (!late) continue;
      const pos = s.players.find((p) => p.id === late)!.position;
      // Sólo cuenta si hay un titular de su puesto por el que entrar.
      if (!s.starters.some((id) => s.players.find((p) => p.id === id)!.position === pos)) continue;
      conColega++;
      s = { ...s, callUp: s.callUp.map((c) => (c.playerId === late ? { ...c, lateArrival: true } : c)) };
      s = jugarPartidoEntero(paso(s, { type: 'START_MATCH' }));
      expect(s.live!.quarters[0].onCourt).not.toContain(late);
      if ((s.live!.minutes[late] ?? 0) > 0) jugaron++;
    }
    expect(conColega).toBeGreaterThan(10);
    expect(jugaron).toBe(conColega);
  });
});

describe('una incidencia no frena el plan de cambios (nov 2026)', () => {
  it('sacar al resentido o al de la técnica no es "un cambio a mano": el plan sigue rotando', () => {
    let incidencias = 0;
    for (let seed = 1; seed <= 80; seed++) {
      let s = resolverEventos(partidaNueva(seed));
      s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      s = paso(s, { type: 'PROCEED_TO_LINEUP' });
      s = paso(s, { type: 'AUTO_LINEUP' });
      s = paso(s, { type: 'START_MATCH' });
      let guard = 0;
      while (s.live && !s.live.finished && ++guard < 40) {
        if (s.live.pendingIncident) {
          incidencias++;
          s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
        } else s = paso(s, { type: 'PLAY_QUARTER' });
      }
      if ((s.live!.plan ?? 'manual') !== 'rotar') continue;
      const notas = s.live!.quarters.flatMap((q) => q.notes);
      expect(notas.some((n) => /El plan respeta los cambios que hiciste a mano/.test(n))).toBe(false);
    }
    expect(incidencias).toBeGreaterThan(5);
  });
});

describe('la sugerencia del quinteto respeta la titularidad prometida (P1-18, dic 2026)', () => {
  it('con promesa vigente y disponible, el sugerido arranca aunque haya mejores', () => {
    let probadas = 0;
    for (let seed = 1; seed <= 10; seed++) {
      let s = resolverEventos(partidaNueva(seed));
      s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      s = paso(s, { type: 'PROCEED_TO_LINEUP' });
      if (s.phase !== 'lineup') continue;
      const sinPromesa = suggestStarters(s.players, new Set(s.callUp.filter((c) => c.status !== 'confirmado' || c.lateArrival).map((c) => c.playerId)));
      // El que la sugerencia de siempre deja afuera y vino al partido.
      const relegado = s.callUp.find(
        (c) => c.status === 'confirmado' && !c.lateArrival && !sinPromesa.includes(c.playerId) && isSelectable(s.players.find((p) => p.id === c.playerId)!)
      );
      if (!relegado) continue;
      const p = s.players.find((x) => x.id === relegado.playerId)!;
      s = { ...s, promises: [...s.promises, { playerId: p.id, playerName: p.name, type: 'titularidad', label: 'Titularidad', season: s.seasonNumber }] };
      probadas++;
      expect(suggestStartersFor(s)).toContain(p.id);
      const auto = paso(s, { type: 'AUTO_LINEUP' });
      expect(auto.starters).toContain(p.id);
      expect(auto.starters).toHaveLength(5);
      // Y la pizarra ya no avisa que la promesa queda en el aire.
      expect(lineupPromiseWarnings(auto).some((w) => w.playerId === p.id)).toBe(false);
      // Rota o de otra temporada, no cuenta.
      const rota = { ...s, promises: s.promises.map((pr) => (pr.playerId === p.id ? { ...pr, broken: true } : pr)) };
      expect(suggestStartersFor(rota)).toEqual(sinPromesa);
    }
    expect(probadas).toBeGreaterThan(0);
  });
});

describe('la táctica elegida antes del salto se juega desde el 1er cuarto (P1-03, dic 2026)', () => {
  it('presión y correr antes del salto: el primer tramo ya se juega así', () => {
    let s = hastaElPartido(11);
    expect(s.live!.quarters).toHaveLength(0);
    s = paso(s, { type: 'SET_TACTIC', defense: 'presion', attack: 'correr' });
    if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
    s = paso(s, { type: 'PLAY_TRAMO' });
    const tramo = s.live!.enCurso!.tramos![0];
    expect(tramo.defense).toBe('presion');
    expect(tramo.attack).toBe('correr');
  });
});

describe('el suplementario tiene plan y cierre del DT (dic 2026)', () => {
  /** Partidos que llegan empatados al suplementario, parados en ese descanso. */
  function alSuplementario(dt: boolean, cuantos: number): GameState[] {
    const out: GameState[] = [];
    for (let seed = 1; seed <= 600 && out.length < cuantos; seed++) {
      let s = hastaElPartido(seed);
      if (dt) s = paso(s, { type: 'SET_AUTO_ROTATION', on: true, directive: 'ganar' });
      let guard = 0;
      while (s.live && !s.live.finished && s.live.quarters.length < 4 && ++guard < 40) {
        s = s.live.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : paso(s, { type: 'PLAY_QUARTER' });
      }
      if (s.live && !s.live.finished && s.live.quarters.length === 4 && !s.live.pendingIncident) out.push(s);
    }
    return out;
  }

  it('con "Rota solo", el plan manda a los cerradores para el suplementario', () => {
    const partidos = alSuplementario(false, 3);
    expect(partidos.length).toBeGreaterThan(0);
    for (const s0 of partidos) {
      const plan = planDelProximoCuarto(s0, s0.live!);
      expect(plan).toMatchObject({ qIndex: 4, preset: 'cerradores', frenado: false });
      const s = paso(s0, { type: 'PLAY_TRAMO' });
      if (plan!.five.length === 5) expect([...s.live!.enCurso!.onCourt].sort()).toEqual([...plan!.five].sort());
    }
  });

  it('con el DT al mando, también cierran los cerradores en el suplementario', () => {
    const partidos = alSuplementario(true, 2);
    expect(partidos.length).toBeGreaterThan(0);
    for (const s0 of partidos) {
      const cinco = cincoDelDT(s0, s0.live!)!;
      const s = paso(s0, { type: 'PLAY_TRAMO' });
      expect([...s.live!.enCurso!.onCourt].sort()).toEqual([...cinco].sort());
    }
  });
});
