import { BALANCE, clamp } from './balance';
import { apellido, listaY, pesos } from './nombres';
import { buildMarket, marketToPlayer, ORIGIN_SITUATIONS, worldToMarket } from '../data/market';
import { createInitialRoster } from '../data/players';
import { createRecruit } from '../data/recruits';
import { RIVALS } from '../data/rivals';
import { guardarHistoricos } from './historicos';
import {
  LEAGUES,
  LEAGUE_ENTRIES,
  PLAZA_DIVISION_ID,
  USER_DIVISION_ID,
  leagueEntryOf,
} from '../data/worldData';
import type { LeaguePrize } from '../data/worldData';
import {
  applyPromotionRelegation,
  divisionById,
  divisionsOfLeague,
  initialWorldDivisions,
  joinDivision,
  leagueOfDivision,
  leaguePromotes,
  rivalsForDivision,
  scheduleFor,
  semillaDelFixture,
} from './pyramid';
import { rollWeekBanter } from './banter';
import { abrirAgenda, buildLibreta, favorChance, favorRefusal, libretaPendienteAlCerrar, relacionEnFrase } from './carrera';
import { rollWeekMoment } from './moments';
import { gastosFijosDeLaFecha, weeklyFee } from './economy';
import { CAUSE_SHORT } from './mood';
import { generateObjectives } from './objectives';
import { clubPosition, suggestRotation, suggestStarters } from './match';
import { buildCoachMarket } from './coach';
import { computeSeasonEvaluation, figuraDeLaTemporada } from './evaluation';
import { rollPreseasonEvent } from './preseasonEvents';
import { logClubEvent, logPlayerEvent, semanaDeCierre } from './timeline';
import { marcarSalida, salidasDeLaTemporada, TEXTO_RETIRO } from './timeline';
import { loQuePideParaRenovar } from './sponsors';
import { buildWorld, dayLabel, emptyWorld, evolveWorldOffseason, mudarAlClub, titulosDelClub, worldPlayerName } from './world';
import { sumarTitulo, tramoEnElClub } from './trayectoria';
import { exesAlMercado, hablarConElEx, recibimiento, volverAlClub } from './exJugadores';
import { SAVE_VERSION } from './week';
import { Rng } from './rng';
import { eleccionValida, type CrestChoice } from './crest';
import { comision } from './comision';
import { promesaQueSeEvalua } from './promises';
import type {
  AbsenceDifficulty,
  Club,
  ContinuityStatus,
  DemandType,
  ExpectedRole,
  FeeStatus,
  GameState,
  Grievance,
  GrievanceCause,
  MarketPlayer,
  NewsTone,
  PastSeason,
  Player,
  PreseasonState,
  PreseasonSummaryEntry,
  WeekDay,
} from './types';

// ---------- Etiquetas de exigencias ----------

export const DEMAND_LABELS: Record<DemandType, string> = {
  fichaje_pagado: 'Que el club pague su pase',
  beca: 'No pagar cuota (beca total)',
  beca_parcial: 'Pagar media cuota',
  titularidad: 'Ser titular',
  minutos: 'Lugar asegurado en la rotación',
  amigo: 'Que también venga un amigo suyo',
  competitivo: 'Un equipo que pelee arriba',
  ambiente: 'Un buen ambiente social',
  sin_entrenar: 'No entrenar regularmente',
};

/**
 * Lo que se le promete, dicho entero (dic 2026, decidido por delegación de Gabi: la beca y
 * la media beca duran la temporada; en el verano vuelve a pagar y puede volver
 * a pedirla). La etiqueta corta de arriba va en la fila del mercado; ésta, en
 * la promesa, el diario y el diálogo de la negociación.
 */
export function promesaDe(demand: DemandType): string {
  if (demand === 'beca') return 'No pagar cuota por esta temporada (beca total)';
  if (demand === 'beca_parcial') return 'Pagar media cuota por esta temporada';
  return DEMAND_LABELS[demand];
}

/** Contraoferta disponible para cada exigencia (si existe). */
export const COUNTER_OFFERS: Partial<Record<DemandType, { label: string; result: string }>> = {
  beca: { label: 'Ofrecerle media beca', result: 'beca_parcial' },
  titularidad: { label: 'Asegurarle rotación, no titularidad', result: 'minutos' },
  fichaje_pagado: { label: 'Pagar la mitad del pase entre los dos', result: 'medio_pase' },
};

export const CONTINUITY_LABELS: Record<ContinuityStatus, { label: string; cls: string }> = {
  confirmado: { label: 'Confirmado', cls: 'good' },
  dudando: { label: 'Está dudando', cls: 'warn' },
  no_respondio: { label: 'No respondió', cls: 'warn' },
  quiere_irse: { label: 'Quiere irse', cls: 'bad' },
  retirado: { label: 'Se retiró', cls: 'bad' },
  pide_condicion: { label: 'Pide una condición', cls: 'accent' },
};

// ---------- Helpers ----------

function ps(s: GameState): PreseasonState {
  if (!s.preseason) throw new Error('No hay pretemporada activa');
  return s.preseason;
}

function psSpend(s: GameState, concept: string, amount: number): void {
  s.club.money -= amount;
  s.ledger.push({ week: 0, concept, amount: -amount });
  ps(s).moneySpent += amount;
}

function psEarn(s: GameState, concept: string, amount: number): void {
  s.club.money += amount;
  s.ledger.push({ week: 0, concept, amount });
}

function psLog(s: GameState, text: string): void {
  ps(s).log.unshift(`S${ps(s).week}: ${text}`);
}

function addPromise(s: GameState, playerId: string, playerName: string, type: DemandType, label: string): void {
  s.promises.push({ playerId, playerName, type, label, season: s.seasonNumber });
}

export function confirmedPlayers(s: GameState): Player[] {
  const p = s.preseason;
  if (!p) return s.players.filter((x) => !x.leftClub);
  return s.players.filter((x) => !x.leftClub && p.continuity[x.id] === 'confirmado');
}

/** Cuotas semanales proyectadas con los confirmados de hoy. */
export function projectedWeeklyFees(s: GameState): number {
  return confirmedPlayers(s).reduce((sum, p) => sum + weeklyFee(p), 0);
}

// ---------- Continuidad del plantel ----------

/** Lo que pide el que se fue de vacaciones masticando bronca, según el motivo. */
const DEMAND_POR_BRONCA: Record<GrievanceCause, DemandType> = {
  minutos: 'minutos',
  promesa: 'titularidad',
  plata: 'beca_parcial',
  trato: 'ambiente',
  grupo: 'ambiente',
  proyecto: 'competitivo',
};

/** La bronca que cruza el verano: viva (nivel 2 o más) y de la temporada que terminó. */
export function broncaQueCruza(p: Player, seasonNumber: number): Grievance | null {
  const g = p.grievance;
  return g && g.level >= 2 && g.season === seasonNumber - 1 ? g : null;
}

/** Lo que el verano tiene para recordar: una copa, el ascenso sin copa, o nada. */
type Titulo = false | 'titulo' | 'ascenso';

/**
 * El pedido de plata mirado contra lo que el jugador ya tiene (dic 2026): el
 * de media beca que "pide pagar media cuota" ya la paga, así que aceptar no
 * cambiaba nada y la contraoferta ("ofrecerle media beca") tampoco. El que ya
 * tiene media beca pide la entera; el becado del todo no tiene qué pedir
 * (null). Los demás pedidos pasan como vienen.
 */
function pedidoDePlata(p: Player, demand: DemandType): DemandType | null {
  if (demand !== 'beca' && demand !== 'beca_parcial') return demand;
  if (p.feeStatus === 'beca_total') return null;
  if (p.feeStatus === 'beca_parcial') return 'beca';
  return demand;
}

function assignContinuity(
  p: Player,
  club: Club,
  rng: Rng,
  firstSeason: boolean,
  seasonNumber: number,
  inPlaza: boolean,
  titulo: Titulo = false
): { status: ContinuityStatus; demand?: DemandType; memoria?: 'titulo' | 'bronca' } {
  if (firstSeason) {
    // Temporada 1: el grupo viene junto; solo algunos plantean cosas.
    if (p.personality === 'mercenario') return { status: 'pide_condicion', demand: 'beca_parcial' };
    if (p.personality === 'protagonista' && rng.chance(0.35)) return { status: 'pide_condicion', demand: 'titularidad' };
    if (p.personality === 'talentoso_informal' && rng.chance(0.4)) return { status: 'no_respondio' };
    if (rng.chance(0.12)) return { status: 'dudando' };
    return { status: 'confirmado' };
  }

  if (p.age >= 36 && rng.chance(0.5)) return { status: 'retirado' };
  if (p.age >= 34 && p.physical < 55 && rng.chance(0.25)) return { status: 'retirado' };
  if (p.status === 'al_borde') return { status: 'quiere_irse' };
  if (p.motivation < 35) return rng.chance(0.6) ? { status: 'quiere_irse' } : { status: 'dudando' };

  // La plaza se cobra en el vestuario: pasar el año ahí les queda chico a los
  // que juegan al básquet en serio. El competitivo condiciona la vuelta, y el
  // que vive de su cartel directamente arma el bolso.
  if (inPlaza) {
    if (p.personality === 'competitivo' && p.technique >= BALANCE.plaza.ambitionMinTech) {
      const roll = rng.range(0, 1);
      if (roll < 0.25) return { status: 'quiere_irse' };
      if (roll < 0.75) return { status: 'pide_condicion', demand: 'competitivo' };
    }
    if (
      (p.personality === 'protagonista' || p.personality === 'mercenario') &&
      p.technique >= BALANCE.plaza.ambitionMinTech &&
      rng.chance(0.4)
    ) {
      return { status: 'quiere_irse' };
    }
  }

  // La promesa rota del año pasado se cobra acá: el que quedó pagando vuelve
  // con condiciones duras… o directamente con el bolso armado.
  if (p.grudge && p.grudge.season === seasonNumber - 1) {
    const roll = rng.range(0, 1);
    if (roll < 0.2) return { status: 'quiere_irse' };
    if (roll < 0.75) {
      const demand: DemandType =
        p.grudge.type === 'titularidad' || p.grudge.type === 'minutos' ? 'titularidad' : 'beca_parcial';
      return { status: 'pide_condicion', demand };
    }
    return { status: 'dudando' };
  }

  // La memoria entre temporadas (sep 2026, lo que quedaba del informe de
  // testing). El agravio: el que se fue de vacaciones masticando bronca no
  // vuelve como si nada: con ruptura (nivel 3) capaz que no vuelve; con bronca
  // (nivel 2) vuelve pidiendo lo que le faltó.
  const bronca = broncaQueCruza(p, seasonNumber);
  if (bronca) {
    const roll = rng.range(0, 1);
    if (bronca.level >= 3 && roll < 0.45) return { status: 'quiere_irse', memoria: 'bronca' };
    if (roll < 0.8) return { status: 'pide_condicion', demand: DEMAND_POR_BRONCA[bronca.cause], memoria: 'bronca' };
    return { status: 'dudando', memoria: 'bronca' };
  }
  // El título: el campeón (o el que subió) no se va. Al que iba a dudar o a
  // condicionar, la vuelta olímpica lo convence la mitad de las veces.
  if (titulo && rng.chance(0.5)) return { status: 'confirmado', memoria: 'titulo' };

  switch (p.personality) {
    case 'leal':
      return { status: 'confirmado' };
    case 'veterano':
      return rng.chance(0.9) ? { status: 'confirmado' } : { status: 'retirado' };
    case 'cumplidor':
      return rng.chance(0.85) ? { status: 'confirmado' } : { status: 'dudando' };
    case 'social':
      if (club.socialClimate >= 50) return rng.chance(0.85) ? { status: 'confirmado' } : { status: 'dudando' };
      return rng.chance(0.6) ? { status: 'dudando' } : { status: 'confirmado' };
    case 'competitivo':
      if (club.sportPrestige < 42 && rng.chance(0.4)) return { status: 'pide_condicion', demand: 'competitivo' };
      return rng.chance(0.8) ? { status: 'confirmado' } : { status: 'dudando' };
    case 'mercenario': {
      const roll = rng.range(0, 1);
      if (roll < 0.45) return { status: 'pide_condicion', demand: 'beca' };
      if (roll < 0.75) return { status: 'pide_condicion', demand: 'beca_parcial' };
      return { status: 'quiere_irse' };
    }
    case 'protagonista':
      if (p.expectedRole === 'titular' && rng.chance(0.55)) return { status: 'confirmado' };
      return rng.chance(0.7) ? { status: 'pide_condicion', demand: 'titularidad' } : { status: 'dudando' };
    case 'talentoso_informal': {
      const roll = rng.range(0, 1);
      if (roll < 0.5) return { status: 'no_respondio' };
      if (roll < 0.8) return { status: 'dudando' };
      return { status: 'confirmado' };
    }
  }
}

function buildPreseasonState(
  players: Player[],
  club: Club,
  rng: Rng,
  firstSeason: boolean,
  seasonNumber = 1,
  marketFromWorld: MarketPlayer[] = [],
  inPlaza = false,
  titulo: Titulo = false,
  exNombres: readonly string[] = []
): PreseasonState {
  const continuity: Record<string, ContinuityStatus> = {};
  const playerDemands: Record<string, DemandType> = {};
  const log: string[] = [];

  const active = players.filter((p) => !p.leftClub);
  const porTitulo: string[] = [];
  for (const p of active) {
    const r = assignContinuity(p, club, rng, firstSeason, seasonNumber, inPlaza, titulo);
    if (r.demand) {
      const d = pedidoDePlata(p, r.demand);
      if (d) r.demand = d;
      else {
        // Ya tiene la beca que iba a pedir: no hay nada que negociar.
        r.status = 'confirmado';
        delete r.demand;
      }
    }
    continuity[p.id] = r.status;
    if (r.demand) playerDemands[p.id] = r.demand;
    if (r.memoria === 'titulo') porTitulo.push(p.name);
    if (r.memoria === 'bronca') {
      const g = p.grievance!;
      log.push(
        r.status === 'quiere_irse'
          ? `${p.name} se fue de vacaciones masticando bronca por ${CAUSE_SHORT[g.cause]} y volvió con el bolso armado.`
          : r.status === 'pide_condicion'
            ? `${p.name} no se olvidó de ${CAUSE_SHORT[g.cause]}: vuelve, pero con la cuenta hecha.`.replace(' de el ', ' del ')
            : `${p.name} sigue masticando bronca por ${CAUSE_SHORT[g.cause]}. Duda.`
      );
    }
  }
  if (porTitulo.length > 0) {
    // El subcampeón que subió no ganó nada: lo que pesa es el ascenso.
    log.push(`${titulo === 'ascenso' ? 'El ascenso' : 'El título'} pesa: ${listaY(porTitulo)} ${porTitulo.length === 1 ? 'confirmó' : 'confirmaron'} antes de que preguntes.`);
  }

  // Red de seguridad: que siempre quede una base de confirmados.
  const minConfirmed = firstSeason ? 8 : 4;
  const confirmed = active.filter((p) => continuity[p.id] === 'confirmado');
  if (confirmed.length < minConfirmed) {
    const rest = active
      .filter((p) => continuity[p.id] !== 'confirmado' && continuity[p.id] !== 'retirado')
      .sort((a, b) => b.commitment - a.commitment);
    for (const p of rest.slice(0, minConfirmed - confirmed.length)) {
      continuity[p.id] = 'confirmado';
      delete playerDemands[p.id];
    }
  }

  return {
    week: 1,
    totalWeeks: BALANCE.preseason.weeks,
    gestionesLeft: BALANCE.preseason.gestionesPerWeek,
    chosenDivisionId: null,
    continuity,
    playerDemands,
    market: buildMarket(rng, { fromWorld: marketFromWorld, takenNames: active.map((x) => x.name), exNombres, sinHistoriaPrevia: !firstSeason }),
    negotiation: null,
    counterUsed: {},
    actionOutcome: null,
    pendingEvent: null,
    eventOutcome: null,
    // Con la semana adelante, como cada renglón que suma `psLog` (dic 2026: en
    // la T2 "S1: Los años pesan…" convivía con "El título pesa…" sin semana).
    log: log.map((l) => `S1: ${l}`),
    moneySpent: 0,
    summary: null,
  };
}

// ---------- Inscripción: la oferta de ligas ----------

export interface LeagueOption {
  divisionId: string;
  leagueId: string;
  leagueName: string;
  divisionName: string;
  gameDay: WeekDay;
  gameTimes: string[];
  fee: number;
  /** Lectura del nivel según los rivales de esa liga. */
  levelLabel: string;
  /** Nota con carácter de la opción (qué se gana y qué se paga). */
  note: string;
  isCurrent: boolean;
  isPlaza: boolean;
  /**
   * Acá te conocen: si no llegás con la inscripción, te la fían (deuda que
   * se devuelve durante la temporada). Las ligas nuevas cobran contado.
   */
  trusts: boolean;
  /** Fechas de la fase regular: los torneos cortos tienen menos. */
  weeks: number;
  /** La liga mueve equipos entre divisionales al cierre de la temporada. */
  promotes: boolean;
  /** Te guardaron el lugar: volvés a la categoría que dejaste. */
  isHeld: boolean;
  /** Premio en plata del podio, si la liga reparte. */
  prize?: LeaguePrize;
  /** Lo que mueve anotarse acá (una sola vez, al inscribirse). */
  prestigeOnJoin?: { sport?: number; social?: number };
  /** Si el club no puede anotarse, por qué. */
  locked?: string;
}

/**
 * El nivel de una liga para este plantel, no en abstracto: "Nivel para
 * pasear" en la Divisional C recién descendidos con 1-8 era cierto para el
 * mundo y una cargada para el club. Se compara la fuerza de los rivales con
 * la técnica del quinteto sugerido (la misma escala que el motor usa para el
 * batacazo). El club rinde unos 10 puntos por debajo de su técnica (química,
 * cansancio, banco): medido con 12 semillas × 2 temporadas, con los rivales
 * 10 puntos abajo gana ~60%; parejos en el papel, ~26%; 8 a 13 arriba, ~9%.
 * Sin quinteto para medir (el club recién fundado), la lectura absoluta.
 */
function levelLabelFor(avgStrength: number, clubSkill: number | null): string {
  if (clubSkill === null) {
    if (avgStrength >= 68) return 'Nivel muy duro';
    if (avgStrength >= 58) return 'Nivel competitivo';
    if (avgStrength >= 48) return 'Nivel accesible';
    return 'Nivel para pasear';
  }
  const d = avgStrength - clubSkill;
  if (d >= 4) return 'Nivel muy duro';
  if (d >= -6) return 'Nivel duro';
  if (d >= -14) return 'Nivel parejo';
  if (d >= -22) return 'Nivel accesible';
  return 'Nivel para pasear';
}

/** Técnica media del quinteto sugerido con el plantel de hoy (sin los que se quieren ir); null si no llega a cinco. */
function clubSkillForLevel(s: GameState): number | null {
  const plantel = s.players.filter((p) => !p.leftClub && s.preseason?.continuity[p.id] !== 'quiere_irse');
  const ids = suggestStarters(plantel);
  if (ids.length < 5) return null;
  return ids.reduce((sum, id) => sum + plantel.find((p) => p.id === id)!.technique, 0) / ids.length;
}

/**
 * Arma una opción de la oferta. Los rivales salen del mundo vivo: la
 * divisional que te guardaron siguió teniendo ascensos y descensos sin vos,
 * y el nivel que se muestra es el de este año, no el del año que te fuiste.
 */
function optionFor(s: GameState, divisionId: string, opts: { held?: boolean } = {}): LeagueOption {
  const division = divisionById(divisionId)!;
  const league = LEAGUES.find((l) => l.id === division.leagueId)!;
  const entry = leagueEntryOf(league.id);
  const isCurrent = divisionId === s.divisionId;
  const isPlaza = divisionId === PLAZA_DIVISION_ID;
  const held = !!opts.held;
  const rivals = isCurrent ? s.rivals : rivalsForDivision(s, divisionId);
  const avg = rivals.reduce((sum, r) => sum + r.strength, 0) / Math.max(1, rivals.length);
  const known = isCurrent || held;
  const below = divisionsOfLeague(league.id).find((d) => d.level === division.level + 1);
  const above = divisionsOfLeague(league.id).find((d) => d.level === division.level - 1);
  const movimientos: string[] = [];
  if (above) movimientos.push(`los dos finalistas de la Copa de Oro ascienden a la ${above.name}`);
  if (below) movimientos.push(`los dos últimos se van a la ${below.name}`);
  const remate = !above
    ? ' Arriba no hay nada: es la categoría más alta de la liga.'
    : !below
      ? ' Abajo no hay nada: de acá no se baja.'
      : '';
  // El club nuevo del modo Carrera no tiene "categoría de siempre": lo anotan
  // porque al delegado lo conocés de jugador, y te fía la ficha a cuenta de eso.
  const nuevo = s.mode === 'carrera' && s.seasonNumber === 1;
  // El que acaba de subir o bajar no tiene "categoría de siempre": la pisa
  // por primera vez (o vuelve a ella). La liga lo conoce igual, y le fía igual.
  const movido = isCurrent ? s.preseason?.movido : undefined;
  const desde = movido ? divisionById(movido.fromDivisionId)?.name ?? 'la categoría anterior' : '';
  const note = isCurrent
    ? nuevo
      ? `La liga del barrio, donde jugaste hasta la rodilla. Al delegado lo conocés de jugador: a un club nuevo lo anota igual, y si no llegás con la plata te fía la ficha a cuenta de tu cara. La categoría se mueve: ${movimientos.join(' y ')}.${remate}`
      : movido?.kind === 'ascenso'
        ? `La categoría a la que subiste: en la liga te conocen de la ${desde} y te fían la ficha si no llegás con la plata. Otros rivales, más duros. La categoría se mueve: ${movimientos.join(' y ')}.${remate}`
        : movido?.kind === 'descenso'
          ? `La categoría a la que bajaste desde la ${desde}: en la liga te conocen igual y te fían la ficha si no llegás con la plata. A pelear para volver. La categoría se mueve: ${movimientos.join(' y ')}.${remate}`
          : leaguePromotes(league.id)
            ? `Tu categoría de siempre: acá te conocen y te fían la ficha si no llegás con la plata. La categoría se mueve: ${movimientos.join(' y ')}.${remate}`
            : 'Tu liga de siempre: acá te conocen, y si no llegás con la plata, te la fían (deuda que se paga en temporada).'
    : held
      ? 'Te guardaron el lugar: el dueño de la liga te conoce, y si no llegás con la plata, te la fía. Volvés a la categoría que dejaste.'
      : entry?.note ?? 'Una liga nueva para el club.';

  const minPrestige = entry?.minSportPrestige;
  const locked =
    !isCurrent && !held && minPrestige !== undefined && s.club.sportPrestige < minPrestige
      ? `Piden antecedentes: al menos ${minPrestige} de prestigio deportivo y el club tiene ${Math.round(s.club.sportPrestige)}.`
      : undefined;

  return {
    divisionId,
    leagueId: league.id,
    leagueName: league.name,
    divisionName: division.name,
    gameDay: division.gameDay,
    gameTimes: division.gameTimes,
    fee: isPlaza ? 0 : entry?.fee ?? BALANCE.economy.inscriptionFee,
    levelLabel: levelLabelFor(avg, clubSkillForLevel(s)),
    note,
    isCurrent,
    isPlaza,
    // Te fía la liga donde ya estás y la que te guarda el lugar; las nuevas
    // cobran contado hasta que te conozcan.
    trusts: known ? true : entry?.trusts ?? false,
    weeks: rivals.length,
    promotes: leaguePromotes(league.id),
    isHeld: held,
    prize: entry?.prize,
    prestigeOnJoin: !isCurrent && !held ? entry?.prestigeOnJoin : undefined,
    locked,
  };
}

/**
 * La oferta de ligas de esta pretemporada: tu divisional actual, las que te
 * guardan el lugar y las ligas donde el club puede entrar de afuera. La
 * elección se hace con PS_CHOOSE_LEAGUE y se paga al cierre.
 */
export function inscriptionOffer(s: GameState): LeagueOption[] {
  const options: LeagueOption[] = [optionFor(s, s.divisionId)];
  for (const heldId of s.heldDivisionIds ?? []) {
    if (heldId !== s.divisionId && divisionById(heldId)) options.push(optionFor(s, heldId, { held: true }));
  }
  const currentLeagueId = leagueOfDivision(s.divisionId)?.id;
  for (const entry of LEAGUE_ENTRIES) {
    if (entry.leagueId === currentLeagueId) continue;
    if (options.some((o) => o.leagueId === entry.leagueId)) continue;
    options.push(optionFor(s, entry.entryDivisionId));
  }
  return options;
}

/**
 * El premio en plata del podio: las ligas que lo reparten lo pagan al cierre
 * de la temporada (hoy, el torneo corto del Comercio).
 */
export function seasonPrize(state: GameState): { amount: number; text: string } | null {
  const leagueId = leagueOfDivision(state.divisionId)?.id;
  const prize = leagueId ? leagueEntryOf(leagueId)?.prize : undefined;
  if (!prize) return null;
  const P = state.playoffs;
  if (!P) return null;
  const leagueName = LEAGUES.find((l) => l.id === leagueId)?.name ?? 'la liga';
  if (P.champions.oro === 'club') {
    return { amount: prize.champion, text: `Premio de campeón de la ${leagueName}: $${prize.champion} que pusieron los auspiciantes.` };
  }
  const finalOro = P.ties.find((t) => t.cup === 'oro' && t.round === 'final');
  if (finalOro && (finalOro.homeId === 'club' || finalOro.awayId === 'club')) {
    return { amount: prize.runnerUp, text: `Premio de finalista de la ${leagueName}: $${prize.runnerUp}.` };
  }
  if (P.champions.plata === 'club') {
    return { amount: prize.silver, text: `Premio por ganar la Copa de Plata de la ${leagueName}: $${prize.silver}.` };
  }
  return null;
}

// ---------- Arranques ----------

/** Partida nueva que empieza por la pretemporada (la inscripción se paga al cierre). */
export function createPreseasonNewGame(seed: number, difficulty: AbsenceDifficulty = 'medio'): GameState {
  const rng = new Rng(seed);
  const players = createInitialRoster(rng);

  const state: GameState = {
    saveVersion: SAVE_VERSION,
    seed: 0,
    seasonNumber: 1,
    objectives: [],
    pastSeasons: [],
    week: 1,
    seasonLength: BALANCE.season.weeks,
    phase: 'preseason',
    club: {
      name: 'Atlético El Parque',
      money: BALANCE.economy.startingMoney + BALANCE.absenceDifficulty[difficulty].cajaExtra,
      socialClimate: 62,
      organization: 50,
      sportPrestige: 40,
      socialPrestige: 45,
    },
    players,
    rivals: RIVALS,
    schedule: scheduleFor(RIVALS, semillaDelFixture(seed, 1, USER_DIVISION_ID)),
    worldSeed: seed,
    standings: [
      { teamId: 'club', wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 },
      ...RIVALS.map((r) => ({ teamId: r.id, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 })),
    ],
    actionsChosen: [],
    actionsLog: [],
    actionsUsed: [],
    pendingEvent: null,
    eventOutcome: null,
    starters: [],
    rotation: [],
    callUp: [],
    live: null,
    lastMatch: null,
    history: [],
    news: [
      { week: 0, text: 'Arranca la pretemporada: hay que confirmar el plantel e inscribir al club antes de la fecha límite.', tone: 'neutral' },
      { week: 0, text: 'Sos el nuevo manager de Atlético El Parque. Primero, armá el equipo.', tone: 'good' },
    ],
    ledger: [{ week: 0, concept: 'Caja inicial del club', amount: BALANCE.economy.startingMoney + BALANCE.absenceDifficulty[difficulty].cajaExtra }],
    memorableMoments: [],
    clubTimeline: [
      { season: 1, week: 0, kind: 'hito', text: 'Nace Atlético El Parque: hay que armar el plantel para la primera temporada.' },
    ],
    playersLeftCount: 0,
    sponsorWeeks: 0,
    gameOverReason: null,
    startingMoney: BALANCE.economy.startingMoney + BALANCE.absenceDifficulty[difficulty].cajaExtra,
    promises: [],
    preseason: null,
    world: emptyWorld(),
    playoffs: null,
    coach: null,
    coachMarket: buildCoachMarket(1, seed, players.map((p) => apellido(p.name))),
    trialCandidate: null,
    divisionId: USER_DIVISION_ID,
    worldDivisions: initialWorldDivisions(USER_DIVISION_ID),
    heldDivisionIds: [],
    absenceDifficulty: difficulty,
  };
  state.preseason = buildPreseasonState(players, state.club, rng, true);
  state.seed = rng.nextSeed();
  return state;
}

/**
 * Modo Carrera: el club desde cero (ver `carrera.ts`). Sin plantel, con la
 * plata que se junta entre amigos y una libreta de contactos en vez de un
 * mercado. El nombre y los colores los puso el jugador al fundarlo.
 */
/**
 * Lo que dice el cierre del fiado de la inscripción. La cuota semanal es
 * `min(debtInstallment, lo que falta)` (economy.ts): con $2 fiados decía "Se
 * devuelve en cuotas de $80 por semana" (dic 2026).
 */
export function textoDelFiado(owed: number): string {
  const cuota = BALANCE.economy.debtInstallment;
  const devolucion =
    owed <= cuota
      ? `Se devuelve entero con la primera semana de la temporada`
      : `Se devuelve en cuotas de $${cuota} por semana durante la temporada`;
  return `No alcanzaba para la inscripción y la liga te fió $${owed}: acá te conocen. ${devolucion} — y si no pagás, la liga aprieta (prestigio social -${BALANCE.preseason.fiadoSocialHit}).`;
}

export function createCareerNewGame(
  seed: number,
  difficulty: AbsenceDifficulty = 'medio',
  opts: { clubName: string; colors: [string, string]; crest?: CrestChoice }
): GameState {
  const rng = new Rng(seed);
  const C = BALANCE.carrera;
  const name = opts.clubName.trim() || 'Club de los Amigos';

  const state: GameState = {
    saveVersion: SAVE_VERSION,
    seed: 0,
    seasonNumber: 1,
    objectives: [],
    pastSeasons: [],
    week: 1,
    seasonLength: BALANCE.season.weeks,
    phase: 'preseason',
    mode: 'carrera',
    club: {
      name,
      colors: opts.colors,
      // Sólo si es una elección usable: sin ella, el escudo sale del id, como antes.
      ...(eleccionValida(opts.crest) ? { crest: eleccionValida(opts.crest)! } : {}),
      money: C.startingMoney + BALANCE.absenceDifficulty[difficulty].cajaExtra,
      socialClimate: 55,
      organization: 35,
      sportPrestige: C.sportPrestige,
      socialPrestige: C.socialPrestige,
    },
    players: [],
    rivals: RIVALS,
    schedule: scheduleFor(RIVALS, semillaDelFixture(seed, 1, USER_DIVISION_ID)),
    worldSeed: seed,
    standings: [
      { teamId: 'club', wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 },
      ...RIVALS.map((r) => ({ teamId: r.id, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 })),
    ],
    actionsChosen: [],
    actionsLog: [],
    actionsUsed: [],
    pendingEvent: null,
    eventOutcome: null,
    starters: [],
    rotation: [],
    callUp: [],
    live: null,
    lastMatch: null,
    history: [],
    news: [
      {
        week: 0,
        text: `Nace ${name}. No hay plantel: hay una libreta con tu gente. Necesitás ${BALANCE.preseason.minPlayers} para inscribir al club, y tenés ${BALANCE.preseason.weeks} semanas.`,
        tone: 'neutral',
      },
      { week: 0, text: 'Te comiste los cruzados. Lo único que te queda del básquet es armar tu propio club.', tone: 'good' },
    ],
    ledger: [{ week: 0, concept: 'Lo que juntaste entre amigos para arrancar', amount: C.startingMoney + BALANCE.absenceDifficulty[difficulty].cajaExtra }],
    memorableMoments: [],
    clubTimeline: [
      { season: 1, week: 0, kind: 'hito', text: `Nace ${name}: una libreta de contactos, una pelota y cuatro semanas para juntar ocho.` },
    ],
    playersLeftCount: 0,
    sponsorWeeks: 0,
    gameOverReason: null,
    startingMoney: C.startingMoney + BALANCE.absenceDifficulty[difficulty].cajaExtra,
    promises: [],
    preseason: null,
    world: emptyWorld(),
    playoffs: null,
    coach: null,
    coachMarket: buildCoachMarket(1, seed),
    trialCandidate: null,
    divisionId: USER_DIVISION_ID,
    worldDivisions: initialWorldDivisions(USER_DIVISION_ID),
    heldDivisionIds: [],
    absenceDifficulty: difficulty,
  };
  state.preseason = {
    week: 1,
    totalWeeks: BALANCE.preseason.weeks,
    gestionesLeft: BALANCE.preseason.gestionesPerWeek,
    chosenDivisionId: null,
    continuity: {},
    playerDemands: {},
    market: buildLibreta(rng),
    negotiation: null,
    counterUsed: {},
    actionOutcome: null,
    pendingEvent: null,
    eventOutcome: null,
    log: ['S1: Abriste la libreta. Empezá por el que seguro te dice que sí.'],
    moneySpent: 0,
    summary: null,
    libreta: true,
  };
  state.seed = rng.nextSeed();
  return state;
}

/**
 * Cierra la temporada terminada y abre la pretemporada de la siguiente:
 * el plantel evoluciona en el verano y cada jugador define su situación.
 */
const seasonNumberNuevo = (s: GameState) => s.seasonNumber + 1;

export function startPreseason(state: GameState): GameState {
  const rng = new Rng(state.seed);
  const survivors = state.players.filter((p) => !p.leftClub);

  // El fiado no cruza el verano: al cerrar el año, la liga pasa a cobrar lo
  // que haya quedado en el cuaderno. Si la caja no llega, queda en rojo y la
  // pretemporada lo va a hacer doler (la comisión tapa agujeros con prestigio).
  const oldDebt = state.inscriptionDebt;
  const debtSettled = oldDebt && oldDebt.remaining > 0 ? oldDebt.remaining : 0;
  // El premio del podio (las ligas que reparten) entra en la caja del verano.
  const prize = seasonPrize(state);
  const inheritedMoney = state.club.money - debtSettled + (prize?.amount ?? 0);

  // La memoria entre temporadas: el título (una copa, o el ascenso) pesa en
  // el verano: los jugadores vuelven con más ganas y menos ganas de irse.
  // (Los ascensos y descensos se calculan acá y se aplican más abajo.)
  const champions = state.playoffs?.champions ?? {};
  const promo = applyPromotionRelegation(state);

  const finishedRow = state.standings.find((r) => r.teamId === 'club')!;
  const jugadaEn = divisionById(state.divisionId);
  const jugadaEnLiga = jugadaEn ? LEAGUES.find((l) => l.id === jugadaEn.leagueId) : undefined;
  const finishedSeason: PastSeason = {
    season: state.seasonNumber,
    record: `${finishedRow.wins}-${finishedRow.losses}`,
    position: clubPosition(state),
    outcome: computeSeasonEvaluation(state).outcomeTitle,
    money: state.club.money,
    // El palmarés dice en qué categoría se jugó y si el año terminó subiendo o bajando.
    division: jugadaEn ? `${jugadaEnLiga?.name ?? ''} · ${jugadaEn.name}`.replace(/^ · /, '') : undefined,
    moved: promo.userMoved
      ? { kind: promo.userMoved, to: divisionById(promo.nextDivisionId)?.name ?? 'otra divisional' }
      : undefined,
    seasonLength: state.seasonLength,
    figura: figuraDeLaTemporada(state)?.name,
  };
  const titulo: Titulo =
    champions.oro === 'club' || champions.plata === 'club' ? 'titulo' : promo.userMoved === 'ascenso' ? 'ascenso' : false;
  // Lo ganado queda en la trayectoria de los que lo jugaron (dic 2026).
  const titulosDeLaCasa = titulosDelClub(state, promo.userMoved === 'ascenso');

  const becasQueTerminan: { np: Player; media: boolean }[] = [];
  const players = survivors.map((p) => {
    const np = structuredClone(p);
    if (titulosDeLaCasa.length > 0 && np.matchLog.some((m) => m.season === state.seasonNumber)) {
      const tramo = tramoEnElClub(np, state.club.name);
      for (const t of titulosDeLaCasa) sumarTitulo(tramo, t);
    }
    np.age += 1;
    // Evolución de verano: entrenar durante la temporada la mejora.
    const trained = np.seasonTrainings >= BALANCE.progression.trainingsToCount;
    if (np.age <= 25) np.technique = clamp(np.technique + rng.int(0, 4) + (trained ? 1 : 0), 20, 92);
    else if (np.age <= 30) np.technique = clamp(np.technique + rng.int(-1, 1) + (trained ? 1 : 0), 20, 92);
    else np.technique = clamp(np.technique - (trained ? rng.int(0, 2) : rng.int(1, 4)), 20, 92);
    // La valoración visible se mueve con la técnica real y nada más (P0-16):
    // antes se volvía a sortear ±7 cada verano y saltaba sin causa. El error
    // de estimación de cada uno se conserva.
    np.visibleRating = clamp(Math.round(p.visibleRating + (np.technique - p.technique)));
    np.seasonTrainings = 0;
    np.techniqueGain = 0;
    np.physical = clamp(75 - Math.max(0, np.age - 28) * 2 + rng.int(-8, 8));
    np.motivation = clamp(rng.int(60, 78) + (titulo ? 6 : 0));
    np.confidence = clamp(rng.int(45, 65) + (titulo ? 5 : 0));
    np.status = 'disponible';
    np.injuryWeeks = 0;
    np.weeksUpset = 0;
    np.weeksBenched = 0;
    np.lastRating = null;
    np.suspendedWeeks = 0;
    np.seasonTechs = 0;
    np.promiseLog = [];
    // El rencor dura una temporada entera; más viejo que eso, prescribe.
    if (np.grudge && np.grudge.season < state.seasonNumber) np.grudge = null;
    if (np.feeStatus === 'pendiente') {
      np.feeStatus = 'pagada';
      np.weeksUnpaid = 0;
    }
    delete np.saldandoCuotas;
    // La beca dura la temporada (dic 2026, decidido por delegación de Gabi): en el verano
    // vuelve a pagar la cuota entera, y si la quiere de nuevo la pide.
    if (np.feeStatus === 'beca_total' || np.feeStatus === 'beca_parcial') {
      becasQueTerminan.push({ np, media: np.feeStatus === 'beca_parcial' });
      np.feeStatus = 'pagada';
      np.weeksUnpaid = 0;
    }
    return np;
  });

  // El verano se cuenta (P0-16): quién llegó mejor y quién perdió un paso, con
  // la valoración que se ve en el plantel. En la ficha de cada uno y en lo que
  // pasó en la pretemporada.
  // (Se cuenta recién cuando se sabe quién sigue: dic 2026, en la T4 el diario
  // decía que "Flaco" Morales "volvió con un paso menos" y el plantel lo
  // marcaba "Se retiró". El que cuelga las zapatillas no vuelve: se despide.)
  const cambioDeVerano = players
    .map((np) => {
      const antes = survivors.find((x) => x.id === np.id)!;
      return { np, antes: antes.visibleRating, ahora: np.visibleRating };
    })
    .filter((c) => Math.abs(c.ahora - c.antes) >= 2);
  const contarVerano = (retirados: ReadonlySet<string>): { despedida: string[]; cambios: string[]; becas: string[] } => {
    const vuelven = cambioDeVerano.filter((c) => !retirados.has(c.np.id));
    for (const c of vuelven) {
      logPlayerEvent(
        c.np,
        seasonNumberNuevo(state),
        0,
        'hito',
        c.ahora > c.antes
          ? `Volvió del verano mejor que se fue (≈${c.antes} → ≈${c.ahora}).`
          : `Volvió del verano con un paso menos (≈${c.antes} → ≈${c.ahora}).`
      );
    }
    const mejoraron = vuelven.filter((c) => c.ahora > c.antes).sort((a, b) => b.ahora - b.antes - (a.ahora - a.antes));
    const bajaron = vuelven.filter((c) => c.ahora < c.antes).sort((a, b) => a.ahora - a.antes - (b.ahora - b.antes));
    const enLista = (cs: typeof cambioDeVerano) => listaY(cs.map((c) => `${c.np.name} (≈${c.antes} → ≈${c.ahora})`));
    // (Su ficha lo dice al cerrar la lista: "Colgó las zapatillas antes de la temporada N".)
    const colgaron = players.filter((p) => retirados.has(p.id));
    // Las becas que se terminaron, de los que vuelven (el que cuelga las
    // zapatillas no "vuelve a pagar").
    const becas = becasQueTerminan.filter((b) => !retirados.has(b.np.id));
    for (const b of becas) {
      logPlayerEvent(b.np, seasonNumberNuevo(state), 0, 'hito', `Se terminó su ${b.media ? 'media beca' : 'beca'} de la temporada ${state.seasonNumber}: vuelve a pagar la cuota.`);
    }
    const textoBecas = (bs: typeof becas, media: boolean): string[] => {
      const nombres = bs.filter((b) => b.media === media).map((b) => b.np.name);
      if (nombres.length === 0) return [];
      const que = media ? 'media beca' : 'beca';
      return [
        nombres.length === 1
          ? `Se terminó la ${que} de ${nombres[0]}: vuelve a pagar la cuota entera. Si la quiere de nuevo, la va a pedir.`
          : `Se terminaron las ${media ? 'medias becas' : 'becas'} de ${listaY(nombres)}: vuelven a pagar la cuota entera. El que la quiera de nuevo la va a pedir.`,
      ];
    };
    return {
      becas: [...textoBecas(becas, false), ...textoBecas(becas, true)],
      despedida: colgaron.length > 0
        ? [`${colgaron.length === 1 ? 'Colgó' : 'Colgaron'} las zapatillas: ${listaY(colgaron.map((p) => `${p.name} (${p.age} años)`))}.`]
        : [],
      cambios: [
        ...(mejoraron.length > 0
          ? [`El verano les sentó bien: ${enLista(mejoraron)} ${mejoraron.length === 1 ? 'vuelve' : 'vuelven'} mejor que se ${mejoraron.length === 1 ? 'fue' : 'fueron'}.`]
          : []),
        ...(bajaron.length > 0
          ? [`Los años pesan: ${enLista(bajaron)} ${bajaron.length === 1 ? 'volvió' : 'volvieron'} con un paso menos.`]
          : []),
      ],
    };
  };

  // Ascensos y descensos: mueve toda la pirámide (divisional por divisional,
  // la juegue el club o no) y, si toca, cambia de categoría al club.
  const rivals = promo.nextRivals;
  const promoTone: NewsTone =
    promo.userMoved === 'ascenso' ? 'good' : promo.userMoved === 'descenso' ? 'bad' : 'neutral';

  // El verano del mundo: las personas rivales siguen su vida (retiros, pases,
  // libres). Corre ANTES de armar el mercado, que se alimenta de sus libres.
  const summer = evolveWorldOffseason(state, rng, titulosDeLaCasa);

  const seasonNumber = state.seasonNumber + 1;

  // Lo que estaba en curso no se pierde en silencio en el verano (P0-02):
  // - el sponsor con semanas de contrato sigue: el contrato se pausa en el
  //   verano y retoma en la fecha 1, con lo que llevaba de la condición;
  // - las reacciones diferidas que no llegaron a salir antes del cierre se
  //   cuentan en las noticias del verano (sus efectos chicos de ánimo y clima
  //   no: el verano rehace los dos).
  const sponsor = state.sponsor && state.sponsor.weeksLeft > 0 ? { ...state.sponsor } : null;
  const sponsorNews = sponsor
    ? [{
        week: 0,
        text: `${sponsor.name} sigue con el club: pone $${sponsor.weekly} por semana y le ${sponsor.weeksLeft === 1 ? 'queda 1 semana' : `quedan ${sponsor.weeksLeft} semanas`} de contrato desde la fecha 1. ${loQuePideParaRenovar(sponsor).replace(/^./, (c) => c.toUpperCase())}.`,
        tone: 'good' as NewsTone,
      }]
    : !state.sponsor && state.sponsorWeeks > 0
      ? [{
          week: 0,
          text: `El sponsor sigue con el club: le ${state.sponsorWeeks === 1 ? 'queda 1 semana' : `quedan ${state.sponsorWeeks} semanas`} de contrato desde la fecha 1.`,
          tone: 'good' as NewsTone,
        }]
      : [];
  const pendientes = (state.delayed ?? []).filter((d) => {
    if (d.season !== state.seasonNumber) return false;
    const target = d.playerId ? players.find((p) => p.id === d.playerId) : undefined;
    return !d.playerId || !!target;
  });
  for (const d of pendientes) {
    const target = d.playerId ? players.find((p) => p.id === d.playerId) : undefined;
    if (target) logPlayerEvent(target, state.seasonNumber, semanaDeCierre(state), 'social', d.text);
  }

  const next: GameState = {
    saveVersion: SAVE_VERSION,
    seed: 0,
    seasonNumber,
    objectives: [],
    pastSeasons: [...state.pastSeasons, finishedSeason],
    week: 1,
    // El largo del torneo lo pone la liga: los rivales que tenés son las fechas.
    seasonLength: rivals.length,
    phase: 'preseason',
    club: {
      ...state.club,
      money: inheritedMoney,
      socialClimate: clamp(Math.round(state.club.socialClimate * 0.5 + 30)),
      organization: clamp(state.club.organization - 3),
      sportPrestige: clamp(state.club.sportPrestige - 2),
      socialPrestige: clamp(state.club.socialPrestige - 2),
    },
    players,
    // Los que se fueron salen de `players` acá; su nombre queda en la memoria
    // del club para que nadie nuevo llegue llamándose igual.
    exNombres: [...new Set([...(state.exNombres ?? []), ...state.players.filter((p) => p.leftClub).map((p) => p.name)])],
    // Y sus números, para "Los históricos" (dic 2026): se guardan antes de soltarlos.
    historicos: guardarHistoricos(state),
    // Lo ya anunciado de la escalera cruza el verano: si no, cada temporada se armaba de nuevo, callado.
    ...(state.escalonesAnunciados ? { escalonesAnunciados: state.escalonesAnunciados } : {}),
    rivals,
    // La semilla del mundo cruza el verano; un save de antes de P1-17 la toma acá.
    schedule: scheduleFor(rivals, semillaDelFixture(state.worldSeed ?? state.seed, seasonNumber, promo.nextDivisionId)),
    worldSeed: state.worldSeed ?? state.seed,
    standings: [
      { teamId: 'club', wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 },
      ...rivals.map((r) => ({ teamId: r.id, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 })),
    ],
    actionsChosen: [],
    actionsLog: [],
    actionsUsed: [],
    pendingEvent: null,
    eventOutcome: null,
    starters: [],
    rotation: [],
    callUp: [],
    live: null,
    lastMatch: null,
    history: [],
    news: [
      ...(debtSettled > 0
        ? [{
            week: 0,
            text: `La ${oldDebt!.leagueName} pasó a cobrar lo que quedaba del fiado de la inscripción: $${debtSettled}. Cuentas claras antes del año nuevo.`,
            tone: 'neutral' as NewsTone,
          }]
        : []),
      ...(prize ? [{ week: 0, text: prize.text, tone: 'good' as NewsTone }] : []),
      ...promo.notes.map((text) => ({ week: 0, text, tone: promoTone })),
      ...summer.news.map((text) => ({ week: 0, text, tone: 'neutral' as NewsTone })),
      ...(state.secondTeam
        ? [{
            week: 0,
            text: `Venció la inscripción de ${state.secondTeam.name}: si el club quiere seguir en esa liga, hay que reinscribirlo.`,
            tone: 'neutral' as NewsTone,
          }]
        : []),
      // El aviso de la caja en rojo cruza el verano (P0-03): se dice qué pasa
      // si la lista se cierra en rojo.
      ...(inheritedMoney < 0 && state.club.money < 0 && (state.semanasEnRojo ?? 0) > 0
        ? [{
            week: 0,
            text: `La temporada cerró en rojo y ${comision(state).la} ${comision(state).v('dejó', 'dejaron')} dicho: si al cerrar la lista la caja sigue en rojo (hoy ${pesos(inheritedMoney)}), no hay plata para la inscripción y el club no se anota. Cada semana de pretemporada cuesta $${BALANCE.preseason.weeklyUpkeep} de mantenimiento y cada pase sale de la caja: hay que salir del rojo antes de cerrar la lista.`,
            tone: 'bad' as NewsTone,
          }]
        : []),
      // Se terminó el galpón del barrio (la T1 de la Carrera): la cuenta sube.
      // (Antes del sponsor y de las pendientes: el verano se inserta ahí.)
      ...(state.mode === 'carrera' && state.seasonNumber === 1
        ? [{
            week: 0,
            text: `Se terminó el galpón del barrio: desde la temporada ${seasonNumber} el club alquila cancha de la liga, $${BALANCE.economy.courtRentWeekly} por semana en vez de $${BALANCE.carrera.canchaPrimeraTemporada}.`,
            tone: 'neutral' as NewsTone,
          }]
        : []),
      ...sponsorNews,
      ...pendientes.map((d) => ({ week: 0, text: d.text, tone: d.tone })),
      { week: 0, text: `Termina la temporada ${state.seasonNumber}. Arranca la pretemporada: hay que rearmar el plantel.`, tone: 'neutral' as NewsTone },
    ],
    ledger: [
      { week: 0, concept: `Caja heredada de la temporada ${state.seasonNumber}`, amount: state.club.money },
      ...(debtSettled > 0
        ? [{ week: 0, concept: `Liquidación del fiado de la inscripción (${oldDebt!.leagueName})`, amount: -debtSettled }]
        : []),
      ...(prize ? [{ week: 0, concept: 'Premio del podio', amount: prize.amount }] : []),
    ],
    memorableMoments: [],
    clubTimeline: [
      ...state.clubTimeline,
      {
        season: state.seasonNumber,
        // Después de las finales ("Cierre"), no "Sem 9" debajo de la semifinal.
        week: semanaDeCierre(state),
        kind: 'hito' as const,
        text: `Cierra la temporada ${state.seasonNumber}: ${finishedSeason.position}° con récord ${finishedSeason.record}.`,
      },
    ],
    playersLeftCount: 0,
    // La quiebra en el cierre (P0-03, D-04 decidido por delegación de Gabi): si la temporada
    // terminó con el aviso de la caja en rojo, el aviso cruza el verano. El
    // próximo cierre es el de la lista: si la caja llega en rojo, es el
    // segundo rojo seguido y el club no se inscribe (closePreseason). Antes el
    // contador se perdía acá y la comisión tapaba cualquier agujero.
    ...(state.club.money < 0 && (state.semanasEnRojo ?? 0) > 0 ? { semanasEnRojo: state.semanasEnRojo } : {}),
    sponsor,
    sponsorWeeks: sponsor ? sponsor.weeksLeft : state.sponsor ? 0 : state.sponsorWeeks,
    gameOverReason: null,
    startingMoney: inheritedMoney,
    promises: [],
    preseason: null,
    // El mundo nuevo hereda las PERSONAS del verano; equipos y fixture se
    // rearman recién al arrancar la temporada (buildWorld).
    world: { ...emptyWorld(), players: summer.players, playerSeq: summer.playerSeq },
    playoffs: null,
    // El DT sigue en el club entre temporadas (si no se fue antes).
    coach: state.coach,
    coachMarket: buildCoachMarket(seasonNumber, state.seed, players.filter((p) => !p.leftClub).map((p) => apellido(p.name))),
    trialCandidate: null,
    divisionId: promo.nextDivisionId,
    worldDivisions: promo.nextWorldDivisions,
    // Los lugares que las ligas le guardan al club (si anda jugando en otra).
    heldDivisionIds: [...(state.heldDivisionIds ?? [])],
    // La dificultad de faltas acompaña al club toda la carrera. Y el modo:
    // el club desde cero sigue siendo el club desde cero (ya con mercado).
    absenceDifficulty: state.absenceDifficulty,
    mode: state.mode,
    // Lo vivido entre compañeros (asados, sociedades, peleas) no se resetea.
    affinityBonus: state.affinityBonus ?? {},
    // La espina clavada tampoco: la revancha puede esperar un año entero.
    // Con el nombre del club: el id es un lugar de la divisional y el verano lo reasigna.
    nemesis: state.nemesis
      ? { ...state.nemesis, rivalName: state.nemesis.rivalName ?? state.rivals.find((r) => r.id === state.nemesis!.rivalId)?.name }
      : null,
  };
  if (promo.userMoved) {
    const fromName = divisionById(state.divisionId)?.name ?? 'su divisional';
    const toName = divisionById(promo.nextDivisionId)?.name ?? 'otra divisional';
    next.clubTimeline.push({
      season: state.seasonNumber,
      week: state.seasonLength,
      kind: 'hito',
      text: promo.userMoved === 'ascenso'
        ? `¡El club ascendió de la ${fromName} a la ${toName} tras la temporada ${state.seasonNumber}!`
        : `El club descendió de la ${fromName} a la ${toName} tras la temporada ${state.seasonNumber}.`,
    });
  }
  next.preseason = buildPreseasonState(
    players,
    next.club,
    rng,
    false,
    next.seasonNumber,
    summer.freeAgents.map((fa) => worldToMarket(fa.player, fa.fromClub, rng)),
    next.divisionId === PLAZA_DIVISION_ID,
    titulo,
    next.exNombres
  );
  if (promo.userMoved) next.preseason.movido = { kind: promo.userMoved, fromDivisionId: state.divisionId };
  // Los ex del club que escuchan si los llamás (dic 2026). Con azar propio:
  // el mercado de siempre queda igual.
  exesAlMercado(next);
  const continuidad = next.preseason.continuity;
  const verano = contarVerano(new Set(players.filter((p) => continuidad[p.id] === 'retirado').map((p) => p.id)));
  // La despedida arriba de todo: en las noticias va primera y el diario de la
  // pretemporada se lee del último renglón al primero.
  const veranoNews = [...verano.despedida, ...verano.cambios, ...verano.becas];
  // Van en las noticias donde iban antes: justo antes de las del sponsor.
  const antesDelSponsor = sponsorNews.length > 0 ? next.news.indexOf(sponsorNews[0]) : -1;
  next.news.splice(
    antesDelSponsor >= 0 ? antesDelSponsor : next.news.length - 1 - pendientes.length,
    0,
    ...veranoNews.map((text) => ({ week: 0, text, tone: 'neutral' as NewsTone }))
  );
  // El sponsor que sigue y cómo volvió el plantel se cuentan donde se mira en el verano.
  for (const t of [...verano.becas, ...verano.cambios, ...verano.despedida]) psLog(next, t);
  for (const n of sponsorNews) psLog(next, n.text);
  next.seed = rng.nextSeed();
  return next;
}

// ---------- Gestiones ----------

/** Charla con un jugador del plantel (dudando / no respondió / quiere irse). */
export function talkToPlayer(state: GameState, playerId: string): GameState {
  const s: GameState = structuredClone(state);
  const p = ps(s);
  if (p.gestionesLeft <= 0) return state;
  const player = s.players.find((x) => x.id === playerId);
  if (!player) return state;
  const status = p.continuity[playerId];
  const rng = new Rng(s.seed);
  p.gestionesLeft -= 1;

  if (status === 'dudando') {
    if (rng.chance(0.75)) {
      p.continuity[playerId] = 'confirmado';
      p.actionOutcome = `${player.name} te escuchó y confirmó: "Dale, una temporada más".`;
      psLog(s, `${player.name} confirmó que sigue.`);
    } else {
      p.actionOutcome = `${player.name} sigue dudando: "Dejame pensarlo unos días más".`;
    }
  } else if (status === 'no_respondio') {
    if (rng.chance(0.6)) {
      const confirmed = rng.chance(0.5);
      p.continuity[playerId] = confirmed ? 'confirmado' : 'dudando';
      p.actionOutcome = confirmed
        ? `Por fin atendió. ${player.name} confirma: "Perdón, estaba a full con el laburo".`
        : `${player.name} respondió, pero no define: "Ando complicado, dame unos días".`;
      if (confirmed) psLog(s, `${player.name} apareció y confirmó.`);
    } else {
      p.actionOutcome = `${player.name} sigue sin atender. Visto y sin respuesta.`;
    }
  } else if (status === 'quiere_irse') {
    const roll = rng.range(0, 1);
    if (roll < 0.15) {
      p.continuity[playerId] = 'confirmado';
      p.actionOutcome = `Charla larga con ${player.name}. Al final aflojó: "Está bien, me quedo por el grupo".`;
      psLog(s, `${player.name} se quedó después de una charla a corazón abierto.`);
    } else if (roll < 0.5 && pedidoDePlata(player, 'beca_parcial')) {
      const demand: DemandType = pedidoDePlata(player, rng.chance(0.5) ? 'beca' : 'beca_parcial')!;
      p.continuity[playerId] = 'pide_condicion';
      p.playerDemands[playerId] = demand;
      p.actionOutcome = `${player.name} lo piensa, pero pone una condición: ${promesaDe(demand).toLowerCase()}.`;
    } else {
      p.actionOutcome = `${player.name} está decidido: "No es contra vos, pero necesito un cambio".`;
    }
  } else {
    return state;
  }

  s.seed = rng.nextSeed();
  return s;
}

/**
 * ¿Esta pretemporada apunta a la plaza? Vale la liga elegida, o la actual
 * mientras no se haya elegido otra (un club de la plaza sigue ahí por defecto).
 */
export function plazaBound(s: GameState): boolean {
  const chosen = s.preseason?.chosenDivisionId;
  if (chosen) return chosen === PLAZA_DIVISION_ID;
  return s.divisionId === PLAZA_DIVISION_ID;
}

/** Figura del mercado: cartel deportivo con el que la plaza ni se discute. */
export function isMarketFigure(mp: MarketPlayer): boolean {
  return mp.sportRep >= BALANCE.plaza.figureRep;
}

/** Frases con las que una figura te corta el teléfono si jugás en la plaza. */
const FIGURE_SNUBS = [
  '¿La plaza? No, flaco. Cuando vuelvan a jugar en serio, hablamos.',
  'Me hablaron bien de ustedes, pero yo los sábados a la tarde juego campeonatos, no picados.',
  'Sin ofender: a mí me llaman de ligas de verdad. Suerte con eso.',
];

/** Abre una negociación (con jugador del plantel o fichable). Consume una gestión. */
export function openNegotiation(state: GameState, targetId: string, isMarket: boolean): GameState {
  const s: GameState = structuredClone(state);
  const p = ps(s);
  if (p.gestionesLeft <= 0) return state;
  // Con alguien del plantel sólo se negocia si pide una condición (es lo único
  // que la UI ofrece): sin pedido, la negociación quedaba abierta sin nada que
  // aceptar ni rechazar, con la gestión gastada (lo encontró el fuzz, nov 2026).
  if (!isMarket && (!p.playerDemands[targetId] || !s.players.some((x) => x.id === targetId))) return state;
  p.gestionesLeft -= 1;
  if (isMarket) {
    const mp = p.market.find((m) => m.id === targetId);
    if (!mp || mp.status !== 'disponible') return state;
    // Las figuras ni te atienden mientras el club juegue en la plaza: el
    // llamado se hace (gestión gastada), pero del otro lado cortan.
    if (plazaBound(s) && isMarketFigure(mp)) {
      const rng = new Rng(s.seed);
      p.actionOutcome = `${mp.name} atendió, escuchó "Liga de la Plaza" y cortó: "${rng.pick(FIGURE_SNUBS)}"`;
      psLog(s, `${mp.name} no quiso ni hablar: el club juega en la plaza.`);
      s.seed = rng.nextSeed();
      return s;
    }
    // Con el ex del club, contactarlo es hablar con él (dic 2026): la charla
    // dice cómo está para volver, y si dice que no, no hay negociación.
    if (mp.ex && !mp.charla && !hablarConElEx(s, mp)) {
      mp.contacted = true;
      p.actionOutcome = mp.charla!.texto;
      psLog(s, `Hablaste con ${mp.name}, ex del club: no va a volver.`);
      return s;
    }
    if (mp.ex && mp.charla && !mp.contacted) psLog(s, `Hablaste con ${mp.name}, ex del club.`);
    mp.contacted = true;
  }
  p.negotiation = { targetId, isMarket };
  return s;
}

/**
 * Lo que el club pone por el pase (dic 2026, decidido por delegación de Gabi: lo que dicen
 * las palabras). El pase lo paga el jugador, salvo que pida que lo pague el
 * club ("Que el club pague su pase"): ahí aceptar cuesta el pase entero, la
 * contraoferta la mitad, y "vení igual" vuelve a dejarlo a cargo de él. Antes
 * el club pagaba siempre, y la condición no pedía nada nuevo.
 */
export function paseDelClub(mp: Pick<MarketPlayer, 'demand' | 'signingCost'>): number {
  return mp.demand === 'fichaje_pagado' ? mp.signingCost : 0;
}

function feeStatusFor(mp: MarketPlayer, demandApplied: DemandType | null): FeeStatus {
  if (demandApplied === 'beca') return 'beca_total';
  if (demandApplied === 'beca_parcial') return 'beca_parcial';
  switch (mp.feeAttitude) {
    case 'completa':
      return 'pagada';
    case 'parcial':
      return 'beca_parcial';
    case 'beca':
      return 'beca_total';
  }
}

function roleFor(mp: MarketPlayer, demandApplied: DemandType | null): ExpectedRole {
  if (demandApplied === 'titularidad') return 'titular';
  if (demandApplied === 'minutos') return 'rotación';
  return mp.estTechnique >= 65 ? 'rotación' : 'suplente';
}

/** Ficha a un fichable con los términos dados. */
export function signMarketPlayer(
  s: GameState,
  mp: MarketPlayer,
  rng: Rng,
  terms: { demandApplied: DemandType | null; cost: number; promiseLabel?: string }
): { ok: boolean; text: string } {
  const p = ps(s);
  // El pase libre no pide caja: con la caja en rojo, "necesitás $0" bloqueaba a un
  // jugador que no costaba nada (dic 2026, lo encontró el fuzz).
  if (terms.cost > 0 && s.club.money < terms.cost) {
    return { ok: false, text: `No te alcanza la caja para cerrar este fichaje (necesitás $${terms.cost}).` };
  }
  if (terms.cost > 0) psSpend(s, `Fichaje de ${mp.name}`, terms.cost);
  // El ex del club vuelve él: la misma ficha, no uno nuevo con su nombre (dic 2026).
  const vuelve = mp.ex ? volverAlClub(s, mp, feeStatusFor(mp, terms.demandApplied), roleFor(mp, terms.demandApplied)) : null;
  const player = vuelve ?? marketToPlayer(mp, feeStatusFor(mp, terms.demandApplied), roleFor(mp, terms.demandApplied), s.seasonNumber, rng);
  s.players.push(player);
  p.continuity[player.id] = 'confirmado';
  mp.status = 'fichado';
  // Si venía del mundo, la persona se muda a tu plantel: sale del pool rival
  // (el mundo no duplica gente). Con su trayectoria.
  mudarAlClub(s.world, mp, player);

  if (vuelve) {
    if (terms.demandApplied) addPromise(s, player.id, player.name, terms.demandApplied, terms.promiseLabel ?? promesaDe(terms.demandApplied));
    const amigos = recibimiento(s, player, mp.charla?.disposicion);
    psLog(s, `Volvió ${mp.name} (${mp.position}) al club.`);
    logClubEvent(s, 'llegada', `Volvió ${mp.name} (${mp.position}): ex del club, de vuelta en casa.`, 0);
    s.news.unshift({ week: 0, text: `Volvió ${mp.name} al club.`, tone: 'good' });
    return { ok: true, text: `¡${mp.name} vuelve al club!${amigos}` };
  }

  let extra = '';
  if (terms.demandApplied) {
    addPromise(s, player.id, player.name, terms.demandApplied, terms.promiseLabel ?? promesaDe(terms.demandApplied));
  }
  if (terms.demandApplied === 'amigo') {
    const friend = createRecruit(rng, {
      minTechnique: 42, maxTechnique: 64, season: s.seasonNumber, taken: s.players.map((p) => p.name),
      llegada: { week: 0, text: `Llegó en la pretemporada junto con su amigo ${mp.name}.` },
    });
    friend.description = `Vino porque ficharon a su amigo ${mp.name}.`;
    s.players.push(friend);
    p.continuity[friend.id] = 'confirmado';
    extra = ` Y trajo a su amigo: se sumó ${friend.name} (${friend.position}).`;
  }
  // La bola de nieve de la libreta: el que firmó abre su agenda.
  if (p.libreta && (mp.abre ?? 0) > 0) {
    // Ni el nombre de uno de los nuestros (de ahora o de antes), ni el de
    // alguien que ya juega en otro club del mundo (en la temporada 2 el mundo ya existe).
    const taken = [...s.players.map((x) => x.name), ...(s.exNombres ?? []), ...p.market.map((m) => m.name), ...(s.world.players ?? []).map(worldPlayerName)];
    // Los propios (plantel y libreta) además no repiten nombre de pila ni apellido.
    const propios = [...s.players.filter((x) => !x.leftClub).map((x) => x.name), ...p.market.map((m) => m.name)];
    const nuevos = abrirAgenda(mp, rng, taken, propios);
    if (nuevos.length > 0) {
      p.market.push(...nuevos);
      const lista = listaY(nuevos.map((n) => `${n.name} (${relacionEnFrase(n.relacion ?? '')})`));
      psLog(s, `${mp.name} abrió su agenda: te pasó a ${lista}.`);
      extra += ` Y abrió su agenda: ${nuevos.length === 1 ? 'un contacto nuevo' : `${nuevos.length} contactos nuevos`} en la libreta.`;
    }
  }
  const origin = ORIGIN_SITUATIONS[mp.previousTeam];
  if (p.libreta) psLog(s, `${mp.name} (${mp.position}) dijo que sí: se suma al club.`);
  else psLog(s, `Fichamos a ${mp.name} (${mp.position}).${origin ? ` ${origin}` : ` Viene de ${mp.previousTeam}.`}`);
  logClubEvent(
    s,
    'llegada',
    origin
      ? `Fichaje: llegó ${mp.name} (${mp.position}). ${origin}`
      : `Fichaje: llegó ${mp.name} (${mp.position}) desde ${mp.previousTeam}.`,
    0
  );
  s.news.unshift({ week: 0, text: `Se sumó ${mp.name} al plantel.`, tone: 'good' });
  // En la libreta no hay fichaje: hay un amigo que dijo que sí.
  return { ok: true, text: p.libreta ? `¡${mp.name} dijo que sí! Se suma al club.${extra}` : `¡${mp.name} es nuevo jugador del club!${extra}` };
}

/** Resuelve la negociación abierta según la decisión del usuario. */
export function resolveNegotiation(
  state: GameState,
  decision: 'accept' | 'reject' | 'counter' | 'later' | 'priority'
): GameState {
  const s: GameState = structuredClone(state);
  const p = ps(s);
  const neg = p.negotiation;
  if (!neg) return state;
  const rng = new Rng(s.seed);

  if (decision === 'later') {
    p.negotiation = null;
    // Con uno del plantel lo que pide ya estaba a la vista antes de abrir la
    // charla: dejarla para después no compró nada, así que la gestión vuelve
    // (dic 2026). En el mercado, en cambio, abrir es lo que revela el pedido.
    if (!neg.isMarket) p.gestionesLeft += 1;
    s.seed = rng.nextSeed();
    return s;
  }

  if (neg.isMarket) {
    const mp = p.market.find((m) => m.id === neg.targetId);
    if (!mp || mp.status !== 'disponible') return state;

    // La libreta: fichar es pedir un favor, y el favor se puede negar.
    // "¿Y quién más va?": con más confirmados, más fácil. A la segunda
    // negativa no insiste más.
    if (p.libreta && decision !== 'priority' && !rng.chance(favorChance(s, mp))) {
      mp.dudas = (mp.dudas ?? 0) + 1;
      const ultima = mp.dudas >= BALANCE.carrera.dudasMax;
      const confirmados = confirmedPlayers(s).length;
      p.actionOutcome = favorRefusal(mp, confirmados, ultima);
      if (ultima) {
        mp.status = 'rechazo';
        psLog(s, `${mp.name} dijo que no, y esta vez en serio.`);
      } else {
        psLog(s, `${mp.name} preguntó quién más iba. Todavía no lo convenciste.`);
      }
      p.negotiation = null;
      s.seed = rng.nextSeed();
      return s;
    }

    if (decision === 'accept') {
      const cost = paseDelClub(mp);
      p.actionOutcome = signMarketPlayer(s, mp, rng, {
        demandApplied: mp.demand,
        cost,
        promiseLabel: mp.demand ? `${mp.name}: ${promesaDe(mp.demand)}` : undefined,
      }).text;
    } else if (decision === 'reject') {
      if (!mp.demand) return state;
      if (rng.chance(mp.flexibility)) {
        // Viene igual, sin condiciones: paga cuota completa y su pase, sin promesas.
        const cost = 0;
        const originalDemand = mp.demand;
        const originalAttitude = mp.feeAttitude;
        mp.demand = null;
        mp.feeAttitude = 'completa';
        const result = signMarketPlayer(s, mp, rng, { demandApplied: null, cost });
        if (!result.ok) {
          mp.demand = originalDemand;
          mp.feeAttitude = originalAttitude;
        }
        p.actionOutcome = result.ok
          ? `${result.text} Viene sin condiciones: ${originalDemand === 'fichaje_pagado' && mp.signingCost > 0 ? `se paga él el pase ($${mp.signingCost}), ` : ''}paga la cuota entera y no se le prometió nada.`
          : result.text;
      } else {
        mp.status = 'rechazo';
        p.actionOutcome = `${mp.name} se lo tomó a mal: "Si no valoran lo que pido, no voy". No va a venir.`;
        psLog(s, `${mp.name} rechazó la propuesta y se bajó.`);
      }
    } else if (decision === 'priority') {
      // Negociar la agenda: que acomode sus días y horarios por el club.
      if (!mp.agenda || p.priorityUsed?.[mp.id]) return state;
      p.priorityUsed = { ...(p.priorityUsed ?? {}), [mp.id]: true };
      if (rng.chance(Math.min(0.85, mp.flexibility + 0.15))) {
        mp.agenda = {
          ...mp.agenda,
          blockedDays: [],
          onlyTimes: [],
          baseChance: Math.max(mp.agenda.baseChance, 0.88),
          notes: ['Se comprometió a priorizar al club: va a acomodar sus cosas para estar.'],
        };
        p.actionOutcome = `${mp.name} lo pensó un segundo y asintió: "Si me hacés un lugar, yo me acomodo". Va a priorizar al club. Para cerrar el trato, hay que volver a sentarse con él.`;
        psLog(s, `${mp.name} se comprometió a priorizar al club si lo fichás.`);
      } else {
        p.actionOutcome = `${mp.name} fue honesto: "Mi agenda es la que es. Si te sirvo así, encantado; si no, lo entiendo". Sigue disponible.`;
      }
      p.negotiation = null;
      s.seed = rng.nextSeed();
      return s;
    } else if (decision === 'counter') {
      const counter = mp.demand ? COUNTER_OFFERS[mp.demand] : undefined;
      if (!counter || p.counterUsed[mp.id]) return state;
      if (rng.chance(Math.min(0.9, mp.flexibility + 0.3))) {
        if (counter.result === 'medio_pase') {
          const halfCost = Math.round(mp.signingCost / 2);
          const result = signMarketPlayer(s, mp, rng, { demandApplied: null, cost: halfCost });
          p.actionOutcome = result.ok ? `Acordaron pagar el pase a medias ($${halfCost}). ${result.text}` : result.text;
        } else {
          const newDemand = counter.result as DemandType;
          const result = signMarketPlayer(s, mp, rng, {
            demandApplied: newDemand,
            // La contraoferta no es el pase pagado: el pase lo sigue pagando él.
            cost: paseDelClub({ demand: newDemand, signingCost: mp.signingCost }),
            promiseLabel: `${mp.name}: ${promesaDe(newDemand)}`,
          });
          p.actionOutcome = result.ok ? `Aceptó la contraoferta. ${result.text}` : result.text;
        }
      } else {
        p.counterUsed[mp.id] = true;
        p.actionOutcome = `${mp.name} no aceptó la contraoferta: "Lo que pedí es lo que necesito". Sigue disponible, pero no va a moverse de ahí.`;
      }
    }
  } else {
    // Negociación con un jugador del plantel que pide condición.
    const player = s.players.find((x) => x.id === neg.targetId);
    const demand = p.playerDemands[neg.targetId];
    if (!player || !demand) return state;

    // El que arrastra una promesa rota negocia distinto: vino a cobrarse la deuda.
    const hasGrudge = !!player.grudge && player.grudge.season >= s.seasonNumber - 1;

    if (decision === 'accept') {
      applyDemandToPlayer(player, demand);
      addPromise(s, player.id, player.name, demand, `${player.name}: ${promesaDe(demand)}`);
      p.continuity[player.id] = 'confirmado';
      player.motivation = clamp(player.motivation + 8);
      if (hasGrudge) {
        player.grudge = null;
        p.actionOutcome = `${player.name} confirmó: le prometiste ${promesaDe(demand).toLowerCase()}. "Esta vez cumplí", te dijo mirándote fijo. La deuda del año pasado quedó saldada… si cumplís.`;
      } else {
        p.actionOutcome = `${player.name} confirmó: le prometiste ${promesaDe(demand).toLowerCase()}.`;
      }
      psLog(s, `${player.name} sigue en el club (promesa: ${promesaDe(demand).toLowerCase()}).`);
    } else if (decision === 'reject') {
      // Con rencor encima, negarse es casi un portazo asegurado.
      const flexibility = hasGrudge
        ? Math.max(0.05, (player.commitment / 100) * 0.25)
        : Math.max(0.15, (player.commitment / 100) * 0.6);
      if (rng.chance(flexibility)) {
        p.continuity[player.id] = 'confirmado';
        player.motivation = clamp(player.motivation - 5);
        p.actionOutcome = `${player.name} aceptó seguir sin condiciones, aunque quedó masticando un poco.`;
        psLog(s, `${player.name} confirmó sin condiciones.`);
      } else {
        p.continuity[player.id] = 'quiere_irse';
        p.actionOutcome = hasGrudge
          ? `${player.name} juntó sus cosas sin levantar la voz: "El año pasado ya me fallaste una vez. No hay segunda". Quiere irse.`
          : `${player.name} se lo tomó mal: "Entonces no cuenten conmigo". Ahora quiere irse.`;
      }
    } else if (decision === 'counter') {
      const counter = COUNTER_OFFERS[demand];
      if (!counter || p.counterUsed[player.id] || counter.result === 'medio_pase') return state;
      if (hasGrudge) {
        // A un acreedor no se le ofrece la mitad: la contraoferta ni se discute.
        p.counterUsed[player.id] = true;
        p.actionOutcome = `${player.name} ni la escuchó: "¿Otra promesa a medias? Lo que pedí, o nada". Mantiene su condición.`;
        p.negotiation = null;
        s.seed = rng.nextSeed();
        return s;
      }
      const newDemand = counter.result as DemandType;
      if (rng.chance(0.55 + player.commitment / 400)) {
        applyDemandToPlayer(player, newDemand);
        addPromise(s, player.id, player.name, newDemand, `${player.name}: ${promesaDe(newDemand)}`);
        p.continuity[player.id] = 'confirmado';
        p.actionOutcome = `${player.name} aceptó la contraoferta (${promesaDe(newDemand).toLowerCase()}) y confirmó.`;
        psLog(s, `${player.name} sigue en el club (promesa: ${promesaDe(newDemand).toLowerCase()}).`);
      } else {
        p.counterUsed[player.id] = true;
        p.actionOutcome = `${player.name} no aceptó: "Lo que pedí no es un capricho". Mantiene su condición.`;
      }
    }
  }

  p.negotiation = null;
  s.seed = rng.nextSeed();
  return s;
}

function applyDemandToPlayer(player: Player, demand: DemandType): void {
  if (demand === 'beca') {
    player.feeStatus = 'beca_total';
    player.weeksUnpaid = 0;
  } else if (demand === 'beca_parcial') {
    player.feeStatus = 'beca_parcial';
    player.weeksUnpaid = 0;
  } else if (demand === 'titularidad') {
    player.expectedRole = 'titular';
  } else if (demand === 'minutos') {
    player.expectedRole = 'rotación';
  }
  // competitivo / ambiente / sin_entrenar quedan solo como promesa registrada.
}

// ---------- Avance semanal ----------

export function advancePreseasonWeek(state: GameState): GameState {
  const p0 = state.preseason;
  if (!p0) return state;
  if (p0.week >= p0.totalWeeks) return closePreseason(state);

  const s: GameState = structuredClone(state);
  const p = ps(s);
  const rng = new Rng(s.seed);

  p.week += 1;
  p.gestionesLeft = BALANCE.preseason.gestionesPerWeek;
  psSpend(s, 'Gastos de mantenimiento (pretemporada)', BALANCE.preseason.weeklyUpkeep);

  // El mercado se mueve: otros clubes también fichan. Pero sólo si vos te
  // moviste: el diagnóstico de septiembre midió que el mercado se vaciaba solo
  // (16 → 13) mientras el jugador miraba, y eso castiga mirar y premia
  // esperar. La presión tiene que salir de las decisiones, no del reloj. La
  // libreta no se mueve nunca: son tus amigos, no están en oferta.
  const idle = p0.gestionesLeft >= BALANCE.preseason.gestionesPerWeek;
  if (!p.libreta && !idle) {
    for (const mp of p.market) {
      if (mp.status !== 'disponible') continue;
      const lostChance = mp.availability === 'escuchando_ofertas' ? 0.22 : p.week >= 3 ? 0.08 : 0;
      if (lostChance > 0 && rng.chance(lostChance)) {
        mp.status = 'perdido';
        psLog(s, `${mp.name} arregló con otro club. Se cayó esa opción.`);
      }
    }
  }

  // La indefinición se pudre sola.
  for (const player of s.players.filter((x) => !x.leftClub)) {
    const st = p.continuity[player.id];
    if (st === 'no_respondio' && rng.chance(0.2)) {
      p.continuity[player.id] = 'quiere_irse';
      psLog(s, `${player.name} sigue sin responder; te llegó el rumor de que no quiere volver.`);
    } else if (st === 'dudando' && rng.chance(0.12)) {
      p.continuity[player.id] = 'no_respondio';
      psLog(s, `${player.name} dejó de contestar los mensajes.`);
    }
  }

  if (rng.chance(BALANCE.preseason.eventChance)) {
    p.pendingEvent = rollPreseasonEvent(s, rng);
  }

  s.seed = rng.nextSeed();
  return s;
}

// ---------- Cierre e inicio de temporada ----------

function computeStrengthsAndRisks(s: GameState): { strengths: string[]; risks: string[] } {
  const roster = s.players.filter((p) => !p.leftClub);
  const strengths: string[] = [];
  const risks: string[] = [];

  const positions = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'] as const;
  const missing = positions.filter((pos) => !roster.some((p) => p.position === pos));
  if (missing.length === 0) strengths.push('Todas las posiciones tienen al menos un jugador natural.');
  else risks.push(`Sin ${missing.join(' ni ')} natural en el plantel.`);

  const top5 = [...roster].sort((a, b) => b.visibleRating - a.visibleRating).slice(0, 5);
  const avgTop = top5.reduce((sum, p) => sum + p.visibleRating, 0) / Math.max(1, top5.length);
  // Contra los rivales de la divisional donde se anotó, no contra un número
  // fijo (dic 2026: con 66 de umbral la frase salía casi siempre, y un club
  // recién ascendido leía "tiene nivel para pelear la liga" y terminaba 0-9).
  const fuerzas = s.rivals.map((r) => r.strength).sort((a, b) => a - b);
  if (fuerzas.length >= 3) {
    const equivalente = avgTop - BALANCE.preseason.quintetoVsRival;
    const tercioDeArriba = fuerzas[Math.floor((fuerzas.length * 2) / 3)];
    const tercioDeAbajo = fuerzas[Math.floor(fuerzas.length / 3)];
    if (equivalente >= tercioDeArriba) strengths.push('El quinteto de arriba tiene nivel para pelear arriba en esta liga.');
    else if (equivalente < tercioDeAbajo) risks.push('El quinteto luce flojo para esta liga: la mayoría de los rivales tiene más.');
  }

  if (roster.length >= 11) strengths.push('Plantel largo: hay recambio para lesiones y ausencias.');
  else if (roster.length <= 9) {
    // La cuenta de verdad (dic 2026): decía "dos lesiones y quedás al borde
    // del forfeit" igual con 9 que con 8, y con 9 dos bajas dejan siete.
    const margen = roster.length - 5 + 1;
    const bajas = ['una', 'dos', 'tres', 'cuatro', 'cinco'][margen - 1];
    risks.push(
      bajas
        ? `Plantel corto: con ${roster.length}, ${bajas} ${margen === 1 ? 'baja' : 'bajas'} en la misma fecha (faltas o lesiones) y no hay cinco para jugar.`
        : 'Plantel corto: no hay cinco para jugar.'
    );
  }

  const socialAvg = roster.reduce((sum, p) => sum + p.social, 0) / Math.max(1, roster.length);
  if (socialAvg >= 66) strengths.push('Grupo con buena pasta social: el vestuario se banca solo.');

  const fees = roster.reduce((sum, p) => sum + weeklyFee(p), 0);
  const costs = gastosFijosDeLaFecha(s);
  if (fees >= costs) strengths.push('Las cuotas cubren los gastos fijos semanales.');
  else if (fees < costs * 0.6) risks.push('Las cuotas no cubren ni el 60% de los gastos: la caja se achica sola.');
  // Entre el 60% y el 100% no se decía nada: el cierre podía anotar "$240 por
  // semana contra $245 de gastos" sin un solo aviso (nov 2026).
  else risks.push(`Las cuotas no llegan a los gastos fijos: cada semana sale ${pesos(costs - fees)} más de lo que entra.`);

  const unknowns = roster.filter((p) => p.description.includes('No tenés referencias') || p.description.includes('datos sueltos')).length;
  if (unknowns >= 2) risks.push(`Fichaste ${unknowns} jugadores casi sin referencias: pueden ser cualquier cosa.`);

  // Sólo las que se pueden romper (dic 2026: contaba también la beca o el
  // amigo fichado, que se cumplen al firmar).
  // Y dice de quiénes: al lado, "Lo que prometimos" lista todas (también las
  // que no se juegan en la cancha) y "Hay 3 promesas por cumplir" quedaba
  // contra seis renglones sin saber cuáles eran (dic 2026).
  const enJuego = s.promises.filter((pr) => pr.season === s.seasonNumber && promesaQueSeEvalua(pr.type));
  if (enJuego.length >= 3)
    risks.push(
      `Hay ${enJuego.length} promesas que se juegan en la temporada (${listaY(enJuego.map((pr) => apellido(pr.playerName)))}): si fallás, se van a acordar.`
    );

  if (s.club.money < 150) risks.push('La caja quedó al límite: una mala semana y estás en rojo.');

  return { strengths, risks };
}

/**
 * Quién dio el aviso de la caja en rojo que cruzó el verano: los de la
 * temporada que terminó (en la T2 de la Carrera, los que pusieron plata).
 */
function comisionDelAviso(s: GameState) {
  return comision({ mode: s.mode, seasonNumber: Math.max(1, s.seasonNumber - 1) });
}

export function closePreseason(state: GameState): GameState {
  const s: GameState = structuredClone(state);
  const p = ps(s);
  const rng = new Rng(s.seed);
  const consequences: string[] = [];
  const lostEntries: PreseasonSummaryEntry[] = [];
  const emergencyEntries: PreseasonSummaryEntry[] = [];

  // Los que no confirmaron, no siguen.
  for (const player of s.players) {
    if (player.leftClub) continue;
    const st = p.continuity[player.id];
    if (st !== 'confirmado') {
      marcarSalida(
        player,
        s,
        st === 'retirado' ? 'retiro' : 'no_siguio',
        st === 'retirado'
          ? `${TEXTO_RETIRO} antes de la temporada ${s.seasonNumber}.`
          : `No siguió en el club para la temporada ${s.seasonNumber}: no confirmó antes de cerrar la lista.`,
        undefined,
        // Lo que pidió y no se le dio es el porqué (dic 2026).
        st === 'pide_condicion' ? p.playerDemands[player.id] : undefined
      );
      lostEntries.push({ id: player.id, label: `${player.name} (${CONTINUITY_LABELS[st].label.toLowerCase()})` });
    }
  }

  // Las promesas hechas a los que no siguen se van con ellos. El motor ya no
  // las evaluaba (el jugador no está para romperlas), pero El club las
  // mostraba como "rota" toda la temporada y el cierre las listaba entre las
  // promesas vivas del club: una deuda con alguien que no está.
  const seFueron = new Set(lostEntries.map((e) => e.id));
  s.promises = s.promises.filter((pr) => !(pr.season === s.seasonNumber && seFueron.has(pr.playerId)));

  let roster = s.players.filter((x) => !x.leftClub);

  // Modo Carrera: con siete no hay temporada. Nadie sale a buscar jugadores
  // de emergencia por un club que todavía no existe: se puede perder la
  // pretemporada, y ese es el punto.
  if (s.mode === 'carrera' && p.libreta && roster.length < BALANCE.preseason.minPlayers) {
    const faltan = BALANCE.preseason.minPlayers - roster.length;
    p.summary = {
      roster: roster.map((x) => ({ id: x.id, label: `${x.name} (${x.position})` })),
      lost: lostEntries,
      signed: p.market.filter((m) => m.status === 'fichado').map((m) => ({ id: '', label: m.name })),
      emergency: [],
      moneySpent: p.moneySpent,
      projectedWeeklyFees: 0,
      projectedWeeklyCosts: gastosFijosDeLaFecha(s),
      scholarships: 0,
      promises: [],
      strengths: [],
      risks: [],
      consequences: [
        `Juntaste ${roster.length} y la liga pide ${BALANCE.preseason.minPlayers}: ${faltan === 1 ? 'faltó uno' : `faltaron ${faltan}`}. Sin ocho fichas no hay inscripción, y sin inscripción no hay temporada.`,
      ],
    };
    s.gameOverReason = `No juntaste ${BALANCE.preseason.minPlayers} para inscribir al club: la temporada se jugó sin vos.`;
    logClubEvent(s, 'hito', `${s.club.name} no llegó a inscribirse: ${roster.length} de ${BALANCE.preseason.minPlayers}.`, 0);
    s.phase = 'gameOver';
    s.seed = rng.nextSeed();
    return s;
  }

  // El segundo rojo seguido, en el cierre (P0-03, D-04 decidido por delegación de Gabi): la
  // temporada terminó con el aviso de la caja en rojo y la lista se cierra
  // todavía en rojo. No hay aporte que tape el agujero: "una vez pasa; dos
  // seguidas, no". Si en el verano la caja salió del rojo, el aviso se olvida,
  // como cuando una semana cierra en positivo.
  if ((s.semanasEnRojo ?? 0) > 0) {
    if (s.club.money < 0) {
      const c = comisionDelAviso(s);
      p.summary = {
        roster: roster.map((x) => ({ id: x.id, label: `${x.name} (${x.position})` })),
        lost: lostEntries,
        signed: p.market
          .filter((m) => m.status === 'fichado')
          .map((m) => ({ id: s.players.find((x) => !x.leftClub && x.name === m.name)?.id ?? '', label: m.name })),
        emergency: [],
        moneySpent: p.moneySpent,
        projectedWeeklyFees: roster.reduce((sum, x) => sum + weeklyFee(x), 0),
        projectedWeeklyCosts: gastosFijosDeLaFecha(s),
        scholarships: 0,
        promises: [],
        strengths: [],
        risks: [],
        consequences: [
          `La temporada ${s.seasonNumber - 1} cerró en rojo y ${c.la} ${c.v('avisó', 'avisaron')}: "una vez pasa; dos seguidas, no".`,
          `La lista se cerró con la caja todavía en rojo (${pesos(s.club.money)}): sin plata no hay inscripción, y esta vez nadie tapa el agujero.`,
        ],
        sinTemporada: 'quiebra',
      };
      s.gameOverReason = `La caja llegó en rojo al cierre de la lista (${pesos(s.club.money)}), después del aviso del cierre de la temporada ${s.seasonNumber - 1}. ${c.La} ya ${c.v('había', 'habían')} avisado: sin caja no hay inscripción, ni cancha, ni liga. El club no se anota en la temporada ${s.seasonNumber}.`;
      logClubEvent(s, 'salida', `La caja siguió en rojo en el verano, después del aviso ${c.de}: el club no pudo inscribirse.`, 0);
      s.phase = 'gameOver';
      s.seed = rng.nextSeed();
      return s;
    }
    s.semanasEnRojo = 0;
    consequences.push(
      `La caja salió del rojo en el verano (${pesos(s.club.money)}): el aviso ${comisionDelAviso(s).de} queda en el olvido, mientras no se repita.`
    );
  }

  // Plantel corto: jugadores de emergencia para poder inscribirse.
  if (roster.length < BALANCE.preseason.minPlayers) {
    const needed = BALANCE.preseason.minPlayers - roster.length;
    // Los que se salen a buscar cubren primero el puesto que quedó vacío (dic
    // 2026: se fueron los tres bases, llegaron un alero y dos pívots y el
    // cierre avisaba "Sin Base natural en el plantel").
    const vacios = (['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'] as const).filter(
      (pos) => !roster.some((x) => x.position === pos)
    );
    for (let i = 0; i < needed; i++) {
      const emergency = createRecruit(rng, {
        minTechnique: 32, maxTechnique: 48, season: s.seasonNumber, taken: s.players.map((p) => p.name),
        llegada: { week: 0, text: 'Llegó a último momento para que el club pudiera inscribirse.' },
        position: vacios[i],
      });
      emergency.description = 'Vino a dar una mano a último momento para que el club pudiera inscribirse.';
      s.players.push(emergency);
      p.continuity[emergency.id] = 'confirmado';
      emergencyEntries.push({ id: emergency.id, label: emergency.name });
    }
    s.club.socialPrestige = clamp(s.club.socialPrestige - BALANCE.preseason.emergencyPrestigeHit);
    consequences.push(
      `No llegaste a ${BALANCE.preseason.minPlayers} jugadores: hubo que salir a buscar ${needed === 1 ? 'un jugador' : `${needed} jugadores`} de emergencia (prestigio social -${BALANCE.preseason.emergencyPrestigeHit}).`
    );
    roster = s.players.filter((x) => !x.leftClub);
  }

  // Inscripción: la liga elegida — o el default a las corridas si nadie eligió.
  const offer = inscriptionOffer(s);
  // undefined = save de antes de que existiera la oferta: se inscribe como siempre, sin recargo.
  const late = p.chosenDivisionId === null;
  const chosen = offer.find((o) => o.divisionId === p.chosenDivisionId && !o.locked);
  const target = chosen ?? offer.find((o) => o.isCurrent)!;

  // Cambio de liga o divisional: rivales, tabla, fixture y largo de torneo
  // nuevos, y el lugar guardado donde corresponda (lo maneja joinDivision).
  if (target.divisionId !== s.divisionId) {
    const fromLeagueName = leagueOfDivision(s.divisionId)?.name ?? 'su liga';
    const move = joinDivision(s, target.divisionId);
    if (target.isPlaza) {
      s.club.sportPrestige = clamp(s.club.sportPrestige - BALANCE.preseason.plazaPrestigeHit);
      consequences.push(
        `El club se anotó en la Liga de la Plaza: gratis y los sábados a la tarde, pero el barrio lo lee como un paso atrás (prestigio deportivo -${BALANCE.preseason.plazaPrestigeHit}).${
          move.held ? ` La ${fromLeagueName} te guarda el lugar.` : ''
        }`
      );
      logClubEvent(s, 'hito', `El club dejó la ${fromLeagueName} y se anotó en la Liga de la Plaza.`, 0);
    } else if (target.isHeld) {
      consequences.push(
        `El club vuelve a la ${target.leagueName}: el lugar en la ${target.divisionName} estaba guardado y la vuelta se firmó sin drama.`
      );
      logClubEvent(s, 'hito', `El club volvió a la ${target.leagueName} (${target.divisionName}).`, 0);
    } else {
      const moves: string[] = [];
      if (target.prestigeOnJoin?.sport) {
        s.club.sportPrestige = clamp(s.club.sportPrestige + target.prestigeOnJoin.sport);
        moves.push(`prestigio deportivo +${target.prestigeOnJoin.sport}`);
      }
      if (target.prestigeOnJoin?.social) {
        s.club.socialPrestige = clamp(s.club.socialPrestige + target.prestigeOnJoin.social);
        moves.push(`prestigio social +${target.prestigeOnJoin.social}`);
      }
      consequences.push(
        `El club se anotó en la ${target.leagueName} (${target.divisionName}): se juega los ${dayLabel(target.gameDay)} y son ${target.weeks} fechas${
          moves.length ? ` (${moves.join(', ')})` : ''
        }.${move.held ? ` La ${fromLeagueName} te guarda el lugar.` : ''}`
      );
      logClubEvent(s, 'hito', `El club se pasó a la ${target.leagueName}: juega la ${target.divisionName}.`, 0);
    }
  }

  // El costo: la plaza es gratis; no elegir a tiempo tiene recargo y mala imagen.
  let fee = target.fee;
  if (late) {
    if (target.fee > 0) fee += BALANCE.preseason.lateInscriptionFee;
    s.club.socialPrestige = clamp(s.club.socialPrestige - BALANCE.preseason.lateInscriptionPrestigeHit);
    consequences.push(
      `No elegiste liga a tiempo: ${comision(s).la} te ${comision(s).v('anotó', 'anotaron')} a último momento en ${target.leagueName}${
        target.fee > 0 ? ` con recargo ($${BALANCE.preseason.lateInscriptionFee})` : ''
      }. El apuro se notó (prestigio social -${BALANCE.preseason.lateInscriptionPrestigeHit}).`
    );
  }
  if (fee > 0) {
    if (s.club.money < fee && target.trusts) {
      // Fiado solo donde te conocen: entregás lo que hay en caja y el resto
      // queda anotado en el cuaderno de la liga. Se devuelve en temporada,
      // con presión semanal — y a la tercera cuota impaga, sanción deportiva.
      const cash = Math.max(0, s.club.money);
      const owed = fee - cash;
      if (cash > 0) psSpend(s, `Inscripción a ${target.leagueName} (entrega a cuenta)`, cash);
      s.inscriptionDebt = { total: owed, remaining: owed, leagueName: target.leagueName, missedWeeks: 0 };
      s.club.socialPrestige = clamp(s.club.socialPrestige - BALANCE.preseason.fiadoSocialHit);
      consequences.push(textoDelFiado(owed));
      logClubEvent(s, 'hito', `La ${target.leagueName} le fió al club $${owed} de la inscripción: acá lo conocen.`, 0);
    } else {
      // Liga que no te conoce (cuando la oferta las sume): cobra contado; si
      // no hay, queda la gorra de la comisión como último recurso, bien cara.
      if (s.club.money < fee) {
        const needed = fee - s.club.money;
        psEarn(s, `Aporte extraordinario ${comision(s).de}`, needed);
        s.club.socialPrestige = clamp(s.club.socialPrestige - BALANCE.preseason.bailoutSocialHit);
        s.club.sportPrestige = clamp(s.club.sportPrestige - BALANCE.preseason.bailoutSportHit);
        consequences.push(
          `${target.leagueName} cobra contado: acá no te conocen. ${comision(s).La} ${comision(s).v('puso', 'pusieron')} $${needed} de su bolsillo y el club arranca debiendo favores (prestigio social -${BALANCE.preseason.bailoutSocialHit}, deportivo -${BALANCE.preseason.bailoutSportHit}).`
        );
      }
      psSpend(s, `Inscripción a ${target.leagueName}`, fee);
    }
  }
  // La liga de la plaza es gratis, pero la caja igual puede haber quedado en
  // rojo por el mantenimiento: nadie arranca una temporada ya quebrado (antes
  // se entraba con caja negativa y el game over caía en la primera semana,
  // sin aviso). La comisión tapa el rojo, con el mismo costo de favores.
  if (s.club.money < 0) {
    const needed = -s.club.money;
    psEarn(s, `Aporte extraordinario ${comision(s).de}`, needed);
    s.club.socialPrestige = clamp(s.club.socialPrestige - BALANCE.preseason.bailoutSocialHit);
    s.club.sportPrestige = clamp(s.club.sportPrestige - BALANCE.preseason.bailoutSportHit);
    consequences.push(
      `La caja quedó en rojo y ${comision(s).la} ${comision(s).v('tapó', 'taparon')} el agujero ($${needed}) para poder arrancar. El club empieza debiendo favores (prestigio social -${BALANCE.preseason.bailoutSocialHit}, deportivo -${BALANCE.preseason.bailoutSportHit}).`
    );
  }

  const { strengths, risks } = computeStrengthsAndRisks(s);
  const seasonPromises = s.promises.filter((pr) => pr.season === s.seasonNumber);

  p.summary = {
    roster: roster.map((x) => ({ id: x.id, label: `${x.name} (${x.position})` })),
    lost: lostEntries,
    // Fichajes son los que dijeron que sí Y siguen: el que firmó y después se
    // borró está en "No siguieron", no en las dos listas a la vez.
    signed: p.market
      .filter((m) => m.status === 'fichado')
      .map((m) => ({ id: s.players.find((x) => !x.leftClub && x.name === m.name)?.id ?? '', label: m.name }))
      .filter((e) => e.id !== ''),
    emergency: emergencyEntries,
    moneySpent: p.moneySpent,
    projectedWeeklyFees: roster.reduce((sum, x) => sum + weeklyFee(x), 0),
    projectedWeeklyCosts: gastosFijosDeLaFecha(s),
    scholarships: roster.filter((x) => x.feeStatus === 'beca_total' || x.feeStatus === 'beca_parcial').length,
    promises: seasonPromises.map((pr) => pr.label),
    strengths,
    risks,
    consequences,
  };

  s.phase = 'preseasonEnd';
  s.seed = rng.nextSeed();
  return s;
}

/** Del resumen de pretemporada al primer partido de la temporada. */
export function startSeasonFromPreseason(state: GameState): GameState {
  const s: GameState = structuredClone(state);
  const rng = new Rng(s.seed);

  const fundacion = s.mode === 'carrera' && s.seasonNumber === 1;
  s.objectives = generateObjectives(s.seasonNumber, s.club.sportPrestige, rng, s.seasonLength, { fundacion });
  s.week = 1;
  s.phase = 'planning';
  // "Arrancaste con": la caja con la que empieza la temporada, después de la
  // pretemporada y la inscripción, como en la partida directa. Antes quedaba
  // la heredada del verano y el cierre decía "arrancaste con $255" con una
  // temporada que empezó con $95.
  s.startingMoney = s.club.money;
  s.starters = suggestStarters(s.players);
  s.rotation = suggestRotation(s.players, s.starters);
  // El galpón del barrio (dic 2026): el club recién fundado no paga la cancha
  // de la liga en su primera temporada. Se dice al arrancar, para que la
  // cuenta de Finanzas no sorprenda (ni en la T1 ni cuando sube en la T2).
  if (fundacion) {
    s.news.unshift({
      week: 1,
      text: `Mientras el club no tenga cancha propia, se entrena y se juega de local en el galpón del barrio: $${BALANCE.carrera.canchaPrimeraTemporada} por semana en vez de los $${BALANCE.economy.courtRentWeekly} de una cancha de la liga. Desde la temporada que viene, cancha de verdad.`,
      tone: 'neutral',
    });
  }
  s.news.unshift({
    week: 1,
    text: fundacion
      ? `¡Arranca la primera temporada de ${s.club.name}! Los que pusieron plata te dejaron tres encargos: que el grupo no se desarme, que se gane algo, y que la mesa se junte.`
      : `¡Arranca la temporada ${s.seasonNumber}! La comisión fijó los objetivos del año.`,
    tone: 'good',
  });
  // Con quiénes no (dic 2026): la historia del club decía cuántos arrancaban y
  // no quiénes se habían quedado afuera en el cierre de la lista.
  // El que se retiró no "no siguió": colgó las zapatillas (dic 2026, T4).
  const salidas = salidasDeLaTemporada(s);
  const seRetiraron = salidas.seRetiraron.map((p) => p.name);
  const noSiguieron = salidas.noSiguieron.map((p) => p.name);
  logClubEvent(
    s,
    'hito',
    `Arranca la temporada ${s.seasonNumber} con ${s.players.filter((p) => !p.leftClub).length} jugadores en el plantel${
      noSiguieron.length ? `; no ${noSiguieron.length === 1 ? 'siguió' : 'siguieron'} ${listaY(noSiguieron)}` : ''
    }${seRetiraron.length ? `; ${seRetiraron.length === 1 ? 'colgó' : 'colgaron'} las zapatillas ${listaY(seRetiraron)}` : ''}.`,
    0
  );
  // La libreta sigue viva: los que no firmaron pueden volver a aparecer en la
  // temporada (ver `libreta_vuelve` en events.ts).
  if (s.preseason?.libreta) s.libretaPendiente = libretaPendienteAlCerrar(s.preseason.market);
  s.preseason = null;
  // El mundo se rearma cada temporada: planteles rivales nuevos y fixture nuevo.
  s.world = buildWorld(s, rng);
  // Y la primera semana arranca con su pulso: momento del mundo y previa.
  rollWeekMoment(s, rng);
  rollWeekBanter(s, rng);
  s.seed = rng.nextSeed();
  return s;
}
