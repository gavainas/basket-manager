import { describe, expect, it } from 'vitest';
import { computeSeasonEvaluation } from '../src/game/evaluation';
import { clubPosition } from '../src/game/match';
import { seedingOrder } from '../src/game/playoffs';
import { sortedStandings, standingsOrder } from '../src/game/standings';
import { createNewGame } from '../src/game/week';
import { teamByLegacyRival, USER_TEAM_ID } from '../src/game/world';
import type { GameState, StandingRow } from '../src/game/types';

/** Pisa la tabla con filas a medida: [id, ganados, perdidos, a favor, en contra]. */
function tabla(s: GameState, filas: [string, number, number, number, number][]): void {
  s.standings = filas.map(([teamId, wins, losses, pointsFor, pointsAgainst]): StandingRow => ({
    teamId,
    wins,
    losses,
    pointsFor,
    pointsAgainst,
  }));
}

/** Asienta en el fixture de la fase regular un partido jugado entre dos equipos de la tabla. */
function jugado(s: GameState, ganador: string, perdedor: string): void {
  const teamId = (legacy: string) => (legacy === 'club' ? USER_TEAM_ID : teamByLegacyRival(s.world, legacy)!.id);
  const a = teamId(ganador);
  const b = teamId(perdedor);
  const fx = s.world.fixtures.find(
    (f) => !f.label && f.week <= s.seasonLength && ((f.homeTeamId === a && f.awayTeamId === b) || (f.homeTeamId === b && f.awayTeamId === a))
  );
  expect(fx, `${ganador} y ${perdedor} se cruzan en la fase regular`).toBeTruthy();
  fx!.status = 'jugado';
  fx!.scoreHome = fx!.homeTeamId === a ? 80 : 70;
  fx!.scoreAway = fx!.homeTeamId === a ? 70 : 80;
}

describe('el desempate de la tabla (P0-05, dic 2026)', () => {
  it('con las mismas victorias manda el enfrentamiento directo, antes que la diferencia', () => {
    const s = createNewGame(11);
    const [r1, r2] = s.rivals.map((r) => r.id);
    // El club tiene mejor diferencia, pero r1 le ganó el partido entre ellos.
    tabla(s, [
      ['club', 5, 2, 560, 480],
      [r1, 5, 2, 520, 500],
      [r2, 3, 4, 500, 510],
    ]);
    jugado(s, r1, 'club');
    expect(standingsOrder(s)).toEqual([r1, 'club', r2]);
    expect(clubPosition(s)).toBe(2);
    expect(seedingOrder(s)).toEqual(standingsOrder(s));
  });

  it('con tres empatados cuenta la minitabla de los partidos entre ellos', () => {
    const s = createNewGame(12);
    // Dos rivales que se cruzan en la fase regular (el resto de la divisional
    // se empareja al azar cada fecha: no todos se cruzan).
    const legacy = (teamId: string) => s.world.teams.find((t) => t.id === teamId)!.legacyRivalId!;
    const fx = s.world.fixtures.find((f) => !f.isUserMatch && !f.label && f.week <= s.seasonLength)!;
    const [r1, r2] = [legacy(fx.homeTeamId), legacy(fx.awayTeamId)];
    const r3 = s.rivals.map((r) => r.id).find((id) => id !== r1 && id !== r2)!;
    tabla(s, [
      ['club', 4, 3, 600, 500],
      [r1, 4, 3, 550, 540],
      [r2, 4, 3, 530, 540],
      [r3, 1, 6, 400, 500],
    ]);
    // r2 les ganó a los dos; el club le ganó a r1.
    jugado(s, r2, 'club');
    jugado(s, r2, r1);
    jugado(s, 'club', r1);
    expect(standingsOrder(s)).toEqual([r2, 'club', r1, r3]);
  });

  it('a mitad de temporada la minitabla va por porcentaje, no por victorias (dic 2026)', () => {
    const s = createNewGame(12);
    const legacy = (teamId: string) => s.world.teams.find((t) => t.id === teamId)!.legacyRivalId!;
    const fx = s.world.fixtures.find((f) => !f.isUserMatch && !f.label && f.week <= s.seasonLength)!;
    const [r1, r2] = [legacy(fx.homeTeamId), legacy(fx.awayTeamId)];
    // r1 tiene la mejor diferencia. Entre ellos: el club le ganó a r1 (1-0) y
    // r1 le ganó a r2 (1-1); club y r2 todavía no se cruzaron. Contando
    // victorias, club y r1 empataban la minitabla y la diferencia ponía a r1
    // arriba; por porcentaje, el club (1,000) va antes que r1 (0,500).
    tabla(s, [
      ['club', 4, 3, 540, 530],
      [r1, 4, 3, 600, 500],
      [r2, 4, 3, 520, 540],
    ]);
    jugado(s, 'club', r1);
    jugado(s, r1, r2);
    expect(standingsOrder(s)).toEqual(['club', r1, r2]);
  });

  it('sin enfrentamiento directo decide la diferencia y después los tantos a favor', () => {
    const s = createNewGame(13);
    const [r1, r2] = s.rivals.map((r) => r.id);
    tabla(s, [
      ['club', 3, 3, 450, 450],
      [r1, 3, 3, 470, 460],
      [r2, 3, 3, 480, 470],
    ]);
    expect(standingsOrder(s)).toEqual([r2, r1, 'club']);
  });

  it('un empate total no favorece al club: el sorteo no mira quién es', () => {
    let primero = 0;
    let ultimo = 0;
    for (let temporada = 1; temporada <= 40; temporada++) {
      const s = createNewGame(14);
      s.seasonNumber = temporada;
      const ids = s.rivals.slice(0, 3).map((r) => r.id);
      tabla(s, [['club', 2, 2, 300, 300], ...ids.map((id): [string, number, number, number, number] => [id, 2, 2, 300, 300])]);
      const pos = clubPosition(s);
      if (pos === 1) primero++;
      if (pos === 4) ultimo++;
      // Siempre igual para la misma temporada.
      expect(clubPosition(s)).toBe(pos);
    }
    // Antes salía primero las 40 veces (iba primero en el arreglo).
    expect(primero).toBeLessThan(25);
    expect(ultimo).toBeGreaterThan(0);
  });

  it('las victorias mandan sobre todo lo demás', () => {
    const s = createNewGame(15);
    const [r1] = s.rivals.map((r) => r.id);
    tabla(s, [
      ['club', 3, 4, 700, 400],
      [r1, 4, 3, 400, 700],
    ]);
    jugado(s, 'club', r1);
    expect(sortedStandings(s).map((r) => r.teamId)).toEqual([r1, 'club']);
  });
});

describe('la evaluación con el tamaño real de la liga (P0-05, dic 2026)', () => {
  function ultimoSinGanar(equipos: number): GameState {
    const s = createNewGame(21);
    const rivales = s.rivals.slice(0, equipos - 1).map((r) => r.id);
    expect(rivales.length).toBe(equipos - 1);
    tabla(s, [
      ...rivales.map((id, i): [string, number, number, number, number] => [id, equipos - 1 - i, i, 600, 500]),
      ['club', 0, equipos - 1, 400, 600],
    ]);
    s.phase = 'seasonEnd';
    return s;
  }
  const deportivo = (s: GameState) => computeSeasonEvaluation(s).dimensions.find((d) => d.key === 'sport')!;

  it('el último de una liga de 8 no suma deportivo por el puesto', () => {
    const s = ultimoSinGanar(8);
    expect(clubPosition(s)).toBe(8);
    // Con la cuenta fija en diez, el 8° de 8 sumaba 8 puntos como un 8° de 10.
    expect(deportivo(s).score).toBe(0);
    expect(deportivo(s).detail).toContain('8° de 8');
  });

  it('el último de una liga de 10 tampoco', () => {
    const s = ultimoSinGanar(10);
    expect(clubPosition(s)).toBe(10);
    expect(deportivo(s).score).toBe(0);
  });

  it('el primero suma todo el puesto en las dos', () => {
    for (const equipos of [8, 10]) {
      const s = createNewGame(22);
      const rivales = s.rivals.slice(0, equipos - 1).map((r) => r.id);
      tabla(s, [['club', equipos - 1, 0, 800, 500], ...rivales.map((id): [string, number, number, number, number] => [id, 1, equipos - 2, 500, 600])]);
      s.phase = 'seasonEnd';
      // 65 por ganar todo + 35 por el puesto.
      expect(deportivo(s).score).toBe(100);
    }
  });
});

/**
 * Los partidos entre rivales que no se juegan salían de 62-88 (66-92 en las
 * copas) con margen 2-20, y los que juega el motor terminan alrededor de
 * 70-62: semifinales ajenas de 91-84 y, como la tabla desempata por
 * diferencia y por tantos a favor, los rivales sumaban más que el club con
 * el mismo récord (dic 2026).
 */
describe('los tanteos simulados se parecen a los jugados (dic 2026)', () => {
  it('el ganador y el margen de los partidos entre rivales andan cerca de los del club', async () => {
    const { jugarTemporada, partidaNueva } = await import('./jugar');
    const nuestros: [number, number][] = [];
    const ajenos: [number, number][] = [];
    for (let seed = 1; seed <= 8; seed++) {
      const s = jugarTemporada(partidaNueva(seed));
      for (const m of s.history) if (!m.forfeit) nuestros.push([Math.max(m.scoreFor, m.scoreAgainst), Math.abs(m.scoreFor - m.scoreAgainst)]);
      for (const f of s.world.fixtures) {
        if (f.scoreHome === undefined || f.scoreAway === undefined || f.divisionId !== s.divisionId) continue;
        if (f.homeTeamId === USER_TEAM_ID || f.awayTeamId === USER_TEAM_ID) continue;
        ajenos.push([Math.max(f.scoreHome, f.scoreAway), Math.abs(f.scoreHome - f.scoreAway)]);
      }
      for (const t of s.playoffs?.ties ?? []) {
        if (!t.isUserMatch && t.scoreHome !== undefined) expect(Math.max(t.scoreHome, t.scoreAway!)).toBeLessThanOrEqual(80);
      }
    }
    const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(ajenos.length).toBeGreaterThan(200);
    expect(Math.abs(media(ajenos.map((x) => x[0])) - media(nuestros.map((x) => x[0])))).toBeLessThan(3);
    expect(Math.abs(media(ajenos.map((x) => x[1])) - media(nuestros.map((x) => x[1])))).toBeLessThan(2.5);
  });
});
