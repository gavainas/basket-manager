import { describe, expect, it } from 'vitest';
import { fuerzaEnCancha, fuerzaPrevia, pronostico, rindeEnCancha } from '../src/game/match';
import { rivalDifficulty } from '../src/ui/helpers';
import type { GameState } from '../src/game/types';
import { jugarPartidoEntero, partidaNueva, paso, resolverEventos } from './jugar';

/**
 * Una sola escala de fuerza (dic 2026, sólo presentación): el Quinteto, el
 * panel del rival y el informe comparan la fuerza del equipo (técnica con
 * físico y ánimo) con la del rival, la misma con que juega el motor. El
 * informe usaba la técnica pura (≈70) contra el nivel del rival (≈55) y
 * decía "la diferencia de nivel estuvo a favor nuestro" ante rivales parejos.
 */
function alSalto(seed = 11): GameState {
  let s = resolverEventos(partidaNueva(seed));
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = paso(s, { type: 'PROCEED_TO_LINEUP' });
  s = paso(s, { type: 'AUTO_LINEUP' });
  return paso(s, { type: 'START_MATCH' });
}

const rivalDe = (s: GameState) => s.rivals.find((r) => r.id === s.live!.rivalId)!;

describe('una sola escala de fuerza (dic 2026)', () => {
  it('al salto, la fuerza en cancha nuestra va en la escala del rival, no en la de la técnica', () => {
    const s = alSalto();
    const rival = rivalDe(s);
    const f = fuerzaEnCancha(s, s.live!, rival);
    expect(s.live!.fuerzaAlSalto).toEqual(f);
    const tecnica = s.players.filter((p) => s.live!.onCourt.includes(p.id)).reduce((t, p) => t + p.technique, 0) / 5;
    expect(f.nuestra).toBeLessThan(tecnica);
    // La previa del Quinteto es la misma cuenta, sin la convocatoria del rival (que se sabe el día del partido).
    const previa = fuerzaPrevia(s, s.live!.onCourt, rival);
    expect(Math.abs(previa.nuestra - f.nuestra)).toBeLessThanOrEqual(2);
    expect(Math.abs(previa.rival - f.rival)).toBeLessThanOrEqual(Math.ceil(rival.strength * 0.15));
    // El que rinde por jugador es su efectivo con piernas: con menos piernas, menos.
    const p = s.players.find((x) => s.live!.onCourt.includes(x.id))!;
    expect(rindeEnCancha(p, 40)).toBeLessThan(rindeEnCancha(p, 90));
  });

  it('la etiqueta del rival es contra nosotros: con la misma fuerza, parejo', () => {
    const s = alSalto();
    const rival = rivalDe(s);
    expect(rivalDifficulty(rival, { nuestra: 60, rival: 60 }).label).toBe('Rival parejo');
    expect(rivalDifficulty(rival, { nuestra: 68, rival: 58 }).label).toBe('Se lo ve accesible');
    expect(rivalDifficulty(rival, { nuestra: 58, rival: 66 }).label).toBe('Rival duro');
    expect(rivalDifficulty({ ...rival, strength: 60 }, { nuestra: 50, rival: 66 }).label).toBe('Rival muy superior');
  });

  it('el informe lee la diferencia de nivel con la fuerza al salto, no con la técnica', () => {
    // Parejos en fuerza: no hay "diferencia de nivel" para nadie, aunque la
    // técnica nuestra le saque 15 al nivel del rival.
    let s = alSalto(11);
    const live = s.live!;
    s = { ...s, live: { ...live, fuerzaAlSalto: { nuestra: 60, rival: 60 } } };
    expect(live.eval.baseSkill - rivalDe(s).strength).toBeGreaterThan(7);
    s = jugarPartidoEntero(s);
    s = paso(s, { type: 'FINISH_MATCH' });
    const reasons = s.lastMatch!.reasons.join(' ');
    expect(reasons).not.toMatch(/La diferencia de nivel estuvo a favor nuestro/);
    expect(reasons).not.toMatch(/superior en los papeles/);
  });

  it('con el rival 15 arriba en fuerza, si perdimos, era "superior en los papeles"', () => {
    for (const seed of [11, 12, 13, 14, 15, 16, 17, 18]) {
      let s = alSalto(seed);
      s = { ...s, live: { ...s.live!, fuerzaAlSalto: { nuestra: 50, rival: 65 } } };
      s = jugarPartidoEntero(s);
      s = paso(s, { type: 'FINISH_MATCH' });
      if (s.lastMatch!.won) continue;
      expect(s.lastMatch!.reasons.join(' ')).toMatch(/superior en los papeles/);
      return;
    }
    throw new Error('ninguna semilla perdió');
  });
});

/**
 * El batacazo con el mismo modelo que el pronóstico (P0-13): ganarle a un
 * rival que en la cancha era "más fuerte" (el corte del Quinteto). Antes
 * comparaba la técnica de los titulares (≈70) con el nivel del rival (≈55).
 */
describe('el batacazo mira la fuerza al salto (P0-13)', () => {
  const batacazo = (s: GameState) =>
    s.lastMatch!.effects.some((e) => (typeof e === 'string' ? e : e.texto).includes('Batacazo'));

  /** Juega el partido con la fuerza al salto forzada y devuelve el primero que se gana. */
  function ganadoCon(fuerza: { nuestra: number; rival: number }, cambiarRival?: (s: GameState) => GameState): GameState {
    for (let seed = 11; seed < 40; seed++) {
      let s = alSalto(seed);
      if (cambiarRival) s = cambiarRival(s);
      s = { ...s, live: { ...s.live!, fuerzaAlSalto: fuerza } };
      s = jugarPartidoEntero(s);
      s = paso(s, { type: 'FINISH_MATCH' });
      if (s.lastMatch!.won) return s;
    }
    throw new Error('ninguna semilla ganó');
  }

  it('el pronóstico corta en ±6, igual para el Quinteto y el informe', () => {
    expect(pronostico({ nuestra: 67, rival: 60 })).toBe('superior');
    expect(pronostico({ nuestra: 66, rival: 60 })).toBe('parejo');
    expect(pronostico({ nuestra: 55, rival: 60 })).toBe('parejo');
    expect(pronostico({ nuestra: 54, rival: 60 })).toBe('inferior');
  });

  it('ganarle a uno que era más fuerte en la cancha es batacazo', () => {
    expect(batacazo(ganadoCon({ nuestra: 50, rival: 65 }))).toBe(true);
  });

  it('"histórico" sólo si el rival era muy superior (12 o más arriba)', () => {
    const momento = (s: GameState) => s.memorableMoments.find((m) => /batacazo/.test(m)) ?? '';
    expect(momento(ganadoCon({ nuestra: 50, rival: 65 }))).toMatch(/batacazo histórico ante/);
    const comun = momento(ganadoCon({ nuestra: 55, rival: 63 }));
    expect(comun).toMatch(/batacazo ante/);
    expect(comun).not.toMatch(/histórico/);
  });

  it('ganarle a uno parejo en la cancha no es batacazo, aunque su nivel le saque 5 a nuestra técnica', () => {
    // La técnica de los titulares bien abajo del nivel del rival: con la vara
    // vieja (nivel > técnica + 5) era batacazo. `baseSkill` sólo lo leía esa vara.
    const tecnicaBaja = (s: GameState) => ({ ...s, live: { ...s.live!, eval: { ...s.live!.eval, baseSkill: rivalDe(s).strength - 10 } } });
    const s = ganadoCon({ nuestra: 60, rival: 62 }, tecnicaBaja);
    expect(batacazo(s)).toBe(false);
    // Y sin la fuerza al salto (un partido guardado de antes), la vara vieja sigue.
    for (let seed = 11; seed < 40; seed++) {
      let v = tecnicaBaja(alSalto(seed));
      const { fuerzaAlSalto: _f, ...sinFuerza } = v.live!;
      v = jugarPartidoEntero({ ...v, live: sinFuerza });
      v = paso(v, { type: 'FINISH_MATCH' });
      if (!v.lastMatch!.won) continue;
      expect(batacazo(v)).toBe(true);
      return;
    }
    throw new Error('ninguna semilla ganó');
  });
});
