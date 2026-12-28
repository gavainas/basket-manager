import { describe, expect, it } from 'vitest';
import { playerNotes } from '../src/game/humanState';
import { noEntrena } from '../src/game/promises';
import type { GameState } from '../src/game/types';
import { partidaNueva, paso, resolverEventos } from './jugar';

/**
 * "No entrenar regularmente" (dic 2026): la promesa existía en el mercado y
 * en la Carrera, quedaba anotada y no hacía nada. Ahora el que la tiene no
 * viene a los entrenamientos del club: no suma de ahí, nadie lo anota como
 * faltazo y la ficha lo dice.
 */
function conPromesa(seed = 4): { s: GameState; id: string; name: string } {
  let s = resolverEventos(partidaNueva(seed));
  const p = s.players.find((x) => !x.leftClub && x.status === 'disponible')!;
  s = {
    ...s,
    club: { ...s.club, money: 2000 },
    promises: [...s.promises, { playerId: p.id, playerName: p.name, type: 'sin_entrenar', label: `${p.name}: No entrenar regularmente`, season: s.seasonNumber }],
  };
  return { s, id: p.id, name: p.name };
}

describe('el que arregló no entrenar no viene a entrenar (dic 2026)', () => {
  it('no suma el entrenamiento, no es un faltazo y el resumen lo dice', () => {
    const { s, id, name } = conPromesa();
    expect(noEntrena(s, id)).toBe(true);
    const antes = s.players.find((p) => p.id === id)!;
    let t = paso(s, { type: 'TOGGLE_ACTION', id: 'training' });
    expect(t.actionsChosen).toContain('training');
    t = paso(t, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    const despues = t.players.find((p) => p.id === id)!;
    expect(despues.seasonTrainings).toBe(antes.seasonTrainings);
    expect(despues.technique).toBe(antes.technique);
    const log = t.actionsLog.join(' ');
    expect(log).toContain(`${name} no vino, como arregló al firmar.`);
    expect(log).not.toMatch(new RegExp(`Falt(ó|aron)[^.]*${name.replace(/"/g, '.')}`));
    // Los demás sí entrenaron.
    expect(t.players.filter((p) => p.id !== id && !p.leftClub && p.seasonTrainings > 0).length).toBeGreaterThan(0);
  });

  it('la ficha lo dice como un arreglo, no como "lo tiene anotado"', () => {
    const { s, id } = conPromesa();
    const notas = playerNotes(s, s.players.find((p) => p.id === id)!).map((n) => n.text);
    expect(notas.some((t) => /No viene a entrenar: lo arreglaron al firmar/.test(t))).toBe(true);
    expect(notas.some((t) => /no entrenar regularmente: lo tiene anotado/i.test(t))).toBe(false);
  });

  it('la promesa de otra temporada no cuenta', () => {
    const { s, id } = conPromesa();
    const vieja = { ...s, promises: s.promises.map((pr) => (pr.playerId === id ? { ...pr, season: s.seasonNumber - 1 } : pr)) };
    expect(noEntrena(vieja, id)).toBe(false);
  });
});
