// Datos personales de los jugadores: profesiones, clubes de origen, alturas.
// Todo se sortea acá para que ningún componente de UI hardcodee valores.

import type { Hand, Position } from '../game/types';
import type { Rng } from '../game/rng';

export const PROFESSIONS = [
  'Profesor de educación física',
  'Contador',
  'Albañil',
  'Empleado bancario',
  'Repartidor',
  'Kinesiólogo',
  'Programador',
  'Electricista',
  'Vendedor de autos usados',
  'Estudiante crónico',
  'Enfermero',
  'Carpintero',
  'Taxista',
  'Empleado municipal',
  'Abogado',
  'Cocinero',
  'Docente de secundaria',
  'Gomero',
] as const;

export const PREVIOUS_TEAMS = [
  'Inferiores del club',
  'Los picados del parque',
  'El torneo de la oficina',
  'Deportivo La Curva',
  'Unión Vecinal',
  'Ferro del Norte',
  'Un club de barrio que ya no existe',
  'Liga federada regional',
  'El equipo de la facultad',
  'Sin club conocido',
] as const;

/**
 * De esos, los que no son un club: la ficha no los puede rotular "Club
 * anterior" (dic 2026: "Club anterior: El torneo de la oficina", "Club
 * anterior: Sin club conocido").
 */
const PREVIOUS_SIN_CLUB: ReadonlySet<string> = new Set([
  'Inferiores del club',
  'Los picados del parque',
  'El torneo de la oficina',
  'Liga federada regional',
  'Sin club conocido',
]);

/** ¿`previousTeam` nombra un club ("Club anterior") o una situación ("Antes de llegar")? */
export function esUnClub(previousTeam: string, situaciones: Readonly<Record<string, string>>): boolean {
  if (previousTeam in situaciones || PREVIOUS_SIN_CLUB.has(previousTeam)) return false;
  return !/^(Sin club|Liga |Histórico del club)/.test(previousTeam);
}

const HEIGHT_RANGES: Record<Position, [number, number]> = {
  Base: [172, 186],
  Escolta: [178, 192],
  Alero: [183, 196],
  'Ala-Pívot': [188, 201],
  Pívot: [192, 207],
};

export interface Background {
  height: number;
  hand: Hand;
  profession: string;
  previousTeam: string;
}

/** Sortea los datos personales de un jugador según su posición. */
export function rollBackground(position: Position, rng: Rng): Background {
  const [min, max] = HEIGHT_RANGES[position];
  return {
    height: rng.int(min, max),
    hand: rng.chance(0.15) ? 'zurda' : 'derecha',
    profession: rng.pick(PROFESSIONS),
    previousTeam: rng.pick(PREVIOUS_TEAMS),
  };
}
