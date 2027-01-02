// Las remontadas con sentido (P0-15, dic 2026, Gabi: "si hacés mal las cosas
// te remontan y si hacés bien podés remontar"; "si juega el último contra el
// primero, menos chance"; "remontadas que sumen a lo social, grupal, deportivo
// y después remontadas épicas, que es ganarle al primero").
import { describe, expect, it } from 'vitest';
import { aflojadaAlFrente, brechaConRival, garraDeRemontada } from '../src/game/match';
import type { GameState } from '../src/game/types';
import { BALANCE } from '../src/game/balance';
import { QUE_LOS_ALIMENTA } from '../src/game/evaluation';
import { jugarPartidoEntero, partidaNueva, paso, resolverEventos } from './jugar';

function hastaElPartido(seed: number): GameState {
  let s = resolverEventos(partidaNueva(seed));
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = paso(s, { type: 'PROCEED_TO_LINEUP' });
  s = paso(s, { type: 'AUTO_LINEUP' });
  return paso(s, { type: 'START_MATCH' });
}

function clon(s: GameState): GameState {
  return JSON.parse(JSON.stringify(s));
}

function rivalDe(s: GameState) {
  return s.rivals.find((r) => r.id === s.live!.rivalId)!;
}

/** Todos los convocados con el mismo ánimo, y la química del plantel dada. */
function conGrupo(s: GameState, animo: number, quimica: number): GameState {
  const c = clon(s);
  for (const p of c.players) if (c.live!.squad.includes(p.id)) {
    p.motivation = animo;
    p.confidence = animo;
  }
  c.live!.eval.chemistry01 = quimica;
  return c;
}

function conPiernas(s: GameState, piernas: number): GameState {
  const c = clon(s);
  for (const id of c.live!.onCourt) c.live!.playerFresh[id] = piernas;
  return c;
}

function conBrecha(s: GameState, brecha: number): GameState {
  const c = clon(s);
  c.live!.fuerzaAlSalto = { nuestra: 60, rival: 60 * (1 + brecha) };
  return c;
}

describe('las remontadas con sentido (P0-15)', () => {
  const base = conBrecha(hastaElPartido(5), 0);

  it('con grupo, ánimo y piernas se remonta más; peleados y fundidos, menos', () => {
    const r = rivalDe(base);
    const bien = conPiernas(conGrupo(base, 85, 0.9), 85);
    const mal = conPiernas(conGrupo(base, 25, 0.1), 30);
    expect(garraDeRemontada(bien, bien.live!, r)).toBeGreaterThan(garraDeRemontada(mal, mal.live!, r) * 1.4);
  });

  it('yendo arriba, fundidos y peleados aflojan más: así nos remontan', () => {
    const r = rivalDe(base);
    const bien = conPiernas(conGrupo(base, 85, 0.9), 85);
    const mal = conPiernas(conGrupo(base, 25, 0.1), 30);
    expect(aflojadaAlFrente(mal, mal.live!, r)).toBeGreaterThan(aflojadaAlFrente(bien, bien.live!, r) * 1.4);
  });

  it('el último contra el primero: remontarle a uno mucho más fuerte cuesta más', () => {
    const r = rivalDe(base);
    const parejo = conBrecha(base, 0);
    const lejos = conBrecha(base, 0.2);
    expect(brechaConRival(lejos.live!, r)).toBeCloseTo(0.2, 5);
    expect(garraDeRemontada(lejos, lejos.live!, r)).toBeLessThan(garraDeRemontada(parejo, parejo.live!, r) * 0.7);
    // Y al revés: si el débil es el rival, a él le cuesta remontarnos.
    expect(aflojadaAlFrente(lejos, lejos.live!, r)).toBeGreaterThan(aflojadaAlFrente(parejo, parejo.live!, r));
  });

  it('la remontada se festeja en el grupo, y la épica se cuenta distinto', () => {
    // Se juega hasta encontrar una remontada (en alguna semilla aparece).
    let vista = false;
    for (let seed = 1; seed <= 500 && !vista; seed++) {
      const s = paso(jugarPartidoEntero(hastaElPartido(seed)), { type: 'FINISH_MATCH' });
      const noticia = s.news.find((n) => n.text.startsWith('Remontada'));
      if (!noticia) continue;
      vista = true;
      if (noticia.text.startsWith('Remontada épica')) expect(noticia.text).toMatch(/puntero|mucho más/);
      else expect(noticia.text).toMatch(/^Remontada ante .+: estuvimos \d+ abajo y la dimos vuelta\.$/);
    }
    expect(vista).toBe(true);
  });
});

describe('la nota del cierre dice desde cuánto abajo cuenta la remontada (ene 2027)', () => {
  it('el mismo umbral que el motor, no el "desde 10" de antes de P0-15', () => {
    expect(QUE_LOS_ALIMENTA).toContain(`remontar desde ${BALANCE.matchEffects.comebackDeficit} abajo`);
    expect(QUE_LOS_ALIMENTA).not.toContain('desde 10 abajo');
  });
});
