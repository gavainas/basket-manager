import { describe, expect, it } from 'vitest';
import { checkExpansion } from '../src/game/secondTeam';
import type { GameState } from '../src/game/types';
import { jugarFecha, jugarTemporada, partidaNueva, paso, resolverEventos } from './jugar';

/** Una partida con plata de sobra, en la planificación de la fecha pedida. */
function enLaFecha(fecha: number): GameState {
  let s = partidaNueva(21);
  s = { ...s, club: { ...s.club, money: 3000 } };
  while (s.week < fecha && s.phase === 'planning') s = resolverEventos(jugarFecha(s));
  return resolverEventos(s);
}

const inscribir = (s: GameState) =>
  paso(s, { type: 'REGISTER_SECOND_TEAM', leagueId: 'lg_montevideo', playerIds: s.players.map((p) => p.id) });

/**
 * El segundo equipo juega su torneo entero (dic 2026). Inscripto en la fecha 8,
 * pagaba los $250 enteros, jugaba 2 de sus 7 fechas y el torneo no terminaba
 * nunca: sin tabla final, sin podio, y la inscripción vencía en el verano sin
 * una palabra. El panel promete que juega "toda la temporada".
 */
describe('el segundo equipo se inscribe sólo si su torneo entra en la temporada (dic 2026)', () => {
  it('en la fecha 1 se inscribe y termina el torneo antes del cierre', () => {
    let s = enLaFecha(1);
    expect(checkExpansion(s, 'lg_montevideo').ok).toBe(true);
    s = inscribir(s);
    expect(s.secondTeam).toBeTruthy();
    s = jugarTemporada(s);
    expect(s.secondTeam!.finished).toBe(true);
  });

  it('con la temporada avanzada, la inscripción está cerrada, lo dice y no cobra', () => {
    const s = enLaFecha(8);
    const check = checkExpansion(s, 'lg_montevideo');
    expect(check.ok).toBe(false);
    expect(check.cerrada).toBe(true);
    expect(check.reason).toMatch(/son \d+ fechas y a la temporada le quedan 2: .*temporada que viene/);
    const despues = inscribir(s);
    expect(despues.secondTeam ?? null).toBeNull();
    expect(despues.club.money).toBe(s.club.money);
  });

  it('la última fecha en que se puede es la que deja el torneo entero', () => {
    // Siete rivales, una fecha por semana: en una temporada de 9, hasta la 3.
    const s3 = enLaFecha(3);
    expect(s3.seasonLength - s3.week + 1).toBeGreaterThanOrEqual(7);
    expect(checkExpansion(s3, 'lg_montevideo').ok).toBe(true);
    expect(checkExpansion(s3, 'lg_montevideo').hastaFecha).toBe(3);
    const fin = jugarTemporada(inscribir(s3));
    expect(fin.secondTeam!.finished).toBe(true);
    expect(checkExpansion(enLaFecha(4), 'lg_montevideo').cerrada).toBe(true);
  });
});
