// Historias del juego: la de cada jugador y la del club.

import { leerMotivo } from './motivoSalida';
import { cerrarTramoEnElClub } from './trayectoria';
import type { DemandType, GameState, MotivoSalida, Player, SalidaDelClub, TimelineEvent, TimelineKind } from './types';

/** Registra un momento en la historia de un jugador. */
export function logPlayerEvent(p: Player, season: number, week: number, kind: TimelineKind, text: string): void {
  p.timeline.push({ season, week, kind, text });
}

/**
 * La semana con la que se anota lo que pasa al cerrar la temporada (la
 * comisión liquida los objetivos, el club cierra el año): después de las
 * finales, así la historia lo muestra en su lugar y con su etiqueta
 * ("Cierre"), no como "Sem 9" debajo de la semifinal de la semana 10.
 */
export function semanaDeCierre(s: Pick<GameState, 'seasonLength'>): number {
  return s.seasonLength + 3;
}

/**
 * La semana con que se anota algo en una historia (del club o de un jugador):
 * en los playoffs, su semana real, que la historia lee "Semis" o "Final".
 * Varias llamadas la recortaban a la última fecha de la liga y la ficha decía
 * "T8 · Sem 9 · Estuvo el día de la gesta" de algo que pasó en la semifinal.
 */
export function semanaDeLaHistoria(s: Pick<GameState, 'week' | 'seasonLength' | 'preseason'>): number {
  return s.preseason ? 0 : Math.min(s.week, s.seasonLength + 2);
}

/** Registra un momento en la historia del club (semana 0 = pretemporada; en los playoffs, su semana real). */
export function logClubEvent(s: GameState, kind: TimelineKind, text: string, week?: number): void {
  const w = week ?? semanaDeLaHistoria(s);
  s.clubTimeline.push({ season: s.seasonNumber, week: w, kind, text });
}

/**
 * La etiqueta corta de una semana en las historias ("Sem 4", "Semis",
 * "Final", "Cierre", "Pretemp."): la misma regla que `fechaLabel`, en corto.
 */
export function fechaCorta(week: number, seasonLength: number): string {
  if (week === 0) return 'Pretemp.';
  if (week <= seasonLength) return `Sem ${week}`;
  if (week === seasonLength + 1) return 'Semis';
  if (week === seasonLength + 2) return 'Final';
  return 'Cierre';
}

/**
 * El nombre de la fecha para un texto que se guarda: 'Semana 4', o
 * 'Semifinales' / 'Finales' en los playoffs. Es la misma regla que `weekLabel`
 * en la UI; acá vive para los momentos memorables, que se escriben una vez y
 * se releen en el cierre ("Semana 11: la ganamos en la hora" era la final).
 */
export function fechaLabel(s: Pick<GameState, 'week' | 'seasonLength'>): string {
  if (s.week <= s.seasonLength) return `Semana ${s.week}`;
  return s.week === s.seasonLength + 1 ? 'Semifinales' : 'Finales';
}

/**
 * Marca que un jugador dejó el club y anota en su historia cómo (dic 2026): el
 * Plantel, El club e Historia cuentan las salidas con esta marca, así no se
 * contradicen. No toca `playersLeftCount` (eso es del que llama: sólo cuenta
 * el que se fue con la temporada en juego).
 */
export function marcarSalida(
  p: Player,
  s: Pick<GameState, 'seasonNumber' | 'week' | 'preseason' | 'players' | 'affinityBonus' | 'divisionId'> & { club?: { name: string } },
  como: SalidaDelClub['como'],
  texto: string,
  /** El motivo, si el que llama lo sabe (un evento); si no, se lee del estado. */
  motivo?: MotivoSalida,
  /** La condición que pidió y no se le cumplió (la pretemporada). */
  pedido?: DemandType
): void {
  const week = como === 'no_siguio' || como === 'retiro' || s.preseason ? 0 : s.week;
  // El motivo se lee antes de marcarlo: con él todavía en el plantel (dic 2026).
  const leido = leerMotivo(s, p, como, motivo, pedido);
  p.leftClub = true;
  p.salida = { season: s.seasonNumber, week, como, ...leido };
  logPlayerEvent(p, s.seasonNumber, week, 'salida', texto);
  // Su tramo en el club se cierra con lo que jugó (dic 2026): el que se va en
  // la pretemporada no jugó la temporada que arranca. Con el motivo: el que
  // vuelve a cruzarlo se acuerda.
  if (s.club) {
    const tramo = cerrarTramoEnElClub(p, s.club.name, week === 0 ? s.seasonNumber - 1 : s.seasonNumber);
    if (tramo) Object.assign(tramo, leido);
  }
}

/** Los que dejaron el club esta temporada, separados por cómo se fueron. */
export interface SalidasDeLaTemporada {
  /** Se fueron con la temporada en juego (los que cuenta `playersLeftCount`). */
  seFueron: Player[];
  /** No siguieron al cerrar la pretemporada. */
  noSiguieron: Player[];
  /** Vinieron a prueba y no quedaron. */
  aPrueba: Player[];
  /** Colgaron las zapatillas en la pretemporada. */
  seRetiraron: Player[];
  /** Les diste la baja (dic 2026). */
  deBaja: Player[];
}

/** El texto con que la historia del jugador anota el retiro (ver `closePreseason`). */
export const TEXTO_RETIRO = 'Colgó las zapatillas';

/**
 * Cómo dejó el club. Los que se retiraron antes de dic 2026 quedaron marcados
 * 'no_siguio'; se los reconoce por la salida que anota su historia. Sin marca
 * (saves más viejos), 'se_fue': es lo que el juego decía de ellos.
 */
export function comoSalio(p: Player): SalidaDelClub['como'] {
  const como = p.salida?.como ?? 'se_fue';
  if (como === 'no_siguio' && p.timeline.some((e) => e.kind === 'salida' && e.text.startsWith(TEXTO_RETIRO))) return 'retiro';
  return como;
}

/**
 * Las salidas de la temporada en curso. Los que se fueron sin la marca (saves
 * de antes de dic 2026) cuentan como idos en la temporada: es lo que el juego
 * decía de ellos hasta entonces.
 */
export function salidasDeLaTemporada(s: Pick<GameState, 'players' | 'seasonNumber'>): SalidasDeLaTemporada {
  const r: SalidasDeLaTemporada = { seFueron: [], noSiguieron: [], aPrueba: [], seRetiraron: [], deBaja: [] };
  for (const p of s.players) {
    if (!p.leftClub) continue;
    if (p.salida && p.salida.season !== s.seasonNumber) continue;
    const como = comoSalio(p);
    if (como === 'no_siguio') r.noSiguieron.push(p);
    else if (como === 'retiro') r.seRetiraron.push(p);
    else if (como === 'prueba') r.aPrueba.push(p);
    else if (como === 'baja') r.deBaja.push(p);
    else r.seFueron.push(p);
  }
  return r;
}

/** Los eventos de una historia, del más reciente al más viejo. */
export function timelineNewestFirst(events: TimelineEvent[]): TimelineEvent[] {
  return [...events].reverse();
}
