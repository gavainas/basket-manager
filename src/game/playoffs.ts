// Playoffs de la divisional: al cierre de la fase regular (9 fechas), del 1°
// al 4° juegan la Copa de Oro y del 5° al 8° la Copa de Plata (semifinales en
// la fecha 10, finales en la 11). Los dos últimos se van a casa. Si el usuario
// no clasifica, las copas se simulan igual: el mundo sigue jugando.

import { BALANCE, clamp } from './balance';
import { logClubEvent, logPlayerEvent } from './timeline';
import { easeGrievance } from './mood';
import { userSeasonFate } from './pyramid';
import { addCupFixture } from './world';
import { standingsOrder } from './standings';
import type { CupTier, GameState, PlayoffTie } from './types';
import type { Rng } from './rng';

export const CUP_LABELS: Record<CupTier, string> = { oro: 'Copa de Oro', plata: 'Copa de Plata' };

/** Ids clásicos ('club' / rivalId) ordenados por la tabla de la fase regular. */
export function seedingOrder(state: GameState): string[] {
  return standingsOrder(state);
}

export function legacyTeamName(state: GameState, legacyId: string): string {
  return legacyId === 'club' ? state.club.name : state.rivals.find((r) => r.id === legacyId)?.name ?? legacyId;
}

function tieOpponent(tie: PlayoffTie): string {
  return tie.homeId === 'club' ? tie.awayId : tie.homeId;
}

/** Simula un cruce entre rivales (sin el usuario) y asienta el resultado. */
function simulateTie(s: GameState, tie: PlayoffTie, rng: Rng): void {
  const a = s.rivals.find((r) => r.id === tie.homeId)!;
  const b = s.rivals.find((r) => r.id === tie.awayId)!;
  const pa = a.strength ** 2 / (a.strength ** 2 + b.strength ** 2);
  const aWins = rng.chance(pa);
  const winScore = rng.int(...BALANCE.world.rivalWinScore);
  const loseScore = winScore - rng.int(...BALANCE.world.rivalMargin);
  tie.scoreHome = aWins ? winScore : loseScore;
  tie.scoreAway = aWins ? loseScore : winScore;
  tie.winnerId = aWins ? tie.homeId : tie.awayId;
  syncTieFixture(s, tie);
}

/** Copia el resultado del cruce al fixture del mundo (para la Agenda). */
function syncTieFixture(s: GameState, tie: PlayoffTie): void {
  const fx = s.world.fixtures.find((f) => f.id === `fx_${tie.id}`);
  if (!fx || tie.scoreHome === undefined) return;
  fx.status = 'jugado';
  fx.scoreHome = tie.scoreHome;
  fx.scoreAway = tie.scoreAway;
}

/** Toma el resultado del partido jugado por el usuario y lo asienta en su cruce. */
function fillUserTie(s: GameState, tie: PlayoffTie): void {
  const m = s.history.find((x) => x.week === tie.week);
  if (!m) return;
  const userHome = tie.homeId === 'club';
  tie.scoreHome = userHome ? m.scoreFor : m.scoreAgainst;
  tie.scoreAway = userHome ? m.scoreAgainst : m.scoreFor;
  tie.winnerId = m.won ? 'club' : tieOpponent(tie);
  syncTieFixture(s, tie);
}

function buildPlayoffs(s: GameState, rng: Rng): void {
  const order = seedingOrder(s);
  const semiWeek = s.seasonLength + 1;
  const defs: Omit<PlayoffTie, 'isUserMatch'>[] = [
    { id: 'oro_sf1', cup: 'oro', round: 'semifinal', week: semiWeek, homeId: order[0], awayId: order[3] },
    { id: 'oro_sf2', cup: 'oro', round: 'semifinal', week: semiWeek, homeId: order[1], awayId: order[2] },
    { id: 'plata_sf1', cup: 'plata', round: 'semifinal', week: semiWeek, homeId: order[4], awayId: order[7] },
    { id: 'plata_sf2', cup: 'plata', round: 'semifinal', week: semiWeek, homeId: order[5], awayId: order[6] },
  ];
  const ties: PlayoffTie[] = defs.map((t) => ({ ...t, isUserMatch: t.homeId === 'club' || t.awayId === 'club' }));

  const userTie = ties.find((t) => t.isUserMatch);
  s.playoffs = {
    qualified: !!userTie,
    userCup: userTie?.cup ?? null,
    ties,
    champions: {},
  };

  for (const t of ties) {
    addCupFixture(s, {
      id: `fx_${t.id}`,
      week: t.week,
      homeLegacyId: t.homeId,
      awayLegacyId: t.awayId,
      label: `Semifinal · ${CUP_LABELS[t.cup]}`,
    });
  }

  if (order[0] === 'club') {
    logClubEvent(s, 'hito', 'Terminamos primeros la fase regular.', s.seasonLength);
  }
  if (userTie) {
    const rivalName = legacyTeamName(s, tieOpponent(userTie));
    logClubEvent(s, 'hito', `Clasificados a la ${CUP_LABELS[userTie.cup]}: semifinal contra ${rivalName}.`, s.seasonLength);
    s.news.unshift({
      week: s.seasonLength,
      text: `¡Clasificamos a la ${CUP_LABELS[userTie.cup]}! Semifinal contra ${rivalName}.`,
      tone: 'good',
    });
    rng.next();
  } else {
    s.news.unshift({
      week: s.seasonLength,
      text: 'No clasificamos a los playoffs. Las copas se juegan sin nosotros.',
      tone: 'bad',
    });
  }
}

/** Arma la final de una copa a partir de sus semifinales resueltas. */
function buildFinal(s: GameState, cup: CupTier): PlayoffTie | null {
  const P = s.playoffs!;
  const semis = P.ties.filter((t) => t.cup === cup && t.round === 'semifinal');
  if (semis.some((t) => !t.winnerId)) return null;
  const finalWeek = s.seasonLength + 2;
  const tie: PlayoffTie = {
    id: `${cup}_final`,
    cup,
    round: 'final',
    week: finalWeek,
    homeId: semis[0].winnerId!,
    awayId: semis[1].winnerId!,
    isUserMatch: semis[0].winnerId === 'club' || semis[1].winnerId === 'club',
  };
  P.ties.push(tie);
  addCupFixture(s, {
    id: `fx_${tie.id}`,
    week: finalWeek,
    homeLegacyId: tie.homeId,
    awayLegacyId: tie.awayId,
    label: `Final · ${CUP_LABELS[cup]}`,
  });
  return tie;
}

/** Cierra las copas: campeones, prestigio, noticias e hitos. */
function closeCups(s: GameState): void {
  const P = s.playoffs!;
  for (const cup of ['oro', 'plata'] as CupTier[]) {
    const final = P.ties.find((t) => t.cup === cup && t.round === 'final');
    if (!final?.winnerId) continue;
    P.champions[cup] = final.winnerId;
    const champName = legacyTeamName(s, final.winnerId);
    if (final.winnerId === 'club') {
      const boost = cup === 'oro' ? 6 : 3;
      s.club.sportPrestige = clamp(s.club.sportPrestige + boost);
      s.club.socialClimate = clamp(s.club.socialClimate + boost);
      logClubEvent(s, 'hito', `¡Campeones de la ${CUP_LABELS[cup]}!`, final.week);
      s.memorableMoments.push(`¡Campeones de la ${CUP_LABELS[cup]} de la temporada ${s.seasonNumber}!`);
      for (const p of s.players) {
        if (p.leftClub) continue;
        logPlayerEvent(p, s.seasonNumber, final.week, 'hito', `¡Campeón de la ${CUP_LABELS[cup]} con el club!`);
        // Con la copa en la mano, lo de los minutos pesa menos (dic 2026): la
        // bronca por minutos baja un escalón (la molestia se apaga). Las otras
        // (la plata, la promesa rota) no se arreglan con una vuelta olímpica.
        if (p.grievance?.cause === 'minutos') {
          easeGrievance(p);
          logPlayerEvent(
            p,
            s.seasonNumber,
            final.week,
            'animo',
            p.grievance ? 'Con la copa en la mano, lo de los minutos pesa menos: la bronca bajó un cambio.' : 'Con la copa en la mano, se le pasó lo de los minutos: "Valió la pena".'
          );
        }
      }
      s.news.unshift({ week: final.week, text: `¡CAMPEONES de la ${CUP_LABELS[cup]}!`, tone: 'good' });
    } else if (final.isUserMatch) {
      s.club.sportPrestige = clamp(s.club.sportPrestige + 2);
      // Perder la final de Plata no es ser subcampeón (mismo criterio que el cierre).
      logClubEvent(s, 'hito', cup === 'oro' ? 'Subcampeones de la Copa de Oro: la final se escapó.' : 'Finalistas de la Copa de Plata: la final se escapó.', final.week);
      s.news.unshift({ week: final.week, text: `Perdimos la final de la ${CUP_LABELS[cup]}. Dolió.`, tone: 'bad' });
      // Perder la final de Oro igual es subir (los dos finalistas ascienden): el cierre
      // decía "¡Ascendemos a la Divisional A!" al lado de "una temporada sin grandes
      // historias para contar" (nov 2026). El ascenso es una historia.
      const destino = cup === 'oro' ? userSeasonFate(s) : null;
      if (destino?.kind === 'ascenso') {
        s.memorableMoments.push(`El ascenso a la ${destino.division.name} de la temporada ${s.seasonNumber}: la final se escapó, pero el club sube.`);
      }
      // La final de Plata perdida también es una historia (dic 2026): el cierre
      // titulaba "Finalistas de la Copa de Plata" y "llegaron más lejos que casi
      // todos", y en "Lo que queda" y en la nota de momentos no había final.
      if (cup === 'plata') {
        const nuestro = final.homeId === 'club' ? final.scoreHome : final.scoreAway;
        const suyo = final.homeId === 'club' ? final.scoreAway : final.scoreHome;
        const marcador = nuestro != null && suyo != null ? ` (${nuestro}-${suyo})` : '';
        s.memorableMoments.push(`La final de la Copa de Plata de la temporada ${s.seasonNumber}: se escapó con ${champName}${marcador}, pero el club llegó hasta ahí.`);
      }
      // La espina queda clavada: este rival se recuerda hasta la revancha.
      s.nemesis = {
        rivalId: final.winnerId,
        rivalName: champName,
        reason: `nos ganó la final de la ${CUP_LABELS[cup]} de la temporada ${s.seasonNumber}`,
      };
    } else {
      s.news.unshift({ week: final.week, text: `${champName} se quedó con la ${CUP_LABELS[cup]}.`, tone: 'neutral' });
    }
  }
}

/**
 * Avanza los playoffs al entrar a una semana posterior a la fase regular.
 * Devuelve true si el usuario tiene partido esta semana (la temporada sigue).
 */
export function advancePlayoffs(s: GameState, rng: Rng): boolean {
  const semiWeek = s.seasonLength + 1;
  const finalWeek = s.seasonLength + 2;

  if (!s.playoffs) {
    buildPlayoffs(s, rng);
    const P = s.playoffs!;
    const userTie = P.ties.find((t) => t.isUserMatch);
    if (userTie) {
      s.schedule[semiWeek - 1] = tieOpponent(userTie);
      return true;
    }
    // Sin el usuario: se simula todo de una y la temporada termina.
    for (const t of P.ties.filter((x) => x.round === 'semifinal')) simulateTie(s, t, rng);
    for (const cup of ['oro', 'plata'] as CupTier[]) {
      const final = buildFinal(s, cup);
      if (final) simulateTie(s, final, rng);
    }
    closeCups(s);
    return false;
  }

  const P = s.playoffs;

  if (s.week === finalWeek) {
    // Se jugaron las semis: la del usuario sale del historial, el resto se simula.
    for (const t of P.ties.filter((x) => x.round === 'semifinal')) {
      if (t.isUserMatch) fillUserTie(s, t);
      else if (!t.winnerId) simulateTie(s, t, rng);
    }
    const finals = (['oro', 'plata'] as CupTier[])
      .map((cup) => buildFinal(s, cup))
      .filter((t): t is PlayoffTie => t !== null);

    const userFinal = finals.find((t) => t.isUserMatch);
    if (userFinal) {
      s.schedule[finalWeek - 1] = tieOpponent(userFinal);
      const rivalName = legacyTeamName(s, tieOpponent(userFinal));
      logClubEvent(s, 'hito', `¡A la final de la ${CUP_LABELS[userFinal.cup]} contra ${rivalName}!`, semiWeek);
      s.news.unshift({ week: semiWeek, text: `¡Estamos en la final de la ${CUP_LABELS[userFinal.cup]}! Rival: ${rivalName}.`, tone: 'good' });
      // La otra final se simula ya, para que la agenda la muestre resuelta.
      for (const f of finals) if (!f.isUserMatch) simulateTie(s, f, rng);
      return true;
    }
    // Eliminados en semis: se simulan las finales y se cierra.
    if (P.userCup) {
      logClubEvent(s, 'animo', `Quedamos afuera en la semifinal de la ${CUP_LABELS[P.userCup]}.`, semiWeek);
      s.news.unshift({ week: semiWeek, text: `Nos quedamos afuera en semis de la ${CUP_LABELS[P.userCup]}.`, tone: 'bad' });
    }
    for (const f of finals) simulateTie(s, f, rng);
    closeCups(s);
    return false;
  }

  // Final del usuario jugada: cerrar todo.
  const userFinal = P.ties.find((t) => t.round === 'final' && t.isUserMatch);
  if (userFinal && !userFinal.winnerId) fillUserTie(s, userFinal);
  for (const t of P.ties) {
    if (!t.winnerId) simulateTie(s, t, rng);
  }
  closeCups(s);
  return false;
}

/** El cruce de playoffs que el club juega esa semana, si hay. */
export function cruceDelClub(s: GameState, week: number): PlayoffTie | undefined {
  return s.playoffs?.ties.find((t) => t.isUserMatch && t.week === week);
}

/**
 * Qué se jugaba el partido de playoffs del club en esa semana, contado para
 * el informe (nov 2026): ganar la final se veía igual que ganar la fecha 3
 * ("Victoria · Triunfo contra Los Cardales por 4 puntos"), y el título
 * recién aparecía al cerrar la temporada. Null en fase regular.
 */
export function lecturaDelCruce(
  s: GameState,
  week: number,
  won: boolean
): { etapa: string; veredicto?: string; linea: string } | null {
  const tie = cruceDelClub(s, week);
  if (!tie) return null;
  const copa = CUP_LABELS[tie.cup];
  if (tie.round === 'final') {
    return won
      ? { etapa: `Final · ${copa}`, veredicto: '¡Campeones!', linea: `¡Campeones de la ${copa}!` }
      : { etapa: `Final · ${copa}`, linea: tie.cup === 'oro' ? 'Subcampeones: la Copa de Oro se escapó en la final.' : 'La Copa de Plata se escapó en la final.' };
  }
  return won
    ? { etapa: `Semifinal · ${copa}`, linea: `A la final de la ${copa}.` }
    : { etapa: `Semifinal · ${copa}`, linea: `Afuera en la semifinal de la ${copa}.` };
}
