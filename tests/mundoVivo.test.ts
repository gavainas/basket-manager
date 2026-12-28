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
import { jugarTemporada, partidaNueva, paso } from './jugar';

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
