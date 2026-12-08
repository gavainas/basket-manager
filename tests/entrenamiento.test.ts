import { describe, expect, it } from 'vitest';
import { getAction } from '../src/game/actions';
import { Rng } from '../src/game/rng';
import { createNewGame } from '../src/game/week';

describe('el entrenamiento muestra su efecto (P0-17, dic 2026)', () => {
  it('el que mejora la técnica se nombra en el desenlace y queda en su ficha', () => {
    let vistos = 0;
    for (let seed = 1; seed <= 40 && vistos < 3; seed++) {
      const s = createNewGame(seed);
      // Todos jóvenes y comprometidos: los que más chances tienen de crecer.
      for (const p of s.players) {
        p.age = 21;
        p.commitment = 80;
        p.personality = 'cumplidor';
      }
      const antes = new Map(s.players.map((p) => [p.id, p.technique]));
      const texto = getAction('training').apply(s, new Rng(seed));
      const mejoraron = s.players.filter((p) => p.technique > antes.get(p.id)!);
      if (mejoraron.length === 0) {
        expect(texto).not.toMatch(/técnica/);
        continue;
      }
      vistos++;
      for (const p of mejoraron) {
        expect(texto).toContain(p.name);
        expect(p.timeline.some((e) => e.week === s.week && e.text === 'Mejoró la técnica en el entrenamiento.')).toBe(true);
        expect(p.techniqueGain).toBeGreaterThan(0);
      }
      expect(texto).toMatch(mejoraron.length === 1 ? /se vio mejor con la pelota: mejoró su técnica/ : /se vieron mejor con la pelota: mejoraron su técnica/);
      // Los que no mejoraron no aparecen como si lo hubieran hecho.
      for (const p of s.players.filter((x) => !mejoraron.includes(x))) {
        expect(p.timeline.some((e) => e.text === 'Mejoró la técnica en el entrenamiento.')).toBe(false);
      }
    }
    expect(vistos).toBeGreaterThan(0);
  });
});
