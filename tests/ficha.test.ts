import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/game/balance';
import { ausenciasReales, movidasDelGrupo, playerNotes, riesgoDeIrse } from '../src/game/humanState';
import type { GameState, Player, TimelineEvent } from '../src/game/types';
import { jugarTemporada, partidaNueva } from './jugar';

/**
 * La ficha dice lo que el motor cuenta (dic 2026): "sin ser titular" contaba
 * las fechas sin jugar un minuto; "Al borde: una semana más así y busca otro
 * club" salía también al que no se iba a ir nunca; las "movidas del grupo"
 * contaban peleas y mediaciones, y las ausencias, las que una gestión dio
 * vuelta.
 */
function conJugador(s: GameState, cambios: Partial<Player>): { s: GameState; p: Player } {
  const base = s.players.find((x) => !x.leftClub)!;
  const p = { ...base, ...cambios };
  return { s: { ...s, players: s.players.map((x) => (x.id === p.id ? p : x)) }, p };
}
const ev = (week: number, kind: TimelineEvent['kind'], text: string, season = 1): TimelineEvent => ({ season, week, kind, text });

describe('la ficha dice lo que cuenta el motor (dic 2026)', () => {
  it('las fechas sin jugar se llaman así, no "sin ser titular"', () => {
    const { s, p } = conJugador(partidaNueva(3), { status: 'disponible', weeksBenched: 4, expectedRole: 'rotacion' });
    const textos = playerNotes(s, p).map((n) => n.text).join(' ');
    expect(textos).toContain('Lleva 4 fechas sin entrar');
    expect(textos).not.toContain('sin ser titular');
    const molesto = conJugador(partidaNueva(3), { status: 'molesto', weeksBenched: 3, expectedRole: 'titular', grievance: undefined });
    const t2 = playerNotes(molesto.s, molesto.p).map((n) => n.text).join(' ');
    expect(t2).toContain('3 fechas sin entrar');
  });

  it('"una semana más así y busca otro club" sólo si se va seguro; si no, lo que de verdad puede pasar', () => {
    const s0 = partidaNueva(3);
    const nota = (cambios: Partial<Player>) => {
      const { s, p } = conJugador(s0, { status: 'al_borde', ...cambios });
      return { texto: playerNotes(s, p)[0].text, riesgo: riesgoDeIrse(p) };
    };
    const seguro = nota({ motivation: BALANCE.weekly.leaveThreshold - 1 });
    expect(seguro.riesgo).toBe('inminente');
    expect(seguro.texto).toMatch(/una semana más así y busca otro club/);
    const puede = nota({ motivation: 30 });
    expect(puede.riesgo).toBe('probable');
    expect(puede.texto).toMatch(/^Al borde de irse/);
    expect(puede.texto).not.toMatch(/una semana más así/);
    const amenaza = nota({ motivation: 70, grievance: { cause: 'minutos', level: 2, hits: 2, season: 1, sinceWeek: 1, lastHitWeek: 1 } as Player['grievance'] });
    expect(amenaza.riesgo).toBe('latente');
    expect(amenaza.texto).not.toMatch(/Al borde/);
  });

  it('las movidas del grupo son las juntadas y los asados, no las peleas ni las mediaciones', () => {
    const { p } = conJugador(partidaNueva(3), {
      timeline: [
        ev(2, 'social', 'Organizó las pizzas post partido para todo el grupo.'),
        ev(3, 'social', 'Estuvo en el asadazo: mesa llena y sobremesa larga.'),
        ev(4, 'social', 'Pelea en el entrenamiento. Se fueron a las manos.'),
        ev(5, 'social', 'Se sentó con Viera, con el manager en el medio: se dijeron lo que tenían que decirse.'),
        ev(6, 'social', 'Se fue debiéndole al club los $70 del préstamo de la moto.'),
      ],
    });
    expect(movidasDelGrupo(p)).toBe(2);
  });

  it('las ausencias son las fechas que faltó: sin las que diste vuelta, sin la charla, una por fecha', () => {
    const { p } = conJugador(partidaNueva(3), {
      timeline: [
        ev(2, 'ausencia', 'Faltó al partido. Tiene un casamiento.'),
        ev(2, 'ausencia', 'Faltó con excusa floja el día que el equipo jugó con 6. El grupo tomó nota.'),
        ev(4, 'ausencia', 'Faltó al partido. Se le complicó en el trabajo.'),
        ev(4, 'animo', 'Iba a faltar y lo diste vuelta (pasarlo a buscar).'),
        ev(5, 'ausencia', 'Después de faltar seguido, una charla en privado con el manager: prometió estar.'),
        ev(7, 'ausencia', 'Se bajó a último momento. Se le enfermó el nene.'),
        ev(3, 'ausencia', 'Faltó al partido. La boda del primo.', 2),
      ],
    });
    expect(ausenciasReales(p)).toBe(3);
    expect(ausenciasReales(p, 1)).toBe(2);
    expect(ausenciasReales(p, 2)).toBe(1);
  });

  it('jugando una temporada, las cuentas nunca superan lo crudo y las movidas nunca cuentan una pelea', () => {
    const s = jugarTemporada(partidaNueva(5));
    for (const p of s.players) {
      expect(movidasDelGrupo(p)).toBeLessThanOrEqual(p.timeline.filter((e) => e.kind === 'social').length);
      expect(ausenciasReales(p)).toBeLessThanOrEqual(p.timeline.filter((e) => e.kind === 'ausencia').length);
    }
  });
});
