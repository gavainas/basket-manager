// El mundo vivo (dic 2026): las decisiones que Gabi dejó en nuestra cancha
// ("hacé las que entiendas que son mejores para que el juego se sienta real y
// el mundo esté vivo"). Cada regla, con su test.
import { describe, expect, it } from 'vitest';
import { getEvent } from '../src/game/events';
import { loreOf } from '../src/data/clubLore';
import { buildWorld, userFixtureOfWeek } from '../src/game/world';
import { scheduleFor, semillaDelFixture } from '../src/game/pyramid';
import { SCHEDULE_ORDER } from '../src/data/rivals';
import { Rng } from '../src/game/rng';
import type { GameState } from '../src/game/types';
import { resolveIncident, rollRefIncident } from '../src/game/narrative';
import { refereeOfWeek } from '../src/game/leagueLife';
import { jugarTemporada, partidaNueva, paso, resolverEventos } from './jugar';

describe('el clásico del barrio existe en la Partida directa (dic 2026)', () => {
  it('Bohemios del Parque es de Parque Batlle, como el club', () => {
    expect(loreOf('Bohemios del Parque')?.barrio).toBe('Parque Batlle');
  });

  it('la semana que Bohemios viene a nuestro gimnasio, el clásico se puede dar', () => {
    const ev = getEvent('clasico_barrio');
    let semanas = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const base = partidaNueva(seed);
      const bohemios = base.rivals.find((r) => r.name === 'Bohemios del Parque')!;
      const w = base.schedule.indexOf(bohemios.id) + 1;
      if (userFixtureOfWeek(base.world, w)?.venueId !== 'vn_user') continue;
      semanas++;
      expect(ev.canFire({ ...base, week: w })).toBe(true);
      // Y ninguna otra semana: es contra el vecino, y en casa.
      for (let o = 1; o <= base.seasonLength; o++) if (o !== w) expect(ev.canFire({ ...base, week: o })).toBe(false);
    }
    expect(semanas).toBeGreaterThan(0);
  });
});

describe('cada partida tiene su mundo (P1-17, dic 2026)', () => {
  it('el fixture cambia de una partida a otra, y con la misma semilla es el mismo', () => {
    const primeros = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const s = partidaNueva(seed);
      expect(partidaNueva(seed).schedule).toEqual(s.schedule);
      expect(s.worldSeed).toBe(seed);
      primeros.add(s.schedule[0]);
    }
    // Antes, las veinte arrancaban contra Unión Vecinal.
    expect(primeros.size).toBeGreaterThan(2);
  });

  it('arranca accesible y termina bravo: el primero de la mitad floja, los dos últimos los más fuertes', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = partidaNueva(seed);
      const porFuerza = [...s.rivals].sort((a, b) => a.strength - b.strength).map((r) => r.id);
      expect([...s.schedule].sort()).toEqual([...porFuerza].sort());
      expect(porFuerza.slice(0, 5)).toContain(s.schedule[0]);
      expect([...s.schedule.slice(-2)].sort()).toEqual([...porFuerza.slice(-2)].sort());
    }
  });

  it('un save de antes conserva el fixture de la temporada en juego, y el verano le da el suyo', () => {
    const base = partidaNueva(6);
    // Un save de antes: el orden histórico, con su mundo armado con ese orden.
    const viejo: GameState = { ...base, worldSeed: undefined, schedule: SCHEDULE_ORDER };
    viejo.world = buildWorld(viejo, new Rng(1));
    const cargado = paso(null as unknown as GameState, { type: 'LOAD', state: viejo });
    expect(cargado.schedule).toEqual(SCHEDULE_ORDER);
    expect(cargado.world.fixtures).toEqual(viejo.world.fixtures);
    const fin = jugarTemporada(cargado);
    expect(fin.phase).toBe('seasonEnd');
    const verano = paso(fin, { type: 'NEW_SEASON' });
    expect(verano.worldSeed).toBe(fin.seed);
    expect(verano.schedule).toEqual(scheduleFor(verano.rivals, semillaDelFixture(fin.seed, 2, verano.divisionId)));
  });

  it('los delegados no votan igual en todas las partidas', () => {
    const ev = getEvent('asamblea_liga');
    const salidas = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const s = { ...partidaNueva(seed), week: 4 };
      salidas.add(ev.resolve(structuredClone(s), { defId: 'asamblea_liga' }, 0, new Rng(1)));
    }
    expect(salidas.size).toBeGreaterThan(1);
    // Y la misma partida vota igual si se relee.
    const s = { ...partidaNueva(3), week: 4 };
    expect(ev.resolve(structuredClone(s), { defId: 'asamblea_liga' }, 0, new Rng(1))).toBe(ev.resolve(structuredClone(s), { defId: 'asamblea_liga' }, 0, new Rng(1)));
  });
});

describe('lo que se arregla con el juez de la fecha se cumple en el partido (dic 2026)', () => {
  function enElPartido(seed = 11): GameState {
    let s = resolverEventos(partidaNueva(seed));
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    s = paso(s, { type: 'AUTO_LINEUP' });
    s = paso(s, { type: 'START_MATCH' });
    // Todos los de la cancha, calentones; el juez, de los que sacan la técnica fácil.
    for (const id of s.live!.onCourt) s.players.find((p) => p.id === id)!.personality = 'competitivo';
    return { ...s, live: { ...s.live!, refStyle: 'estricto', pendingIncident: null } };
  }

  /** Sortea muchas incidencias del 2° cuarto y cuenta técnicas (las de todos y las del callado). */
  function sortear(s: GameState, callado: string, n = 250): { tecnicas: number; delCallado: number; roces: number } {
    let tecnicas = 0, delCallado = 0, roces = 0;
    for (let seed = 1; seed <= n; seed++) {
      const c = structuredClone(s);
      const live = c.live!;
      const onCourt = live.onCourt.map((id) => c.players.find((p) => p.id === id)!);
      rollRefIncident(c, live, onCourt, 1, new Rng(seed));
      const inc = live.pendingIncident;
      if (inc?.kind === 'tecnica') tecnicas++;
      if ((live.tecnicasHoy ?? []).includes(callado)) delCallado++;
      if (inc?.kind === 'roce' && inc.playerId === callado) roces++;
    }
    return { tecnicas, delCallado, roces };
  }

  it('"ni una palabra con el juez": ese partido no se come una técnica ni se cruza con nadie', () => {
    const s = enElPartido();
    const callado = s.live!.onCourt[0];
    const sinArreglo = sortear(s, callado);
    expect(sinArreglo.delCallado).toBeGreaterThan(0);
    const conArreglo = sortear({ ...s, juezDeLaFecha: { season: s.seasonNumber, week: s.week, bocaCerrada: callado } }, callado);
    expect(conArreglo.delCallado).toBe(0);
    expect(conArreglo.roces).toBe(0);
    // Los demás siguen protestando: la técnica sale igual, para otro.
    expect(conArreglo.tecnicas).toBeGreaterThan(0);
    // La fecha siguiente ya no vale.
    const otraFecha = sortear({ ...s, juezDeLaFecha: { season: s.seasonNumber, week: s.week - 1, bocaCerrada: callado } }, callado);
    expect(otraFecha.delCallado).toBeGreaterThan(0);
  });

  it('el que prometió callarse tampoco es "el que más gritaba" cuando se respalda la protesta', () => {
    const s = enElPartido();
    const callado = s.live!.onCourt[0];
    const base: GameState = {
      ...s,
      juezDeLaFecha: { season: s.seasonNumber, week: s.week, bocaCerrada: callado },
      live: { ...s.live!, pendingIncident: { kind: 'falta_dudosa', text: 'prueba', options: [] } },
    };
    for (let seed = 1; seed <= 60; seed++) {
      const r = resolveIncident(base, 1, new Rng(seed));
      expect(r.live!.tecnicasHoy ?? []).not.toContain(callado);
    }
  });

  it('saludar al juez baja las técnicas de ese partido', () => {
    const s = enElPartido();
    const callado = s.live!.onCourt[0];
    const sinSaludo = sortear(s, callado, 400);
    const conSaludo = sortear({ ...s, juezDeLaFecha: { season: s.seasonNumber, week: s.week, saludo: true } }, callado, 400);
    expect(conSaludo.tecnicas).toBeLessThan(sinSaludo.tecnicas * 0.8);
    expect(conSaludo.tecnicas).toBeGreaterThan(0);
  });

  it('el evento deja anotado el arreglo para esta fecha', () => {
    const ev = getEvent('arbitro_de_la_fecha');
    const s = partidaNueva(4);
    const p = s.players[0];
    const callado = structuredClone(s);
    ev.resolve(callado, { defId: 'arbitro_de_la_fecha', playerId: p.id }, 0, new Rng(1));
    expect(callado.juezDeLaFecha).toEqual({ season: s.seasonNumber, week: s.week, bocaCerrada: p.id });
    const saludo = structuredClone(s);
    ev.resolve(saludo, { defId: 'arbitro_de_la_fecha', playerId: p.id }, 2, new Rng(1));
    expect(saludo.juezDeLaFecha).toEqual({ season: s.seasonNumber, week: s.week, saludo: true });
  });
});

describe('los árbitros pagos sacan al casero (dic 2026)', () => {
  it('desde la fecha que sigue a la asamblea y hasta el fin de la temporada, el casero no dirige', () => {
    const base = partidaNueva(2);
    let caseroSin = 0;
    for (let season = 1; season <= 12; season++) {
      for (let week = 1; week <= 11; week++) {
        const sin = { ...base, seasonNumber: season, week };
        if (refereeOfWeek(sin).style === 'casero') caseroSin++;
        const pagos = { ...sin, arbitrosPagos: { season, desde: 4 } };
        if (week >= 4) expect(refereeOfWeek(pagos).style).not.toBe('casero');
        else expect(refereeOfWeek(pagos)).toEqual(refereeOfWeek(sin));
        // La temporada siguiente vuelve el sorteo de siempre.
        expect(refereeOfWeek({ ...sin, arbitrosPagos: { season: season - 1, desde: 1 } })).toEqual(refereeOfWeek(sin));
      }
    }
    expect(caseroSin).toBeGreaterThan(0);
  });

  it('si la moción sale en la asamblea, queda anotada desde la fecha siguiente', () => {
    const ev = getEvent('asamblea_liga');
    let salio = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = structuredClone({ ...partidaNueva(seed), week: 4 });
      const texto = ev.resolve(s, { defId: 'asamblea_liga' }, 1, new Rng(1));
      if (!/cuota extra para los árbitros/.test(texto)) {
        expect(s.arbitrosPagos).toBeUndefined();
        continue;
      }
      salio++;
      expect(s.arbitrosPagos).toEqual({ season: s.seasonNumber, desde: 5 });
      expect(texto).toMatch(/Cacho Ferreira no dirige más/);
    }
    expect(salio).toBeGreaterThan(0);
  });
});
