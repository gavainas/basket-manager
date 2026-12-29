import { BALANCE, clamp } from './balance';
import { soltarCadenas } from './events';
import { affinity, FRIEND_THRESHOLD, temporadasPrevias } from './relations';
import { listaY } from './nombres';
import { logClubEvent, logPlayerEvent, marcarSalida, semanaDeLaHistoria } from './timeline';
import type { GameState, Player } from './types';

/*
 * El tope de plantel y la baja (P0-04 / D-05, dic 2026).
 *
 * Había un solo tope, escrito a mano en Reclutar (15), y el mercado de la
 * pretemporada y la libreta de la Carrera fichaban sin techo. Tampoco había
 * forma de sacar a nadie: el plantel sólo se achicaba si alguien se iba
 * solo. Ahora el tope es uno (BALANCE.topePlantel) y lo respetan Reclutar,
 * el mercado y la libreta; y desde la ficha se le puede dar la baja a un
 * jugador, con su costo en el grupo si era querido.
 */

/** El tope de fichas del plantel. */
export const TOPE_PLANTEL = BALANCE.topePlantel;

/**
 * Las fichas que ocupa el plantel ahora: los que siguen en el club. En la
 * pretemporada no cuentan los que ya colgaron las zapatillas (se van al
 * cerrar sí o sí); los que dudan o quieren irse sí cuentan, porque todavía
 * pueden quedarse.
 */
export function fichasOcupadas(s: GameState): number {
  const cont = s.preseason?.continuity ?? {};
  return s.players.filter((p) => !p.leftClub && cont[p.id] !== 'retirado').length;
}

/** Cuántas fichas quedan libres. */
export function fichasLibres(s: GameState): number {
  return Math.max(0, TOPE_PLANTEL - fichasOcupadas(s));
}

/** El motivo, si no entran `cuantos` más ("El plantel está completo: 15."), o null. */
export function plantelCompleto(s: GameState, cuantos = 1): string | null {
  const libres = fichasLibres(s);
  if (libres >= cuantos) return null;
  if (libres === 0) return `El plantel está completo: ${TOPE_PLANTEL}. Para sumar a alguien, primero hay que darle la baja a otro.`;
  return `Con él vienen ${cuantos} y queda lugar para ${libres === 1 ? 'uno' : libres}: el tope es ${TOPE_PLANTEL}.`;
}

/** El mínimo para competir: el mismo con que se inscribe al equipo. */
const MINIMO = BALANCE.preseason.minPlayers;

/** Lo que pesa la baja en el grupo: era querido o de la casa (veterano, varios años, referente). */
export function eraQuerido(s: GameState, p: Player): boolean {
  const anios = temporadasPrevias(p, s.seasonNumber);
  return anios >= 2 || p.personality === 'veterano' || p.social >= 70 || amigosDe(s, p).length >= 2;
}

/** Sus amigos del plantel (afinidad de amigos). */
export function amigosDe(s: GameState, p: Player): Player[] {
  return s.players.filter((x) => !x.leftClub && x.id !== p.id && affinity(p, x, s.affinityBonus) >= FRIEND_THRESHOLD);
}

/** El que recién llegó y no pesa en el grupo: la baja no le duele a nadie. */
export function esMarginal(s: GameState, p: Player): boolean {
  return temporadasPrevias(p, s.seasonNumber) === 0 && amigosDe(s, p).length === 0 && !eraQuerido(s, p);
}

/** ¿Se le puede dar la baja? Devuelve el motivo si no. */
export function puedeLiberar(s: GameState, playerId: string): { ok: boolean; reason?: string } {
  if (s.phase !== 'planning' && s.phase !== 'preseason') {
    return { ok: false, reason: 'Las bajas se dan en la semana o en la pretemporada, no con el partido encima.' };
  }
  const p = s.players.find((x) => x.id === playerId);
  if (!p || p.leftClub) return { ok: false, reason: 'Ya no está en el club.' };
  if (s.preseason?.continuity[p.id] === 'retirado') return { ok: false, reason: 'Ya colgó las zapatillas: se va solo.' };
  if (s.coach?.playerId === p.id) return { ok: false, reason: 'Es el jugador-DT: primero hay que buscar otro técnico.' };
  if (s.pendingEvent && (s.pendingEvent.playerId === p.id || s.pendingEvent.playerId2 === p.id)) {
    return { ok: false, reason: 'Hay un tema abierto con él: primero hay que resolverlo.' };
  }
  if (s.preseason?.pendingEvent?.targetIds.includes(p.id)) return { ok: false, reason: 'Hay un tema abierto con él: primero hay que resolverlo.' };
  if (s.preseason?.negotiation?.targetId === p.id) return { ok: false, reason: 'Estás negociando con él.' };
  if (fichasOcupadas(s) - 1 < MINIMO) {
    return { ok: false, reason: `Sin él quedan menos de ${MINIMO}: no alcanza para competir.` };
  }
  return { ok: true };
}

/**
 * Le da la baja: deja el club y se va al mundo como cualquiera que se va (en
 * el verano busca club). No cuenta como "se fue" (no suma a playersLeftCount
 * ni baja el prestigio social: la decisión fue tuya). El costo es del grupo:
 * si era querido, sus amigos se bajonean y el clima se resiente; si era un
 * recién llegado sin amigos, nadie lo nota.
 */
export function liberarJugador(state: GameState, playerId: string): GameState {
  if (!puedeLiberar(state, playerId).ok) return state;
  const s: GameState = structuredClone(state);
  const p = s.players.find((x) => x.id === playerId)!;
  const amigos = amigosDe(s, p);
  const querido = eraQuerido(s, p);
  const marginal = esMarginal(s, p);

  marcarSalida(p, s, 'baja', 'Le diste la baja: dejó el club.');
  soltarCadenas(s, p);
  s.starters = s.starters.filter((id) => id !== p.id);
  s.rotation = s.rotation.filter((id) => id !== p.id);
  if (s.secondTeam) s.secondTeam = { ...s.secondTeam, playerIds: s.secondTeam.playerIds.filter((id) => id !== p.id) };
  if (s.preseason) delete s.preseason.continuity[p.id];

  const semana = semanaDeLaHistoria(s);
  let costo = '';
  if (!marginal) {
    const golpe = querido ? 6 : 3;
    for (const a of amigos) {
      a.motivation = clamp(a.motivation - golpe);
      logPlayerEvent(a, s.seasonNumber, semana, 'animo', `Le dieron la baja a ${p.name}, su amigo: no le cayó nada bien.`);
    }
    if (querido) s.club.socialClimate = clamp(s.club.socialClimate - 3);
    if (amigos.length > 0) {
      costo = ` ${listaY(amigos.map((a) => a.name))} ${amigos.length === 1 ? 'lo sintió' : 'lo sintieron'}${querido ? ', y en el vestuario se habló del tema' : ''}.`;
    } else if (querido) {
      costo = ' En el vestuario se habló del tema.';
    }
  }
  logClubEvent(s, 'salida', `Le diste la baja a ${p.name}.${costo}`);
  s.news.unshift({ week: s.preseason ? 0 : s.week, text: `${p.name} deja el club: le diste la baja.`, tone: querido ? 'bad' : 'neutral' });
  return s;
}
