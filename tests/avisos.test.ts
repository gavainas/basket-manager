import { describe, expect, it } from 'vitest';
import { objectiveStatus } from '../src/game/objectives';
import type { GameState } from '../src/game/types';
import { watchItems } from '../src/ui/watch';
import { partidaNueva } from './jugar';

/** El club con un récord dado y en la fecha que sigue, con un solo encargo de victorias. */
function con(wins: number, losses: number, target: number): GameState {
  const s = partidaNueva(3);
  return {
    ...s,
    week: wins + losses + 1,
    objectives: [{ id: 'wins', label: `Ganar al menos ${target} partidos`, target }],
    standings: s.standings.map((r) => (r.teamId === 'club' ? { ...r, wins, losses } : r)),
  };
}

const delEncargo = (s: GameState) => watchItems(s).filter((w) => w.tile === 'objetivos').map((w) => w.text);

describe('el encargo de victorias cuenta la copa, y el Tablero no dice "viene flojo" del que ya no se cumple (dic 2026)', () => {
  it('con 3 de 5 y una fecha por jugar no está perdido: la semifinal y la final también cuentan', () => {
    const s = con(3, 5, 5);
    expect(s.week).toBe(9);
    expect(objectiveStatus(s, s.objectives[0], false)).not.toBe('fallado');
    expect(delEncargo(s).join(' ')).not.toMatch(/perdido/);
  });

  it('con 1 de 5 y una fecha por jugar ya no se llega: lo da por perdido, no "viene flojo"', () => {
    const s = con(1, 7, 5);
    expect(objectiveStatus(s, s.objectives[0], false)).toBe('fallado');
    const [texto] = delEncargo(s);
    expect(texto).toMatch(/ya lo da por perdido/);
    expect(texto).not.toMatch(/viene flojo/);
  });

  it('el que todavía se puede sigue avisando "viene flojo"', () => {
    // En el código de hoy "Ganar al menos N" no tiene "en riesgo" (lo suma el PR #60):
    // se prueba con el de la caja, que sí lo tiene.
    const s = con(0, 4, 3);
    s.objectives = [{ id: 'money', label: 'Cerrar la temporada con al menos $99999 en caja', target: 99999 }];
    expect(objectiveStatus(s, s.objectives[0], false)).toBe('en_riesgo');
    const [texto] = delEncargo(s);
    expect(texto).toMatch(/viene flojo/);
    expect(texto).not.toMatch(/perdido/);
  });
});
