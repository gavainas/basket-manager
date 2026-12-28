import { describe, expect, it } from 'vitest';
import { advancePlayoffs } from '../src/game/playoffs';
import { Rng } from '../src/game/rng';
import type { GameState, Grievance } from '../src/game/types';
import { partidaNueva } from './jugar';

/**
 * Salir campeón alivia la bronca por minutos (dic 2026): el que se quejaba
 * de jugar poco levanta la copa con el grupo y lo de los minutos pesa menos.
 * Las otras broncas (la plata, la promesa rota) siguen.
 */
function finalJugada(ganador: 'club' | 'r1'): GameState {
  const s = partidaNueva(3);
  const L = s.seasonLength;
  s.week = L + 3;
  const rival = s.rivals[0]?.id ?? 'r1';
  const otro = s.rivals[1]?.id ?? 'r2';
  const tercero = s.rivals[2]?.id ?? 'r3';
  const cuarto = s.rivals[3]?.id ?? 'r4';
  s.playoffs = {
    qualified: true,
    userCup: 'oro',
    champions: {},
    ties: [
      { id: 'oro_final', cup: 'oro', round: 'final', week: L + 2, homeId: 'club', awayId: rival, isUserMatch: true, winnerId: ganador === 'club' ? 'club' : rival, scoreHome: 70, scoreAway: 60 },
      { id: 'plata_final', cup: 'plata', round: 'final', week: L + 2, homeId: otro, awayId: tercero, isUserMatch: false, winnerId: otro, scoreHome: 70, scoreAway: 60 },
      { id: 'oro_sf', cup: 'oro', round: 'semifinal', week: L + 1, homeId: 'club', awayId: cuarto, isUserMatch: true, winnerId: 'club', scoreHome: 70, scoreAway: 60 },
    ],
  };
  const g = (cause: Grievance['cause'], level: number): Grievance => ({ cause, level, hits: level, season: s.seasonNumber, sinceWeek: 2, lastHitWeek: L });
  const [a, b, c] = s.players.filter((p) => !p.leftClub);
  a.grievance = g('minutos', 2);
  b.grievance = g('minutos', 1);
  c.grievance = g('plata', 2);
  return s;
}

describe('la copa alivia la bronca por minutos (dic 2026)', () => {
  it('campeones: la bronca por minutos baja un escalón y la molestia se apaga; la de plata sigue', () => {
    const s = finalJugada('club');
    const [a, b, c] = s.players.filter((p) => !p.leftClub).map((p) => p.id);
    advancePlayoffs(s, new Rng(1));
    expect(s.playoffs!.champions.oro).toBe('club');
    const by = (id: string) => s.players.find((p) => p.id === id)!;
    expect(by(a).grievance?.level).toBe(1);
    expect(by(b).grievance ?? null).toBeNull();
    expect(by(c).grievance?.level).toBe(2);
    expect(by(a).timeline.some((e) => /Con la copa en la mano/.test(e.text))).toBe(true);
  });

  it('perder la final no alivia nada', () => {
    const s = finalJugada('r1');
    const [a, b] = s.players.filter((p) => !p.leftClub).map((p) => p.id);
    advancePlayoffs(s, new Rng(1));
    expect(s.players.find((p) => p.id === a)!.grievance?.level).toBe(2);
    expect(s.players.find((p) => p.id === b)!.grievance?.level).toBe(1);
  });
});
