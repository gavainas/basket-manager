import { describe, expect, it } from 'vitest';
import { activePlayers } from '../src/game/match';
import type { GameState } from '../src/game/types';
import { jugarTemporada, partidaNueva, paso } from './jugar';

/**
 * "Lo que pasó en la pretemporada" fecha cada renglón con su semana (dic 2026):
 * en la T2 convivían "S1: Los años pesan…" y "El título pesa…" o "X no se
 * olvidó de los minutos…" sin semana, porque el cierre del verano los escribía
 * sin pasar por `psLog`.
 */
describe('el diario de la pretemporada lleva la semana en cada renglón (dic 2026)', () => {
  it('también los de la bronca y el título que arma el verano', () => {
    const arranque = partidaNueva(9);
    const fin = jugarTemporada({ ...arranque, club: { ...arranque.club, money: 3000 } });
    const conBronca: GameState = structuredClone(fin);
    const p = activePlayers(conBronca.players)[0];
    p.grievance = { cause: 'minutos', level: 3, hits: 4, season: fin.seasonNumber, sinceWeek: 3, lastHitWeek: fin.seasonLength };
    p.grudge = null;
    let renglones = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const log = paso({ ...conBronca, seed }, { type: 'NEW_SEASON' }).preseason!.log;
      renglones += log.length;
      for (const l of log) {
        expect(l).toMatch(/^S\d+: \S/);
      }
    }
    expect(renglones).toBeGreaterThan(10);
  });
});
