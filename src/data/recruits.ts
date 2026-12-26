import type { Personality, Player, Position } from '../game/types';
import type { Rng } from '../game/rng';
import { appearanceFromSeed } from '../game/appearance';
import { rollBackground } from './backgrounds';
import { apellido } from '../game/nombres';
import { FIRST_NAMES, LAST_NAMES } from './names';

// Pool de nombres para reclutas y amigos invitados. Exportado para que el
// mundo no le ponga el mismo nombre a un rival (world.ts, nombresReservados).
export const RECRUIT_NAMES = [
  'Lucas Camejo',
  'Emi Duarte',
  '"Colo" Ferreira',
  'Andrés Bentancor',
  'Joaco Píriz',
  'Mati Olivera',
  '"Ruso" Kuzmin',
  'Fede Alonso',
  'Nico Sanguinetti',
  'Pablo Techeira',
] as const;

const POSITIONS: Position[] = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];

const RECRUIT_PERSONALITIES: Personality[] = [
  'social',
  'competitivo',
  'protagonista',
  'cumplidor',
  'mercenario',
  'talentoso_informal',
];

/** Dos apellidos que se confunden: iguales o a una letra (agregada, sacada o cambiada). */
function casiIgual(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let diferencias = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++diferencias > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return diferencias + (a.length - i) + (b.length - j) <= 1;
}

/** Un nombre armado que no esté tomado ni tenga un apellido a una letra de otro. */
function nombreNuevo(rng: Rng, taken: Set<string>, apellidosTomados: string[]): string {
  for (let i = 0; i < 80; i++) {
    const name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
    const ap = apellido(name).toLowerCase();
    if (!taken.has(name) && !apellidosTomados.some((a) => casiIgual(a, ap))) return name;
  }
  for (let i = 0; i < 40; i++) {
    const name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
    if (!taken.has(name)) return name;
  }
  return `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)} (h)`;
}

/**
 * Un recluta nuevo (amigo invitado, pibe del barrio, refuerzo de emergencia).
 * Todo sale del RNG y de `opts.taken` (los nombres que ya están en uso): antes
 * el id y el nombre salían de un contador global del módulo, y el mismo estado
 * guardado daba un recluta distinto según cuántos se habían creado antes en
 * la sesión (y la misma semilla, dos temporadas distintas).
 */
export function createRecruit(
  rng: Rng,
  opts?: {
    minTechnique?: number;
    maxTechnique?: number;
    season?: number;
    taken?: readonly string[];
    /**
     * Cómo y cuándo llegó, para la ficha. Sin esto queda un renglón neutro en
     * la pretemporada (semana 0): antes decía siempre "a mitad de camino,
     * invitado por el grupo", también del que volvía del retiro en la
     * pretemporada o del que se sumaba por "Reclutar" en la fecha 6.
     */
    llegada?: { week: number; text: string };
    /**
     * El puesto, si se busca uno en particular (dic 2026: los de emergencia
     * cubren primero el puesto vacío). El sorteo del puesto se hace igual,
     * así el resto del recluta y lo que sigue salen con el mismo azar.
     */
    position?: Position;
  }
): Player {
  const technique = Math.round(rng.range(opts?.minTechnique ?? 45, opts?.maxTechnique ?? 70));
  const personality = rng.pick(RECRUIT_PERSONALITIES);
  const sorteado = rng.pick(POSITIONS);
  const position = opts?.position ?? sorteado;
  const bg = rollBackground(position, rng);
  const season = opts?.season ?? 1;
  // Un nombre que no esté ya en el club; si se agotaron, se repite alguno.
  // Tampoco un apellido a una letra de uno del plantel (dic 2026: llegó
  // "Pablo Techeira" a prueba con Martín Techera en el plantel).
  const taken = new Set(opts?.taken ?? []);
  const apellidosTomados = [...taken].map((n) => apellido(n).toLowerCase());
  const free = RECRUIT_NAMES.filter((n) => !taken.has(n));
  const sinParecidos = free.filter((n) => !apellidosTomados.some((a) => casiIgual(a, apellido(n).toLowerCase())));
  // Con los diez de la lista usados (una carrera larga los gasta), se arma uno
  // nuevo con nombre y apellido sueltos que tampoco choque (P0-10): antes se
  // repetía alguno de la lista y el plantel tenía dos "Emi Duarte".
  const name = sinParecidos.length > 0 ? rng.pick(sinParecidos) : nombreNuevo(rng, taken, apellidosTomados);
  const id = `n${rng.int(0, 0xffffff).toString(36)}${rng.int(0, 0xffffff).toString(36)}`;
  const age = rng.int(20, 33);
  return {
    id,
    name,
    age,
    appearance: appearanceFromSeed(id, age),
    position,
    technique,
    visibleRating: Math.round(technique + rng.range(-9, 9)),
    physical: rng.int(60, 85),
    motivation: rng.int(60, 80),
    commitment: personality === 'talentoso_informal' || personality === 'mercenario' ? rng.int(35, 55) : rng.int(55, 85),
    social: rng.int(40, 85),
    confidence: rng.int(40, 60),
    personality,
    description: 'Recién llegado al club. Todavía nadie sabe bien qué esperar de él.',
    feeStatus: 'pagada',
    weeksUnpaid: 0,
    expectedRole: 'suplente',
    status: 'disponible',
    injuryWeeks: 0,
    weeksUpset: 0,
    lastRating: null,
    weeksBenched: 0,
    seasonTrainings: 0,
    techniqueGain: 0,
    leftClub: false,
    height: bg.height,
    hand: bg.hand,
    previousTeam: bg.previousTeam,
    profession: bg.profession,
    joinedSeason: season,
    matchLog: [],
    timeline: [{ season, week: opts?.llegada?.week ?? 0, kind: 'llegada', text: opts?.llegada?.text ?? 'Se sumó al club.' }],
  };
}
