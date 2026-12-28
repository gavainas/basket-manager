import { describe, expect, it } from 'vitest';
import { getAction } from '../src/game/actions';
import { BALANCE } from '../src/game/balance';
import { createPreseasonNewGame } from '../src/game/preseason';
import { amigosDe, eraQuerido, esMarginal, fichasOcupadas, liberarJugador, plantelCompleto, puedeLiberar, TOPE_PLANTEL } from '../src/game/plantel';
import { salidasDeLaTemporada } from '../src/game/timeline';
import { createRecruit } from '../src/data/recruits';
import { rollEvent } from '../src/game/events';
import { Rng } from '../src/game/rng';
import type { GameState } from '../src/game/types';
import { partidaNueva, paso, resolverEventos } from './jugar';

/**
 * El tope de plantel y la baja (P0-04 / D-05, dic 2026): un tope (15) que
 * respetan Reclutar, el mercado y la libreta; y la baja desde la ficha.
 */
function llenarHasta(s: GameState, n: number, seed = 9): GameState {
  const t = structuredClone(s);
  const rng = new Rng(seed);
  while (fichasOcupadas(t) < n) {
    const r = createRecruit(rng, { season: t.seasonNumber, taken: t.players.map((p) => p.name) });
    t.players.push(r);
    if (t.preseason) t.preseason.continuity[r.id] = 'confirmado';
  }
  return t;
}

function enSemana(seed = 3): GameState {
  return resolverEventos(partidaNueva(seed));
}

function enPretemporada(seed = 5): GameState {
  return paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(seed) });
}

describe('el tope de plantel es uno solo: 15 (dic 2026)', () => {
  it('el tope sale de balance', () => {
    expect(TOPE_PLANTEL).toBe(BALANCE.topePlantel);
    expect(TOPE_PLANTEL).toBe(15);
  });

  it('Reclutar no se puede con 15, y lo dice', () => {
    const s = llenarHasta({ ...enSemana(), club: { ...enSemana().club, money: 5000 } }, 15);
    const recruit = getAction('recruit');
    const r = recruit.available(s);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/El plantel está completo: 15/);
    const con14 = llenarHasta({ ...enSemana(), club: { ...enSemana().club, money: 5000 } }, 14);
    if (fichasOcupadas(con14) === 14) expect(recruit.available(con14).ok).toBe(true);
  });

  it('en el mercado, con 15 no se llama a nadie y la gestión no se gasta', () => {
    const s = llenarHasta(enPretemporada(), 15);
    const mp = s.preseason!.market.find((m) => m.status === 'disponible')!;
    const t = paso(s, { type: 'PS_OPEN_NEGOTIATION', id: mp.id, isMarket: true });
    expect(t.preseason!.negotiation).toBeNull();
    expect(t.preseason!.gestionesLeft).toBe(s.preseason!.gestionesLeft);
    expect(t.preseason!.actionOutcome).toMatch(/El plantel está completo: 15/);
    expect(t.players.length).toBe(s.players.length);
  });

  it('con 14, el que viene con un amigo no entra (serían 16); sin el amigo, sí', () => {
    const base = llenarHasta(enPretemporada(), 14);
    const ps = base.preseason!;
    const mp = ps.market.find((m) => m.status === 'disponible')!;
    const conAmigo: GameState = {
      ...base,
      club: { ...base.club, money: 9999 },
      preseason: { ...ps, gestionesLeft: 3, market: ps.market.map((m) => (m.id === mp.id ? { ...m, demand: 'amigo' as const } : m)) },
    };
    let t = paso(conAmigo, { type: 'PS_OPEN_NEGOTIATION', id: mp.id, isMarket: true });
    expect(t.preseason!.negotiation?.targetId).toBe(mp.id);
    t = paso(t, { type: 'PS_NEGOTIATE', decision: 'accept' });
    expect(t.preseason!.actionOutcome).toMatch(/el tope es 15/);
    expect(fichasOcupadas(t)).toBe(14);
  });

  it('jugando el mercado a lo bruto nunca se pasa de 15', () => {
    let s: GameState = { ...enPretemporada(7), club: { ...enPretemporada(7).club, money: 99999 } };
    for (let vuelta = 0; vuelta < 6 && s.phase === 'preseason'; vuelta++) {
      for (const mp of s.preseason!.market.filter((m) => m.status === 'disponible')) {
        s = { ...s, preseason: { ...s.preseason!, gestionesLeft: 3, negotiation: null } };
        s = paso(s, { type: 'PS_OPEN_NEGOTIATION', id: mp.id, isMarket: true });
        if (s.preseason!.negotiation) s = paso(s, { type: 'PS_NEGOTIATE', decision: 'accept' });
        if (s.preseason!.negotiation) s = paso(s, { type: 'PS_NEGOTIATE', decision: 'later' });
        expect(fichasOcupadas(s)).toBeLessThanOrEqual(15);
      }
    }
    expect(plantelCompleto(s)).not.toBeNull();
  });
});

describe('darle la baja a un jugador (dic 2026)', () => {
  it('en la semana: deja el club como baja, sale del quinteto y no cuenta como "se fue"', () => {
    let s = enSemana();
    const p = s.players.find((x) => !x.leftClub && s.coach?.playerId !== x.id)!;
    s = { ...s, starters: [p.id, ...s.starters.filter((id) => id !== p.id)].slice(0, 5), rotation: s.rotation.filter((id) => id !== p.id) };
    const t = paso(s, { type: 'RELEASE_PLAYER', playerId: p.id });
    const q = t.players.find((x) => x.id === p.id)!;
    expect(q.leftClub).toBe(true);
    expect(q.salida?.como).toBe('baja');
    expect(t.starters).not.toContain(p.id);
    expect(t.playersLeftCount).toBe(s.playersLeftCount);
    expect(salidasDeLaTemporada(t).deBaja.map((x) => x.id)).toEqual([p.id]);
    expect(salidasDeLaTemporada(t).seFueron).toHaveLength(0);
    expect(q.timeline.at(-1)?.text).toMatch(/Le diste la baja/);
  });

  it('el querido duele: sus amigos se bajonean y el clima baja', () => {
    const s = enSemana();
    // Un veterano de varias temporadas, con amigos.
    const p = s.players.find((x) => !x.leftClub && amigosDe(s, x).length > 0)!;
    const armado: GameState = { ...s, seasonNumber: p.joinedSeason + 2 };
    expect(eraQuerido(armado, p)).toBe(true);
    const amigos = amigosDe(armado, p).map((a) => a.id);
    const t = paso(armado, { type: 'RELEASE_PLAYER', playerId: p.id });
    for (const id of amigos) {
      const antes = armado.players.find((x) => x.id === id)!.motivation;
      expect(t.players.find((x) => x.id === id)!.motivation).toBeLessThan(antes);
    }
    expect(t.club.socialClimate).toBe(Math.max(0, armado.club.socialClimate - 3));
  });

  it('el recién llegado sin amigos no le mueve un pelo a nadie', () => {
    const s = llenarHasta(enSemana(), fichasOcupadas(enSemana()) + 1, 21);
    const nuevo = s.players[s.players.length - 1];
    const sinAmigos: GameState = { ...s, players: s.players.map((x) => (x.id === nuevo.id ? { ...x, social: 5, personality: 'cumplidor' as const } : x)) };
    const p = sinAmigos.players.find((x) => x.id === nuevo.id)!;
    expect(esMarginal(sinAmigos, p)).toBe(true);
    const t = liberarJugador(sinAmigos, p.id);
    expect(t.club.socialClimate).toBe(sinAmigos.club.socialClimate);
    for (const x of t.players.filter((y) => y.id !== p.id)) {
      expect(x.motivation).toBe(sinAmigos.players.find((y) => y.id === x.id)!.motivation);
    }
  });

  it('no se puede dejar al plantel por debajo del mínimo, ni con el partido encima', () => {
    const s = enSemana();
    const activos = s.players.filter((x) => !x.leftClub);
    const justo: GameState = { ...s, players: s.players.map((x) => (activos.indexOf(x) >= BALANCE.preseason.minPlayers ? { ...x, leftClub: true } : x)) };
    expect(fichasOcupadas(justo)).toBe(BALANCE.preseason.minPlayers);
    const id = justo.players.find((x) => !x.leftClub && justo.coach?.playerId !== x.id)!.id;
    expect(puedeLiberar(justo, id).ok).toBe(false);
    expect(puedeLiberar(justo, id).reason).toMatch(/menos de 8/);
    expect(paso(justo, { type: 'RELEASE_PLAYER', playerId: id })).toBe(justo);
    const enPartido: GameState = { ...s, phase: 'lineup' };
    expect(puedeLiberar(enPartido, id).ok).toBe(false);
  });

  it('en la pretemporada también, y libera la ficha para el mercado', () => {
    const s = llenarHasta(enPretemporada(), 15);
    expect(plantelCompleto(s)).not.toBeNull();
    const p = s.players.find((x) => !x.leftClub && s.preseason!.continuity[x.id] !== 'retirado')!;
    const t = paso(s, { type: 'RELEASE_PLAYER', playerId: p.id });
    expect(t.players.find((x) => x.id === p.id)!.salida).toMatchObject({ como: 'baja', week: 0 });
    expect(plantelCompleto(t)).toBeNull();
    expect(t.preseason!.continuity[p.id]).toBeUndefined();
  });
});

describe('con el plantel en el tope, los eventos no suman a nadie (dic 2026)', () => {
  it('en 400 sorteos con 15 fichas no sale ningún evento que traiga un jugador', () => {
    const s = llenarHasta(enSemana(), TOPE_PLANTEL);
    const suman = new Set(['amigo_talentoso', 'sobrino_socio', 'libreta_vuelve', 'prueba_jugador', 'figura_rival_libre', 'sponsor_hijo']);
    for (let seed = 1; seed <= 400; seed++) {
      const e = rollEvent(s, new Rng(seed));
      if (e) expect(suman.has(e.defId)).toBe(false);
    }
    // Con lugar en el plantel, sí salen.
    const conLugar = enSemana();
    let salen = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const e = rollEvent(conLugar, new Rng(seed));
      if (e && suman.has(e.defId)) salen++;
    }
    expect(salen).toBeGreaterThan(0);
  });
});
