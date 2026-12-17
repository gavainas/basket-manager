import { describe, expect, it } from 'vitest';
import { midSeasonObjectiveCheck, objectiveStatus } from '../src/game/objectives';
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

describe('el encargo de asados también cuenta las semanas de copa (dic 2026)', () => {
  const asados = { id: 'asados', label: 'Juntar al plantel: 2 asados con más de la mitad del grupo', target: 2 };
  it('en la fecha 9 sin asados, todavía se puede: en riesgo, no perdido', () => {
    const s = { ...con(3, 5, 5), objectives: [asados], asadoHistory: [] };
    expect(objectiveStatus(s, asados, false)).toBe('en_riesgo');
  });
  it('con cuatro por hacer en la fecha 9 ya no entran ni con la copa: perdido', () => {
    // Una semana de fase regular y dos de copa: tres asados como mucho.
    const cuatro = { ...asados, label: 'Juntar al plantel: 4 asados con más de la mitad del grupo', target: 4 };
    const tres = { ...cuatro, target: 3 };
    const s = { ...con(3, 5, 5), objectives: [cuatro], asadoHistory: [] };
    expect(objectiveStatus(s, tres, false)).toBe('en_riesgo');
    expect(objectiveStatus(s, cuatro, false)).toBe('fallado');
  });
});

describe('la visita de mitad de temporada separa lo flojo de lo perdido (dic 2026)', () => {
  it('"Que no se vaya ningún jugador" con uno que se fue ya no se cumple; no "viene flojo"', () => {
    const s = structuredClone(partidaNueva(21));
    s.week = 5;
    s.playersLeftCount = 1;
    s.news = [];
    s.objectives = [
      { id: 'retention', label: 'Que no se vaya ningún jugador', target: 0 },
      { id: 'climate', label: 'Mantener el ambiente social en 99 o más', target: 99 },
    ];
    midSeasonObjectiveCheck(s);
    const texto = s.news[0].text;
    expect(texto).toContain('"Mantener el ambiente social en 99 o más" viene flojo');
    expect(texto).toContain('"Que no se vaya ningún jugador" ya no se cumple');
    expect(texto).not.toMatch(/ningún jugador" viene flojo/);
    const hito = s.clubTimeline.find((e) => /a mitad de temporada/.test(e.text))!;
    expect(hito.text).toContain('ya perdido "Que no se vaya ningún jugador"');
  });
});
