// El pronóstico del Quinteto y las claves del informe con el mismo modelo que
// el motor (P0-13, dic 2026). Lo que el Quinteto promete antes del salto es la
// cuenta con que se juega, y el informe no dice "nivel a favor" si no lo hubo.
import { describe, expect, it } from 'vitest';
import { fuerzaPrevia } from '../src/game/match';
import { rivalDifficulty } from '../src/ui/helpers';
import type { GameState } from '../src/game/types';
import { jugarPartidoEntero, partidaNueva, paso, resolverEventos } from './jugar';

function hastaElQuinteto(seed: number): GameState {
  let s = resolverEventos(partidaNueva(seed));
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = paso(s, { type: 'PROCEED_TO_LINEUP' });
  return paso(s, { type: 'AUTO_LINEUP' });
}

describe('el pronóstico dice lo que va a jugar el motor (P0-13)', () => {
  it('la fuerza del Quinteto es la del salto: nuestra igual o casi, y la misma etiqueta casi siempre', () => {
    let iguales = 0;
    const N = 30;
    for (let seed = 1; seed <= N; seed++) {
      const q = hastaElQuinteto(seed);
      const enJuego = paso(q, { type: 'START_MATCH' });
      if (!enJuego.live) continue;
      const rival = q.rivals.find((r) => r.id === enJuego.live!.rivalId)!;
      const antes = fuerzaPrevia(q, q.starters, rival);
      const salto = enJuego.live.fuerzaAlSalto!;
      // Nuestra fuerza: los mismos cinco con las mismas piernas.
      expect(Math.abs(antes.nuestra - salto.nuestra), `semilla ${seed}`).toBeLessThanOrEqual(2);
      // La del rival cambia sólo por su convocatoria del día, que se sortea
      // al salto (la Previa la cuenta): sin ella, es la misma cuenta.
      const mod = enJuego.live.rivalSquad?.mod ?? 1;
      expect(Math.abs(antes.rival * mod - salto.rival), `semilla ${seed}`).toBeLessThanOrEqual(1.5);
      if (rivalDifficulty(rival, antes).label === rivalDifficulty(rival, salto).label) iguales++;
    }
    // Y la etiqueta se sostiene la mayoría de las veces.
    expect(iguales).toBeGreaterThanOrEqual(N * 0.6);
  });

  it('el informe no dice "nivel a favor" ni "superior en los papeles" contra lo que midió el motor', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const jugado = jugarPartidoEntero(paso(hastaElQuinteto(seed), { type: 'START_MATCH' }));
      const f = jugado.live?.fuerzaAlSalto;
      if (!f) continue;
      const reasons = paso(jugado, { type: 'FINISH_MATCH' }).lastMatch!.reasons;
      const gap = f.nuestra - f.rival;
      if (reasons.includes('La diferencia de nivel estuvo a favor nuestro.')) expect(gap, `semilla ${seed}`).toBeGreaterThan(7);
      if (reasons.includes('El rival tenía un equipo superior en los papeles.')) expect(gap, `semilla ${seed}`).toBeLessThan(-7);
    }
  });
});
