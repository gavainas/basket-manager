// Nota del partido por jugador: producción según el rol, rendimiento respecto
// a su nivel y contexto del resultado. Centraliza también las frases del informe.

import { BALANCE } from './balance';
import type { Position } from './types';

export interface RatingInput {
  position: Position;
  minutes: number;
  points: number;
  rebounds: number;
  assists: number;
  /** Rendimiento del día (sorteado) vs. su nivel esperado. */
  perf: number;
  effective: number;
  won: boolean;
  margin: number;
  mvp: boolean;
}

export interface PlayerRating {
  rating: number; // 1-10
  comment: string;
  /** La nota sin el piso de la figura (1-10): lo que de verdad jugó. */
  sinPiso?: number;
}

/** Qué vale cada estadística según el puesto: al base se le piden asistencias,
 *  al interno rebotes. Los puntos valen para todos. */
const ROLE_WEIGHTS: Record<Position, { ast: number; reb: number }> = {
  Base: { ast: 2.1, reb: 0.8 },
  Escolta: { ast: 1.5, reb: 0.9 },
  Alero: { ast: 1.1, reb: 1.2 },
  'Ala-Pívot': { ast: 0.9, reb: 1.5 },
  Pívot: { ast: 0.8, reb: 1.7 },
};

/**
 * Lo que un jugador le dio al equipo en la planilla, pesado por su puesto (el mismo
 * peso que la nota). La figura del partido sale de acá (nov 2026): la nota mide
 * producción por minuto, y por eso un pívot con 9 puntos en 20' puede sacar un 9;
 * la figura es el que más aportó al partido entero. Antes salía del día oculto por
 * minutos, y un base con 13 puntos, 11 rebotes y 6 asistencias en 40' quedaba sin
 * figura al lado de un alero con 14, 3 y 3.
 */
export function aporteEnPlanilla(position: Position, points: number, rebounds: number, assists: number): number {
  const w = ROLE_WEIGHTS[position];
  return points + assists * w.ast + rebounds * w.reb;
}

function ratingSinPiso(input: Omit<RatingInput, 'mvp'>): number {
  const R = BALANCE.rating;
  const value = aporteEnPlanilla(input.position, input.points, input.rebounds, input.assists);
  // Tope a la producción por minuto: un cameo caliente no vale un 10.
  const perMin = Math.min(R.perMinCap, value / Math.max(1, input.minutes));

  // Producción por minuto llevada a nota; el día bueno/malo (perf vs nivel)
  // aproxima la eficiencia y la defensa que la planilla no registra.
  const hot = input.perf / Math.max(1, input.effective); // 0.78..1.22
  let rating = R.base + perMin * R.perMinSlope + (hot - 1) * R.hotSpan + (input.won ? R.winBonus : -R.winBonus);
  if (input.won && input.margin > 15) rating += R.blowoutBonus;

  // Con pocos minutos la muestra es chica: la nota se acerca al "cumplió".
  const sample = Math.min(1, input.minutes / R.sampleMinutes);
  return R.cameoAnchor * (1 - sample) + rating * sample;
}

export function computeRating(input: RatingInput): PlayerRating {
  const R = BALANCE.rating;
  let rating = ratingSinPiso(input);
  // La nota sin el piso de la figura: el comentario cuenta lo que pasó (nov
  // 2026: "Partidazo completo: 6 puntos, 1 rebote y 1 asistencia" era la
  // figura de una derrota, subida a 8 por serlo).
  const sinPiso = Math.max(1, Math.min(10, Math.round(rating)));
  if (input.mvp) rating = Math.max(rating, R.mvpFloor);
  const final = Math.max(1, Math.min(10, Math.round(rating)));
  return { rating: final, comment: buildComment(input, final, sinPiso), sinPiso };
}

function buildComment(i: RatingInput, rating: number, sinPiso: number = rating): string {
  const { points: pts, rebounds: reb, assists: ast, minutes: min } = i;
  const guard = i.position === 'Base' || i.position === 'Escolta';

  // Con una noche floja las cifras son chicas, y "1 puntos, 1 rebotes" se
  // leía seguido en el tooltip de la nota.
  const puntos = `${pts} punto${pts === 1 ? '' : 's'}`;
  const rebotes = `${reb} rebote${reb === 1 ? '' : 's'}`;
  const asistencias = `${ast} asistencia${ast === 1 ? '' : 's'}`;
  // Con la planilla en cero ("0 puntos, 0 rebotes y 0 asistencias en 2
  // minutos") no hay balance que hacer: entró y no tocó la pelota.
  if (rating < 6 && pts + reb + ast === 0)
    return `Entró ${min} minuto${min === 1 ? '' : 's'} y no tocó la pelota: nada para anotar en la planilla.`;
  if (rating < 6) return `Noche ${rating === 5 ? 'discreta' : 'floja'} en el balance general: ${puntos}, ${rebotes} y ${asistencias} en ${min} minuto${min === 1 ? '' : 's'}.`;
  if (min < 15 && rating >= 6)
    return pts === 0
      ? `Cumplió en sus minutos: sin anotar, pero trabajo serio en ${min} minuto${min === 1 ? '' : 's'}.`
      : `Cumplió en sus minutos: ${pts} punto${pts === 1 ? '' : 's'} y trabajo serio en ${min} minuto${min === 1 ? '' : 's'}.`;
  if (ast >= 6 && guard)
    return `Manejó el ritmo del equipo y repartió ${ast} asistencias: fue quien rompió la defensa rival.`;
  if (reb >= 9) return `Dueño de los tableros: ${reb} rebotes que valieron oro allá abajo.`;
  if (pts >= 18) return `Aporte en ataque: ${pts} puntos en ${min} minutos.`;
  if (sinPiso >= 8)
    return `Partidazo completo: ${puntos}, ${rebotes} y ${asistencias}.`;
  if (i.mvp)
    return `Lo mejor de ${i.won ? 'un partido sin brillos' : 'una noche floja del equipo'}: ${puntos}, ${rebotes} y ${asistencias} en ${min} minuto${min === 1 ? '' : 's'}.`;
  return `Cumplió con su rol: ${puntos}, aporte silencioso y pocas licencias.`;
}
