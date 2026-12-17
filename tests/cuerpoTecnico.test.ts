import { describe, expect, it } from 'vitest';
import { coachWeeklyTick } from '../src/game/coach';
import { Rng } from '../src/game/rng';
import { partidaNueva, paso } from './jugar';

describe('el jugador-DT que se va deja al club sin DT, y se cuenta (dic 2026)', () => {
  it('la noticia y la historia dicen que el banco quedó vacío', () => {
    let s = partidaNueva(4);
    const dt = s.players[0];
    s = paso(s, { type: 'APPOINT_PLAYER_COACH', playerId: dt.id });
    expect(s.coach?.playerId).toBe(dt.id);
    const despues = structuredClone(s);
    despues.players.find((p) => p.id === dt.id)!.leftClub = true;
    coachWeeklyTick(despues, new Rng(1));
    expect(despues.coach).toBeNull();
    expect(despues.news[0].text).toContain(dt.name);
    expect(despues.news[0].text).toMatch(/DT/);
    expect(despues.clubTimeline.some((e) => e.kind === 'salida' && e.text.includes(dt.name) && /jugador-DT/.test(e.text))).toBe(true);
  });
});
