// El mundo del juego: ligas, divisionales, clubes, equipos, jugadores rivales,
// inscripciones y fixture. Es una capa modular sobre el juego clásico: los
// sistemas existentes (rivals/schedule/standings) siguen mandando en el partido
// del usuario, y el mundo los espeja con entidades completas.

import { BALANCE } from './balance';
import { CLUB_COLORS, DIVISIONS, LEAGUES, RIVAL_COLORS, USER_LEAGUE_ID, WORLD_DIVISION_IDS } from '../data/worldData';
import { loreOf, venueNameFor } from '../data/clubLore';
import { DELEGATE_NAMES, FIRST_NAMES, INTERIOR_CITIES, LAST_NAMES, NEIGHBORHOODS } from '../data/names';
import { RECRUIT_NAMES } from '../data/recruits';
import { MARKET_SEED_NAMES } from '../data/market';
import { momentById, tituloEnFrase } from './moments';
import { Rng, seedFromString } from './rng';
import {
  abrirTramo,
  anioDe,
  cerrarTramo,
  estimarTemporada,
  prehistoria,
  sumarContraNosotros,
  sumarTemporada,
  sumarTitulo,
  trayectoriaAlFichar,
  trayectoriaDeJugador,
  tramoAbierto,
} from './trayectoria';
import type {
  AvailabilityProfile,
  Division,
  GameState,
  Personality,
  Player,
  Position,
  Team,
  Venue,
  WeekDay,
  WorldClub,
  WorldFixture,
  WorldPlayer,
  WorldState,
} from './types';

export const USER_CLUB_ID = 'cl_user';
export const USER_TEAM_ID = 'tm_user';

// ---------- Regla central de inscripción ----------

export function findActiveRegistration(world: WorldState, playerId: string, leagueId: string, seasonId: string) {
  return world.registrations.find(
    (r) => r.playerId === playerId && r.leagueId === leagueId && r.seasonId === seasonId && r.status === 'activa'
  );
}

/**
 * Inscribe un jugador en un equipo. Regla central: como máximo UNA inscripción
 * activa por playerId + leagueId + seasonId (la divisional no habilita otra).
 */
export function registerPlayer(
  world: WorldState,
  reg: { playerId: string; teamId: string; leagueId: string; seasonId: string; week: number }
): { ok: boolean; reason?: string } {
  const existing = findActiveRegistration(world, reg.playerId, reg.leagueId, reg.seasonId);
  if (existing) {
    if (existing.teamId === reg.teamId) return { ok: true };
    return { ok: false, reason: 'Ya tiene ficha activa en otro equipo de esa liga esta temporada.' };
  }
  world.registrations.push({
    id: `rg_${reg.seasonId}_${reg.playerId}_${world.registrations.length}`,
    playerId: reg.playerId,
    teamId: reg.teamId,
    leagueId: reg.leagueId,
    seasonId: reg.seasonId,
    status: 'activa',
    registeredWeek: reg.week,
  });
  return { ok: true };
}

/** La liga donde compite el equipo principal (depende de la divisional elegida). */
export function userLeagueId(state: GameState): string {
  return DIVISIONS.find((d) => d.id === state.divisionId)?.leagueId ?? USER_LEAGUE_ID;
}

/** "los lunes" pero "los sábados": el plural del día para los textos. */
export function dayLabel(d: WeekDay): string {
  return d === 'sábado' ? 'sábados' : d === 'domingo' ? 'domingos' : d;
}

/** Mantiene las fichas del plantel del usuario al día (altas y bajas). */
export function syncUserRegistrations(state: GameState): void {
  const world = state.world;
  const seasonId = world.season.id;
  for (const p of state.players) {
    if (p.leftClub) continue;
    registerPlayer(world, {
      playerId: p.id,
      teamId: USER_TEAM_ID,
      leagueId: userLeagueId(state),
      seasonId,
      week: Math.min(state.week, state.seasonLength),
    });
  }
  for (const r of world.registrations) {
    if (r.teamId !== USER_TEAM_ID || r.status !== 'activa') continue;
    const p = state.players.find((x) => x.id === r.playerId);
    if (p?.leftClub) {
      r.status = 'baja';
      r.endWeek = Math.min(state.week, state.seasonLength);
    }
  }
}

// ---------- Consultas ----------

export function userTeam(world: WorldState): Team {
  return world.teams.find((t) => t.id === USER_TEAM_ID)!;
}

export function teamByLegacyRival(world: WorldState, rivalId: string): Team | undefined {
  return world.teams.find((t) => t.legacyRivalId === rivalId);
}

/**
 * Club del mundo detrás de un id del sistema clásico ('club' para el usuario,
 * 'rN' para un rival). Lo necesita cualquier pantalla que quiera el escudo o los
 * colores de un equipo que solo conoce por su id viejo — la tabla de posiciones,
 * el fixture, el próximo rival.
 */
export function clubByLegacyId(world: WorldState, id: string): WorldClub | undefined {
  const team = id === 'club' ? userTeam(world) : teamByLegacyRival(world, id);
  return team ? world.clubs.find((c) => c.id === team.clubId) : undefined;
}

/** Plantel de un equipo rival (jugadores del mundo con ficha activa). */
export function teamRoster(world: WorldState, teamId: string): WorldPlayer[] {
  const ids = new Set(
    world.registrations.filter((r) => r.teamId === teamId && r.status === 'activa').map((r) => r.playerId)
  );
  return world.players.filter((p) => ids.has(p.id));
}

export function worldPlayerById(world: WorldState, id: string): WorldPlayer | undefined {
  return world.players.find((p) => p.id === id);
}

export function worldPlayerName(p: WorldPlayer): string {
  return `${p.firstName} ${p.lastName}`;
}

/** Equipo (y club) donde está inscripto un jugador del mundo esta temporada. */
export function worldPlayerTeam(world: WorldState, playerId: string): Team | undefined {
  const reg = world.registrations.find((r) => r.playerId === playerId && r.status === 'activa');
  return reg ? world.teams.find((t) => t.id === reg.teamId) : undefined;
}

export function divisionOfTeam(world: WorldState, teamId: string): Division | undefined {
  const entry = world.entries.find((e) => e.teamId === teamId && e.status === 'activa');
  return entry ? world.divisions.find((d) => d.id === entry.divisionId) : undefined;
}

export function fixturesOfWeek(world: WorldState, week: number): WorldFixture[] {
  return world.fixtures.filter((f) => f.week === week);
}

export function userFixtureOfWeek(world: WorldState, week: number): WorldFixture | undefined {
  return world.fixtures.find((f) => f.week === week && f.isUserMatch);
}

/**
 * ¿El club es local en la fecha `week`? Sale del fixture, no de la paridad de
 * la semana: en las copas la localía es del mejor ubicado, y la paridad la
 * daba vuelta (dic 2026). Sin fixture (no debería pasar), la paridad de la
 * fase regular: local en las fechas impares.
 */
export function somosLocales(world: WorldState, week: number): boolean {
  const fx = userFixtureOfWeek(world, week);
  return fx ? fx.homeTeamId === USER_TEAM_ID : week % 2 === 1;
}

export function teamName(world: WorldState, teamId: string): string {
  return world.teams.find((t) => t.id === teamId)?.name ?? teamId;
}

// ---------- Fechas ----------

const WEEKDAY_INDEX: Record<WeekDay, number> = {
  lunes: 1,
  martes: 2,
  miércoles: 3,
  jueves: 4,
  viernes: 5,
  sábado: 6,
  domingo: 0,
};

/** Lunes de la semana 1 de la temporada (abril del año que corresponda). */
function seasonMonday(year: number): Date {
  const d = new Date(Date.UTC(year, 3, 1));
  const shift = (8 - d.getUTCDay()) % 7; // días hasta el próximo lunes
  d.setUTCDate(d.getUTCDate() + shift);
  return d;
}

function fixtureDate(year: number, week: number, day: WeekDay): string {
  const d = seasonMonday(year);
  d.setUTCDate(d.getUTCDate() + (week - 1) * 7 + ((WEEKDAY_INDEX[day] + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** El día de la semana de una fecha "AAAA-MM-DD". */
export function weekDayOfDate(date: string): WeekDay | null {
  const d = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  const idx = d.getUTCDay();
  return (Object.keys(WEEKDAY_INDEX) as WeekDay[]).find((k) => WEEKDAY_INDEX[k] === idx) ?? null;
}

/**
 * Pasa el partido del club de esta fecha a otro día de la misma semana (el
 * delegado que pidió cambiar el día y se lo firmaste, dic 2026): antes el
 * evento decía "jugamos el miércoles" y el Tablero, el Calendario y la tira
 * de la semana seguían diciendo lunes.
 */
export function moverPartidoDelClub(world: WorldState, week: number, day: WeekDay): void {
  const fx = userFixtureOfWeek(world, week);
  if (fx) fx.date = fixtureDate(world.season.year, week, day);
}

/**
 * Pasa el partido del club de esa fecha a otra cancha (dic 2026): el acto
 * escolar que nos dejó sin gimnasio decía "se juega en la cancha de ellos" y
 * el rival inundado "se jugó en casa", pero el Calendario y el Tablero seguían
 * con la cancha de siempre. `cancha` es el id de una cancha del mundo o una
 * nueva (un gimnasio alquilado, la plaza), que se agrega una sola vez.
 * Quién es local en la planilla no cambia.
 */
export function cambiarCanchaDelClub(world: WorldState, week: number, cancha: string | Venue): void {
  const fx = userFixtureOfWeek(world, week);
  if (!fx) return;
  if (typeof cancha !== 'string' && !world.venues.some((v) => v.id === cancha.id)) world.venues.push(cancha);
  fx.venueId = typeof cancha === 'string' ? cancha : cancha.id;
}

/** "22:00" corrida `min` minutos: "21:00" con -60. */
function correrHora(hora: string, min: number): string {
  const [h, m] = hora.split(':').map(Number);
  const total = (((h * 60 + m + min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function minutosDe(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Cuántos minutos se corrió el horario de la divisional en esta temporada
 * (la asamblea de delegados que votó adelantarlo, dic 2026). Se lee del
 * fixture, no de un campo aparte: el último partido de fase regular del club
 * contra el horario de siempre. La temporada siguiente arma su fixture con
 * el horario de la divisional y el corrimiento vuelve a cero.
 */
export function corrimientoDeHorario(world: WorldState, divisionId: string): number {
  const division = world.divisions.find((d) => d.id === divisionId);
  if (!division || division.gameTimes.length === 0) return 0;
  const regulares = world.fixtures.filter(
    (f) => f.isUserMatch && !f.label && f.seasonId === world.season.id && f.divisionId === divisionId
  );
  const ultimo = regulares.sort((a, b) => b.week - a.week)[0];
  if (!ultimo) return 0;
  return minutosDe(ultimo.time) - minutosDe(division.gameTimes[ultimo.week % division.gameTimes.length]);
}

/** Los horarios de la divisional en esta temporada, con el corrimiento si lo hubo. */
export function horariosVigentes(world: WorldState, division: Division): string[] {
  const corrido = corrimientoDeHorario(world, division.id);
  return corrido ? division.gameTimes.map((t) => correrHora(t, corrido)) : division.gameTimes;
}

/**
 * Adelanta (o atrasa) el horario de lo que queda de la temporada en la
 * divisional, desde la fecha `desde` (dic 2026): la asamblea decía "se
 * adelanta el horario de la fecha" y el fixture seguía a las 22:00, así que el
 * que "solo llega a los de 22:00" no lo sufría como avisaba la opción.
 */
export function correrHorarioDeLaDivision(world: WorldState, divisionId: string, desde: number, min: number): void {
  for (const f of world.fixtures) {
    if (f.seasonId !== world.season.id || f.divisionId !== divisionId) continue;
    if (f.week < desde || f.status !== 'programado') continue;
    f.time = correrHora(f.time, min);
  }
}

// ---------- Generación del mundo ----------

export function emptyWorld(): WorldState {
  return {
    season: { id: 's0', number: 0, year: 2026, startDate: '' },
    leagues: [],
    divisions: [],
    venues: [],
    clubs: [],
    teams: [],
    players: [],
    registrations: [],
    entries: [],
    fixtures: [],
    playerSeq: 1,
  };
}

const RIVAL_PERSONALITIES: Personality[] = [
  'competitivo', 'social', 'protagonista', 'leal', 'mercenario', 'cumplidor', 'veterano', 'talentoso_informal',
];

const ROSTER_TEMPLATE: Position[] = [
  'Base', 'Base', 'Escolta', 'Escolta', 'Alero', 'Alero', 'Alero', 'Ala-Pívot', 'Ala-Pívot', 'Pívot', 'Pívot', 'Escolta',
];

const BLOCKABLE_DAYS: WeekDay[] = ['lunes', 'martes', 'jueves', 'viernes'];

// ---------- Identidad institucional congelada ----------

/**
 * Cada plantel tiene un carácter: cambia cómo se arma y cómo se renueva.
 * Sale del nombre del club, así el carácter también es parte de la identidad.
 */
export type ClubArchetype = 'juvenil' | 'veterano' | 'estrella' | 'parejo';

export interface ClubIdentity {
  colors: [string, string];
  founded: number;
  socialPrestige: number;
  delegate: string;
  neighborhood: string;
  coachName: string;
  archetype: ClubArchetype;
  /** Tipo de DT cuando el club no es de los que pagan (fuerza < 68). */
  modestCoachType: 'jugador' | 'honorario';
}

/**
 * La chapa institucional de un club rival, derivada SOLO de su nombre
 * (`seedFromString`): colores, fundación, delegado y carácter no cambian de
 * temporada a temporada ni dependen de en qué divisional cayó. Antes salían
 * del RNG del momento y del índice del slot: el mismo club cambiaba de
 * camiseta y de año de fundación cada año.
 *
 * El delegado y el barrio salen de la tabla escrita a mano (`clubLore.ts`):
 * con diez nombres sorteados para 75 clubes el Ruso Techera era delegado de
 * tres a la vez, y Deportivo Capurro podía tener la cancha en Pocitos. Las
 * tiradas del RNG se conservan igual (la primera lista sigue teniendo doce
 * barrios de largo) para que colores, fundación y DT no cambien de los saves.
 */
export function clubIdentity(name: string): ClubIdentity {
  const rng = new Rng(seedFromString(`club_${name}`));
  const archetypes: ClubArchetype[] = ['juvenil', 'veterano', 'estrella', 'parejo', 'parejo'];
  const lore = loreOf(name);
  const colors = CLUB_COLORS[rng.int(0, CLUB_COLORS.length - 1)];
  const founded = 2026 - rng.int(4, 60);
  const socialPrestige = rng.int(30, 80);
  const delegate = DELEGATE_NAMES[rng.int(0, DELEGATE_NAMES.length - 1)];
  const neighborhood = NEIGHBORHOODS[rng.int(0, 11)];
  return {
    colors,
    founded,
    socialPrestige,
    delegate: lore?.delegado ?? delegate,
    neighborhood: lore?.barrio ?? neighborhood,
    coachName: `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`,
    archetype: rng.pick(archetypes),
    modestCoachType: rng.chance(0.25) ? 'jugador' : 'honorario',
  };
}

/**
 * Los colores de un rival, sin chocar con los del club del usuario (P1-16):
 * fundado verde y blanco, el primer rival era verde y blanco y en el marcador
 * los dos escudos casi no se distinguían. Choca el par igual, el mismo par al
 * revés y el mismo color de campo; en ese caso el rival usa el siguiente par
 * de la lista que no choque. Determinista: el mismo rival se viste igual todas
 * las temporadas de la misma carrera.
 */
function chocaCon(user: [string, string]): (c: [string, string]) => boolean {
  const norm = (c: string) => c.toLowerCase();
  return (c) => norm(c[0]) === norm(user[0]) || (norm(c[0]) === norm(user[1]) && norm(c[1]) === norm(user[0]));
}

export function coloresSinChoque(colors: [string, string], user: [string, string] | undefined): [string, string] {
  if (!user) return colors;
  const norm = (c: string) => c.toLowerCase();
  const choca = chocaCon(user);
  if (!choca(colors)) return colors;
  const i = Math.max(0, CLUB_COLORS.findIndex((c) => norm(c[0]) === norm(colors[0]) && norm(c[1]) === norm(colors[1])));
  for (let k = 1; k < CLUB_COLORS.length; k++) {
    const alt = CLUB_COLORS[(i + k) % CLUB_COLORS.length];
    if (!choca(alt)) return alt;
  }
  return colors;
}

/**
 * Que dos clubes de la misma divisional no salgan a la cancha con la misma
 * camiseta (P1-09, dic 2026): con diez pares sorteados por nombre, en una
 * divisional de diez se repetían de a tres. Dentro de cada divisional, por
 * orden alfabético, el primero de cada par se queda con el suyo (el de
 * siempre: el que no repite no cambia nunca); a los que repetirían se les da
 * otro par de `RIVAL_COLORS` que nadie de la divisional use y que no choque
 * con el club del usuario, elegido por su nombre. Los colores del usuario
 * nunca se tocan, y el usuario cuenta como ocupante de su par.
 */
export function coloresSinRepetir(world: Pick<WorldState, 'clubs' | 'teams' | 'entries'>, user: [string, string]): void {
  const key = (c: [string, string]) => `${c[0].toLowerCase()}|${c[1].toLowerCase()}`;
  const choca = chocaCon(user);
  const clubDe = new Map(world.teams.map((t) => [t.id, t.clubId]));
  const porDivision = new Map<string, Set<string>>();
  for (const e of world.entries) {
    const clubId = clubDe.get(e.teamId);
    if (clubId) (porDivision.get(e.divisionId) ?? porDivision.set(e.divisionId, new Set()).get(e.divisionId)!).add(clubId);
  }
  for (const ids of porDivision.values()) {
    const clubes = world.clubs.filter((c) => ids.has(c.id)).sort((a, b) => a.name.localeCompare(b.name));
    const usados = new Set<string>();
    const usuario = clubes.find((c) => c.isUser);
    if (usuario) usados.add(key(usuario.colors));
    const repetidos: typeof clubes = [];
    for (const c of clubes) {
      if (c.isUser) continue;
      if (usados.has(key(c.colors))) repetidos.push(c);
      else usados.add(key(c.colors));
    }
    for (const c of repetidos) {
      const libres = RIVAL_COLORS.filter((par) => !usados.has(key(par)) && !choca(par));
      if (libres.length === 0) continue; // más clubes que camisetas: se repite
      const par = libres[seedFromString(`camiseta_${c.name}`) % libres.length];
      c.colors = par;
      usados.add(key(par));
    }
  }
}

/** Edad con pirámide: el grueso en 22-31, colas de pibes y veteranos. */
function rollAge(rng: Rng, archetype: ClubArchetype): number {
  const base = Math.round((rng.int(19, 36) + rng.int(19, 36)) / 2); // triangular ~27
  if (archetype === 'juvenil') return Math.max(18, base - rng.int(3, 6));
  if (archetype === 'veterano') return Math.min(39, base + rng.int(3, 6));
  return base;
}

/** Genera la agenda personal de un jugador (también usada por el mercado de pases). */
export function genAvailability(commitment: number, reliability: number, rng: Rng): AvailabilityProfile {
  const interior = rng.chance(0.08);
  const res = interior ? rng.pick(INTERIOR_CITIES) : { city: 'Montevideo', km: 0 };
  const blockedDays: WeekDay[] = rng.chance(0.2) ? [rng.pick(BLOCKABLE_DAYS)] : [];
  const onlyTimes = rng.chance(0.15) ? ['22:00'] : [];
  const baseChance = Math.max(0.25, Math.min(0.97, 0.5 + reliability * 0.004 + commitment * 0.0015 + rng.range(-0.05, 0.05)));
  const lateChance = Math.min(0.5, (100 - reliability) * 0.004);

  const notes: string[] = [];
  if (interior) notes.push(`Vive en ${res.city} (${res.km} km): viene cuando puede.`);
  for (const d of blockedDays) notes.push(`Los ${dayLabel(d)} no puede: compromiso fijo.`);
  // "Entre semana" (dic 2026): el turno sólo pisa en día de semana (timeMattersOn), y con la
  // Liga del Comercio el mercado decía "Puede los domingos" al lado de "solo llega a los de 22:00".
  if (onlyTimes.length > 0) notes.push('Por el trabajo, entre semana solo llega a los partidos de las 22:00 en adelante.');
  if (lateChance > 0.25) notes.push('Suele llegar sobre la hora, a veces empezado el partido.');
  if (notes.length === 0 && baseChance > 0.85) notes.push('De los que están siempre: confirma temprano y no falla.');

  return { baseChance, blockedDays, onlyTimes, lateChance, residence: res.city, distanceKm: res.km, notes };
}

/** Id de persona nuevo, único de por vida (el contador nunca se reusa). */
function nextPersonId(world: WorldState): string {
  const seq = world.playerSeq ?? 1;
  world.playerSeq = seq + 1;
  return `wp_n${seq}`;
}

/** Crea una persona nueva para un club, respetando el carácter del plantel. */
function newWorldPlayer(
  world: WorldState,
  clubName: string,
  position: Position,
  strength: number,
  role: 'estrella' | 'plantel' | 'juvenil',
  seasonNumber: number,
  rng: Rng,
  takenNames?: Set<string>,
  mates: WorldPlayer[] = []
): WorldPlayer {
  const identity = clubIdentity(clubName);
  let first = rng.pick(FIRST_NAMES);
  let last = rng.pick(LAST_NAMES);
  // Dos "Diego Sosa" en el mismo vestuario confunden: se re-sortea. Con el
  // mundo entero en `takenNames` (unos 800 nombres de 2025 combinaciones),
  // ocho intentos dejaban casi un homónimo por mundo; con cuarenta, ninguno.
  // Y dentro del mismo plantel tampoco se repite el nombre ni el apellido
  // (nov 2026): la cancha y el relato nombran en corto, y Unión Vecinal salía
  // con tres "Alejo" y la cancha decía "PÍRIZ" dos veces. Con 45 de cada uno
  // y once por plantel siempre hay lugar; si alguna vez no, manda el nombre
  // completo único, que es el que no se puede romper.
  const nombresDelPlantel = new Set(mates.map((m) => m.firstName));
  const apellidosDelPlantel = new Set(mates.map((m) => m.lastName));
  const libre = (f: string, l: string, conPlantel: boolean) =>
    !takenNames?.has(`${f} ${l}`) && (!conPlantel || (!nombresDelPlantel.has(f) && !apellidosDelPlantel.has(l)));
  for (let guard = 0; !libre(first, last, guard < 80) && guard < 120; guard++) {
    first = rng.pick(FIRST_NAMES);
    last = rng.pick(LAST_NAMES);
  }
  takenNames?.add(`${first} ${last}`);
  const age = role === 'juvenil' ? rng.int(18, 23) : rollAge(rng, identity.archetype);
  let spread: number;
  if (role === 'estrella') spread = rng.int(6, 14);
  else if (role === 'juvenil') spread = rng.int(-18, -6);
  else if (identity.archetype === 'estrella') spread = rng.int(-16, 0);
  else if (identity.archetype === 'parejo') spread = rng.int(-7, 5);
  else spread = rng.int(-14, 8);
  const level = Math.max(28, Math.min(92, Math.round(strength + spread)));
  const commitment = rng.int(35, 95);
  const reliability = identity.archetype === 'veterano' ? rng.int(55, 95) : rng.int(40, 95);
  return {
    id: nextPersonId(world),
    firstName: first,
    lastName: last,
    age,
    position,
    secondaryPositions: rng.chance(0.35) ? [rng.pick(ROSTER_TEMPLATE.filter((p) => p !== position))] : [],
    level,
    personality: rng.pick(RIVAL_PERSONALITIES),
    commitment,
    reliability,
    prestige: Math.max(10, Math.min(90, level + rng.int(-15, 10))),
    availability: genAvailability(commitment, reliability, rng),
    injuryWeeks: 0,
    clubName,
    joinedSeason: seasonNumber,
    timesFaced: 0,
  };
}

/**
 * Los nombres que el mundo no puede repetir: los de la gente del club (los
 * que están y los que se fueron: siguen siendo personas de esta historia),
 * los fichables y contactos de la pretemporada y la libreta que sigue viva.
 * Salen de los mismos pools que el mundo, así que sin esto un rival se
 * llamaba igual que uno de los nuestros (sep 2026: "Facundo Silva · banco" en
 * la planilla de Bohemios, el mismo nombre que nuestro base y figura de esa
 * fecha, y el relato no decía cuál de los dos había anotado).
 */
export function nombresReservados(state: GameState): Set<string> {
  // Los fichables de catálogo y los reclutas tienen nombre fijo: pueden
  // llegar al club cualquier verano o cualquier semana, así que el mundo
  // tampoco los usa.
  const names = new Set<string>([...MARKET_SEED_NAMES, ...RECRUIT_NAMES]);
  for (const p of state.players) names.add(p.name);
  for (const m of state.preseason?.market ?? []) names.add(m.name);
  for (const m of state.libretaPendiente ?? []) names.add(m.name);
  if (state.trialCandidate) names.add(state.trialCandidate.player.name);
  return names;
}

/**
 * Al firmar a un fichable que venía del mundo, la persona se muda a tu
 * plantel: sale del pool (el mundo no duplica gente). Lo hacía sólo la
 * negociación; el dúo que "viene junto o no viene ninguno" los fichaba sin
 * sacarlos, y al verano siguiente el libre "se acomodaba solo" en otro club
 * con tu mismo jugador adentro (lo encontró el fuzz, sep 2026).
 */
export function mudarAlClub(world: WorldState, mp: { worldPlayerId?: string }, llega?: Player): void {
  if (!mp.worldPlayerId) return;
  // Su carrera viene con él (dic 2026): el tramo del club de donde viene se
  // cierra el verano anterior a su llegada.
  const wp = world.players.find((x) => x.id === mp.worldPlayerId);
  if (llega && wp?.trayectoria) llega.trayectoria = trayectoriaAlFichar(wp.trayectoria, llega.joinedSeason);
  world.players = world.players.filter((wp) => wp.id !== mp.worldPlayerId);
}

/**
 * El título de una divisional, como lo guarda la trayectoria: "Campeón
 * Divisional B 2027". La "Única" de una liga es la liga.
 */
export function tituloDeDivision(divisionId: string, season: number): string {
  const div = DIVISIONS.find((d) => d.id === divisionId);
  const liga = LEAGUES.find((l) => l.id === div?.leagueId);
  const nombre = !div ? 'de la liga' : div.name === 'Única' ? liga?.name ?? div.name : div.name;
  return `Campeón ${nombre} ${anioDe(season)}`;
}

/**
 * Lo que ganó el club en la temporada que cerró, como lo guarda la
 * trayectoria de los que la jugaron: la Copa de Oro es el campeonato de la
 * divisional; la de Plata y el ascenso, aparte.
 */
export function titulosDelClub(state: GameState, ascendio: boolean): string[] {
  const champions = state.playoffs?.champions ?? {};
  const out: string[] = [];
  if (champions.oro === 'club') out.push(tituloDeDivision(state.divisionId, state.seasonNumber));
  if (champions.plata === 'club') out.push(`Copa de Plata ${anioDe(state.seasonNumber)}`);
  if (ascendio) out.push(`Ascenso ${anioDe(state.seasonNumber)}`);
  return out;
}

/** A los del mundo que no tienen trayectoria (recién nacidos o de un save viejo) se les arma la prehistoria. */
export function darTrayectoria(players: WorldPlayer[], clubes: readonly string[], season: number): void {
  for (const p of players) if (!p.trayectoria) p.trayectoria = prehistoria(p, clubes, season);
}

/** Plantel entero desde cero (club nuevo en el mundo, o primer arranque). */
function genRosterFor(world: WorldState, clubName: string, strength: number, seasonNumber: number, rng: Rng, reservados: Set<string>): WorldPlayer[] {
  const taken = new Set(reservados);
  const roster: WorldPlayer[] = [];
  ROSTER_TEMPLATE.forEach((position, i) =>
    roster.push(newWorldPlayer(world, clubName, position, strength, i === 0 ? 'estrella' : 'plantel', seasonNumber, rng, taken, roster))
  );
  return roster;
}

/**
 * Completa un plantel que quedó corto tras el verano (retiros y pases): los
 * clubes pescan juveniles y algún conocido del barrio. Es la renovación
 * natural del mundo: los que llegan son mayormente pibes.
 */
function refillRoster(
  world: WorldState,
  clubName: string,
  strength: number,
  current: WorldPlayer[],
  seasonNumber: number,
  rng: Rng,
  reservados: Set<string>
): WorldPlayer[] {
  const added: WorldPlayer[] = [];
  const target = 11;
  const taken = new Set([...reservados, ...current.map((p) => `${p.firstName} ${p.lastName}`)]);
  const covered = new Set(current.map((p) => p.position));
  const missing = (['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'] as Position[]).filter((pos) => !covered.has(pos));
  while (current.length + added.length < target) {
    const position = missing.shift() ?? rng.pick(ROSTER_TEMPLATE);
    const role = rng.chance(0.7) ? 'juvenil' : 'plantel';
    added.push(newWorldPlayer(world, clubName, position, strength, role, seasonNumber, rng, taken, [...current, ...added]));
  }
  return added;
}

/**
 * Alinea suavemente el plantel heredado con la fuerza actual del club (los
 * ascensos/descensos la mueven): un empujón chico por jugador, no un reroll.
 */
function nudgeRosterTowards(roster: WorldPlayer[], strength: number, rng: Rng): void {
  if (roster.length === 0) return;
  const top = [...roster].sort((a, b) => b.level - a.level).slice(0, 8);
  const avg = top.reduce((t, p) => t + p.level, 0) / top.length;
  const diff = strength - avg;
  if (Math.abs(diff) <= 8) return;
  const step = diff > 0 ? 1 : -1;
  for (const p of roster) {
    p.level = Math.max(28, Math.min(92, p.level + step * rng.int(1, 3)));
  }
}

/**
 * Recupera (o crea) el plantel de un club por su NOMBRE desde el pool
 * persistente, lo alinea con la fuerza actual y lo completa si quedó corto.
 * Acá es donde el mundo deja de ser slots: las personas siguen siendo las
 * mismas de una temporada a la otra.
 */
function rosterForClub(
  world: WorldState,
  clubName: string,
  strength: number,
  seasonNumber: number,
  rng: Rng,
  reservados: Set<string>
): WorldPlayer[] {
  const current = world.players.filter((p) => p.clubName === clubName);
  // Ni un nombre del club ni uno que ya esté en otro vestuario del mundo: dos
  // "Gabriel Torres" en clubes distintos eran un homónimo esperando a que
  // uno quedara libre y firmara con vos (el fuzz lo encontró en la T2).
  const enUso = new Set([...reservados, ...world.players.map(worldPlayerName)]);
  if (current.length === 0) {
    const fresh = genRosterFor(world, clubName, strength, seasonNumber, rng, enUso);
    world.players.push(...fresh);
    return fresh;
  }
  nudgeRosterTowards(current, strength, rng);
  if (current.length < 11) {
    const extra = refillRoster(world, clubName, strength, current, seasonNumber, rng, enUso);
    world.players.push(...extra);
    return [...current, ...extra];
  }
  return current;
}

/**
 * Las divisionales cuyos planteles se materializan: la del club y sus vecinas
 * de categoría (la de arriba y la de abajo de su misma liga). Son las que se
 * pueden scoutear y entre las que se mueven los ascensos y descensos. Las
 * demás viven como tabla hasta que el club se les acerca — así el mundo puede
 * tener nueve divisionales sin triplicar el tamaño del save.
 */
export function rosterDivisionIds(userDivisionId: string): string[] {
  const own = DIVISIONS.find((d) => d.id === userDivisionId);
  if (!own) return [userDivisionId];
  return DIVISIONS.filter(
    (d) =>
      WORLD_DIVISION_IDS.includes(d.id) &&
      d.leagueId === own.leagueId &&
      Math.abs(d.level - own.level) <= 1
  ).map((d) => d.id);
}

/**
 * Construye el mundo a partir del estado clásico (rivals + schedule).
 * Los equipos, fichas y fixture se rearman cada temporada; las PERSONAS
 * (world.players) persisten: vienen del estado anterior y solo se completan.
 */
export function buildWorld(state: GameState, rng: Rng): WorldState {
  const world = emptyWorld();
  const seasonId = `s${state.seasonNumber}`;
  const year = 2025 + state.seasonNumber;
  world.season = {
    id: seasonId,
    number: state.seasonNumber,
    year,
    startDate: fixtureDate(year, 1, 'lunes'),
  };
  world.leagues = LEAGUES;
  world.divisions = DIVISIONS;
  // El pool de personas se hereda del mundo anterior (Sprint 5). Los que
  // quedaron libres siguen en el pool (sin ficha): el verano que viene se
  // acomodan en algún club. Los slots de saves viejos ('wp_t...') sin club
  // asignado no persisten: esa partida arranca su memoria del mundo acá.
  world.players = (state.world.players ?? []).filter((p) => p.clubName !== undefined || !p.id.startsWith('wp_t'));
  world.playerSeq = state.world.playerSeq ?? 1;
  const reservados = nombresReservados(state);
  const division = DIVISIONS.find((d) => d.id === state.divisionId)!;
  // La liga del usuario sale de su divisional (Universitaria o la plaza).
  const leagueId = division.leagueId;

  // Club y equipo del usuario. El club de siempre juega en el Gimnasio del
  // Parque; el del modo Carrera, en la cancha que consiguió, en el barrio que
  // le tocó (fijo por nombre: el mismo club, el mismo barrio todos los años).
  if (state.mode === 'carrera') {
    const barrio = NEIGHBORHOODS[seedFromString(`barrio_${state.club.name}`) % NEIGHBORHOODS.length];
    world.venues.push({ id: 'vn_user', name: `Cancha de ${state.club.name}`, neighborhood: barrio });
  } else {
    world.venues.push({ id: 'vn_user', name: 'Gimnasio del Parque', neighborhood: 'Parque Batlle' });
  }
  world.clubs.push({
    id: USER_CLUB_ID,
    name: state.club.name,
    // En el modo Carrera los colores los eligió el jugador al fundar el club.
    colors: state.club.colors ?? CLUB_COLORS[0],
    // El club nació el año anterior a su primera temporada, y esa fecha no se mueve.
    founded: 2025,
    // El prestigio real del usuario vive en state.club; esto es un espejo.
    sportPrestige: state.club.sportPrestige,
    socialPrestige: state.club.socialPrestige,
    isUser: true,
  });
  world.teams.push({
    id: USER_TEAM_ID,
    clubId: USER_CLUB_ID,
    name: state.club.name,
    category: 'mayores',
    status: 'activo',
    venueId: 'vn_user',
    delegate: 'vos',
    legacyRivalId: 'club',
  });

  // Clubes y equipos rivales (uno por rival del sistema clásico). La chapa
  // institucional (colores, fundación, delegado, DT) sale del NOMBRE, no del
  // slot ni del RNG del momento: el mismo club es el mismo club todos los años.
  state.rivals.forEach((rival) => {
    const clubId = `cl_${rival.id}`;
    const teamId = `tm_${rival.id}`;
    const venueId = `vn_${rival.id}`;
    const identity = clubIdentity(rival.name);
    world.venues.push({
      id: venueId,
      name: venueNameFor(rival.name),
      neighborhood: identity.neighborhood,
    });
    world.clubs.push({
      id: clubId,
      name: rival.name,
      colors: coloresSinChoque(identity.colors, state.club.colors ?? CLUB_COLORS[0]),
      founded: identity.founded,
      sportPrestige: Math.max(15, Math.min(90, Math.round(rival.strength))),
      socialPrestige: identity.socialPrestige,
    });
    world.teams.push({
      id: teamId,
      clubId,
      name: rival.name,
      category: 'mayores',
      status: 'activo',
      venueId,
      delegate: identity.delegate,
      // Los grandes pagan DT; el resto se arregla con honorarios o un jugador.
      coachName: identity.coachName,
      coachType: rival.strength >= 68 ? 'pago' : identity.modestCoachType,
      legacyRivalId: rival.id,
    });

    const roster = rosterForClub(world, rival.name, rival.strength, state.seasonNumber, rng, reservados);
    for (const p of roster) {
      registerPlayer(world, { playerId: p.id, teamId, leagueId, seasonId, week: 0 });
    }
  });

  // Inscripciones de los equipos en la divisional activa.
  for (const t of world.teams) {
    world.entries.push({
      teamId: t.id,
      leagueId,
      divisionId: state.divisionId,
      seasonId,
      status: 'activa',
      fee: 300,
      registeredWeek: 0,
    });
  }

  // Fixture de toda la temporada: el cruce del usuario sale del schedule
  // clásico; el resto de la divisional se empareja de forma determinista.
  for (let w = 1; w <= state.seasonLength; w++) {
    const rivalId = state.schedule[w - 1];
    const rivalTeam = teamByLegacyRival(world, rivalId)!;
    const userHome = w % 2 === 1;
    const played = state.history.find((m) => m.week === w);
    world.fixtures.push({
      id: `fx_${seasonId}_w${w}_u`,
      seasonId,
      leagueId,
      divisionId: state.divisionId,
      week: w,
      date: fixtureDate(year, w, division.gameDay),
      time: division.gameTimes[w % division.gameTimes.length],
      homeTeamId: userHome ? USER_TEAM_ID : rivalTeam.id,
      awayTeamId: userHome ? rivalTeam.id : USER_TEAM_ID,
      venueId: userHome ? 'vn_user' : rivalTeam.venueId,
      status: played ? 'jugado' : 'programado',
      scoreHome: played ? (userHome ? played.scoreFor : played.scoreAgainst) : undefined,
      scoreAway: played ? (userHome ? played.scoreAgainst : played.scoreFor) : undefined,
      isUserMatch: true,
    });

    const others = rng.shuffle(world.teams.filter((t) => t.id !== USER_TEAM_ID && t.id !== rivalTeam.id));
    for (let i = 0; i + 1 < others.length; i += 2) {
      world.fixtures.push({
        id: `fx_${seasonId}_w${w}_${i / 2}`,
        seasonId,
        leagueId,
        divisionId: state.divisionId,
        week: w,
        date: fixtureDate(year, w, division.gameDay),
        time: division.gameTimes[i / 2 % division.gameTimes.length],
        homeTeamId: others[i].id,
        awayTeamId: others[i + 1].id,
        venueId: others[i].venueId,
        status: w < state.week ? 'jugado' : 'programado',
        isUserMatch: false,
      });
    }
  }

  // El resto del mundo: TODAS las demás divisionales de todas las ligas, con
  // sus equipos y su chapa institucional. Se genera al final para no alterar
  // el RNG ni el emparejamiento de la divisional del usuario.
  //
  // Planteles completos solo para las divisionales vecinas (la de arriba y la
  // de abajo de la del club, en su misma liga): son las que se pueden scoutear
  // y a las que se puede subir o bajar el año que viene. Las lejanas viven
  // como tabla — nombre, escudo y nivel —; sus planteles se generan recién
  // cuando el club se les acerca.
  //
  // Usa su PROPIA tirada (`worldRng`): la vida del resto del mundo no puede
  // correr el azar de la temporada del usuario. Si compartieran el hilo,
  // agregar una divisional cambiaría la convocatoria del primer partido.
  const withRosters = rosterDivisionIds(state.divisionId);
  const worldRng = new Rng(seedFromString(`mundo_${seasonId}_${state.seed}`));
  for (const divisionId of WORLD_DIVISION_IDS) {
    const teams = state.worldDivisions?.[divisionId];
    const worldDiv = DIVISIONS.find((d) => d.id === divisionId);
    if (!teams || !worldDiv) continue;
    for (const seed of teams) {
      const clubId = `cl_${seed.id}`;
      const teamId = `tm_${seed.id}`;
      const venueId = `vn_${seed.id}`;
      const identity = clubIdentity(seed.name);
      world.venues.push({
        id: venueId,
        name: venueNameFor(seed.name),
        neighborhood: identity.neighborhood,
      });
      world.clubs.push({
        id: clubId,
        name: seed.name,
        colors: coloresSinChoque(identity.colors, state.club.colors ?? CLUB_COLORS[0]),
        founded: identity.founded,
        sportPrestige: Math.max(20, Math.min(95, seed.strength)),
        socialPrestige: identity.socialPrestige,
      });
      world.teams.push({
        id: teamId,
        clubId,
        name: seed.name,
        category: 'mayores',
        status: 'activo',
        venueId,
        delegate: identity.delegate,
        coachName: identity.coachName,
        coachType: seed.strength >= 75 ? 'pago' : identity.modestCoachType,
        // Sin legacyRivalId: no es un rival del sistema clásico.
      });
      world.entries.push({
        teamId,
        leagueId: worldDiv.leagueId,
        divisionId,
        seasonId,
        status: 'activa',
        fee: 300,
        registeredWeek: 0,
      });
      if (!withRosters.includes(divisionId)) continue;
      const roster = rosterForClub(world, seed.name, seed.strength, state.seasonNumber, worldRng, reservados);
      for (const p of roster) {
        registerPlayer(world, { playerId: p.id, teamId, leagueId: worldDiv.leagueId, seasonId, week: 0 });
      }
    }
  }

  // Ninguna divisional con dos camisetas iguales (P1-09).
  coloresSinRepetir(world, state.club.colors ?? CLUB_COLORS[0]);

  // La trayectoria de los que todavía no la tienen (dic 2026): los recién
  // llegados al mundo y la gente de los saves de antes. Al final y con azar
  // propio: no mueve nada de lo de arriba.
  darTrayectoria(world.players, world.clubs.filter((c) => !c.isUser).map((c) => c.name), state.seasonNumber);

  // Fichas del plantel del usuario (regla central incluida).
  const tempState = { ...state, world };
  syncUserRegistrations(tempState);

  return world;
}

// ---------- El verano del mundo: las personas siguen su vida ----------

export interface OffseasonWorldResult {
  /** El pool de personas ya evolucionado, listo para heredar al mundo nuevo. */
  players: WorldPlayer[];
  playerSeq: number;
  /** Los que quedaron libres este verano: alimentan el mercado de pases. */
  freeAgents: { player: WorldPlayer; fromClub: string }[];
  /** Noticias del verano (retiros y pases con nombre conocido), ya recortadas. */
  news: string[];
}

const levelClamp = (v: number) => Math.max(25, Math.min(92, Math.round(v)));

// ---------- Las noticias del verano, con motivo ----------
// (sesión 4 de design/MUNDO_REVISION_2026-10.md: antes eran tres plantillas
// sin porqué; un pase o un retiro sin motivo es una línea de tabla.)

function noticiaDeRetiro(p: WorldPlayer): string {
  // Azar propio: el texto de la noticia no corre el azar del verano.
  const rng = new Rng(seedFromString(`noticia_${p.id}_${p.age}`));
  const nombre = `${p.firstName} ${p.lastName}`;
  const club = p.clubName;
  const opciones =
    p.age >= 38
      ? [
          `Se retira ${nombre} (${club}), a los ${p.age}. Cuelga los championes después de más temporadas de las que nadie lleva la cuenta.`,
          `${nombre} (${club}) dijo basta a los ${p.age}. En su club le van a hacer un partido homenaje; él pidió que sea con asado.`,
        ]
      : p.level < 48
        ? [
            `Se retira ${nombre} (${club}), a los ${p.age}: el cuerpo dijo basta antes que él. La liga pierde un nombre de los que se conocen.`,
            `${nombre} (${club}) deja el básquet a los ${p.age}, con la rodilla que no da más. Dice que lo van a ver en la tribuna.`,
          ]
        : [
            `Se retira ${nombre} (${club}), a los ${p.age}. La liga pierde un nombre de los que se conocen.`,
            `${nombre} (${club}) se retira a los ${p.age} para dedicarse al laburo y a los hijos. Lo anunció en el grupo del club, con un audio de tres minutos.`,
          ];
  return rng.pick(opciones);
}

function noticiaDePase(p: WorldPlayer, from: string, dest: string): string {
  const rng = new Rng(seedFromString(`noticia_${p.id}_${dest}`));
  const nombre = `${p.firstName} ${p.lastName}`;
  const base = `Pase del verano: ${nombre} deja ${from} y jugará en ${dest}.`;
  const motivos: Record<Personality, string[]> = {
    mercenario: [`${base} Allá le pagan la ficha, y él nunca dijo que no le importara.`, `${base} Se fue adonde ponen la plata: nadie se sorprendió en ${from}.`],
    protagonista: [`${base} Quiere la pelota en las manos, y en ${from} la tenía otro.`, `${base} "Acá no me veían", dijo. En ${from} dicen que lo veían bien.`],
    social: [`${base} Lo convenció un amigo con un asado; así se arman los pases acá.`, `${base} Medio grupo de ${dest} es gente del barrio de él.`],
    competitivo: [`${base} Quiere pelear arriba, y en ${from} este año no se peleó nada.`, `${base} Se cansó de perder; en ${dest} dicen que se va a cansar de otra cosa.`],
    leal: [`${base} Se mudó y le queda a tres cuadras: fue lo único que lo movió de ${from}.`],
    cumplidor: [`${base} Cambió de laburo y el horario de ${from} ya no le cerraba.`],
    veterano: [`${base} Un último año con los amigos de siempre antes de colgar.`, `${base} En ${dest} lo esperaban hace años; ahora que el cuerpo pide calma, fue.`],
    talentoso_informal: [`${base} Se peleó con el DT por las faltas a entrenar. En ${dest} todavía no lo conocen.`, `${base} Nadie sabe bien por qué; él tampoco.`],
  };
  return rng.pick(motivos[p.personality] ?? [base]);
}

function noticiaDeLibre(p: WorldPlayer, from: string): string {
  const rng = new Rng(seedFromString(`noticia_${p.id}_libre`));
  const nombre = `${p.firstName} ${p.lastName}`;
  return rng.pick([
    `${nombre} quedó libre: ${from} no le renovó y él tampoco pidió. Anda buscando equipo.`,
    `${nombre} se fue de ${from} con un portazo: se peleó con el DT en la última fecha y no volvió. Está libre.`,
    `${nombre} dejó ${from} sin club nuevo. "Donde me quieran", dijo en el grupo de la liga.`,
  ]);
}

/** Con nombre en la liga: sus movimientos merecen noticia. */
function isNotable(p: WorldPlayer): boolean {
  return p.level >= 66 || (p.timesFaced ?? 0) >= 3 || p.prestige >= 70;
}

/**
 * Los campeones de la temporada que cerró, por nombre de club, con su título:
 * en la divisional del club, el que ganó la Copa de Oro (si no fue el club);
 * en las vecinas (las que tienen plantel), el primero de su tabla simulada.
 */
function campeonesDelMundo(state: GameState): Map<string, string> {
  const out = new Map<string, string>();
  const oro = state.playoffs?.champions.oro;
  if (oro && oro !== 'club') {
    const r = state.rivals.find((x) => x.id === oro);
    if (r) out.set(r.name, tituloDeDivision(state.divisionId, state.seasonNumber));
  }
  for (const divisionId of rosterDivisionIds(state.divisionId)) {
    if (divisionId === state.divisionId) continue;
    const top = divisionStandings(state.world, divisionId, state.seasonLength + 1, state.seasonNumber)[0];
    if (top && top.wins > 0) out.set(top.name, tituloDeDivision(divisionId, state.seasonNumber));
  }
  return out;
}

/**
 * La temporada que cerró, en la trayectoria de cada persona del mundo (dic
 * 2026). Los partidos y puntos contra nosotros salen de los informes (la
 * planilla de ellos); el resto de su temporada se estima de su nivel, de su
 * lugar en el plantel y de lo que suele estar (determinista: no corre el
 * azar del verano). El campeón le suma el título a todo su plantel.
 */
function anotarTemporadaDelMundo(state: GameState, pool: WorldPlayer[]): void {
  const season = state.seasonNumber;
  const clubes = state.world.clubs.filter((c) => !c.isUser).map((c) => c.name);
  darTrayectoria(pool, clubes, season);
  const campeones = campeonesDelMundo(state);
  // Lo que cada uno nos hizo esta temporada, y cuántas veces jugamos contra su club.
  const contra = new Map<string, { pj: number; pts: number }>();
  const crucesCon = new Map<string, number>();
  for (const m of state.history) {
    if (m.forfeit) continue;
    crucesCon.set(m.rivalName, (crucesCon.get(m.rivalName) ?? 0) + 1);
    for (const l of m.rivalBox ?? []) {
      const c = contra.get(l.playerId) ?? { pj: 0, pts: 0 };
      contra.set(l.playerId, { pj: c.pj + 1, pts: c.pts + l.points });
    }
  }
  const porClub = new Map<string, WorldPlayer[]>();
  for (const p of pool) if (p.clubName) porClub.set(p.clubName, [...(porClub.get(p.clubName) ?? []), p]);
  for (const [clubName, plantel] of porClub) {
    const team = state.world.teams.find((t) => t.name === clubName && t.clubId !== USER_CLUB_ID);
    const entry = team ? state.world.entries.find((e) => e.teamId === team.id && e.status === 'activa') : undefined;
    const division = entry ? state.world.divisions.find((d) => d.id === entry.divisionId) : undefined;
    // Un club que esta temporada no jugó en el mundo con plantel: no hay qué anotar.
    if (!team || !entry || !division) continue;
    const fechas = Math.max(0, state.world.entries.filter((e) => e.divisionId === entry.divisionId && e.status === 'activa').length - 1);
    const otrasFechas = Math.max(0, fechas - (crucesCon.get(clubName) ?? 0));
    const titulo = campeones.get(clubName);
    [...plantel]
      .sort((a, b) => b.level - a.level)
      .forEach((p, rank) => {
        const t = tramoAbierto(p.trayectoria);
        if (!t || t.club !== clubName) return;
        const e = estimarTemporada(p.level, rank, otrasFechas, attendChance(p, division, division.gameTimes[0]), `temp_${p.id}_${season}`);
        const real = contra.get(p.id) ?? { pj: 0, pts: 0 };
        sumarTemporada(t, e.pj + real.pj, e.pts + real.pts);
        sumarContraNosotros(t, real.pj, real.pts);
        if (titulo) sumarTitulo(t, titulo);
      });
  }
}

/**
 * El verano del mundo (Sprint 5): entre temporada y temporada las personas
 * siguen su vida — envejecen, mejoran o decaen, se retiran, cambian de club o
 * quedan libres. La rotación anual queda en ~10-20% del pool, con noticias
 * solo para los nombres que el usuario puede reconocer. Corre en
 * startPreseason, ANTES de armar el mercado: los libres de acá son fichables.
 */
export function evolveWorldOffseason(state: GameState, rng: Rng, titulosDeLaCasa: readonly string[] = []): OffseasonWorldResult {
  const finishedSeason = state.seasonNumber;
  const pool: WorldPlayer[] = structuredClone(state.world.players ?? []);
  const news: string[] = [];
  const freeAgents: { player: WorldPlayer; fromClub: string }[] = [];

  // Saves de antes de la persistencia: el club de cada uno se rescata de su
  // ficha de la temporada que cerró, y desde acá la persona queda anclada.
  const teamClub = new Map<string, string>();
  for (const t of state.world.teams) {
    const club = state.world.clubs.find((c) => c.id === t.clubId);
    if (club && !club.isUser) teamClub.set(t.id, club.name);
  }
  for (const p of pool) {
    if (p.clubName !== undefined) continue;
    const reg = state.world.registrations.find((r) => r.playerId === p.id && r.status === 'activa');
    const clubName = reg ? teamClub.get(reg.teamId) : undefined;
    if (clubName) {
      p.clubName = clubName;
      p.joinedSeason = p.joinedSeason ?? finishedSeason;
    }
  }

  // La temporada que cerró queda en la trayectoria de cada uno (dic 2026):
  // partidos y puntos (los de contra nosotros, de los informes; el resto,
  // estimados) y el título del que salió campeón. Antes de los pases.
  anotarTemporadaDelMundo(state, pool);

  const clubNames = [...new Set(pool.map((p) => p.clubName).filter((n): n is string => !!n))];
  const survivors: WorldPlayer[] = [];
  // El que llega a un club no puede llamarse (de nombre o de apellido) como
  // uno que ya está ahí (nov 2026): la cancha y el relato nombran en corto.
  // Se mira el pool tal como va quedando; si ningún club le cabe, va a
  // cualquiera, como antes.
  const destinoPara = (p: { firstName: string; lastName: string }, opciones: string[]): string => {
    const caben = opciones.filter(
      (club) => !pool.some((q) => q !== p && q.clubName === club && (q.firstName === p.firstName || q.lastName === p.lastName)) &&
        !survivors.some((q) => q !== p && q.clubName === club && (q.firstName === p.firstName || q.lastName === p.lastName))
    );
    return rng.pick(caben.length > 0 ? caben : opciones);
  };

  for (const p of pool) {
    p.injuryWeeks = 0;
    p.age += 1;
    // La curva de la edad: los pibes crecen, los grandes aguantan lo que pueden.
    if (p.age <= 24) p.level = levelClamp(p.level + rng.int(0, 4));
    else if (p.age <= 29) p.level = levelClamp(p.level + rng.int(-1, 2));
    else if (p.age <= 33) p.level = levelClamp(p.level + rng.int(-3, 1));
    else p.level = levelClamp(p.level - rng.int(1, 5));
    p.prestige = Math.max(10, Math.min(90, Math.round(p.prestige * 0.7 + p.level * 0.3)));

    // Retiros: la edad no perdona, y al que ya no rinde se le nota.
    const retireChance = p.age >= 40 ? 1 : p.age >= 36 ? 0.4 : p.age >= 33 && p.level < 48 ? 0.25 : 0;
    if (retireChance > 0 && rng.chance(retireChance)) {
      if (isNotable(p) && p.clubName) news.push(noticiaDeRetiro(p));
      continue;
    }

    // El libre que nadie fichó el verano pasado se acomoda solo, sin ruido.
    if (p.clubName === undefined) {
      if (clubNames.length > 0) {
        p.clubName = destinoPara(p, clubNames);
        p.joinedSeason = finishedSeason + 1;
        if (p.trayectoria) abrirTramo(p.trayectoria, p.clubName, finishedSeason + 1);
      }
      survivors.push(p);
      continue;
    }

    // Pases y agentes libres: la rotación que hace que la T3 no sea la T1.
    const roll = rng.range(0, 1);
    if (roll < 0.04) {
      freeAgents.push({ player: p, fromClub: p.clubName });
      if (isNotable(p)) news.push(noticiaDeLibre(p, p.clubName));
      p.clubName = undefined;
      cerrarTramo(p.trayectoria, finishedSeason);
      survivors.push(p);
      continue;
    }
    if (roll < 0.13 && clubNames.length > 1) {
      const from = p.clubName;
      const dest = destinoPara(p, clubNames.filter((n) => n !== from));
      p.clubName = dest;
      p.joinedSeason = finishedSeason + 1;
      if (p.trayectoria) abrirTramo(p.trayectoria, dest, finishedSeason + 1);
      if (isNotable(p)) news.push(noticiaDePase(p, from, dest));
      survivors.push(p);
      continue;
    }
    survivors.push(p);
  }

  // Los que se fueron del club del usuario no se evaporan: emigran al mundo,
  // y más de uno te lo vas a volver a cruzar con otra camiseta.
  for (const ex of state.players.filter((x) => x.leftClub)) {
    const wpId = `wp_x_${ex.id}`;
    if (survivors.some((p) => p.id === wpId)) continue;
    // El que se fue a un club con nombre (el DT de enfrente lo tentó) juega
    // ahí, sin sorteo: el evento lo prometió.
    const prometido = ex.seFueA && clubNames.includes(ex.seFueA) ? ex.seFueA : null;
    if (ex.age + 1 >= 35 || clubNames.length === 0 || (!prometido && !rng.chance(0.6))) continue;
    const parts = ex.name.trim().split(' ');
    const lastName = parts.pop() ?? ex.name;
    const firstName = parts.join(' ') || lastName;
    const dest = prometido ?? destinoPara({ firstName, lastName }, clubNames);
    // Se lleva su carrera: lo de antes, el tramo en el club (cerrado al irse)
    // y el club nuevo.
    const trayectoria = trayectoriaDeJugador(ex, state.club.name).reverse();
    const ultimoEnElClub = [...trayectoria].reverse().find((t) => t.tuClub);
    if (ultimoEnElClub && (ultimoEnElClub.hasta ?? finishedSeason) >= finishedSeason) for (const t of titulosDeLaCasa) sumarTitulo(ultimoEnElClub, t);
    abrirTramo(trayectoria, dest, finishedSeason + 1);
    survivors.push({
      id: wpId,
      firstName,
      lastName,
      age: ex.age + 1,
      position: ex.position,
      secondaryPositions: [],
      level: levelClamp(ex.technique),
      personality: ex.personality,
      commitment: ex.commitment,
      reliability: Math.max(40, Math.min(95, ex.commitment)),
      prestige: Math.max(10, Math.min(90, ex.technique + rng.int(-10, 10))),
      availability: genAvailability(ex.commitment, ex.commitment, rng),
      injuryWeeks: 0,
      clubName: dest,
      joinedSeason: finishedSeason + 1,
      timesFaced: 0,
      exUserClub: true,
      trayectoria,
    });
    news.push(
      prometido
        ? `${ex.name} arranca la temporada con la camiseta de ${dest}, como avisó cuando se fue. Ya está en la planilla de ellos.`
        : `${ex.name}, que se fue del club, apareció con la camiseta de ${dest}. El básquet es un pañuelo.`
    );
  }

  // Los libres del mercado: mejor los reconocibles, y no más de un puñado.
  freeAgents.sort((a, b) => (isNotable(b.player) ? 1 : 0) - (isNotable(a.player) ? 1 : 0) || b.player.level - a.player.level);

  return {
    players: survivors,
    playerSeq: state.world.playerSeq ?? 1,
    freeAgents: freeAgents.slice(0, 6),
    news: news.slice(0, 6),
  };
}

export interface DivStandingRow {
  teamId: string;
  name: string;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
}

/**
 * Tabla simulada de una divisional que el usuario NO juega. Determinista por
 * temporada: arma un round-robin (método del círculo) y resuelve solo las
 * fechas ya jugadas (hasta upToWeek-1). No toca state.standings ni los playoffs.
 */
export function divisionStandings(
  world: WorldState,
  divisionId: string,
  upToWeek: number,
  seasonNumber: number
): DivStandingRow[] {
  const teams = world.entries
    .filter((e) => e.divisionId === divisionId && e.status === 'activa')
    .map((e) => world.teams.find((t) => t.id === e.teamId))
    .filter((t): t is Team => !!t);
  const strengthOf = (id: string) => {
    const t = teams.find((x) => x.id === id)!;
    return world.clubs.find((c) => c.id === t.clubId)?.sportPrestige ?? 50;
  };
  const rows: Record<string, DivStandingRow> = {};
  for (const t of teams) {
    rows[t.id] = { teamId: t.id, name: t.name, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 };
  }
  const n = teams.length;
  if (n >= 2) {
    const rng = new Rng(seedFromString(`div_${divisionId}_s${seasonNumber}`));
    const arr = teams.map((t) => t.id);
    for (let r = 0; r < n - 1 && r + 1 < upToWeek; r++) {
      for (let i = 0; i < n / 2; i++) {
        const homeId = arr[i];
        const awayId = arr[n - 1 - i];
        const sa = strengthOf(homeId);
        const sb = strengthOf(awayId);
        const homeWins = rng.chance(sa ** 2 / (sa ** 2 + sb ** 2));
        const winScore = rng.int(...BALANCE.world.rivalWinScore);
        const loseScore = winScore - rng.int(...BALANCE.world.rivalMargin);
        const w = homeWins ? rows[homeId] : rows[awayId];
        const l = homeWins ? rows[awayId] : rows[homeId];
        w.wins += 1;
        l.losses += 1;
        w.pointsFor += winScore;
        w.pointsAgainst += loseScore;
        l.pointsFor += loseScore;
        l.pointsAgainst += winScore;
      }
      arr.splice(1, 0, arr.splice(n - 1, 1)[0]); // rotar dejando fijo arr[0]
    }
  }
  return Object.values(rows).sort(
    (a, b) => b.wins - a.wins || b.pointsFor - b.pointsAgainst - (a.pointsFor - a.pointsAgainst)
  );
}

/** Agrega al fixture un cruce de copa (playoffs) en la semana dada. */
export function addCupFixture(
  state: GameState,
  opts: { id: string; week: number; homeLegacyId: string; awayLegacyId: string; label: string }
): void {
  const world = state.world;
  const division = world.divisions.find((d) => d.id === state.divisionId)!;
  const homeTeam = opts.homeLegacyId === 'club' ? userTeam(world) : teamByLegacyRival(world, opts.homeLegacyId);
  const awayTeam = opts.awayLegacyId === 'club' ? userTeam(world) : teamByLegacyRival(world, opts.awayLegacyId);
  if (!homeTeam || !awayTeam) return;
  const isUserMatch = opts.homeLegacyId === 'club' || opts.awayLegacyId === 'club';
  world.fixtures.push({
    id: opts.id,
    seasonId: world.season.id,
    leagueId: division.leagueId,
    divisionId: state.divisionId,
    week: opts.week,
    date: fixtureDate(world.season.year, opts.week, division.gameDay),
    // Si la asamblea corrió el horario, los playoffs también.
    time: horariosVigentes(world, division)[opts.week % division.gameTimes.length],
    homeTeamId: homeTeam.id,
    awayTeamId: awayTeam.id,
    venueId: homeTeam.venueId,
    status: 'programado',
    isUserMatch,
    label: opts.label,
  });
}

// ---------- Disponibilidad y convocatoria rival ----------

/**
 * El finde el laburo no manda: el que "solo llega a los de 22:00" lo dice por
 * el turno de la semana, y un partido de sábado a la tarde o domingo de
 * mañana no le pisa nada. Vale para las dos capas (mundo y plantel propio).
 */
export function timeMattersOn(day: WeekDay): boolean {
  return day !== 'sábado' && day !== 'domingo';
}

/**
 * Si el horario del partido le pisa el turno: sólo cuenta en día de semana y
 * cuando el partido no es a la hora a la que llega. Al de "solo llega a los de
 * 22:00" un partido de las 22:00 no le pisa nada.
 */
export function timeClashes(p: WorldPlayer, day: WeekDay, time: string): boolean {
  return timeMattersOn(day) && !llegaALaHora(p.availability.onlyTimes, time);
}

/** "HH:MM" en minutos desde la medianoche. */
function minutosDelDia(hora: string): number {
  const [h, m] = hora.split(':').map((x) => parseInt(x, 10));
  return (h || 0) * 60 + (m || 0);
}

/**
 * ¿Llega al partido de esta hora el que "solo llega a los de 22:00"? Llega a
 * esa hora o a cualquiera más tarde (dic 2026: era igualdad exacta, y el de
 * las 23:00 también le "pisaba" el turno). Sin restricción, llega siempre.
 */
export function llegaALaHora(onlyTimes: readonly string[], time: string): boolean {
  if (onlyTimes.length === 0) return true;
  const t = minutosDelDia(time);
  return onlyTimes.some((desde) => t >= minutosDelDia(desde));
}

/**
 * Los horarios de una divisional a los que llegaría para el segundo tiempo el
 * que "solo llega a los de 22:00" (el plantel propio: `Player.agenda`). Es la
 * misma regla que aplica la convocatoria (`callup.ts`): el turno sólo pisa en
 * día de semana. Dic 2026: la oferta de ligas avisaba "Llegarían tarde a los
 * de 10:00 y 11:30" para la liga de los domingos, donde nadie llega tarde por
 * el laburo.
 */
export function horariosQueLePisan(onlyTimes: readonly string[], day: WeekDay, times: readonly string[]): string[] {
  if (!timeMattersOn(day) || onlyTimes.length === 0) return [];
  return times.filter((t) => !llegaALaHora(onlyTimes, t));
}

/** Probabilidad de que un jugador del mundo esté para un partido dado. */
export function attendChance(p: WorldPlayer, division: Division, time: string): number {
  if (p.injuryWeeks > 0) return 0;
  let c = p.availability.baseChance;
  if (p.availability.blockedDays.includes(division.gameDay)) c *= 0.15;
  if (timeClashes(p, division.gameDay, time)) c *= 0.35;
  if (p.availability.distanceKm > 50) c *= 0.5;
  return Math.max(0.02, Math.min(0.98, c));
}

/**
 * Motivo legible por el que un jugador puede faltar. Mira el partido de verdad:
 * el horario sólo es motivo si se lo pisa (antes la previa decía "solo llega a
 * los de 22:00" de la figura que faltaba a un partido de las 22:00).
 */
function absenceReason(p: WorldPlayer, division: Division, time: string): string {
  if (p.injuryWeeks > 0) return 'lesionado';
  if (p.availability.distanceKm > 50) return `vive en ${p.availability.residence}`;
  if (p.availability.blockedDays.includes(division.gameDay)) return `los ${dayLabel(division.gameDay)} no puede`;
  if (timeClashes(p, division.gameDay, time)) return `solo llega a los de ${p.availability.onlyTimes.join(' o ')} en adelante`;
  if (p.availability.baseChance < 0.6) return 'poco confiable';
  return 'compromiso de último momento';
}

export interface RivalMatchday {
  presentIds: string[];
  presentCount: number;
  /** Multiplicador de la fuerza rival según quiénes vinieron (0.85–1.06). */
  mod: number;
  notes: string[];
}

/** Sortea la convocatoria del rival de la semana: quiénes vienen y cuánto pesa. */
export function rollRivalMatchday(state: GameState, rivalLegacyId: string, rng: Rng): RivalMatchday {
  const world = state.world;
  const team = teamByLegacyRival(world, rivalLegacyId);
  const division = team ? divisionOfTeam(world, team.id) : undefined;
  if (!team || !division) return { presentIds: [], presentCount: 0, mod: 1, notes: [] };

  const fixture = userFixtureOfWeek(world, state.week);
  const time = fixture?.time ?? division.gameTimes[0];
  const roster = teamRoster(world, team.id).sort((a, b) => b.level - a.level);
  if (roster.length === 0) return { presentIds: [], presentCount: 0, mod: 1, notes: [] };

  let present = roster.filter((p) => rng.chance(attendChance(p, division, time)));

  // El momento del mundo golpea parejo: si juega la Selección o hay paro, al
  // rival también se le baja gente — mismo motivo, misma semana, otra camiseta.
  const notes: string[] = [];
  const moment = momentById(state.weekMoment?.id);
  const momentOutIds = new Set<string>();
  if (moment) {
    let momentOut = 0;
    present = present.filter((p) => {
      if (momentOut >= BALANCE.moments.rivalMaxExtraOut) return true;
      if (rng.chance(moment.rivalChance(p) * BALANCE.moments.rivalChanceFactor)) {
        momentOut += 1;
        momentOutIds.add(p.id);
        return false;
      }
      return true;
    });
    if (momentOut > 0) notes.push(moment.rivalNote(momentOut));
  }

  const absent = roster.filter((p) => !present.some((x) => x.id === p.id));

  // Si no juntan cinco, rascan gente a último momento.
  while (present.length < 5 && absent.length > 0) {
    const p = absent.pop()!;
    present.push(p);
    notes.push(`${worldPlayerName(p)} apareció a último momento para que llegaran a cinco.`);
  }

  const topAvg = (list: WorldPlayer[]) => {
    const top = [...list].sort((a, b) => b.level - a.level).slice(0, 8);
    return top.length ? top.reduce((t, p) => t + p.level, 0) / top.length : 1;
  };
  // El recentrado compensa que los planteles con arquetipos se degradan menos
  // al faltar gente (ver BALANCE.world.rivalModRecenter).
  let mod = Math.max(0.85, Math.min(1.05, (topAvg(present) / topAvg(roster)) * BALANCE.world.rivalModRecenter));

  const star = roster[0];
  if (!present.some((p) => p.id === star.id)) {
    // Si se lo llevó el momento de la semana, el motivo es ése y no el de siempre.
    const reason =
      moment && momentOutIds.has(star.id)
        ? `${tituloEnFrase(moment)}: también le tocó a él`
        : absenceReason(star, division, time);
    notes.unshift(`No vino su figura, ${worldPlayerName(star)} (${reason}).`);
  }
  // Es el rival el que llega corto: sin el sujeto, la nota se leía como nuestra.
  if (present.length <= 6) {
    const rivalName = world.clubs.find((c) => c.id === team.clubId)?.name ?? 'El rival';
    notes.push(`${rivalName} llega corto: ${present.length} jugadores en su planilla.`);
  }
  const interiorGuest = present.find((p) => p.availability.distanceKm > 50 && p.level >= star.level - 6);
  if (interiorGuest) {
    notes.push(`${worldPlayerName(interiorGuest)} justo está en la ciudad y refuerza al rival.`);
    mod = Math.min(1.06, mod + 0.03);
  }

  return { presentIds: present.map((p) => p.id), presentCount: present.length, mod, notes };
}

// (El scouting del próximo rival vive en src/game/scouting.ts, con niveles de
// conocimiento e incertidumbre.)
