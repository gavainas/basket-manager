import { BALANCE } from '../game/balance';
import { appearanceFromSeed } from '../game/appearance';
import { genAvailability } from '../game/world';
import { Rng, seedFromString } from '../game/rng';
import type {
  DemandType,
  ExpectedRole,
  FeeAttitude,
  FeeStatus,
  KnowledgeLevel,
  MarketPlayer,
  Personality,
  Player,
  Position,
  WorldPlayer,
} from '../game/types';
import { rollBackground } from './backgrounds';

interface MarketSeed {
  name: string;
  age: number;
  height: number;
  position: Position;
  previousTeam: string;
  technique: number;
  physical: number;
  commitment: number;
  social: number;
  personality: Personality;
  sportRep: number;
  socialRep: number;
  signingCost: number;
  feeAttitude: FeeAttitude;
  demand: DemandType | null;
  knowledge: KnowledgeLevel;
  source: string;
}

/**
 * Pool de jugadores fichables. Cada pretemporada se sortea un subconjunto,
 * así el mercado cambia de temporada a temporada.
 */
const MARKET_SEEDS: MarketSeed[] = [
  // ---------- Bases ----------
  {
    name: 'Ramiro Sosa', age: 27, height: 178, position: 'Base', previousTeam: 'Unión Vecinal',
    technique: 68, physical: 74, commitment: 72, social: 60, personality: 'competitivo',
    sportRep: 62, socialRep: 60, signingCost: 60, feeAttitude: 'completa', demand: 'competitivo',
    knowledge: 'muy_conocido', source: 'Jugó varias veces contra tu club: lo sufriste de cerca.',
  },
  {
    name: '"Pela" Domínguez', age: 31, height: 175, position: 'Base', previousTeam: 'La Terminal',
    technique: 63, physical: 60, commitment: 80, social: 82, personality: 'veterano',
    sportRep: 55, socialRep: 78, signingCost: 0, feeAttitude: 'completa', demand: null,
    knowledge: 'conocido', source: 'Jugó en esta liga la temporada pasada.',
  },
  {
    name: 'Iván Correa', age: 22, height: 180, position: 'Base', previousTeam: 'Liga Montevideo',
    technique: 58, physical: 78, commitment: 65, social: 55, personality: 'protagonista',
    sportRep: 40, socialRep: 50, signingCost: 25, feeAttitude: 'completa', demand: 'minutos',
    knowledge: 'referencias', source: 'Un conocido del club dice que rinde, pero nadie lo vio de cerca.',
  },
  {
    name: 'Beto Cáceres', age: 35, height: 176, position: 'Base', previousTeam: 'Cilindro Viejo',
    technique: 60, physical: 45, commitment: 85, social: 88, personality: 'veterano',
    sportRep: 58, socialRep: 85, signingCost: 0, feeAttitude: 'completa', demand: 'sin_entrenar',
    knowledge: 'muy_conocido', source: 'Un clásico de la liga: hace diez años que lo ves jugar.',
  },
  {
    name: 'Tomi Aguirre', age: 20, height: 182, position: 'Base', previousTeam: 'Juveniles de Ferro del Norte',
    technique: 47, physical: 82, commitment: 78, social: 65, personality: 'cumplidor',
    sportRep: 25, socialRep: 55, signingCost: 0, feeAttitude: 'completa', demand: null,
    knowledge: 'poco_conocido', source: 'Apenas un par de datos sueltos: dicen que corre toda la cancha.',
  },
  {
    name: 'Walter Giménez', age: 29, height: 179, position: 'Base', previousTeam: 'Círculo Sportivo',
    technique: 74, physical: 70, commitment: 55, social: 45, personality: 'mercenario',
    sportRep: 75, socialRep: 40, signingCost: 110, feeAttitude: 'beca', demand: 'fichaje_pagado',
    knowledge: 'conocido', source: 'Fue figura del subcampeón: todos saben quién es.',
  },
  // ---------- Escoltas ----------
  {
    name: 'Nico Ferrari', age: 25, height: 186, position: 'Escolta', previousTeam: 'Bohemios del Parque',
    technique: 70, physical: 76, commitment: 68, social: 58, personality: 'competitivo',
    sportRep: 64, socialRep: 55, signingCost: 70, feeAttitude: 'completa', demand: 'titularidad',
    knowledge: 'muy_conocido', source: 'Te clavó 24 puntos el año pasado: lo conocés de memoria.',
  },
  {
    name: '"Zurdo" Peralta', age: 28, height: 184, position: 'Escolta', previousTeam: 'Los Cardales',
    technique: 65, physical: 72, commitment: 60, social: 70, personality: 'social',
    sportRep: 52, socialRep: 68, signingCost: 30, feeAttitude: 'parcial', demand: 'ambiente',
    knowledge: 'conocido', source: 'Compartió equipo con tu capitán en Los Cardales.',
  },
  {
    name: 'Facu Ledesma', age: 23, height: 188, position: 'Escolta', previousTeam: 'Liga del Centro',
    technique: 72, physical: 80, commitment: 45, social: 50, personality: 'talentoso_informal',
    sportRep: 45, socialRep: 35, signingCost: 40, feeAttitude: 'parcial', demand: 'sin_entrenar',
    knowledge: 'referencias', source: 'Lo viste una vez en un amistoso: la rompió, pero llegó tarde.',
  },
  {
    name: 'Gastón Vila', age: 26, height: 185, position: 'Escolta', previousTeam: 'Club de su barrio',
    technique: 54, physical: 68, commitment: 82, social: 75, personality: 'cumplidor',
    sportRep: 30, socialRep: 65, signingCost: 0, feeAttitude: 'completa', demand: null,
    knowledge: 'referencias', source: 'Te lo recomendó el capitán: "es un soldado, no te va a fallar".',
  },
  {
    name: 'Emanuel Ruiz', age: 24, height: 187, position: 'Escolta', previousTeam: 'Se mudó de otra ciudad',
    technique: 66, physical: 74, commitment: 70, social: 60, personality: 'competitivo',
    sportRep: 20, socialRep: 45, signingCost: 0, feeAttitude: 'completa', demand: null,
    knowledge: 'desconocido', source: 'No tenés referencias confiables: recién llegado a la zona.',
  },
  {
    name: '"Chueco" Barrios', age: 33, height: 183, position: 'Escolta', previousTeam: 'Halcones de la Costa',
    technique: 61, physical: 55, commitment: 75, social: 80, personality: 'veterano',
    sportRep: 60, socialRep: 75, signingCost: 0, feeAttitude: 'completa', demand: 'amigo',
    knowledge: 'muy_conocido', source: 'Ídolo de la liga en su momento; siempre cruza saludos con tu banco.',
  },
  {
    name: 'Kevin Paiva', age: 21, height: 190, position: 'Escolta', previousTeam: 'Sin club',
    technique: 42, physical: 85, commitment: 60, social: 62, personality: 'social',
    sportRep: 15, socialRep: 50, signingCost: 0, feeAttitude: 'completa', demand: null,
    knowledge: 'poco_conocido', source: 'Dicen que salta como pocos, pero nunca jugó en serio.',
  },
  // ---------- Aleros ----------
  {
    name: 'Marcos Brítez', age: 27, height: 192, position: 'Alero', previousTeam: 'Círculo Sportivo',
    technique: 76, physical: 78, commitment: 58, social: 48, personality: 'protagonista',
    sportRep: 78, socialRep: 45, signingCost: 130, feeAttitude: 'beca', demand: 'titularidad',
    knowledge: 'muy_conocido', source: 'El mejor alero que enfrentaste en años: goleador del campeón.',
  },
  {
    name: 'Santi Olmos', age: 24, height: 190, position: 'Alero', previousTeam: 'Deportivo La Curva',
    technique: 62, physical: 75, commitment: 74, social: 68, personality: 'competitivo',
    sportRep: 48, socialRep: 62, signingCost: 35, feeAttitude: 'completa', demand: null,
    knowledge: 'conocido', source: 'Jugó en esta liga la temporada pasada.',
  },
  {
    name: '"Mono" Quiroga', age: 30, height: 193, position: 'Alero', previousTeam: 'Liga del Comercio',
    technique: 69, physical: 66, commitment: 50, social: 55, personality: 'mercenario',
    sportRep: 55, socialRep: 42, signingCost: 80, feeAttitude: 'completa', demand: 'beca',
    knowledge: 'referencias', source: 'Llega con fama de resolver partidos… y de discutir con los DT.',
  },
  {
    name: 'Julián Paz', age: 22, height: 189, position: 'Alero', previousTeam: 'El equipo de la facultad',
    technique: 56, physical: 80, commitment: 76, social: 72, personality: 'social',
    sportRep: 28, socialRep: 60, signingCost: 0, feeAttitude: 'completa', demand: 'ambiente',
    knowledge: 'referencias', source: 'Amigo de un amigo: "buen pibe, mete garra", te dijeron.',
  },
  {
    name: 'Óscar Toledo', age: 34, height: 191, position: 'Alero', previousTeam: 'Ferro del Norte',
    technique: 64, physical: 52, commitment: 80, social: 66, personality: 'veterano',
    sportRep: 57, socialRep: 70, signingCost: 0, feeAttitude: 'completa', demand: 'minutos',
    knowledge: 'muy_conocido', source: 'Años marcándote la cancha: sabés exactamente lo que da.',
  },
  {
    name: 'Adrián Coria', age: 25, height: 194, position: 'Alero', previousTeam: 'Trabaja de noche',
    technique: 59, physical: 70, commitment: 40, social: 52, personality: 'talentoso_informal',
    sportRep: 32, socialRep: 38, signingCost: 0, feeAttitude: 'parcial', demand: 'sin_entrenar',
    knowledge: 'poco_conocido', source: 'Cuentan que tiene muñeca, pero falta más de lo que va.',
  },
  {
    name: 'Leo Benítez', age: 26, height: 188, position: 'Alero', previousTeam: 'Se mudó de otro departamento',
    technique: 71, physical: 77, commitment: 66, social: 58, personality: 'competitivo',
    sportRep: 18, socialRep: 40, signingCost: 20, feeAttitude: 'completa', demand: null,
    knowledge: 'desconocido', source: 'No tenés referencias confiables: nadie de la liga lo vio jugar.',
  },
  // ---------- Ala-Pívots ----------
  {
    name: 'Hernán Godoy', age: 28, height: 196, position: 'Ala-Pívot', previousTeam: 'Los Cardales',
    technique: 67, physical: 76, commitment: 70, social: 62, personality: 'competitivo',
    sportRep: 58, socialRep: 58, signingCost: 55, feeAttitude: 'completa', demand: 'competitivo',
    knowledge: 'conocido', source: 'Jugó en esta liga la temporada pasada.',
  },
  {
    name: '"Tanque" Medina', age: 32, height: 198, position: 'Ala-Pívot', previousTeam: 'Cilindro Viejo',
    technique: 63, physical: 60, commitment: 78, social: 74, personality: 'leal',
    sportRep: 54, socialRep: 72, signingCost: 0, feeAttitude: 'completa', demand: null,
    knowledge: 'muy_conocido', source: 'Compartió equipo con el Chino Rodríguez hace unos años.',
  },
  {
    name: 'Diego Farías', age: 23, height: 195, position: 'Ala-Pívot', previousTeam: 'Juveniles del Círculo',
    technique: 52, physical: 82, commitment: 72, social: 60, personality: 'cumplidor',
    sportRep: 26, socialRep: 52, signingCost: 15, feeAttitude: 'completa', demand: null,
    knowledge: 'poco_conocido', source: 'Dicen que tiene físico de federado, pero le falta oficio.',
  },
  {
    name: 'Rolando Núñez', age: 29, height: 197, position: 'Ala-Pívot', previousTeam: 'Liga Montevideo',
    technique: 73, physical: 72, commitment: 52, social: 44, personality: 'mercenario',
    sportRep: 66, socialRep: 38, signingCost: 120, feeAttitude: 'parcial', demand: 'fichaje_pagado',
    knowledge: 'referencias', source: 'Fama de dominar la pintura… y de irse donde paguen mejor.',
  },
  {
    name: 'Pablo Ortega', age: 26, height: 193, position: 'Ala-Pívot', previousTeam: 'Club de su barrio',
    technique: 57, physical: 71, commitment: 80, social: 78, personality: 'social',
    sportRep: 30, socialRep: 66, signingCost: 0, feeAttitude: 'completa', demand: 'amigo',
    knowledge: 'referencias', source: 'Organiza los picados del barrio: buena gente, nivel a confirmar.',
  },
  {
    name: 'Matías Vera', age: 24, height: 196, position: 'Ala-Pívot', previousTeam: 'Volvió de estudiar afuera',
    technique: 64, physical: 75, commitment: 68, social: 56, personality: 'competitivo',
    sportRep: 22, socialRep: 48, signingCost: 0, feeAttitude: 'completa', demand: null,
    knowledge: 'desconocido', source: 'No tenés referencias confiables: estuvo años fuera de la ciudad.',
  },
  // ---------- Pívots ----------
  {
    name: 'Ariel Montes', age: 30, height: 200, position: 'Pívot', previousTeam: 'Halcones de la Costa',
    technique: 71, physical: 68, commitment: 62, social: 52, personality: 'protagonista',
    sportRep: 68, socialRep: 50, signingCost: 90, feeAttitude: 'parcial', demand: 'titularidad',
    knowledge: 'muy_conocido', source: 'El pívot que te dominó el rebote en los dos últimos cruces.',
  },
  {
    name: '"Gigante" Ferreyra', age: 27, height: 203, position: 'Pívot', previousTeam: 'La Terminal',
    technique: 60, physical: 74, commitment: 66, social: 64, personality: 'social',
    sportRep: 50, socialRep: 62, signingCost: 45, feeAttitude: 'completa', demand: 'beca_parcial',
    knowledge: 'conocido', source: 'Jugó en esta liga la temporada pasada.',
  },
  {
    name: 'Cristian Ayala', age: 21, height: 199, position: 'Pívot', previousTeam: 'Juveniles de Bohemios',
    technique: 45, physical: 84, commitment: 74, social: 58, personality: 'cumplidor',
    sportRep: 20, socialRep: 50, signingCost: 0, feeAttitude: 'completa', demand: null,
    knowledge: 'poco_conocido', source: 'Un pibe enorme que casi no jugó: proyecto puro.',
  },
  {
    name: 'Rubén Ábalos', age: 36, height: 201, position: 'Pívot', previousTeam: 'Retirado hace un año',
    technique: 62, physical: 40, commitment: 84, social: 86, personality: 'veterano',
    sportRep: 63, socialRep: 82, signingCost: 0, feeAttitude: 'completa', demand: 'sin_entrenar',
    knowledge: 'muy_conocido', source: 'Leyenda de la liga: todos saben lo que fue y lo que ya no es.',
  },
  {
    name: 'Jonás Silvera', age: 25, height: 202, position: 'Pívot', previousTeam: 'Liga Montevideo',
    technique: 68, physical: 79, commitment: 58, social: 46, personality: 'mercenario',
    sportRep: 44, socialRep: 36, signingCost: 100, feeAttitude: 'completa', demand: 'beca',
    knowledge: 'referencias', source: 'Números impresionantes en otra liga… que nadie puede confirmar.',
  },
  {
    name: 'Damián Roldán', age: 28, height: 198, position: 'Pívot', previousTeam: 'Sin club este año',
    technique: 55, physical: 65, commitment: 70, social: 68, personality: 'leal',
    sportRep: 35, socialRep: 58, signingCost: 0, feeAttitude: 'completa', demand: null,
    knowledge: 'referencias', source: 'Quedó libre por trabajo, no por rendimiento, te aseguran.',
  },
];

/** Los nombres del catálogo: el mundo no se los pone a un rival (world.ts, nombresReservados). */
export const MARKET_SEED_NAMES: readonly string[] = MARKET_SEEDS.map((s) => s.name);

/**
 * `previousTeam` mezcla clubes reales con situaciones de vida ("Trabaja de
 * noche", "Sin club"). Para los clubes, "Viene de X" funciona; para las
 * situaciones hace falta contarlas como lo que son, no como un equipo.
 */
export const ORIGIN_SITUATIONS: Record<string, string> = {
  'Trabaja de noche': 'Trabaja de noche y juega cuando el laburo lo deja.',
  'Se mudó de otra ciudad': 'Recién mudado desde otra ciudad, está buscando equipo.',
  'Se mudó de otro departamento': 'Se mudó desde el interior hace apenas unas semanas.',
  'Sin club': 'Está sin club: hace rato que solo juega picados.',
  'Sin club este año': 'Este año se quedó sin club, aunque no dejó de entrenar.',
  'Retirado hace un año': 'Se había retirado hace un año y le picó volver.',
  'Volvió de estudiar afuera': 'Volvió de estudiar afuera y quiere cancha otra vez.',
  'Club de su barrio': 'Viene del club de su barrio, de toda la vida.',
  // Ligas del mundo (antes decían "Liga del Oeste" y otras que no existen).
  'Liga Montevideo': 'Viene de la Liga Montevideo, la liga libre de los viernes.',
  'Liga del Centro': 'Viene de la nocturna del Centro: jugaba a las once de la noche entre oficinistas.',
  'Liga del Comercio': 'Viene del torneo de los comercios, el de los domingos de mañana.',
  'El equipo de la facultad': 'Viene del equipo de la facultad: torneos entre facultades y poco más.',
  // Más orígenes sin club para los del pool desde la T2 (ver ORIGENES_NEUTROS).
  'Liga de empresas': 'Jugaba en la liga de empresas, la de los jueves después del laburo.',
  'Torneo de un club social': 'Viene del torneo interno de un club social: mucha camiseta y poca exigencia.',
  'Canchas del parque': 'Se hizo en las canchas del parque, donde se arma partido todas las tardes.',
  'Torneos de verano': 'Viene de los torneos nocturnos de verano, los de la rambla.',
  'Torneo de la parroquia': 'Viene del torneo de la parroquia: cancha chica y mucha garra.',
};

/** La frase de origen completa: "Viene de X." si X es un club, o la situación bien contada. */
export function originSentence(previousTeam: string): string {
  return ORIGIN_SITUATIONS[previousTeam] ?? `Viene de ${previousTeam}.`;
}

/** Línea de llegada para la historia personal del jugador. */
export function arrivalLine(previousTeam: string): string {
  const situation = ORIGIN_SITUATIONS[previousTeam];
  return situation ? `Fichó para el club. ${situation}` : `Fichó para el club llegando de ${previousTeam}.`;
}

/** Amplitud del ruido en las estimaciones según el nivel de conocimiento. */
const KNOWLEDGE_NOISE: Record<KnowledgeLevel, number> = {
  muy_conocido: 3,
  conocido: 6,
  referencias: 11,
  poco_conocido: 16,
  desconocido: 22,
};

function flexibilityFor(personality: Personality, rng: Rng): number {
  const base: Record<Personality, number> = {
    mercenario: 0.15,
    protagonista: 0.25,
    talentoso_informal: 0.3,
    competitivo: 0.4,
    veterano: 0.5,
    cumplidor: 0.5,
    social: 0.55,
    leal: 0.6,
  };
  return Math.max(0.1, Math.min(0.75, base[personality] + rng.range(-0.08, 0.08)));
}

/**
 * Sortea el mercado de una pretemporada. Primero los agentes libres reales del
 * mundo (si los hay), después el pool clásico para completar. `takenNames`
 * evita que el mercado ofrezca a alguien que ya está en tu plantel: el mundo
 * no duplica personas. `exNombres` (los que ya pasaron por el club) sólo
 * filtra el pool clásico: uno del pool que firmó y se fue no vuelve como un
 * desconocido con otra historia; un agente libre del mundo que jugó con
 * nosotros sí puede volver, porque es la misma persona.
 */
export function buildMarket(
  rng: Rng,
  opts: { fromWorld?: MarketPlayer[]; takenNames?: string[]; exNombres?: readonly string[]; sinHistoriaPrevia?: boolean } = {}
): MarketPlayer[] {
  const taken = new Set(opts.takenNames ?? []);
  const fromWorld = (opts.fromWorld ?? []).filter((m) => !taken.has(m.name));
  const seedCount = Math.max(0, BALANCE.preseason.marketSize - fromWorld.length);
  const exNombres = new Set(opts.exNombres ?? []);
  const chosen = rng.shuffle(MARKET_SEEDS.filter((s) => !taken.has(s.name) && !exNombres.has(s.name))).slice(0, seedCount);
  const usadas = new Set<string>();
  const delMundo = sinFrasesRepetidas(fromWorld, usadas);
  if (!opts.sinHistoriaPrevia) return [...delMundo, ...buildFromSeeds(chosen, rng)];
  // Desde la T2, los orígenes no se repiten en la lista (dic 2026). Los del
  // pool que ya traen su situación ("Sin club este año") la reservan antes de
  // repartir orígenes a los que venían de un club; si dos traen la misma de
  // las neutras (hay tres de la Liga Montevideo), el segundo recibe otra.
  const neutros: readonly string[] = ORIGENES_NEUTROS;
  const propios = chosen.map((seed) => {
    if (!(seed.previousTeam in ORIGIN_SITUATIONS)) return seed;
    if (usadas.has(`origen:${seed.previousTeam}`) && neutros.includes(seed.previousTeam)) return { ...seed, previousTeam: OTRO_CLUB };
    usadas.add(`origen:${seed.previousTeam}`);
    return seed;
  });
  return [...delMundo, ...buildFromSeeds(propios.map((s) => seedSinHistoria(s, usadas)), rng)];
}

/**
 * Las historias del pool hablan de un pasado que el jugador no vio: "fue
 * figura del subcampeón", "te clavó 24 puntos el año pasado", "compartió
 * equipo con el Chino Rodríguez". En la primera temporada de un club en
 * marcha son la prehistoria y valen. Desde la segunda (y en la Carrera, que
 * llega al mercado recién en la T2) el mundo es de verdad: el subcampeón tiene
 * nombre, al club de origen se le puede mirar el plantel y el club del
 * jugador tiene un año. Ahí el del pool no viene de un club del mundo (no
 * estuvo en su plantel) sino de otra liga, y lo que se sabe de él no inventa
 * un cruce con el tuyo (nov 2026, jugando la T2 de una Carrera).
 */
/** Marca de "viene de un club": `seedSinHistoria` le asigna un origen neutro. */
const OTRO_CLUB = 'Otro club';
const ORIGENES_NEUTROS = [
  'Liga Montevideo',
  'Liga del Centro',
  'Liga del Comercio',
  'Sin club este año',
  // Dic 2026: con cuatro, un mercado de la T4 traía dos "Viene del torneo de
  // los comercios…" y dos "Este año se quedó sin club…" en la misma lista.
  'Club de su barrio',
  'El equipo de la facultad',
  'Liga de empresas',
  'Torneo de un club social',
  'Canchas del parque',
  'Torneos de verano',
  'Torneo de la parroquia',
] as const;
// Varias por nivel: en un mercado de 16 salían tres "Lo viste jugar un montón
// de veces…" iguales. La frase de origen ya dice de dónde viene; ésta, cuánto
// lo conocés.
const FUENTE_NEUTRA: Record<KnowledgeLevel, string[]> = {
  muy_conocido: [
    'Lo viste jugar un montón de veces: sabés exactamente lo que da.',
    'Lo tenés visto de memoria: con él no hay sorpresas.',
    'Medio barrio lo vio jugar, vos incluido: se sabe lo que rinde.',
    'Hace años que anda por las canchas de la zona: se sabe bien lo que da.',
    // Dic 2026: el pool tiene nueve "muy conocidos"; con cinco sin historia
    // en el mismo mercado de la T2, la quinta repetía la primera.
    'Jugó años en los torneos del barrio: lo que da está a la vista de todos.',
    'En el ambiente lo conoce todo el mundo: con él no hay misterio.',
    'Lo seguiste partido a partido más de una vez: lo tenés bien medido.',
  ],
  // Dic 2026: con cuatro "conocidos" sin historia en el mismo mercado de la T2,
  // la tercera frase se repetía. Más frases por nivel.
  conocido: [
    'Lo viste jugar unas cuantas veces: te hiciste una idea bastante clara.',
    'Lo cruzaste en algún torneo: sabés más o menos lo que da.',
    'Tenés buenas referencias de cancha: se sabe lo que rinde.',
    'Lo viste en un par de picados largos: tenés una idea de lo que da.',
    'Un amigo jugó con él y te lo contó con detalle: se sabe bastante.',
    'Lo miraste un par de veces desde la tribuna: lo tenés bastante calado.',
  ],
  referencias: [
    'Te pasaron referencias de gente que lo vio jugar: dicen que rinde.',
    'Un conocido lo recomienda: "cumple", dice. Nadie lo vio de cerca.',
    'Dos o tres te hablaron bien de él, de oídas: habrá que verlo.',
    'Su ex entrenador dice que es "de los que suman". Palabra de DT, nada más.',
  ],
  poco_conocido: [
    'Apenas un par de datos sueltos de los que lo cruzaron alguna vez.',
    'Lo poco que se sabe viene de segunda mano, y no coincide del todo.',
    'Alguien lo vio jugar hace años. Desde entonces, nada.',
  ],
  desconocido: [
    'No tenés referencias confiables: nadie de por acá lo vio jugar.',
    'Ni el nombre te suena: es ir a ciegas.',
    'Nadie de tu entorno lo conoce: lo que rinda, se verá en la cancha.',
  ],
};
/** Las historias que dan por hecho un cruce con tu club, tu plantel o esta liga. */
const CON_HISTORIA = /tu club|tu capitán|tu banco|Chino|el año pasado|esta liga|de la liga|enfrentaste|cruces|marcándote|lo ves jugar|campeón/i;

function seedSinHistoria(seed: MarketSeed, usadas: Set<string>): MarketSeed {
  const deUnClub = !(seed.previousTeam in ORIGIN_SITUATIONS) && !seed.previousTeam.startsWith('Juveniles');
  if (!deUnClub && !CON_HISTORIA.test(seed.source)) return seed;
  // El origen también: arranca en uno por nombre y saltea los que ya tiene
  // otro de este mercado (si se agotan, se repite el primero).
  const base = seedFromString(seed.name) % ORIGENES_NEUTROS.length;
  const origenes = [...ORIGENES_NEUTROS.slice(base), ...ORIGENES_NEUTROS.slice(0, base)];
  const previousTeam = deUnClub
    ? origenes.find((o) => !usadas.has(`origen:${o}`)) ?? origenes[0]
    : seed.previousTeam;
  usadas.add(`origen:${previousTeam}`);
  // Arranca en una por nombre y, si ya salió en este mercado, pasa a la siguiente.
  const fuentes = FUENTE_NEUTRA[seed.knowledge];
  const desde = seedFromString(`${seed.name}·fuente`) % fuentes.length;
  const libres = [...fuentes.slice(desde), ...fuentes.slice(0, desde)];
  const source = libres.find((f) => !usadas.has(f)) ?? libres[0];
  usadas.add(source);
  return { ...seed, previousTeam, source };
}

function buildFromSeeds(chosen: MarketSeed[], rng: Rng): MarketPlayer[] {
  return chosen.map((seed, i) => {
    const noise = KNOWLEDGE_NOISE[seed.knowledge];
    return {
      id: `mk${i + 1}`,
      name: seed.name,
      age: seed.age,
      height: seed.height,
      position: seed.position,
      previousTeam: seed.previousTeam,
      technique: seed.technique,
      physical: seed.physical,
      commitment: seed.commitment,
      social: seed.social,
      personality: seed.personality,
      sportRep: seed.sportRep,
      socialRep: seed.socialRep,
      signingCost: seed.signingCost,
      feeAttitude: seed.feeAttitude,
      demand: seed.demand,
      flexibility: flexibilityFor(seed.personality, rng),
      knowledge: seed.knowledge,
      knowledgeSource: seed.source,
      availability: seed.sportRep >= 60 ? 'escuchando_ofertas' : 'libre',
      // La agenda real: se revela al contactarlo (o si es muy conocido).
      agenda: genAvailability(
        seed.commitment,
        Math.max(30, Math.min(95, seed.commitment + rng.int(-15, 15))),
        rng
      ),
      status: 'disponible' as const,
      estTechnique: Math.round(Math.max(20, Math.min(95, seed.technique + rng.range(-noise, noise)))),
      estPhysical: Math.round(Math.max(20, Math.min(95, seed.physical + rng.range(-noise, noise)))),
      contacted: false,
    };
  });
}

const FAMA_DEL_MUNDO = [
  'Nombre conocido de la liga: hizo su fama ahí.',
  'En la liga lo nombran seguido: tiene cartel.',
  'De los que suenan en la liga: el nombre llega antes que él.',
  'En la liga lo conocen en todas las canchas: tiene chapa.',
  // Más de cuatro famosos libres en un verano repetían frase (dic 2026).
  'Su nombre se escucha en todas las tribunas de la liga.',
  'Pregunten en cualquier cantina de la liga: lo conocen.',
  'Hizo ruido en la liga: más de un delegado lo quiere.',
];
const LIBRE_DEL_MUNDO = [
  'Quedó libre. Poco se sabe: habría que verlo.',
  'Quedó libre y casi nadie habla de él: habría que verlo.',
  'Libre desde el cierre. De su juego, poco y nada: habría que verlo.',
  'Se quedó sin equipo en el verano. Nadie te supo decir cómo juega.',
  'Anda buscando club. Lo que se sabe de él entra en una servilleta.',
  'Libre y sin mucha prensa: para saber qué da, hay que verlo entrenar.',
];

/** Si dos del mundo salieron con la misma frase, el segundo pasa a otra de su lista. */
function sinFrasesRepetidas(fromWorld: MarketPlayer[], usadas: Set<string>): MarketPlayer[] {
  return fromWorld.map((m) => {
    const lista = [FAMA_DEL_MUNDO, LIBRE_DEL_MUNDO].find((l) => l.includes(m.knowledgeSource ?? ''));
    if (!lista || !usadas.has(m.knowledgeSource!)) {
      if (m.knowledgeSource) usadas.add(m.knowledgeSource);
      return m;
    }
    const otra = lista.find((f) => !usadas.has(f));
    if (!otra) return m;
    usadas.add(otra);
    return { ...m, knowledgeSource: otra };
  });
}

/**
 * Convierte un agente libre real del mundo en fichable del mercado (Sprint 5).
 * Su historia es verdadera: el club del que viene existe, y si lo enfrentaste
 * lo conocés de la cancha — el conocimiento por persona ajusta el ruido.
 */
export function worldToMarket(wp: WorldPlayer, fromClub: string, rng: Rng): MarketPlayer {
  // La identidad física sale del id de la persona: no cambia entre mercados.
  const idRng = new Rng(seedFromString(`mkw_${wp.id}`));
  const bg = rollBackground(wp.position, idRng);
  const faced = wp.timesFaced ?? 0;
  const knowledge: KnowledgeLevel =
    faced >= 3 ? 'muy_conocido' : faced >= 1 ? 'conocido' : wp.prestige >= 65 ? 'referencias' : 'poco_conocido';
  // Siempre va después de "Viene de <club>." (originSentence): repetir el club
  // armaba "Viene de Estrella del Sur. … hizo su fama en Estrella del Sur."
  // Varias frases (nov 2026): en un mercado de la T2 salían cuatro "Nombre
  // conocido de la liga: hizo su fama ahí." seguidas. La elige el id, con un
  // hash aparte para no mover el resto de la ficha.
  const unaDe = (frases: string[]) => frases[seedFromString(`fuente_${wp.id}`) % frases.length];
  const knowledgeSource =
    faced >= 1
      ? `Lo enfrentaste ${faced === 1 ? 'una vez' : `${faced} veces`} con esa camiseta: lo conocés de la cancha.`
      : unaDe(wp.prestige >= 65 ? FAMA_DEL_MUNDO : LIBRE_DEL_MUNDO);
  const noise = KNOWLEDGE_NOISE[knowledge];
  const physical = Math.max(30, Math.min(90, 78 - Math.max(0, wp.age - 28) * 2 + idRng.int(-6, 6)));
  const social = Math.max(25, Math.min(90, Math.round(wp.reliability * 0.4 + idRng.int(20, 55))));
  const signingCost =
    wp.level >= 72 ? 90 + idRng.int(0, 60) : wp.level >= 62 ? 30 + idRng.int(0, 60) : wp.level >= 52 ? idRng.int(0, 30) : 0;

  let demand: DemandType | null = null;
  let feeAttitude: FeeAttitude = 'completa';
  if (wp.personality === 'mercenario') {
    demand = wp.level >= 68 && rng.chance(0.5) ? 'fichaje_pagado' : 'beca';
    // El que exige la beca es porque sin ella pagaría (dic 2026): "no piensa
    // pagar cuota · exige beca" pedía lo que ya iba a hacer. El que exige el
    // pase pagado, además, no piensa pagar cuota.
    feeAttitude = demand === 'beca' ? 'completa' : 'beca';
  } else if (wp.personality === 'protagonista' && rng.chance(0.7)) {
    demand = 'titularidad';
  } else if (wp.personality === 'social' && rng.chance(0.4)) {
    demand = 'ambiente';
  } else if (wp.personality === 'talentoso_informal' && rng.chance(0.5)) {
    demand = 'sin_entrenar';
    feeAttitude = 'parcial';
  } else if (wp.personality === 'competitivo' && wp.level >= 64 && rng.chance(0.4)) {
    demand = 'competitivo';
  } else if (wp.personality === 'veterano' && rng.chance(0.25)) {
    demand = 'sin_entrenar';
  }

  return {
    id: `mkw_${wp.id}`,
    name: `${wp.firstName} ${wp.lastName}`,
    age: wp.age,
    height: bg.height,
    position: wp.position,
    previousTeam: fromClub,
    technique: wp.level,
    physical,
    commitment: wp.commitment,
    social,
    personality: wp.personality,
    sportRep: wp.prestige,
    socialRep: social,
    signingCost,
    feeAttitude,
    demand,
    flexibility: flexibilityFor(wp.personality, rng),
    knowledge,
    knowledgeSource,
    availability: wp.level >= 62 ? 'escuchando_ofertas' : 'libre',
    agenda: wp.availability,
    status: 'disponible',
    estTechnique: Math.round(Math.max(20, Math.min(95, wp.level + rng.range(-noise, noise)))),
    estPhysical: Math.round(Math.max(20, Math.min(95, physical + rng.range(-noise, noise)))),
    contacted: false,
    worldPlayerId: wp.id,
  };
}

/** Convierte un fichable en jugador del plantel con las condiciones pactadas. */
export function marketToPlayer(
  mp: MarketPlayer,
  feeStatus: FeeStatus,
  expectedRole: ExpectedRole,
  season: number,
  rng: Rng
): Player {
  const bg = rollBackground(mp.position, rng);
  return {
    // Con la temporada adentro: los ids de mercado (mk1, mk2…) se repiten cada
    // verano, y sin ella el fichado del mk5 de la T2 heredaba el id del mk5 de
    // la T1 si los nombres medían lo mismo. Dos personas con un id: las
    // estadísticas se sumaban en una, la ficha abría la otra y React avisaba
    // de claves repetidas. Lo encontró el fuzz (sep 2026). Los fichados de
    // antes conservan su id viejo: no hay migración que hacer.
    id: `sg_${season}_${mp.id}_${mp.name.length}`,
    name: mp.name,
    age: mp.age,
    // La misma cara que se vio en el mercado. La seed incluye el nombre porque
    // los ids de mercado (mk1, mk2…) se repiten entre temporadas y partidas.
    appearance: appearanceFromSeed(`${mp.id}:${mp.name}`, mp.age),
    agenda: mp.agenda,
    position: mp.position,
    technique: mp.technique,
    // Lo que creés que vale: tu estimación. La verdad se ve en la cancha.
    visibleRating: mp.estTechnique,
    physical: mp.physical,
    motivation: 70,
    commitment: mp.commitment,
    social: mp.social,
    confidence: 55,
    personality: mp.personality,
    description: `${originSentence(mp.previousTeam)} ${mp.knowledgeSource}`,
    feeStatus,
    weeksUnpaid: 0,
    expectedRole,
    status: 'disponible',
    injuryWeeks: 0,
    weeksUpset: 0,
    lastRating: null,
    weeksBenched: 0,
    seasonTrainings: 0,
    techniqueGain: 0,
    leftClub: false,
    height: mp.height,
    hand: bg.hand,
    previousTeam: mp.previousTeam,
    profession: bg.profession,
    joinedSeason: season,
    matchLog: [],
    timeline: [
      { season, week: 0, kind: 'llegada', text: arrivalLine(mp.previousTeam) },
    ],
  };
}
