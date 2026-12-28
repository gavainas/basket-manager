// Convocatoria previa al partido: cada semana se confirma quién viene.
// Por lo general vienen todos, pero los de poco compromiso a veces fallan
// con alguna excusa, o directamente se lesionaron jugando en otro lado.

import { ABSENCE_REASONS, LIFE_REASON_IDS, pickExcuse } from './absences';
import { BALANCE, clamp } from './balance';
import { fragilityOf, rollInjuryWeeks } from './injuries';
import { isSelectable } from './match';
import { momentById, tituloEnFrase } from './moments';
import { logPlayerEvent } from './timeline';
import { dayLabel, timeMattersOn, userFixtureOfWeek } from './world';
import type { CallUpEntry, GameState, Player, WeekDay } from './types';
import type { Rng } from './rng';

const DAY_OF_DATE: WeekDay[] = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const INJURY_NOTES = [
  'Jugó ayer un picado en el club del barrio y volvió renqueando: tobillo hinchado.',
  'Se anotó en un torneo relámpago de la oficina y le agarró un tirón en el isquio.',
  'Ayer "un partidito tranquilo" con los primos: dedo doblado y muñeca vendada.',
  'Apareció con la rodilla vendada. "Fue en el trabajo", jura. Nadie preguntó más.',
  'Jugó anoche para otro equipo "de prestado" y se resintió la pantorrilla.',
];

/**
 * Sortea la convocatoria del partido de la semana. Muta el estado recibido
 * (que debe ser un clon): marca lesiones reales y arma la lista de respuestas.
 */
export function rollCallUp(s: GameState, rng: Rng): void {
  const C = BALANCE.callUp;
  // La dificultad elegida al crear la partida escala cuánto falta la gente.
  const D = BALANCE.absenceDifficulty[s.absenceDifficulty ?? 'medio'];
  // Lista sobre la hora: los excuseros no llegan a bajarse… pero después no
  // hay margen para gestionar nada (ver callUpTiming en el balance).
  const late = s.callUpTiming === 'tarde';
  // El momento del mundo de la semana (la Selección, el paro): golpea aparte
  // del cupo normal de bajas y sin mirar el compromiso de nadie.
  const moment = momentById(s.weekMoment?.id);
  let momentOut = 0;
  const entries: CallUpEntry[] = [];
  let outCount = 0;
  // Nada se repite dentro de la misma lista: ni excusas, ni partes médicos,
  // ni avisos de fundido. Leer dos veces el mismo texto rompe el hechizo.
  const usedTexts = new Set<string>();
  const freshPick = (options: string[]): string => {
    const fresh = options.filter((o) => !usedTexts.has(o));
    const text = rng.pick(fresh.length > 0 ? fresh : options);
    usedTexts.add(text);
    return text;
  };

  // Día y hora del partido de la semana, para cruzarlos con las agendas.
  const fx = userFixtureOfWeek(s.world, s.week);
  const matchDay: WeekDay | null = fx?.date ? DAY_OF_DATE[new Date(`${fx.date}T00:00:00Z`).getUTCDay()] : null;
  const matchTime = fx?.time ?? null;

  // Los imprevistos de la vida no miran el compromiso; las excusas flojas sí.
  const lifeReasons = ABSENCE_REASONS.filter((r) => (LIFE_REASON_IDS as readonly string[]).includes(r.id));
  const excuseReasons = ABSENCE_REASONS.filter(
    (r) => !(LIFE_REASON_IDS as readonly string[]).includes(r.id) && r.id !== 'agenda'
  );

  for (const p of rng.shuffle(s.players.filter((x) => isSelectable(x)))) {
    const risk = Math.max(0, C.commitmentThreshold - p.commitment) / 100;
    let excuseChance = risk * C.excuseChanceFactor;
    if (p.personality === 'talentoso_informal') excuseChance += C.informalExtra;
    if (p.status === 'molesto' || p.status === 'al_borde') excuseChance += C.upsetExtra;
    // Los que viven lejos fallan un poco más: el viaje no siempre cierra.
    if (p.agenda && p.agenda.distanceKm > 50) excuseChance += 0.06;
    excuseChance *= D.excuse;
    if (late) excuseChance *= BALANCE.callUpTiming.lateExcuseRelief;

    // El momento del mundo primero: la Selección o el paro no miran el
    // compromiso — le tocan al capitán igual que al colgado, con cupo propio.
    if (moment && momentOut < BALANCE.moments.maxExtraOut && rng.chance(moment.userChance(p))) {
      const player = s.players.find((x) => x.id === p.id)!;
      const note = freshPick(moment.excuses);
      entries.push({ playerId: p.id, playerName: p.name, status: 'ausente', note, reasonId: 'momento' });
      logPlayerEvent(player, s.seasonNumber, s.week, 'ausencia', `Faltó al partido (${tituloEnFrase(moment)}). ${note}`);
      momentOut += 1;
      continue;
    }
    // Romperse jugando en otro lado: los frágiles caen más, y jugar poco
    // comprometido en todos lados multiplica las chances.
    const injuryChance =
      (C.injuryBase + risk * C.injuryChanceFactor) * (0.5 + fragilityOf(p) / 100) * D.injury;

    // Agenda: el día bloqueado que te avisó cuando firmó (casi siempre se cumple).
    if (p.agenda && matchDay && p.agenda.blockedDays.includes(matchDay) && outCount < D.maxOut && rng.chance(0.85)) {
      const player = s.players.find((x) => x.id === p.id)!;
      const note = `Los ${dayLabel(matchDay)} no puede: compromiso fijo. Te lo avisó cuando arregló venir.`;
      entries.push({ playerId: p.id, playerName: p.name, status: 'ausente', note, reasonId: 'agenda' });
      logPlayerEvent(player, s.seasonNumber, s.week, 'ausencia', `Faltó al partido. ${note}`);
      outCount += 1;
      continue;
    }

    // Horario: si el partido no es en su franja, llega para el segundo tiempo.
    if (
      p.agenda &&
      matchTime &&
      ((p.agenda.onlyTimes.length > 0 &&
        !p.agenda.onlyTimes.includes(matchTime) &&
        (!matchDay || timeMattersOn(matchDay)) &&
        rng.chance(0.7)) ||
        rng.chance(p.agenda.lateChance * 0.5))
    ) {
      entries.push({
        playerId: p.id,
        playerName: p.name,
        status: 'confirmado',
        note: 'Sale del trabajo y viaja directo: llega para el segundo tiempo.',
        lateArrival: true,
      });
      continue;
    }

    if (outCount < D.maxOut && rng.chance(injuryChance)) {
      const weeks = rollInjuryWeeks(fragilityOf(p), rng);
      const player = s.players.find((x) => x.id === p.id)!;
      player.status = 'lesionado';
      player.injuryWeeks = weeks;
      const note = freshPick(INJURY_NOTES);
      entries.push({
        playerId: p.id,
        playerName: p.name,
        status: 'lesionado',
        note: `${note} Se pierde ${weeks === 1 ? 'esta semana' : `${weeks} semanas`}.`,
      });
      logPlayerEvent(player, s.seasonNumber, s.week, 'lesion', note);
      s.news.unshift({
        week: s.week,
        text: `${p.name} se lesionó jugando en otro lado: ${weeks} semana${weeks > 1 ? 's' : ''} afuera.`,
        tone: 'bad',
      });
      outCount += 1;
    } else if (outCount < D.maxOut && rng.chance(C.lifeChance * D.life)) {
      // La vida: enfermedad, viaje o guardia. Le toca a cualquiera, sin aviso.
      const reason = rng.pick(lifeReasons);
      const player = s.players.find((x) => x.id === p.id)!;
      const excuse = pickExcuse(reason, player, usedTexts, rng);
      entries.push({ playerId: p.id, playerName: p.name, status: 'ausente', note: excuse, reasonId: reason.id });
      logPlayerEvent(player, s.seasonNumber, s.week, 'ausencia', `Faltó al partido. ${excuse}`);
      outCount += 1;
    } else if (outCount < D.maxOut && rng.chance(excuseChance)) {
      const reason = rng.pick(excuseReasons);
      const player = s.players.find((x) => x.id === p.id)!;
      const excuse = pickExcuse(reason, player, usedTexts, rng);
      entries.push({ playerId: p.id, playerName: p.name, status: 'ausente', note: excuse, reasonId: reason.id });
      logPlayerEvent(player, s.seasonNumber, s.week, 'ausencia', `Faltó al partido. ${excuse}`);
      outCount += 1;
    } else if (p.physical <= C.exhaustedThreshold) {
      // Viene, pero el cuerpo no da: es tu decisión cuidarlo o exprimirlo.
      entries.push({
        playerId: p.id,
        playerName: p.name,
        status: 'confirmado',
        note: freshPick(EXHAUSTED_NOTES),
        exhausted: true,
      });
    } else {
      entries.push({ playerId: p.id, playerName: p.name, status: 'confirmado', note: null });
    }
  }

  // El que viene igual en una semana de parciales o el Día de la Madre llega
  // con menos piernas (dic 2026): el anuncio lo decía y llegaban frescos.
  if (moment?.cansa) {
    for (const e of entries) {
      const p = s.players.find((x) => x.id === e.playerId);
      if (e.status !== 'confirmado' || e.lateArrival || !p || !moment.cansa(p.age)) continue;
      e.cansado = true;
      if (!e.note && moment.cansadoNotes) e.note = freshPick(moment.cansadoNotes);
    }
  }

  // Bajas primero, después los confirmados por nombre.
  const rank = { lesionado: 0, ausente: 1, confirmado: 2 } as const;
  entries.sort((a, b) => rank[a.status] - rank[b.status] || a.playerName.localeCompare(b.playerName));
  s.callUp = entries;

  if (moment && momentOut > 0) {
    s.news.unshift({
      week: s.week,
      text: `${moment.title}: ${momentOut === 1 ? 'un jugador se baja' : `${momentOut} jugadores se bajan`} de la fecha por eso. Y ojo: al rival le pasa lo mismo.`,
      tone: 'bad',
    });
  }
}

const BAJA_TARDE = 'Se bajó a último momento. ';
const LAST_MINUTE_NOTES = [
  'Mensaje 40 minutos antes: "no llego, perdón, después te explico".',
  'Se cayó a última hora: el nene con fiebre y la guardia llena.',
  'Audio desde el auto: "estoy clavado en un embotellamiento terrible, no doy más".',
  'Aviso sobre la hora: lo llamaron del laburo justo cuando salía con el bolso.',
  '"Me quedé sin nafta a mitad de camino, no lo puedo creer", escribió. Nadie contestó.',
];

/**
 * Cuánto pesa la agenda en la baja de último momento (nov 2026): el que la
 * ficha presenta como "de los que están siempre: confirma temprano y no falla"
 * se caía igual que cualquiera (en la Carrera, el amigo de toda la vida mandó
 * "no llego, perdón" en la primera fecha). Con agenda, la chance va con lo
 * confiable que es (un cuarto para el más firme, una vez y media para el que
 * viene cuando puede); sin agenda, la de siempre. En promedio no cambia.
 */
export function lateDropFactor(p: Player): number {
  if (!p.agenda) return 1;
  return clamp((1 - p.agenda.baseChance) / 0.2, 0.25, 1.5);
}

/**
 * La letra chica de largar la lista 2 días antes: entre la lista y el salto
 * inicial, la vida sigue pasando. Alguno de los confirmados se puede caer a
 * último momento — sin margen para gestiones, solo la mala noticia. (Con la
 * lista sobre la hora esto no corre: lo que viste era definitivo.)
 */
export function rollLateDrops(s: GameState, rng: Rng): void {
  if (s.callUpTiming === 'tarde') return;
  const D = BALANCE.absenceDifficulty[s.absenceDifficulty ?? 'medio'];
  const T = BALANCE.callUpTiming;
  let drops = 0;
  const usedTexts = new Set<string>();
  for (const e of rng.shuffle([...s.callUp])) {
    if (drops >= T.lateDropMax) break;
    if (e.status !== 'confirmado' || e.lateArrival || e.exhausted) continue;
    const player = s.players.find((p) => p.id === e.playerId);
    if (!player) continue;
    if (!rng.chance(T.lateDropChance * D.life * lateDropFactor(player))) continue;
    const entry = s.callUp.find((c) => c.playerId === e.playerId)!;
    // Ni la de un compañero de esta fecha ni una que ya puso él (dic 2026: la
    // ficha de Viera tenía dos veces "Mensaje 40 minutos antes: no llego,
    // perdón…" en la misma temporada). Si se agotan, vuelve a la lista.
    const suyas = new Set(player.timeline.filter((t) => t.text.startsWith(BAJA_TARDE)).map((t) => t.text.slice(BAJA_TARDE.length)));
    const sinUsar = LAST_MINUTE_NOTES.filter((n) => !usedTexts.has(n));
    const fresh = sinUsar.filter((n) => !suyas.has(n));
    const note = rng.pick(fresh.length > 0 ? fresh : sinUsar.length > 0 ? sinUsar : LAST_MINUTE_NOTES);
    usedTexts.add(note);
    entry.status = 'ausente';
    entry.note = note;
    entry.lastMinute = true;
    entry.reasonId = undefined; // ya no hay tiempo de gestionar nada
    logPlayerEvent(player, s.seasonNumber, s.week, 'ausencia', `${BAJA_TARDE}${note}`);
    s.news.unshift({
      week: s.week,
      // Variantes por fecha: salía igual dos o tres veces por temporada (dic 2026).
      text: [
        `Baja de último momento: ${player.name} avisó sobre la hora que no llega.`,
        `Baja de último momento: ${player.name} mandó un audio un rato antes. No viene.`,
        `Baja de último momento: ${player.name} se bajó cuando ya estaba la lista.`,
      ][s.week % 3],
      tone: 'bad',
    });
    drops += 1;
  }
}

const EXHAUSTED_NOTES = [
  'Confirmó, pero avisa que está fundido: "si querés voy, pero no doy más".',
  'Viene, aunque entre el laburo y los partidos llega con lo justo: "las piernas no responden".',
  'Dijo que sí de guapo nomás: se lo ve reventado. "Vos decime y juego", tiró.',
];

/**
 * Decisión sobre el que llegó fundido: darle la semana (recupera y lo valora)
 * o jugarlo igual (rinde menos y el cuerpo puede decir basta en la cancha).
 */
export function resolveExhausted(
  state: GameState,
  playerId: string,
  decision: 'descansar' | 'jugar',
  rng: Rng
): GameState {
  const s: GameState = structuredClone(state);
  const entry = s.callUp.find((c) => c.playerId === playerId && c.exhausted && !c.resolved);
  const p = s.players.find((x) => x.id === playerId);
  if (!entry || !p) return state;

  entry.resolved = true;
  if (decision === 'descansar') {
    entry.status = 'ausente';
    entry.resolution = '"Gracias, en serio", contestó. Semana para el cuerpo: vuelve entero.';
    p.physical = clamp(p.physical + 12);
    p.motivation = clamp(p.motivation + 4);
    logPlayerEvent(p, s.seasonNumber, s.week, 'animo', 'Llegó fundido y le diste la semana. Lo valoró.');
  } else {
    entry.playingExhausted = true;
    entry.resolution = 'Se vendó, se ató los cordones y adentro. Va a dejar lo que le queda… que no es mucho.';
    logPlayerEvent(p, s.seasonNumber, s.week, 'animo', 'Llegó fundido pero lo jugaste igual: el cuerpo al límite.');
  }
  s.seed = rng.nextSeed();
  return s;
}
