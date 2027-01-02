import { activePlayers, clubPosition } from './match';
import { pesos } from './nombres';
import { cajaNeta, fiadoPendiente } from './economy';
import { objectiveStatus } from './objectives';
import { sinComision } from './comision';
import { userSeasonFate } from './pyramid';
import type { GameState } from './types';
import { BALANCE } from './balance';
import { userLeagueId } from './world';
import { leagueEntryOf } from '../data/worldData';

export type Grade = 'Excelente' | 'Buena' | 'Regular' | 'Mala';

export interface SeasonDimension {
  key: string;
  label: string;
  score: number; // 0-100
  grade: Grade;
  detail: string;
}

export interface SeasonEvaluation {
  outcomeTitle: string;
  outcomeText: string;
  dimensions: SeasonDimension[];
  position: number;
  record: string;
  isGameOver: boolean;
}

function grade(score: number): Grade {
  if (score >= 75) return 'Excelente';
  if (score >= 55) return 'Buena';
  if (score >= 35) return 'Regular';
  return 'Mala';
}

/**
 * Qué alimenta los momentos memorables, dicho para el que los busca (sale de
 * los `memorableMoments.push` del motor: el partido, el asado, los eventos).
 * Va sin sujeto, para seguir a "Salen de…" o "Las historias salen de…": antes
 * arrancaba con "Los dan ganar en la hora", que no se entendía.
 */
// El umbral de la remontada sale de `balance.ts` (ene 2027): con P0-15 pasó
// de 10 a 15 y la nota del cierre y la Historia seguían diciendo "desde 10".
export const QUE_LOS_ALIMENTA = `ganar en la hora o remontar desde ${BALANCE.matchEffects.comebackDeficit} abajo, de un batacazo o de ganar por 25, de sacarse la espina con el rival que te eliminó, de un asado con la mesa llena, de la charla que hace que alguien se quede y de una despedida como se debe.`;

export function computeSeasonEvaluation(state: GameState): SeasonEvaluation {
  const row = state.standings.find((r) => r.teamId === 'club')!;
  const played = row.wins + row.losses;
  const winPct = played > 0 ? row.wins / played : 0;
  const position = clubPosition(state);
  const active = activePlayers(state.players);

  const oroChamp = state.playoffs?.champions.oro === 'club';
  const plataChamp = state.playoffs?.champions.plata === 'club';
  const finalPerdida = state.playoffs?.ties.find(
    (t) => t.round === 'final' && t.isUserMatch && t.winnerId !== undefined && t.winnerId !== 'club'
  );
  const lostFinal = !!finalPerdida;
  // Perder la final de la Copa de Plata (la de los que terminaron 5° a 8°) no
  // es ser subcampeón: el 7° de 10 leía "Subcampeones: la final se escapó".
  const lostPlataFinal = finalPerdida?.cup === 'plata';
  const cupBonus = oroChamp ? 18 : plataChamp ? 10 : lostFinal ? 5 : 0;
  // El club que se retira de la liga (quiebra o plantel desintegrado) no
  // termina la temporada: una quiebra en la fecha 2 leía "Resultado
  // deportivo: Excelente (2-0, 1° de 10)". Retirarse es el peor resultado
  // deportivo que hay, venga como venga la tabla.
  const isGameOver = state.phase === 'gameOver';
  // Bajar de categoría manda sobre el resto de la lectura: un 9° de 10 que
  // desciende leía "Club ordenado y sostenible: el club está mejor que como lo
  // encontraste" al lado del sello "Descendemos a la Divisional C".
  const desciende = !isGameOver && userSeasonFate(state)?.kind === 'descenso';
  // El puesto pesa según cuántos equipos tiene la liga: con la cuenta fija en
  // diez, el último de una liga de ocho sumaba como un 8° de 10 (P0-05).
  const equipos = Math.max(2, state.standings.length);
  const puestoRelativo = (equipos - position) / (equipos - 1);
  const sportScore = isGameOver
    ? Math.min(30, Math.round(winPct * 30))
    : Math.min(100, Math.round(winPct * 65 + puestoRelativo * 35) + cupBonus);
  // El fondo de la tabla: los tres últimos de diez, en proporción en otras ligas.
  const enElFondo = position > equipos - Math.ceil(equipos * 0.3);
  // La caja se mide contra lo que se necesita para seguir: lo que había al
  // arrancar o la inscripción del año que viene, lo que sea más (dic 2026: en
  // la T1 de la Carrera se arranca con $0, y $31 al cierre daba "Salud
  // financiera: Excelente" y "La caja está sana" al lado del aviso de que no
  // llegaba a la ficha de $300).
  const ficha = leagueEntryOf(userLeagueId(state))?.fee ?? BALANCE.economy.inscriptionFee;
  const cajaDeReferencia = Math.max(state.startingMoney, ficha, 1);
  // Y la caja es la de verdad: lo que hay menos lo que falta devolver del
  // fiado de la inscripción (dic 2026), que el verano cobra antes que nada.
  const debeFicha = fiadoPendiente(state);
  const caja = cajaNeta(state);
  const cajaJusta = caja < cajaDeReferencia;
  const masFlaca = caja < state.startingMoney;
  const moneyRatio = caja / cajaDeReferencia;
  const financeScore = caja < 0 ? 0 : Math.round(Math.min(100, moneyRatio * 55 + (caja > 0 ? 25 : 0)));
  const cajaFinal =
    debeFicha > 0
      ? `Caja final: ${pesos(state.club.money)} en caja, ${pesos(caja)} después de saldar la ficha`
      : `Caja final: ${pesos(state.club.money)}`;
  const retentionScore = Math.max(0, 100 - state.playersLeftCount * 20);
  const memorableScore = Math.min(100, state.memorableMoments.length * 25);
  const objectivesMet = state.objectives.filter((o) => objectiveStatus(state, o, true) === 'cumplido').length;
  const objectivesScore = state.objectives.length
    ? Math.round((objectivesMet / state.objectives.length) * 100)
    : 50;

  const dimensions: SeasonDimension[] = [
    {
      key: 'sport',
      label: 'Resultado deportivo',
      score: sportScore,
      grade: grade(sportScore),
      detail: isGameOver
        ? played === 0
          ? 'El club se retiró de la liga antes de jugar un partido.'
          : `El club se retiró de la liga después de ${played === 1 ? 'un partido' : `${played} partidos`}: ${row.wins} ${row.wins === 1 ? 'ganado' : 'ganados'}, ${row.losses} ${row.losses === 1 ? 'perdido' : 'perdidos'}, e iba ${position}° de ${state.standings.length}.`
        : `${row.wins} ${row.wins === 1 ? 'ganado' : 'ganados'}, ${row.losses} ${row.losses === 1 ? 'perdido' : 'perdidos'}. Posición final: ${position}° de ${state.standings.length}.`,
    },
    {
      key: 'finance',
      label: 'Salud financiera',
      score: financeScore,
      grade: grade(financeScore),
      detail:
        // Con la partida terminada no hay "año que viene" (dic 2026: la quiebra
        // de la Carrera decía "la inscripción del año que viene es de $300").
        ficha > state.startingMoney && !isGameOver
          ? `${cajaFinal} (arrancaste con ${pesos(state.startingMoney)}; la inscripción del año que viene es de ${pesos(ficha)}).`
          : `${cajaFinal} (arrancaste con ${pesos(state.startingMoney)}).`,
    },
    {
      key: 'retention',
      label: 'Retención de jugadores',
      score: retentionScore,
      grade: grade(retentionScore),
      detail:
        state.playersLeftCount === 0
          ? `Nadie abandonó el club. Plantel final: ${active.length} jugadores.`
          : state.playersLeftCount === 1
            ? `1 jugador se fue. Plantel final: ${active.length}.`
            : `${state.playersLeftCount} jugadores se fueron. Plantel final: ${active.length}.`,
    },
    {
      key: 'objectives',
      label: sinComision(state) ? 'Encargos de los que pusieron plata' : 'Objetivos de la comisión',
      score: objectivesScore,
      grade: grade(objectivesScore),
      detail:
        state.objectives.length === 0
          ? sinComision(state)
            ? 'Los que pusieron plata no dejaron encargos esta temporada.'
            : 'La comisión no encargó objetivos esta temporada.'
          : `${objectivesMet} de ${state.objectives.length} ${sinComision(state) ? 'encargos' : 'objetivos'} cumplidos.`,
    },
    {
      key: 'sportPrestige',
      label: 'Prestigio deportivo',
      score: state.club.sportPrestige,
      grade: grade(state.club.sportPrestige),
      detail: 'Cómo ve la liga al club como rival.',
    },
    {
      key: 'socialPrestige',
      label: 'Prestigio social',
      score: state.club.socialPrestige,
      grade: grade(state.club.socialPrestige),
      detail: 'Cuánta gente quiere pertenecer a este grupo.',
    },
    {
      key: 'memorable',
      label: 'Momentos memorables',
      score: memorableScore,
      grade: grade(memorableScore),
      // El informe de testing pidió saber qué los alimenta: "es la métrica más
      // alineada con la fantasía y la menos comunicada".
      detail:
        state.memorableMoments.length >= 3
          ? `${state.memorableMoments.length} momentos para el recuerdo.`
          : `${state.memorableMoments.length === 0 ? 'Una temporada sin grandes historias para contar' : state.memorableMoments.length === 1 ? 'Un momento para el recuerdo' : 'Dos momentos para el recuerdo'}. ${state.memorableMoments.length === 0 ? 'Las historias salen' : 'Salen'} de ${QUE_LOS_ALIMENTA}`,
    },
  ];

  let outcomeTitle: string;
  let outcomeText: string;

  if (isGameOver && state.club.money < 0) {
    outcomeTitle = 'Fracaso financiero';
    outcomeText = state.gameOverReason ?? 'El club quebró antes de terminar la temporada.';
  } else if (isGameOver) {
    outcomeTitle = 'Plantel desintegrado';
    outcomeText = state.gameOverReason ?? 'El club se quedó sin jugadores para competir.';
  } else if (oroChamp && state.club.socialClimate < 40) {
    outcomeTitle = 'Campeones… con el vestuario roto';
    outcomeText = 'Se llevaron la Copa de Oro, pero el grupo terminó quebrado. ¿Cuántos volverán el año que viene?';
  } else if (oroChamp) {
    outcomeTitle = '¡Campeones de la Copa de Oro!';
    outcomeText = 'Temporada soñada: el club se queda con la copa grande y el barrio habla de ustedes.';
  } else if (plataChamp) {
    outcomeTitle = 'Campeones de la Copa de Plata';
    outcomeText = 'No era la copa grande, pero es una vuelta olímpica igual. El grupo la festejó como corresponde.';
  } else if (lostPlataFinal) {
    outcomeTitle = 'Finalistas de la Copa de Plata';
    outcomeText = 'No era la copa grande y tampoco entró, pero de los que arrancaron los playoffs desde abajo, llegaron más lejos que casi todos.';
  } else if (lostFinal) {
    outcomeTitle = 'Subcampeones: la final se escapó';
    outcomeText = 'Llegar a la final ya fue un logro, pero la última pelota no quiso entrar. El año que viene es revancha.';
  } else if (position === 1) {
    outcomeTitle = 'Los mejores de la fase regular';
    outcomeText = 'Dominaron la temporada… hasta los playoffs. La tabla dice campeones morales; la copa dice otra cosa.';
  } else if (desciende && financeScore >= 60 && retentionScore >= 70) {
    outcomeTitle = 'Ordenados, pero un escalón más abajo';
    outcomeText =
      cajaJusta
        ? 'La caja sigue en positivo y el plantel no se desarmó, pero la tabla no perdonó: el año que viene se juega una divisional más abajo. Hay base para volver.'
        : 'La caja está sana y el plantel no se desarmó, pero la tabla no perdonó: el año que viene se juega una divisional más abajo. Hay base para volver.';
  } else if (desciende) {
    outcomeTitle = 'Temporada de descenso';
    outcomeText = 'Terminaron en el fondo de la tabla y se baja de categoría. A rearmar en el verano para volver a subir.';
  } else if (state.memorableMoments.length >= 3 && sportScore >= 45 && retentionScore >= 60) {
    outcomeTitle = 'Temporada inolvidable';
    outcomeText = 'Más allá de la tabla, esta temporada dejó historias que el grupo va a contar durante años.';
  } else if (retentionScore >= 80 && state.club.socialPrestige >= 60 && winPct < 0.45) {
    outcomeTitle = 'Gran grupo, poco roce deportivo';
    outcomeText = 'Deportivamente flojo, pero el grupo humano quedó fuerte y nadie se quiere ir. Hay base para crecer.';
  } else if (financeScore >= 60 && retentionScore >= 70 && cajaJusta) {
    // Con la caja más flaca que al arrancar no es "mejor que como lo
    // encontraste" (dic 2026: $213 → $137 leía "Caja sana", al lado del aviso
    // de que no llegaba a la inscripción).
    outcomeTitle = 'Club ordenado, con la caja justa';
    outcomeText = masFlaca
      ? 'El plantel quedó entero y la caja en positivo, aunque más flaca que al arrancar. No hubo gloria, pero el club sigue en pie.'
      : 'El plantel quedó entero y la caja en positivo, aunque todavía no alcanza para la inscripción del año que viene. No hubo gloria, pero el club sigue en pie.';
  } else if (financeScore >= 60 && retentionScore >= 70) {
    outcomeTitle = 'Club ordenado y sostenible';
    // "Que al arrancar la temporada" (dic 2026): decía "mejor que como lo
    // encontraste" también en la T4 de una Carrera, con el club fundado por vos.
    outcomeText = 'Caja sana, plantel estable. No hubo gloria, pero el club está mejor que al arrancar la temporada.';
  } else if (enElFondo) {
    outcomeTitle = 'Mala campaña';
    outcomeText = 'Terminaron en el fondo de la tabla y quedaron cosas por resolver. A rearmar en el verano.';
  } else if (sportScore >= 50 && financeScore >= 40 && retentionScore >= 60) {
    outcomeTitle = 'Temporada equilibrada';
    outcomeText = 'Ni gloria ni desastre: el club compitió, sobrevivió y aprendió. Para un club amateur, eso ya es bastante.';
  } else {
    outcomeTitle = 'Temporada con más dudas que certezas';
    outcomeText = 'El club llegó al final, pero entre deudas, bajas o malos resultados quedó la sensación de que algo hay que cambiar.';
  }

  return {
    outcomeTitle,
    outcomeText,
    dimensions,
    position,
    record: `${row.wins}-${row.losses}`,
    isGameOver,
  };
}

/** La figura del año: quién se llevó la temporada, para el cierre. */
export interface FiguraDeLaTemporada {
  playerId: string;
  name: string;
  /** Veces que fue la figura del partido. */
  mvps: number;
  /** Partidos en los que jugó (con minutos, sin forfeits). */
  partidos: number;
  /** Promedios por partido jugado. */
  pts: number;
  reb: number;
  ast: number;
}

/**
 * La figura de la temporada (UI_V2_PENDIENTES §3, "fin de temporada: la figura
 * del año"): el que más veces fue figura del partido; si empatan, el de mejor
 * nota media y después el que más puntos hizo. Cuenta la fase regular y los
 * playoffs (todo lo que está en `history`), nunca los forfeits. Para que no
 * gane uno que jugó un partido y la rompió, tiene que haber jugado al menos la
 * mitad de los partidos del club. Sin partidos jugados, no hay figura.
 */
export function figuraDeLaTemporada(state: GameState): FiguraDeLaTemporada | null {
  const jugados = state.history.filter((m) => !m.forfeit);
  if (jugados.length === 0) return null;
  const acc = new Map<string, { name: string; mvps: number; partidos: number; pts: number; reb: number; ast: number; nota: number }>();
  for (const m of jugados) {
    for (const l of m.box) {
      if (l.minutes <= 0) continue;
      const a = acc.get(l.playerId) ?? { name: l.name, mvps: 0, partidos: 0, pts: 0, reb: 0, ast: 0, nota: 0 };
      a.partidos += 1;
      a.pts += l.points;
      a.reb += l.rebounds;
      a.ast += l.assists;
      a.nota += l.rating;
      if (m.mvpId === l.playerId) a.mvps += 1;
      acc.set(l.playerId, a);
    }
  }
  const minimo = Math.ceil(jugados.length / 2);
  const candidatos = [...acc.entries()].filter(([, a]) => a.partidos >= minimo);
  if (candidatos.length === 0) return null;
  candidatos.sort(
    ([, a], [, b]) => b.mvps - a.mvps || b.nota / b.partidos - a.nota / a.partidos || b.pts - a.pts
  );
  const [playerId, a] = candidatos[0];
  // El nombre de hoy (un apodo puede haber cambiado), y el de la planilla si ya no está.
  const name = state.players.find((p) => p.id === playerId)?.name ?? a.name;
  const r1 = (n: number) => Math.round((n / a.partidos) * 10) / 10;
  return { playerId, name, mvps: a.mvps, partidos: a.partidos, pts: r1(a.pts), reb: r1(a.reb), ast: r1(a.ast) };
}
