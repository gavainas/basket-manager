// El orden de la tabla de la fase regular, en un solo lugar.
//
// Hasta dic 2026 cada pantalla y cada regla (la posición del club, el cruce de
// playoffs, el descenso, el Tablero, la Liga, la ficha del rival) ordenaba la
// tabla por su cuenta con "victorias y después diferencia de gol". Con todo
// igual, el orden lo decidía la posición en el arreglo `standings`, y ahí el
// club va primero: un empate total lo favorecía siempre (P0-05 del plan de la
// V1.0). Ahora el desempate es el del básquet:
//
//   1. victorias;
//   2. entre los empatados, los partidos que jugaron entre ellos (enfrentamiento
//      directo; con tres o más, la minitabla de esos partidos, por porcentaje);
//   3. la diferencia de tantos de toda la fase;
//   4. los tantos a favor;
//   5. y si todo eso empata, un sorteo fijo por temporada que no mira quién es
//      el club.

import { seedFromString } from './rng';
import { USER_TEAM_ID } from './world';
import type { GameState, StandingRow } from './types';

/** Id de la tabla ('club' o el id del rival) de un equipo del mundo. */
function legacyIdOf(state: GameState, teamId: string): string | null {
  if (teamId === USER_TEAM_ID) return 'club';
  return state.world?.teams?.find((t) => t.id === teamId)?.legacyRivalId ?? null;
}

/**
 * Los partidos de fase regular ya jugados en la divisional del club, como
 * pares ganador → perdedor con los ids de la tabla.
 */
function regularSeasonResults(state: GameState): { winner: string; loser: string }[] {
  const ids = new Set(state.standings.map((r) => r.teamId));
  const out: { winner: string; loser: string }[] = [];
  for (const fx of state.world?.fixtures ?? []) {
    if (fx.status !== 'jugado' || fx.label || fx.week > state.seasonLength) continue;
    if (fx.scoreHome === undefined || fx.scoreAway === undefined || fx.scoreHome === fx.scoreAway) continue;
    const home = legacyIdOf(state, fx.homeTeamId);
    const away = legacyIdOf(state, fx.awayTeamId);
    if (!home || !away || !ids.has(home) || !ids.has(away)) continue;
    out.push(fx.scoreHome > fx.scoreAway ? { winner: home, loser: away } : { winner: away, loser: home });
  }
  return out;
}

const diff = (r: StandingRow) => r.pointsFor - r.pointsAgainst;

/** La tabla de la fase regular, de primero a último. */
export function sortedStandings(state: GameState): StandingRow[] {
  const results = regularSeasonResults(state);
  const sorteo = (id: string) => seedFromString(`desempate_s${state.seasonNumber}_${id}`);

  const byWins = new Map<number, StandingRow[]>();
  for (const r of state.standings) {
    const g = byWins.get(r.wins) ?? [];
    g.push(r);
    byWins.set(r.wins, g);
  }
  const out: StandingRow[] = [];
  for (const wins of [...byWins.keys()].sort((a, b) => b - a)) {
    const group = byWins.get(wins)!;
    if (group.length === 1) {
      out.push(group[0]);
      continue;
    }
    const inGroup = new Set(group.map((r) => r.teamId));
    // La minitabla va por porcentaje, no por victorias (dic 2026): a mitad de
    // temporada los empatados no jugaron la misma cantidad de partidos entre
    // ellos, y con "1-1" contra "1-0" ganaba el que más había jugado. Sin
    // partidos entre ellos, el enfrentamiento no desempata (0,5 para todos).
    const ganados = new Map<string, number>();
    const jugados = new Map<string, number>();
    for (const m of results) {
      if (!inGroup.has(m.winner) || !inGroup.has(m.loser)) continue;
      ganados.set(m.winner, (ganados.get(m.winner) ?? 0) + 1);
      jugados.set(m.winner, (jugados.get(m.winner) ?? 0) + 1);
      jugados.set(m.loser, (jugados.get(m.loser) ?? 0) + 1);
    }
    const h2h = (id: string) => {
      const j = jugados.get(id) ?? 0;
      return j === 0 ? 0.5 : (ganados.get(id) ?? 0) / j;
    };
    out.push(
      ...[...group].sort(
        (a, b) =>
          h2h(b.teamId) - h2h(a.teamId) ||
          diff(b) - diff(a) ||
          b.pointsFor - a.pointsFor ||
          sorteo(a.teamId) - sorteo(b.teamId)
      )
    );
  }
  return out;
}

/** Los ids de la tabla ('club' / id del rival), de primero a último. */
export function standingsOrder(state: GameState): string[] {
  return sortedStandings(state).map((r) => r.teamId);
}

/** Puesto (1 = primero) de un equipo de la tabla; 0 si no está. */
export function standingsPosition(state: GameState, teamId: string): number {
  return standingsOrder(state).indexOf(teamId) + 1;
}
