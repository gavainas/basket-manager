import { describe, expect, it } from 'vitest';
import { CLUB_COLORS, DIVISION_SEEDS, DIVISIONS, WORLD_DIVISION_IDS } from '../src/data/worldData';
import { createNewGame } from '../src/game/week';
import { closePreseason, inscriptionOffer, startPreseason, startSeasonFromPreseason } from '../src/game/preseason';
import type { GameState } from '../src/game/types';
import { Rng } from '../src/game/rng';
import { buildWorld, coloresSinChoque, nombresReservados, rollRivalMatchday, teamByLegacyRival, teamRoster, userFixtureOfWeek, worldPlayerName } from '../src/game/world';
import { jugarTemporada, partidaNueva } from './jugar';

/** Total de equipos del mundo (todas las divisionales) + el club del usuario. */
const TOTAL_TEAMS = WORLD_DIVISION_IDS.reduce((n, id) => n + DIVISION_SEEDS[id].length, 0) + 1;

/**
 * Invariantes del mundo, portadas del harness `npm run sim:ligas`: tienen que
 * valer en cualquier momento de cualquier partida.
 */
function auditarMundo(s: GameState, label: string): string[] {
  const problems: string[] = [];
  const check = (cond: boolean, msg: string) => {
    if (!cond) problems.push(`${label}: ${msg}`);
  };
  const divisions = s.worldDivisions ?? {};
  const total = Object.values(divisions).reduce((n, teams) => n + teams.length, 0) + s.rivals.length + 1;
  check(total === TOTAL_TEAMS, `el mundo tiene ${total} equipos y deberían ser ${TOTAL_TEAMS}`);
  check(!divisions[s.divisionId], `la divisional del club (${s.divisionId}) también figura en el mundo`);
  for (const id of WORLD_DIVISION_IDS) {
    if (id === s.divisionId) continue;
    check(Array.isArray(divisions[id]), `falta la divisional ${id} en el mundo`);
  }
  const names = new Map<string, string>();
  const addName = (name: string, where: string) => {
    if (names.has(name)) problems.push(`${label}: "${name}" aparece en ${names.get(name)} y en ${where}`);
    names.set(name, where);
  };
  addName(s.club.name, 'el club del usuario');
  for (const r of s.rivals) addName(r.name, s.divisionId);
  for (const [id, teams] of Object.entries(divisions)) {
    check(new Set(teams.map((t) => t.id)).size === teams.length, `${id} tiene ids repetidos`);
    for (const t of teams) addName(t.name, id);
  }
  check(s.seasonLength === s.rivals.length, `${s.rivals.length} rivales pero ${s.seasonLength} fechas`);
  check(s.schedule.length === s.seasonLength, `el fixture tiene ${s.schedule.length} fechas y la temporada ${s.seasonLength}`);
  const rivalIds = new Set(s.rivals.map((r) => r.id));
  for (const id of s.schedule) check(rivalIds.has(id), `el fixture juega contra ${id}, que no está en la liga`);
  check(s.standings.length === s.rivals.length + 1, `la tabla tiene ${s.standings.length} filas y la divisional ${s.rivals.length + 1} equipos`);
  const people = new Set<string>();
  // Un rival no se llama igual que uno de los nuestros (ni que uno del
  // catálogo, ni que un recluta): el relato nombra sin apellido de club.
  const reservados = nombresReservados(s);
  for (const p of s.world.players ?? []) {
    if (people.has(p.id)) problems.push(`${label}: la persona ${p.id} está dos veces en el mundo`);
    people.add(p.id);
    const name = worldPlayerName(p);
    // El que se fue del club y emigró al mundo es la misma persona, no un homónimo.
    if (reservados.has(name) && !p.exUserClub) problems.push(`${label}: ${name} (${p.clubName}) se llama igual que alguien del club`);
  }
  return problems;
}

/** La caja se rellena a propósito: acá se mide la pirámide, no la economía. */
const financiar = (s: GameState): GameState => ({ ...s, club: { ...s.club, money: Math.max(s.club.money, 3000) } });

describe('el mundo y la pirámide', () => {
  it('la partida nueva arranca con el mundo completo y consistente', () => {
    const s = partidaNueva(4000);
    expect(auditarMundo(s, 'inicio')).toEqual([]);
    expect(DIVISIONS.find((d) => d.id === s.divisionId)).toBeDefined();
    expect(s.world.clubs.length).toBeGreaterThan(0);
    expect(s.world.players.length).toBeGreaterThan(0);
  });

  it('ningún rival se llama igual que uno de los nuestros, en ninguna semilla', () => {
    // Antes pasaba una de cada cuatro partidas: "Facundo Silva · banco" en la
    // planilla de Bohemios, con nuestro Facundo Silva de figura esa fecha.
    for (const seed of [1, 7, 11, 21, 4000, 9000]) {
      const s = partidaNueva(seed);
      const nuestros = new Set(s.players.map((p) => p.name));
      const repetidos = s.world.players.map(worldPlayerName).filter((n) => nuestros.has(n));
      expect(repetidos, `semilla ${seed}`).toEqual([]);
      // Y tampoco dos personas del mundo con el mismo nombre en clubes
      // distintos: si una queda libre y firma con vos, la otra sigue jugando
      // en contra con tu mismo nombre en la planilla.
      const nombres = s.world.players.map(worldPlayerName);
      const homonimos = nombres.filter((n, i) => nombres.indexOf(n) !== i);
      expect(homonimos, `semilla ${seed}`).toEqual([]);
    }
  });

  it('tres temporadas seguidas quedándose en su liga: el mundo cierra en cada arranque', () => {
    let s = partidaNueva(4000);
    const problems: string[] = [];
    for (let n = 0; n < 3; n++) {
      s = jugarTemporada(financiar(s));
      expect(s.phase).toBe('seasonEnd');
      s = startSeasonFromPreseason(closePreseason(startPreseason(s)));
      problems.push(...auditarMundo(s, `arranque de la temporada ${s.seasonNumber}`));
    }
    expect(problems).toEqual([]);
    expect(s.seasonNumber).toBe(4);
  });

  it('cambiar de liga cada verano deja fechas, tabla y fixture consistentes', () => {
    let s = partidaNueva(9000);
    const problems: string[] = [];
    const visitadas = new Set<string>();
    for (let n = 0; n < 3; n++) {
      s = jugarTemporada(financiar(s));
      s = startPreseason(s);
      const options = inscriptionOffer(s).filter((o) => !o.locked);
      const chosen = options[(n + 1) % options.length].divisionId;
      s = { ...s, preseason: { ...s.preseason!, chosenDivisionId: chosen } };
      s = startSeasonFromPreseason(closePreseason(s));
      expect(s.divisionId).toBe(chosen);
      visitadas.add(chosen);
      problems.push(...auditarMundo(s, `temporada ${s.seasonNumber} en ${chosen}`));
    }
    expect(problems).toEqual([]);
    expect(visitadas.size).toBeGreaterThanOrEqual(2);
  });
});

/**
 * Los planteles del mundo, equipo por equipo: dos del mismo equipo que
 * comparten apellido (o nombre) se confunden en la cancha y en el relato,
 * que los nombra en corto (nov 2026: Unión Vecinal salía con "Alejo Barrios",
 * "Alejo Píriz", "Alejo Pereyra" y "Néstor Píriz" en el quinteto, y la cancha
 * decía "PÍRIZ" dos veces).
 */
function repetidosPorEquipo(s: GameState): string[] {
  const out: string[] = [];
  for (const t of s.world.teams) {
    const roster = teamRoster(s.world, t.id).filter((p) => !p.exUserClub);
    for (const campo of ['lastName', 'firstName'] as const) {
      const vistos = new Set<string>();
      for (const p of roster) {
        if (vistos.has(p[campo])) out.push(`${t.name}: dos ${p[campo]}`);
        vistos.add(p[campo]);
      }
    }
  }
  return out;
}

describe('nadie se confunde con un compañero (nov 2026)', () => {
  it('en ningún equipo del mundo se repite un apellido ni un nombre, al arrancar', () => {
    for (const seed of [1, 7, 11, 21, 4000, 9000]) {
      expect(repetidosPorEquipo(partidaNueva(seed)), `semilla ${seed}`).toEqual([]);
    }
  });

  it('ni después de dos veranos de pases, retiros y juveniles', () => {
    let s = partidaNueva(4000);
    for (let n = 0; n < 2; n++) {
      s = jugarTemporada(financiar(s));
      s = startSeasonFromPreseason(closePreseason(startPreseason(s)));
      expect(repetidosPorEquipo(s), `temporada ${s.seasonNumber}`).toEqual([]);
    }
  });
});

describe('el motivo de la figura rival que falta (dic 2026)', () => {
  /** Arma la previa del rival de la fecha 1 con la figura forzada a faltar. */
  function previaSinFigura(seed: number, preparar: (s: GameState) => void): string[] {
    const s = structuredClone(partidaNueva(seed));
    s.weekMoment = undefined;
    const rivalId = s.schedule[0];
    const team = teamByLegacyRival(s.world, rivalId)!;
    const roster = teamRoster(s.world, team.id).sort((a, b) => b.level - a.level);
    const star = roster[0];
    star.injuryWeeks = 0;
    star.availability.distanceKm = 5;
    star.availability.blockedDays = [];
    star.availability.baseChance = 0; // attendChance lo deja en 0.02: falta casi seguro
    preparar(s);
    for (let i = 0; i < 30; i++) {
      const notes = rollRivalMatchday(s, rivalId, new Rng(seed * 100 + i)).notes;
      if (notes[0]?.startsWith('No vino su figura')) return notes;
    }
    throw new Error('la figura no faltó nunca');
  }

  it('no dice "solo llega a los de 22:00" de un partido a las 22:00', () => {
    for (const seed of [3, 11, 27]) {
      const notes = previaSinFigura(seed, (s) => {
        const fixture = userFixtureOfWeek(s.world, s.week)!;
        const team = teamByLegacyRival(s.world, s.schedule[0])!;
        const star = teamRoster(s.world, team.id).sort((a, b) => b.level - a.level)[0];
        star.availability.onlyTimes = [fixture.time];
      });
      expect(notes[0]).not.toContain('solo llega');
    }
  });

  it('si la Selección se lo llevó, el motivo es la Selección', () => {
    const s0 = partidaNueva(5);
    let visto = false;
    for (let seed = 1; seed < 60 && !visto; seed++) {
      const s = structuredClone(s0);
      s.weekMoment = { id: 'seleccion', title: 'Juega la Selección', text: '', day: 'lunes' };
      const rivalId = s.schedule[0];
      const team = teamByLegacyRival(s.world, rivalId)!;
      for (const p of teamRoster(s.world, team.id)) {
        p.injuryWeeks = 0;
        p.availability = { ...p.availability, baseChance: 0.98, blockedDays: [], onlyTimes: [], distanceKm: 5 };
      }
      const notes = rollRivalMatchday(s, rivalId, new Rng(seed)).notes;
      if (notes[0]?.startsWith('No vino su figura')) {
        visto = true;
        expect(notes[0]).toContain('juega la Selección: también le tocó a él');
      }
    }
    expect(visto).toBe(true);
  });
});

describe('ningún rival se viste como el club (P1-16, dic 2026)', () => {
  it('con cualquiera de los diez pares, ningún club del mundo tiene el mismo color de campo ni el par al revés', () => {
    for (const par of CLUB_COLORS) {
      for (const seed of [1, 2, 3]) {
        const s = createNewGame(seed);
        s.club.colors = par;
        s.world = buildWorld(s, new Rng(seed));
        for (const c of s.world.clubs) {
          if (c.isUser) {
            expect(c.colors).toEqual(par);
            continue;
          }
          expect(c.colors[0].toLowerCase(), `${c.name} contra ${par.join('/')}`).not.toBe(par[0].toLowerCase());
          expect(c.colors[0] === par[1] && c.colors[1] === par[0], `${c.name} al revés`).toBe(false);
        }
      }
    }
  });

  it('el que no choca se queda con sus colores de siempre', () => {
    const s = createNewGame(4);
    s.club.colors = CLUB_COLORS[0];
    s.world = buildWorld(s, new Rng(4));
    const otros = s.world.clubs.filter((c) => !c.isUser);
    expect(otros.some((c) => c.colors[0] !== CLUB_COLORS[0][0])).toBe(true);
    expect(coloresSinChoque(CLUB_COLORS[2], CLUB_COLORS[0])).toEqual(CLUB_COLORS[2]);
    expect(coloresSinChoque(CLUB_COLORS[0], CLUB_COLORS[0])).not.toEqual(CLUB_COLORS[0]);
  });
});

describe('la agenda dice que el turno es entre semana (dic 2026)', () => {
  it('el que sólo llega a las 22:00 no queda "sin poder" un domingo a la mañana', async () => {
    // Con la Liga del Comercio (domingos 10:00) el mercado decía "Puede los
    // domingos, nuestro día de partido" al lado de "Por el trabajo solo llega
    // a los partidos de 22:00": el motor sólo mira el horario entre semana.
    const { genAvailability, horariosQueLePisan } = await import('../src/game/world');
    let conTurno = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const a = genAvailability(60, 60, new Rng(seed));
      if (a.onlyTimes.length === 0) continue;
      conTurno += 1;
      // Dic 2026: llega a los de las 22:00 y a los más tarde (la nota lo dice).
      expect(a.notes).toContain('Por el trabajo, entre semana solo llega a los partidos de las 22:00 en adelante.');
      expect(horariosQueLePisan(a.onlyTimes, 'domingo', ['10:00', '11:30'])).toEqual([]);
      expect(horariosQueLePisan(a.onlyTimes, 'lunes', ['20:00', '22:00'])).toEqual(['20:00']);
    }
    expect(conTurno).toBeGreaterThan(0);
  });
});
