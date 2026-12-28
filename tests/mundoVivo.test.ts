// El mundo vivo (dic 2026): las decisiones que Gabi dejó en nuestra cancha
// ("hacé las que entiendas que son mejores para que el juego se sienta real y
// el mundo esté vivo"). Cada regla, con su test.
import { describe, expect, it } from 'vitest';
import { getEvent } from '../src/game/events';
import { loreOf } from '../src/data/clubLore';
import { userFixtureOfWeek } from '../src/game/world';
import { partidaNueva } from './jugar';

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
