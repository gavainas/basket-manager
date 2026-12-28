// Promesas con consecuencias: lo que aceptaste en la pretemporada se evalúa
// durante la temporada. Si no cumplís, el jugador lo cobra caro.

import { clamp } from './balance';
import { clubPosition } from './match';
import { bumpGrievance } from './mood';
import { groupStanding } from './relations';
import { logPlayerEvent } from './timeline';
import type { ClubPromise, GameState, Player } from './types';

export type PromiseHealth = 'en_pie' | 'en_riesgo' | 'rota' | 'cumplida';

/** Promesas que se evalúan semana a semana (las demás se cumplen al firmar). */
const EVALUATED = new Set(['titularidad', 'minutos', 'competitivo', 'ambiente']);

/**
 * ¿Arregló no entrenar? La promesa "No entrenar regularmente" (dic 2026) no
 * era más que un renglón: ahora el que la tiene no viene a los
 * entrenamientos que organiza el club (no suma físico ni técnica de ahí,
 * nadie lo anota como faltazo y no corre el riesgo de lesionarse en la
 * práctica). Vale la temporada en que se firmó, como las demás promesas.
 */
export function noEntrena(s: Pick<GameState, 'promises' | 'seasonNumber'>, playerId: string): boolean {
  return s.promises.some((pr) => pr.playerId === playerId && pr.type === 'sin_entrenar' && pr.season === s.seasonNumber && !pr.broken);
}

/** ¿Esta promesa se puede romper durante la temporada? (las demás se cumplen al firmar). */
export function promesaQueSeEvalua(type: string): boolean {
  return EVALUATED.has(type);
}

/**
 * Cuántos partidos seguidos en el banco rompen la promesa de titularidad.
 * Un banco no es nada, dos es una charla, tres es una traición… según quién.
 */
function benchTolerance(p: Player): number {
  if (p.personality === 'protagonista') return 2;
  if (p.personality === 'leal' || p.personality === 'cumplidor') return 4;
  return 3;
}

/** El registro de esta temporada (solo fechas en las que estuvo disponible). */
function seasonLog(s: GameState, p: Player): { started: boolean; inSquad: boolean }[] {
  return (p.promiseLog ?? []).filter((e) => e.season === s.seasonNumber);
}

/** Partidos seguidos sin arrancar, contando desde el último hacia atrás. */
function benchTail(log: { started: boolean }[]): number {
  let tail = 0;
  for (let i = log.length - 1; i >= 0 && !log[i].started; i--) tail++;
  return tail;
}

/** Fechas seguidas fuera de la convocatoria, desde la última hacia atrás. */
function outTail(log: { inSquad: boolean }[]): number {
  let tail = 0;
  for (let i = log.length - 1; i >= 0 && !log[i].inSquad; i--) tail++;
  return tail;
}

/**
 * Anota la fecha en el registro de los que tienen promesa de cancha.
 * Solo cuenta si el jugador estuvo disponible de verdad: las ausencias, las
 * lesiones, las suspensiones, el descanso que VOS le diste al fundido y las
 * llegadas al segundo tiempo no suman en contra de nadie.
 */
function recordPromiseWeeks(s: GameState): void {
  if (!s.lastMatch || s.lastMatch.week !== s.week || s.lastMatch.forfeit) return;
  for (const pr of s.promises) {
    if (pr.broken || pr.season !== s.seasonNumber) continue;
    if (pr.type !== 'titularidad' && pr.type !== 'minutos') continue;
    const p = s.players.find((x) => x.id === pr.playerId);
    if (!p || p.leftClub) continue;
    const entry = s.callUp.find((c) => c.playerId === p.id);
    if (!entry || entry.status !== 'confirmado' || entry.lateArrival) continue;
    if (!p.promiseLog) p.promiseLog = [];
    if (p.promiseLog.some((e) => e.season === s.seasonNumber && e.week === s.week)) continue;
    p.promiseLog.push({
      season: s.seasonNumber,
      week: s.week,
      started: s.starters.includes(p.id),
      inSquad: s.starters.includes(p.id) || s.rotation.includes(p.id),
    });
  }
}

/**
 * Estado de salud de una promesa, para mostrar en la UI.
 * No muta nada: la rotura efectiva la aplica checkPromises.
 */
export function promiseHealth(state: GameState, pr: ClubPromise): PromiseHealth {
  if (pr.broken) return 'rota';
  if (!EVALUATED.has(pr.type)) return 'cumplida';
  const p = state.players.find((x) => x.id === pr.playerId);
  if (!p || p.leftClub) return 'rota';
  switch (pr.type) {
    case 'titularidad':
      return benchTail(seasonLog(state, p)) >= 1 ? 'en_riesgo' : 'en_pie';
    case 'minutos':
      return outTail(seasonLog(state, p)) >= 1 ? 'en_riesgo' : 'en_pie';
    case 'competitivo':
      return clubPosition(state) >= 5 ? 'en_riesgo' : 'en_pie';
    case 'ambiente':
      return state.club.socialClimate < 45 ? 'en_riesgo' : 'en_pie';
    default:
      return 'en_pie';
  }
}

/** ¿Se rompió la promesa? El patrón manda: la racha en el banco o la dilución. */
function isBroken(s: GameState, pr: ClubPromise, p: Player): boolean {
  switch (pr.type) {
    case 'titularidad': {
      const log = seasonLog(s, p);
      // La fecha en que arrancó, la promesa se cumplió: no se rompe ese día
      // (dic 2026: con "1b 2T 5b 7b 8T", la dilución la rompía justo la semana
      // en que lo pusiste de titular, y el Quinteto no podía avisarlo).
      if (log[log.length - 1]?.started) return false;
      if (benchTail(log) >= benchTolerance(p)) return true;
      // Bajarlo de a poco también cuenta: menos de la mitad de las últimas 5.
      const last5 = log.slice(-5);
      return last5.length >= 5 && last5.filter((e) => e.started).length <= 2;
    }
    case 'minutos': {
      // Lugar asegurado en la rotación: dos exclusiones en las últimas 5 fechas
      // disponibles ya son una promesa pisada.
      const log = seasonLog(s, p).slice(-5);
      // Igual que la titularidad: la fecha en que estuvo en la lista, cumpliste.
      if (log[log.length - 1]?.inSquad) return false;
      return log.length >= 2 && log.filter((e) => !e.inSquad).length >= 2;
    }
    case 'competitivo':
      // Pasada la mitad de la temporada, el equipo no pelea nada.
      return s.week >= Math.ceil(s.seasonLength / 2) + 1 && clubPosition(s) >= 6;
    case 'ambiente':
      // Le vendiste buen clima y el vestuario es un velorio.
      return s.club.socialClimate < 32;
    default:
      return false;
  }
}

/**
 * La charla previa: antes de que la promesa se rompa, el jugador te encara.
 * Devuelve true si esta semana hubo reclamo (para no romper y reclamar junto).
 */
/**
 * Lo que diría en la charla con este registro, o null si no hay charla. Sin
 * efectos: lo usan la charla de verdad y el aviso del Quinteto, que tiene que
 * saber que esa fecha la promesa no se rompe porque primero viene a hablar.
 */
function textoDeLaCharla(pr: ClubPromise, p: Player, log: { started: boolean; inSquad: boolean }[]): string | null {
  if (pr.type === 'titularidad') {
    const tail = benchTail(log);
    const last4Benches = log.slice(-4).filter((e) => !e.started).length;
    if (tail === benchTolerance(p) - 1 && tail >= 1) {
      return `"${tail === 1 ? 'Otra vez al banco' : `Van ${tail} seguidos que no arranco`}, ¿me estás bajando? Lo hablamos y quedamos en otra cosa".`;
    }
    if (tail >= 1 && last4Benches === 2 && log.length >= 3) return '"Una sí y una no no es ser titular, eh. Yo firmé otra cosa".';
  } else if (pr.type === 'minutos' && outTail(log) === 1) {
    return '"Quedé afuera de la lista y yo tengo lugar prometido. Avisame si cambió algo".';
  }
  return null;
}

function maybeComplain(s: GameState, pr: ClubPromise, p: Player): boolean {
  if (pr.warned) return false;
  const text = textoDeLaCharla(pr, p, seasonLog(s, p));
  if (!text) return false;
  pr.warned = true;
  p.motivation = clamp(p.motivation - 4);
  // La charla no se la lleva el viento: queda como queja activa. Si seguís
  // sin darle cancha, la próxima ya no viene a hablar.
  bumpGrievance(s, p, 'promesa');
  logPlayerEvent(p, s.seasonNumber, s.week, 'animo', `Reclamo por la promesa: ${text}`);
  s.news.unshift({ week: s.week, text: `${p.name} te encaró: ${text} La promesa cruje.`, tone: 'bad' });
  return true;
}

/**
 * Evalúa las promesas de la temporada tras el partido de la semana.
 * Muta el estado recibido (un clon): rompe promesas y aplica reacciones.
 */
export function checkPromises(s: GameState): void {
  recordPromiseWeeks(s);
  for (const pr of s.promises) {
    if (pr.broken || pr.season !== s.seasonNumber || !EVALUATED.has(pr.type)) continue;
    const p = s.players.find((x) => x.id === pr.playerId);
    if (!p || p.leftClub) continue;
    // Las de cancha se juzgan sólo en una fecha que contó (estuvo disponible y
    // se anotó): la semana que faltó no cambia nada, ni para reclamar ni para
    // romper con lo que ya se había visto la anterior.
    if ((pr.type === 'titularidad' || pr.type === 'minutos') && !(p.promiseLog ?? []).some((e) => e.season === s.seasonNumber && e.week === s.week)) continue;
    // Antes de romperse, el jugador avisa: la charla es la última salida.
    if (maybeComplain(s, pr, p)) continue;
    if (!isBroken(s, pr, p)) continue;

    pr.broken = true;
    p.motivation = clamp(p.motivation - 14);
    if (p.status === 'disponible') {
      p.status = 'molesto';
      p.weeksUpset = 0;
    }
    // Una promesa rota no es una molestia: entra directo como bronca, y es la
    // queja que manda por encima de cualquier otra que tuviera.
    // La etiqueta lleva el nombre adelante ("Tato" Fernández: Un equipo que
    // pelee arriba) para las listas; en su propia ficha sobra, y con apodo
    // quedaba una cita adentro de otra (dic 2026).
    const loPrometido = pr.label.startsWith(`${p.name}: `) ? pr.label.slice(p.name.length + 2) : pr.label;
    bumpGrievance(s, p, 'promesa', {
      floor: 2,
      note: `Le rompiste "${loPrometido}". De acá en más lo mira todo con esa lente.`,
    });
    // El rencor queda anotado: pesa en la renegociación del año que viene.
    p.grudge = { season: s.seasonNumber, type: pr.type, label: pr.label };
    logPlayerEvent(p, s.seasonNumber, s.week, 'animo', `Promesa incumplida: "${loPrometido}". No se olvida.`);
    s.news.unshift({
      week: s.week,
      text: `${p.name} te cruzó: "${promiseComplaint(pr)}". La promesa rota le pegó fuerte.`,
      tone: 'bad',
    });
    // Si el que quedó pagando pesa en el vestuario, el grupo se pone de su lado.
    const standing = groupStanding(p, s.players, s.seasonNumber, s.affinityBonus);
    if (standing >= 60) {
      s.club.socialClimate = clamp(s.club.socialClimate - 3);
      s.news.unshift({
        week: s.week,
        text: `El vestuario se puso del lado de ${p.name}: "así no se le falla a un compañero". El clima lo sintió.`,
        tone: 'bad',
      });
    }
  }
}

/**
 * Avisos ANTES de confirmar el quinteto: qué promesas quedan en el aire con
 * la pizarra actual. Romper una promesa tiene que ser una decisión, no un
 * descuido. Solo mira a los que están disponibles (al ausente no se lo puede
 * alinear, y eso no rompe nada que dependa de vos).
 */
export function lineupPromiseWarnings(s: GameState): { playerId: string; text: string; breaksToday: boolean }[] {
  const out: { playerId: string; text: string; breaksToday: boolean }[] = [];
  const absent = new Set(s.callUp.filter((c) => c.status !== 'confirmado' || c.lateArrival).map((c) => c.playerId));
  for (const pr of s.promises) {
    if (pr.broken || pr.season !== s.seasonNumber) continue;
    if (pr.type !== 'titularidad' && pr.type !== 'minutos') continue;
    const p = s.players.find((x) => x.id === pr.playerId);
    if (!p || p.leftClub || p.status === 'lesionado' || absent.has(p.id)) continue;
    const log = seasonLog(s, p);

    if (pr.type === 'titularidad' && !s.starters.includes(p.id)) {
      // ¿Qué pasa si HOY tampoco arranca? Se simula la fecha de hoy como banco.
      const wouldTail = benchTail(log) + 1;
      const tolerance = benchTolerance(p);
      const wouldLast5 = [...log.slice(-4).map((e) => e.started), false];
      const dilution = wouldLast5.length >= 5 && wouldLast5.filter(Boolean).length <= 2;
      // Si todavía no vino a hablar y hoy le tocaría, esa fecha no se rompe:
      // primero la charla (checkPromises). El aviso decía "se rompe" y no se
      // rompía (dic 2026, con "una sí y una no").
      const charla = !pr.warned && textoDeLaCharla(pr, p, [...log, { started: false, inSquad: s.rotation.includes(p.id) }]) !== null;
      const breaksToday = (wouldTail >= tolerance || dilution) && !charla;
      const text = breaksToday
        ? `Le prometiste titularidad a ${p.name} y no está en el quinteto. Si hoy tampoco arranca, la promesa se rompe.`
        : wouldTail === tolerance - 1
          ? `${p.name} no arranca hoy: ${wouldTail === 1 ? 'sería la primera' : `van a ser ${wouldTail} seguidas`} y se viene la charla. Tiene promesa de titularidad.`
          : charla
            ? `${p.name} no arranca hoy y se viene la charla: tiene promesa de titularidad. Si después sigue en el banco, ya no viene a hablar.`
            : `Le prometiste titularidad a ${p.name} y hoy no arranca. Una se banca; que no se haga costumbre.`;
      out.push({ playerId: p.id, text, breaksToday });
    } else if (pr.type === 'minutos' && !s.starters.includes(p.id) && !s.rotation.includes(p.id)) {
      const wouldOuts = log.slice(-4).filter((e) => !e.inSquad).length + 1;
      const charla = !pr.warned && textoDeLaCharla(pr, p, [...log, { started: false, inSquad: false }]) !== null;
      const breaksToday = log.length >= 1 && wouldOuts >= 2 && !charla;
      out.push({
        playerId: p.id,
        text: breaksToday
          ? `${p.name} tiene prometido lugar en la rotación y quedó fuera de la pizarra otra vez. Hoy la promesa se rompe.`
          : `${p.name} tiene prometido lugar en la rotación y quedó fuera de la pizarra. Va a preguntar por qué.`,
        breaksToday,
      });
    }
  }
  return out;
}

function promiseComplaint(pr: ClubPromise): string {
  switch (pr.type) {
    case 'titularidad':
      return 'Vine porque me prometiste ser titular, y mirá dónde estoy';
    case 'minutos':
      return 'Quedamos en que iba a tener minutos. Dos semanas mirando de afuera';
    case 'competitivo':
      return 'Me dijiste que veníamos a pelear arriba. Esto es un papelón';
    case 'ambiente':
      return 'Me vendiste un grupo hermoso y esto es un velorio';
    default:
      return 'Lo que hablamos no se cumplió';
  }
}
