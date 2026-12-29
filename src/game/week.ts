import { BALANCE, clamp } from './balance';
import { apellido, apodoOApellido, pesos } from './nombres';
import { createInitialRoster } from '../data/players';
import { RIVALS } from '../data/rivals';
import { PLAZA_DIVISION_ID, USER_DIVISION_ID } from '../data/worldData';
import { getAction } from './actions';
import { rollWeekBanter } from './banter';
import { applyWeeklyEconomy } from './economy';
import { eventTitle, getEvent, rollEvent, rollTrialPractice, takeScheduledEvent } from './events';
import { soltarCadenas } from './events';
import { maybeFriendMessage } from './friendsAbroad';
import { rollWeekMoment } from './moments';
import { bumpGrievance, decayGrievance, grievanceNote, isBurning, isHot, sootheGrievance } from './mood';
import { generateObjectives, midSeasonObjectiveCheck, settleObjectives } from './objectives';
import { activePlayers, matchAbsentIds, suggestRotation, suggestStarters, suggestStartersFor } from './match';
import { rollCallUp } from './callup';
import { buildCoachMarket, coachWeeklyTick } from './coach';
import { advancePlayoffs } from './playoffs';
import { checkPromises } from './promises';
import { affinity } from './relations';
import { secondTeamWeeklyTick } from './secondTeam';
import { logClubEvent, logPlayerEvent, semanaDeLaHistoria } from './timeline';
import { comision, sinComision } from './comision';
import { marcarSalida } from './timeline';
import { initialWorldDivisions, scheduleFor, semillaDelFixture } from './pyramid';
import { buildWorld, emptyWorld, syncUserRegistrations } from './world';
import { Rng } from './rng';
import type { AbsenceDifficulty, ActiveEvent, GameState } from './types';

export const SAVE_VERSION = 27;

export function createNewGame(seed: number, difficulty: AbsenceDifficulty = 'medio'): GameState {
  const rng = new Rng(seed);
  const players = createInitialRoster(rng);
  // La dificultad también es de caja: colchón con Fácil, menos con Difícil.
  const money = BALANCE.economy.startingMoney + BALANCE.absenceDifficulty[difficulty].cajaExtra - BALANCE.economy.inscriptionFee;
  const starters = suggestStarters(players);

  const state: GameState = {
    saveVersion: SAVE_VERSION,
    seed: 0,
    seasonNumber: 1,
    objectives: [],
    pastSeasons: [],
    week: 1,
    seasonLength: BALANCE.season.weeks,
    phase: 'planning',
    club: {
      name: 'Atlético El Parque',
      money,
      socialClimate: 62,
      organization: 50,
      sportPrestige: 40,
      socialPrestige: 45,
    },
    players,
    rivals: RIVALS,
    // El fixture de esta partida, con su semilla (P1-17): no todas arrancan contra el mismo.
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
    starters,
    rotation: suggestRotation(players, starters),
    callUp: [],
    live: null,
    lastMatch: null,
    history: [],
    news: [
      { week: 1, text: `Pagamos la inscripción a la liga ($${BALANCE.economy.inscriptionFee}). ¡Arranca la temporada!`, tone: 'neutral' },
      { week: 1, text: 'Sos el nuevo manager de Atlético El Parque. El club es tuyo: que sobreviva.', tone: 'good' },
    ],
    ledger: [
      { week: 1, concept: 'Caja inicial del club', amount: BALANCE.economy.startingMoney + BALANCE.absenceDifficulty[difficulty].cajaExtra },
      { week: 1, concept: 'Inscripción a la liga', amount: -BALANCE.economy.inscriptionFee },
    ],
    memorableMoments: [],
    clubTimeline: [
      { season: 1, week: 0, kind: 'hito', text: 'Nace la temporada 1 de Atlético El Parque: el club se inscribe en la liga.' },
    ],
    playersLeftCount: 0,
    sponsorWeeks: 0,
    gameOverReason: null,
    startingMoney: money,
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
  state.objectives = generateObjectives(1, state.club.sportPrestige, rng);
  state.world = buildWorld(state, rng);
  // La primera semana también tiene pulso: momento del mundo y previa.
  rollWeekMoment(state, rng);
  rollWeekBanter(state, rng);
  state.seed = rng.nextSeed();
  return state;
}

/**
 * Aplica las acciones elegidas y pasa a la convocatoria del partido.
 * `timing` es cuándo se larga la lista: 2 días antes (default — hay margen
 * para gestionar bajas, pero el día del partido alguno más se puede caer) o
 * sobre la hora (lo que ves es definitivo y los excuseros no llegan a
 * bajarse, pero sin margen para gestiones).
 */
export function confirmActions(state: GameState, timing: 'temprana' | 'tarde' = 'temprana'): GameState {
  const s: GameState = structuredClone(state);
  s.callUpTiming = timing;
  const rng = new Rng(s.seed);
  // Las acciones que apuntan a alguien (la pareja con roce, el más molesto,
  // los que deben) van primero: La semana mostró a quién, y si el asado se
  // aplicaba antes movía las relaciones y la mesa la terminaban otros dos
  // ("Martín Techera y Agustín Lemos" en la lista, "Lemos y Giménez" en el
  // resultado; dic 2026).
  const orden = [...s.actionsChosen].sort((a, b) => Number(!getAction(a).objetivo) - Number(!getAction(b).objetivo));
  for (const id of orden) {
    const def = getAction(id);
    const check = def.available(s);
    if (!check.ok) {
      s.actionsLog.push(`${def.name}: ya no se pudo realizar (${check.reason ?? 'condiciones cambiaron'}).`);
      continue;
    }
    const log = def.apply(s, rng);
    // Sin ícono: el log es texto guardado en la partida y el emoji quedaba
    // pegado ahí para siempre. Cómo se dibuja una acción lo decide la UI.
    s.actionsLog.push(`${def.name}: ${log}`);
    if (def.oncePerSeason) s.actionsUsed.push(def.id);
  }
  // Convocatoria: se confirma quién viene al partido (y quién falla).
  rollCallUp(s, rng);
  s.phase = 'callUp';
  // Los que llegan al segundo tiempo no se sugieren de titulares: solo banco.
  s.starters = suggestStartersFor(s);
  s.rotation = suggestRotation(s.players, s.starters, matchAbsentIds(s));
  s.seed = rng.nextSeed();
  return s;
}

export function resolveEvent(state: GameState, optionIndex: number): GameState {
  if (!state.pendingEvent) return state;
  const s: GameState = structuredClone(state);
  const ev = s.pendingEvent;
  if (!ev) return state;
  const rng = new Rng(s.seed);
  const def = getEvent(ev.defId);
  const outcome = def.resolve(s, ev, optionIndex, rng);
  s.eventOutcome = outcome;
  // Reacciones visibles: el desenlace muestra a los implicados, y el momento
  // queda anotado en la historia personal de cada uno.
  s.eventOutcomePeople = [ev.playerId, ev.playerId2].filter((id): id is string => !!id);
  for (const id of s.eventOutcomePeople) {
    const p = s.players.find((x) => x.id === id);
    if (p) logPlayerEvent(p, s.seasonNumber, semanaDeLaHistoria(s), 'social', `${eventTitle(def, state)}. ${outcome}`);
  }
  s.pendingEvent = null;
  s.starters = suggestStartersFor(s);
  s.rotation = suggestRotation(s.players, s.starters, matchAbsentIds(s));
  s.seed = rng.nextSeed();
  return s;
}

/**
 * Si hay un amigo a prueba que ya entrenó su semana, fuerza la decisión de
 * sumarlo (tiene prioridad sobre un evento al azar). La práctica se resuelve
 * acá, la semana siguiente a la invitación. Devuelve null si no hay prueba.
 */
function trialPlanningEvent(s: GameState, rng: Rng): ActiveEvent | null {
  const tc = s.trialCandidate;
  if (!tc) return null;
  if (tc.practiceRating === null) rollTrialPractice(tc, rng);
  return { defId: 'prueba_amigo', playerId: tc.inviterId };
}

/**
 * Gatillos semanales de las broncas que no son por minutos (T4). Antes, sin
 * gestión, el 100% de las quejas eran 'minutos': la plata sólo se quejaba con
 * el equipo de racha y el grupo sólo dentro de un evento. Acá la vida del club
 * las dispara sola. Máximo una por semana: es run-run de vestuario, no motín.
 */
export function weeklyGrievanceTriggers(s: GameState, rng: Rng): void {
  const B = BALANCE.broncas;
  const roster = s.players.filter((p) => !p.leftClub && p.status !== 'lesionado');
  // El que paga y está al día. Dic 2026: contaba también a los morosos
  // ('pendiente' con semanas sin pagar), y el que debía cinco semanas decía
  // "3 derrotas seguidas y él pagando la cuota puntual".
  const paga = (p: (typeof roster)[number]) =>
    p.feeStatus === 'pagada' || (p.feeStatus === 'pendiente' && p.weeksUnpaid === 0);
  const box = s.lastMatch && !s.lastMatch.forfeit ? s.lastMatch.box : [];
  const minutesOf = (id: string) => box.find((b) => b.playerId === id)?.minutes ?? 0;

  type Trigger = { p: (typeof roster)[number]; cause: 'plata' | 'grupo'; note: string; news: string };
  const candidates: Trigger[] = [];

  // Plata, versión 1: paga la cuota y el equipo pierde seguido. "Pago para
  // perder" lo dice el que juega por algo más que juntarse.
  const tail = s.history.slice(-B.plataRachaDerrotas);
  const losingStreak = tail.length === B.plataRachaDerrotas && tail.every((m) => !m.won);
  if (losingStreak) {
    for (const p of roster) {
      if (!paga(p)) continue;
      if (p.personality !== 'mercenario' && p.personality !== 'competitivo' && p.personality !== 'protagonista') continue;
      if (!rng.chance(B.plataRachaChance)) continue;
      candidates.push({
        p,
        cause: 'plata',
        note: `${tail.length} derrotas seguidas y la cuota al día: "pago para perder", dejó caer.`,
        news: `${p.name} hizo la cuenta en voz alta: ${tail.length} derrotas seguidas y él pagando la cuota puntual. "Pago para perder", tiró.`,
      });
    }
  }

  // Plata, versión 2: paga, carga con el equipo, y ve que a otro lo becan.
  const becados = roster.filter((p) => p.feeStatus === 'beca_total' || p.feeStatus === 'beca_parcial');
  if (becados.length > 0) {
    for (const p of roster) {
      if (!paga(p) || minutesOf(p.id) < 25) continue;
      if (p.personality === 'leal' || p.personality === 'social') continue;
      if (!rng.chance(B.plataBecaChance)) continue;
      const otro = rng.pick(becados);
      candidates.push({
        p,
        cause: 'plata',
        note: `Paga la cuota entera y juega ${minutesOf(p.id)}'; a ${otro.name} lo becan. Hizo cuentas.`,
        // Tres maneras de decirlo: con el plantel de arranque (Cardozo becado desde
        // el primer día) salía casi dos veces por temporada, siempre igual (dic 2026).
        news: rng.pick([
          `${p.name} se enteró de que a ${otro.name} lo becan. Él paga entera y carga con el equipo: "¿y lo mío?".`,
          `${p.name} sacó el tema de la cuota en el vestuario: "${apodoOApellido(otro.name)} ${otro.feeStatus === 'beca_total' ? 'no pone un peso' : 'paga la mitad'} y yo juego ${minutesOf(p.id)} minutos pagando entera".`,
          `En el grupo del plantel, ${p.name} preguntó "cuánto hay que rendir para que te becen". Nadie contestó, pero todos entendieron por quién lo decía.`,
        ]),
      });
    }
  }

  // Grupo: el que no encaja en el vestuario (el que menos cariño recibe del
  // resto, y poco) o el 'social' cuando el clima del club está por el piso.
  const receivedOf = (p: (typeof roster)[number]) => {
    const others = roster.filter((t) => t.id !== p.id);
    return others.length ? others.reduce((sum, t) => sum + affinity(t, p, s.affinityBonus), 0) / others.length : 50;
  };
  const leastLoved = roster.length >= 5 ? [...roster].sort((a, b) => receivedOf(a) - receivedOf(b))[0] : null;
  for (const p of roster) {
    if (p === leastLoved && receivedOf(p) < B.grupoAfinidadPiso && rng.chance(B.grupoChance)) {
      candidates.push({
        p,
        cause: 'grupo',
        note: 'Termina el entrenamiento y se va solo. En el grupo no le contestan los chistes.',
        // Salía igual hasta tres veces por temporada con el mismo jugador (dic
        // 2026). La variante va por cuántas veces ya se contó (sin azar: no
        // mueve el resto de la semana).
        news: deAUna(
          s,
          [
            `${p.name} no termina de entrar en el grupo: llega, entrena y se va sin que nadie lo frene.`,
            `${p.name} sigue afuera del grupo: en la ronda después del entrenamiento nadie le guarda lugar.`,
            `Otra semana de ${p.name} solo en un rincón del vestuario: el grupo todavía no lo adoptó.`,
          ]
        ),
      });
    } else if (p.personality === 'social' && s.club.socialClimate < B.grupoClimaPiso && rng.chance(B.grupoClimaChance)) {
      candidates.push({
        p,
        cause: 'grupo',
        note: 'Vino por el grupo y el grupo está espeso. "Así no tiene gracia".',
        news: `${p.name} lo dijo sin vueltas: "yo venía por el grupo, y el grupo está espeso". El clima le pesa.`,
      });
    }
  }

  if (candidates.length === 0) return;
  const t = rng.pick(candidates);
  const level = bumpGrievance(s, t.p, t.cause, { note: t.note });
  // La escalada ya trae su noticia; la primera queja se cuenta acá.
  if (level <= 1 && t.p.grievance?.cause === t.cause) s.news.unshift({ week: s.week, text: t.news, tone: 'bad' });
}

/** Cierra la semana tras el partido: recuperación, humores, economía y avance. */
export function advanceWeek(state: GameState): GameState {
  const s: GameState = structuredClone(state);
  const rng = new Rng(s.seed);

  // --- Evolución de los jugadores ---
  for (const p of s.players) {
    if (p.leftClub) continue;

    if (p.status === 'lesionado') {
      // El que se lesionó en el partido de esta semana no descuenta todavía:
      // "1 semana de baja" es perderse la fecha que viene (dic 2026: salía
      // disponible la semana siguiente sin perderse ningún partido; las de la
      // convocatoria ya contaban la fecha en curso, "se pierde esta semana").
      const recienEnElPartido = p.timeline.some(
        (e) => e.kind === 'lesion' && e.season === s.seasonNumber && e.week === s.week && e.text.startsWith('Se lesionó en pleno partido')
      );
      if (!recienEnElPartido) p.injuryWeeks -= 1;
      p.physical = clamp(p.physical + BALANCE.weekly.physicalRecovery + 4);
      if (p.injuryWeeks <= 0) {
        p.status = 'disponible';
        p.injuryWeeks = 0;
        if (p.injuryReason === 'laboral') {
          logPlayerEvent(p, s.seasonNumber, s.week, 'lesion', 'Se acomodó con el laburo: vuelve a entrenar.');
          s.news.unshift({ week: s.week, text: `${p.name} arregló el tema del trabajo: vuelve al equipo.`, tone: 'good' });
        } else {
          logPlayerEvent(p, s.seasonNumber, s.week, 'lesion', 'Recibió el alta: disponible otra vez.');
          s.news.unshift({ week: s.week, text: `${p.name} vuelve a estar disponible.`, tone: 'good' });
        }
        p.injuryReason = undefined;
      }
    } else {
      p.physical = clamp(p.physical + BALANCE.weekly.physicalRecovery);
    }

    if (p.suspendedWeeks && p.suspendedWeeks > 0) {
      p.suspendedWeeks -= 1;
      if (p.suspendedWeeks <= 0) {
        s.news.unshift({ week: s.week, text: `${p.name} cumplió la suspensión: vuelve a estar habilitado.`, tone: 'good' });
      }
    }

    p.motivation = clamp(p.motivation - BALANCE.weekly.motivationDecay);
    if (p.personality === 'social') {
      if (s.club.socialClimate > 70) p.motivation = clamp(p.motivation + 2);
      if (s.club.socialClimate < 35) p.motivation = clamp(p.motivation - 3);
    }
    if (p.personality === 'mercenario' && p.feeStatus !== 'beca_total' && p.feeStatus !== 'beca_parcial') {
      p.motivation = clamp(p.motivation - 2);
    }
    if (p.personality === 'cumplidor' && s.club.organization < 40) {
      p.motivation = clamp(p.motivation - 2);
    }
    if (p.personality === 'talentoso_informal') {
      p.motivation = clamp(p.motivation + rng.int(-3, 3));
    }
    if (p.personality === 'leal' || p.personality === 'veterano') {
      if (p.motivation < 45) p.motivation = clamp(p.motivation + 2); // aguantan las malas
    }

    // Si la queja era por plata y el club ya lo becó, la bronca se queda sin
    // argumento: se apaga con hechos, aunque el manager no diga nada.
    if (p.grievance?.cause === 'plata' && (p.feeStatus === 'beca_total' || p.feeStatus === 'beca_parcial')) {
      sootheGrievance(s, p, 'hechos');
    }

    // La bronca vieja se enfría sola si el motivo dejó de repetirse.
    decayGrievance(s, p);

    // Transiciones de estado de ánimo. El estado "molesto" ya no depende solo
    // de la motivación: una queja activa que escaló a bronca también lo prende,
    // así lo que dice el informe del partido es lo mismo que ve el menú.
    const hot = isHot(p);
    const burning = isBurning(p);
    if (p.status === 'disponible' && (p.motivation < BALANCE.weekly.lowMotivationThreshold || hot)) {
      p.status = 'molesto';
      p.weeksUpset = 0;
      const why = p.grievance ? grievanceNote(p, s.week) : null;
      logPlayerEvent(p, s.seasonNumber, s.week, 'animo', why ?? 'Se calentó: está molesto con cómo vienen las cosas.');
      if (!hot) s.news.unshift({ week: s.week, text: `${p.name} está molesto con cómo vienen las cosas.`, tone: 'bad' });
    } else if (p.status === 'molesto' || p.status === 'al_borde') {
      if (p.motivation >= 45 && !hot) {
        p.status = 'disponible';
        p.weeksUpset = 0;
      } else {
        p.weeksUpset += 1;
        if (
          p.status === 'molesto' &&
          p.weeksUpset >= BALANCE.weekly.upsetWeeksToAlBorde &&
          (p.motivation < 45 || burning)
        ) {
          p.status = 'al_borde';
          logPlayerEvent(p, s.seasonNumber, s.week, 'animo', 'Al borde de dejar el club: la relación pende de un hilo.');
          s.news.unshift({ week: s.week, text: `${p.name} está al borde de dejar el club. Habría que hablarle.`, tone: 'bad' });
        } else if (
          p.status === 'al_borde' &&
          (p.motivation < BALANCE.weekly.leaveThreshold ||
            (p.motivation < 45 && rng.chance(0.3)) ||
            // Con la motivación alta pero la bronca al tope, también se puede
            // ir: menos probable, porque el que está bien igual la piensa.
            (burning && rng.chance(0.15)))
        ) {
          marcarSalida(p, s, 'se_fue', 'Abandonó el club a mitad de temporada. "Esto ya no es para mí".');
          s.playersLeftCount += 1;
          logClubEvent(s, 'salida', `${p.name} abandonó el club a mitad de temporada.`);
          s.club.socialPrestige = clamp(s.club.socialPrestige - 3);
          s.club.socialClimate = clamp(s.club.socialClimate - 4);
          s.news.unshift({ week: s.week, text: `${p.name} abandonó el club. "Esto ya no es para mí", dejó dicho.`, tone: 'bad' });
          soltarCadenas(s, p);
        }
      }
    }
  }

  // --- Egos que crecen ganando: la racha también factura ---
  // Con tres victorias seguidas, el protagonista que mira desde el banco
  // siente que se pierde SU momento, y el mercenario que paga la cuota hace
  // números. Máximo uno por semana: es un run-run de vestuario, no un motín.
  const streakTail = s.history.slice(-3);
  if (streakTail.length === 3 && streakTail.every((m) => m.won) && s.lastMatch && !s.lastMatch.forfeit) {
    const box = s.lastMatch.box;
    const egoCandidates = s.players.filter((p) => {
      if (p.leftClub || p.status === 'lesionado') return false;
      if (p.personality === 'protagonista') {
        const line = box.find((b) => b.playerId === p.id);
        return !!line && line.minutes < 20;
      }
      if (p.personality === 'mercenario') return p.feeStatus === 'pagada';
      return false;
    });
    if (egoCandidates.length > 0) {
      const ego = rng.pick(egoCandidates);
      if (ego.personality === 'protagonista' && rng.chance(0.5)) {
        const level = bumpGrievance(s, ego, 'minutos', {
          note: 'El equipo está de racha y él la mira de afuera: quiere estar en la foto.',
        });
        if (level <= 1) {
          s.news.unshift({
            week: s.week,
            text: `${ego.name} dejó caer que con el equipo ganando, él también quiere sus minutos. El éxito despierta egos.`,
            tone: 'bad',
          });
        }
      } else if (ego.personality === 'mercenario' && rng.chance(0.3)) {
        const level = bumpGrievance(s, ego, 'plata', {
          note: 'Con el equipo de racha hizo números: si él es parte del éxito, que no pague por jugar.',
        });
        if (level <= 1) {
          s.news.unshift({
            week: s.week,
            text: `${ego.name} tiró en el vestuario que "un equipo que gana no le cobra la cuota a sus figuras". La racha también factura.`,
            tone: 'bad',
          });
        }
      }
    }
  }

  // --- Las otras broncas: la plata y el grupo también tienen gatillo ---
  weeklyGrievanceTriggers(s, rng);

  // --- Promesas: lo que prometiste en la pretemporada se cobra acá ---
  // (después de la evolución semanal, para que el enojo no se pise con la recuperación)
  checkPromises(s);

  // --- El cuerpo técnico también vive: roces, y al proyecto se lo pueden llevar ---
  coachWeeklyTick(s, rng);

  // --- El segundo equipo juega su fecha (si el club se expandió) ---
  secondTeamWeeklyTick(s, rng);

  // --- El mundo también vive: fichas al día y lesiones rivales ---
  syncUserRegistrations(s);
  for (const wp of s.world.players) {
    if (wp.injuryWeeks > 0) wp.injuryWeeks -= 1;
    else if (rng.chance(0.015)) wp.injuryWeeks = rng.int(1, 3);
  }

  // --- Economía de la semana ---
  applyWeeklyEconomy(s, rng);

  // --- La plaza se paga: cartel que se derrite y ambiciosos que mastican ---
  // Lo barato lo paga el vestuario: el prestigio deportivo gotea semana a
  // semana, y a los que juegan en serio el nivel les queda chico — la queja
  // ('proyecto') entra al sistema de humor y escala como cualquier bronca.
  if (s.divisionId === PLAZA_DIVISION_ID && s.week <= s.seasonLength) {
    if (s.club.sportPrestige > BALANCE.plaza.meltFloor) {
      s.club.sportPrestige = clamp(s.club.sportPrestige - BALANCE.plaza.weeklyPrestigeMelt);
      if (s.week % BALANCE.plaza.meltNewsEvery === 0) {
        s.news.unshift({
          week: s.week,
          text: 'En el barrio preguntan, medio en broma medio en serio, cuándo vuelven a jugar en serio. La plaza no suma cartel.',
          tone: 'bad',
        });
      }
    }
    const ambitious = s.players.filter(
      (p) =>
        !p.leftClub &&
        p.status !== 'lesionado' &&
        (p.personality === 'competitivo' || p.personality === 'protagonista' || p.personality === 'mercenario') &&
        p.technique >= BALANCE.plaza.ambitionMinTech
    );
    if (ambitious.length > 0 && rng.chance(BALANCE.plaza.ambitionChance)) {
      // La bronca se concentra en la figura: la del mejor es la que escala y se lee.
      const star = [...ambitious].sort((a, b) => b.technique - a.technique)[0];
      const target = rng.chance(0.7) ? star : rng.pick(ambitious);
      const grumble =
        target.personality === 'competitivo'
          ? 'Terminó el partido y lo dijo sin vueltas: "acá no me exige nadie, así me estanco".'
          : target.personality === 'protagonista'
            ? '"Yo para brillar en la plaza no me anoté", tiró medio en chiste. Medio.'
            : 'Hizo cuentas en voz alta: "en una liga de verdad, a uno como yo lo becan; acá ni cartel hay".';
      bumpGrievance(s, target, 'proyecto', { note: grumble });
    }
  }

  // --- Deriva del club ---
  s.club.organization = clamp(s.club.organization - 1);
  const clima = s.club.socialClimate;
  const W = BALANCE.weekly;
  // El clima vuelve solo hacia 55, y más rápido cuanto más arriba está: a 99
  // no se queda sin que alguien lo alimente (informe de testing: "moral 99 y
  // ambiente 99 sin esfuerzo").
  const gravedad = clima > 85 ? W.climateGravityOver85 : clima > 70 ? W.climateGravityOver70 : clima > 55 ? 1 : 0;
  if (gravedad > 0) s.club.socialClimate = clamp(clima - gravedad);
  else if (clima < 55) s.club.socialClimate = clamp(clima + 1);

  // --- Avance ---
  s.week += 1;
  s.actionsChosen = [];
  s.actionsLog = [];
  s.eventOutcome = null;
  s.callUp = [];
  s.callUpTiming = undefined; // cada semana se vuelve a elegir cuándo largar la lista
  s.live = null;
  s.lastMatch = state.lastMatch; // se conserva para referencia
  s.asadoPlan = null; // la convocatoria al asado vence con la semana
  s.lastAsado = null;

  // Un amigo de otro cuadro puede escribir: data del rival, picados, rumores.
  maybeFriendMessage(s, rng);

  // Reacciones diferidas: lo que quedó picando semanas atrás se comunica ahora.
  const due = (s.delayed ?? []).filter((d) => d.season === s.seasonNumber && d.week <= s.week);
  s.delayed = (s.delayed ?? []).filter((d) => d.season === s.seasonNumber && d.week > s.week);
  for (const d of due) {
    const target = d.playerId ? s.players.find((p) => p.id === d.playerId) : undefined;
    if (d.playerId && (!target || target.leftClub)) continue; // ya no está: la historia murió ahí
    if (target && d.motivation) target.motivation = clamp(target.motivation + d.motivation);
    if (d.climate) s.club.socialClimate = clamp(s.club.socialClimate + d.climate);
    s.news.unshift({ week: semanaDeLaHistoria(s), text: d.text, tone: d.tone });
    if (target) logPlayerEvent(target, s.seasonNumber, semanaDeLaHistoria(s), 'social', d.text);
  }

  const active = activePlayers(s.players);

  // La caja en rojo, en dos pasos (sep 2026, decidido por Gabi): el primer
  // cierre en rojo es un aviso de la comisión —la semana sigue, con la caja en
  // negativo y el radar en rojo diciendo qué hacer— y la quiebra llega recién
  // con el segundo seguido. Una semana en positivo borra el aviso.
  // La noticia y la historia llevan la semana que cerró (la misma que los
  // movimientos de esa semana en Finanzas), no la que empieza: `s.week` ya
  // avanzó. Y sin clampear a la fase regular: la quiebra después de las
  // semis se anotaba en la "Sem 9", antes de "¡A la final!".
  const semanaCerrada = state.week;
  let quiebra = false;
  if (s.club.money < 0) {
    s.semanasEnRojo = (s.semanasEnRojo ?? 0) + 1;
    if (s.semanasEnRojo >= BALANCE.economy.semanasEnRojoParaQuebrar) {
      quiebra = true;
    } else {
      const c = comision(s);
      const citaron = sinComision(s) ? 'te juntaron en el bar' : 'te citó a la sede';
      s.news.unshift({
        week: semanaCerrada,
        text: `La caja cerró la semana en rojo (${pesos(s.club.money)}) y ${c.la} ${citaron}: "una vez pasa; dos seguidas, no". Con otra semana así, el club se retira de la liga. Una rifa, un sponsor o pasar la gorra: algo hay que hacer ya.`,
        tone: 'bad',
      });
      logClubEvent(s, 'hito', `${c.La} ${c.v('avisó', 'avisaron')}: la caja cerró en rojo (${pesos(s.club.money)}). Con otra semana así, el club se retira de la liga.`, semanaCerrada);
    }
  } else if ((s.semanasEnRojo ?? 0) > 0) {
    s.semanasEnRojo = 0;
    s.news.unshift({
      week: semanaCerrada,
      // Con la caja justo en $0 decía "volvió al positivo ($0)" (fuzz, dic 2026).
      text: `${s.club.money > 0 ? `La caja volvió al positivo (${pesos(s.club.money)})` : 'La caja salió del rojo: quedó en cero, pero no debe'}. ${sinComision(s) ? 'Los que pusieron plata respiran' : 'En la comisión respiran'}: el aviso queda en el olvido, mientras no se repita.`,
      tone: 'good',
    });
  }

  if (quiebra) {
    s.phase = 'gameOver';
    const c = comision(s);
    s.gameOverReason = `El club cerró ${s.semanasEnRojo === 2 ? 'dos' : s.semanasEnRojo} semanas seguidas en rojo. ${c.La} ya ${c.v('había', 'habían')} avisado: sin caja no hay cancha, ni árbitros, ni liga. La temporada se termina acá.`;
    logClubEvent(s, 'salida', `La caja siguió en rojo después del aviso ${c.de} y el club no pudo seguir en la liga.`, semanaCerrada);
  } else if (active.length < 5) {
    s.phase = 'gameOver';
    s.gameOverReason = 'Quedaron menos de 5 jugadores en el plantel. No hay equipo para presentar: el club se retira de la liga.';
    logClubEvent(s, 'salida', 'El plantel quedó con menos de 5 jugadores: el club se retiró de la liga.', semanaCerrada);
  } else if (s.week > s.seasonLength) {
    // Fase regular terminada: arrancan (o siguen) los playoffs de las copas.
    if (advancePlayoffs(s, rng)) {
      s.phase = 'planning';
      // En playoffs no hay momentos del mundo, pero la previa se pica MÁS.
      rollWeekMoment(s, rng);
      rollWeekBanter(s, rng);
      s.pendingEvent = trialPlanningEvent(s, rng) ?? takeScheduledEvent(s) ?? rollEvent(s, rng);
      s.starters = suggestStarters(s.players);
      s.rotation = suggestRotation(s.players, s.starters);
    } else {
      s.trialCandidate = null; // terminó la fase regular: el amigo a prueba siguió su camino
      s.phase = 'seasonEnd';
      // La temporada termina con el aviso de la caja en rojo (P0-03): el
      // aviso no se pierde en el verano. El próximo cierre es el de la lista
      // de la pretemporada, y si la caja llega en rojo no hay inscripción.
      if (s.club.money < 0 && (s.semanasEnRojo ?? 0) > 0) {
        const c = comision(s);
        s.news.unshift({
          week: semanaCerrada,
          text: `La temporada termina con la caja en rojo (${pesos(s.club.money)}). ${c.La} lo ${c.v('dejó', 'dejaron')} claro: si al cerrar la lista de la pretemporada la caja sigue en rojo, el club no se inscribe.`,
          tone: 'bad',
        });
      }
      // La comisión cobra: los objetivos se liquidan una sola vez, acá.
      // (En game over no: ahí ya se perdió todo lo que había que perder.)
      settleObjectives(s);
    }
  } else {
    s.phase = 'planning';
    // A mitad de temporada la comisión pasa a decir cómo vienen sus encargos.
    if (s.week === 5) midSeasonObjectiveCheck(s);
    // La semana nueva arranca con su pulso: el momento del mundo (si lo hay)
    // y la previa que se pica se anuncian ANTES de decidir nada.
    rollWeekMoment(s, rng);
    rollWeekBanter(s, rng);
    // Prioridad: el amigo a prueba, después las consecuencias encadenadas
    // (seguras), y recién ahí el sorteo semanal.
    s.pendingEvent = trialPlanningEvent(s, rng) ?? takeScheduledEvent(s) ?? rollEvent(s, rng);
    s.starters = suggestStarters(s.players);
    s.rotation = suggestRotation(s.players, s.starters);
  }

  s.seed = rng.nextSeed();
  return s;
}

/**
 * La variante que toca de una noticia que se puede repetir con el mismo
 * jugador en la temporada: la siguiente a las que ya salieron (sin azar).
 */
function deAUna(s: GameState, variantes: string[]): string {
  const yaSalieron = s.news.filter((n) => variantes.includes(n.text)).length;
  return variantes[yaSalieron % variantes.length];
}
