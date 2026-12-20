import { describe, expect, it } from 'vitest';
import { getAction } from '../src/game/actions';
import { createPreseasonNewGame } from '../src/game/preseason';
import { PRESEASON_EVENTS } from '../src/game/preseasonEvents';
import { Rng } from '../src/game/rng';
import type { GameState, Player } from '../src/game/types';
import { jugarFecha, partidaNueva } from './jugar';

/**
 * La ficha cuenta cómo y cuándo llegó cada uno (dic 2026). Todos los reclutas
 * decían "Se sumó al club a mitad de camino, invitado por el grupo" con fecha
 * de pretemporada: el que volvía del retiro en la pretemporada, el amigo de un
 * confirmado y el que llegaba por "Reclutar un jugador" en la fecha 3.
 */
const nuevos = (antes: GameState, despues: GameState): Player[] =>
  despues.players.filter((p) => !antes.players.some((a) => a.id === p.id));

const llegada = (p: Player) => p.timeline.find((e) => e.kind === 'llegada')!;

describe('la ficha del que llega cuenta cómo y cuándo llegó (dic 2026)', () => {
  it('"Reclutar un jugador" en plena temporada fecha la llegada en la semana de hoy', () => {
    let s = partidaNueva(3);
    s = jugarFecha(jugarFecha({ ...s, pendingEvent: null }));
    s = { ...s, pendingEvent: null };
    expect(s.week).toBeGreaterThan(1);
    const accion = getAction('recruit');
    // La gestión puede fallar: se busca una semilla en la que alguien llegue.
    let llego: Player | undefined;
    for (let seed = 1; seed < 40 && !llego; seed++) {
      const copia = structuredClone(s);
      accion.apply(copia, new Rng(seed));
      [llego] = nuevos(s, copia);
    }
    expect(llego).toBeDefined();
    expect(llegada(llego!).week).toBe(s.week);
    expect(llegada(llego!).text).toMatch(/mitad de temporada/);
  });

  it('el que vuelve del retiro en la pretemporada no "llega a mitad de camino"', () => {
    const s = createPreseasonNewGame(5);
    const evento = PRESEASON_EVENTS.find((e) => e.id === 'ps_veterano_vuelve')!;
    const despues = structuredClone(s);
    evento.resolve(despues, evento.pickTargets?.(despues, new Rng(1)) ?? [], 0, new Rng(1));
    const [griego] = nuevos(s, despues);
    expect(griego.name).toBe('"Griego" Kalitis');
    expect(llegada(griego).week).toBe(0);
    expect(llegada(griego).text).toMatch(/retiro/);
    expect(llegada(griego).text).not.toMatch(/mitad/);
  });

  it('el amigo que trae un confirmado en la pretemporada dice quién lo trajo', () => {
    const s = createPreseasonNewGame(5);
    const evento = PRESEASON_EVENTS.find((e) => e.id === 'ps_trae_amigo')!;
    const despues = structuredClone(s);
    for (const p of despues.players) despues.preseason!.continuity[p.id] = 'confirmado';
    const ids = evento.pickTargets?.(despues, new Rng(1)) ?? [despues.players[0].id];
    const padrino = despues.players.find((p) => p.id === ids[0])!;
    evento.resolve(despues, ids, 0, new Rng(1));
    const [amigo] = nuevos(s, despues);
    expect(llegada(amigo).week).toBe(0);
    expect(llegada(amigo).text).toContain(padrino.name);
    expect(llegada(amigo).text).not.toMatch(/mitad/);
  });
});
