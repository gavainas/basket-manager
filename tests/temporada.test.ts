import { describe, expect, it } from 'vitest';
import { createRecruit } from '../src/data/recruits';
import { activePlayers } from '../src/game/match';
import { midSeasonObjectiveCheck, objectiveStatus } from '../src/game/objectives';
import { Rng } from '../src/game/rng';
import { fechaLabel } from '../src/game/timeline';
import type { GameState } from '../src/game/types';
import { jugarFecha, jugarTemporada, partidaNueva } from './jugar';

describe('los momentos memorables del partido', () => {
  const DEL_PARTIDO = /en la hora|Remontada|ganamos siendo|batacazo|paliza|espina/;

  it('cada fecha deja a lo sumo un momento memorable de partido, el que más pesa', () => {
    let momentosDePartido = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const inicio = partidaNueva(seed);
      const final = jugarTemporada({ ...inicio, club: { ...inicio.club, money: 3000 } });
      const porSemana = new Map<string, string[]>();
      for (const m of final.memorableMoments) {
        if (!DEL_PARTIDO.test(m)) continue;
        const semana = m.match(/^(Semana \d+|Semifinales|Finales):/)?.[1] ?? '?';
        porSemana.set(semana, [...(porSemana.get(semana) ?? []), m]);
      }
      for (const [semana, lista] of porSemana) {
        expect(lista, `semilla ${seed}, semana ${semana}: ${lista.join(' | ')}`).toHaveLength(1);
        momentosDePartido += 1;
      }
    }
    // Que el test mida algo: en ocho temporadas alguna fecha deja historia.
    expect(momentosDePartido).toBeGreaterThan(0);
  });

  it('en los playoffs el momento se anota como "Semifinales" o "Finales", no como "Semana 11"', () => {
    expect(fechaLabel({ week: 4, seasonLength: 9 })).toBe('Semana 4');
    expect(fechaLabel({ week: 10, seasonLength: 9 })).toBe('Semifinales');
    expect(fechaLabel({ week: 11, seasonLength: 9 })).toBe('Finales');
  });
});

describe('una temporada entera por el reducer', () => {
  // La caja se rellena a propósito: este test mide el flujo de la temporada
  // por el reducer y sus invariantes, no la economía (eso es `npm run sim`).
  // Sin gestión el club quiebra en ~10% de las temporadas, y cualquier cambio
  // en el motor mueve los partidos de esta semilla: con $3.000 el test no se
  // cae por una quiebra que no está midiendo.
  const inicio = partidaNueva(2026);
  const final = jugarTemporada({ ...inicio, club: { ...inicio.club, money: 3000 } });

  it('termina en el cierre de temporada, no en game over', () => {
    expect(final.phase).toBe('seasonEnd');
    expect(final.gameOverReason).toBeNull();
  });

  it('la tabla cierra: tantas victorias como derrotas, y el club jugó todas las fechas', () => {
    const wins = final.standings.reduce((n, r) => n + r.wins, 0);
    const losses = final.standings.reduce((n, r) => n + r.losses, 0);
    expect(wins).toBe(losses);
    const club = final.standings.find((r) => r.teamId === 'club')!;
    expect(club.wins + club.losses).toBe(final.seasonLength);
    expect(club.pointsFor).toBeGreaterThan(0);
    expect(club.pointsAgainst).toBeGreaterThan(0);
  });

  it('cada fecha de la fase regular quedó en la historia y nadie perdió por forfeit', () => {
    const regular = final.history.filter((m) => m.week <= final.seasonLength);
    expect(regular).toHaveLength(final.seasonLength);
    expect(regular.every((m) => !m.forfeit)).toBe(true);
    expect(regular.every((m) => m.scoreFor !== m.scoreAgainst)).toBe(true);
  });

  it('el fixture del mundo registra el resultado del club fecha a fecha', () => {
    const jugados = final.world.fixtures.filter((f) => f.isUserMatch && f.status === 'jugado');
    expect(jugados.length).toBeGreaterThanOrEqual(final.seasonLength);
  });

  it('el conteo del plantel es uno solo: los que no se fueron', () => {
    const enElPlantel = activePlayers(final.players).length;
    expect(enElPlantel).toBe(final.players.filter((p) => !p.leftClub).length);
    expect(final.playersLeftCount).toBe(final.players.filter((p) => p.leftClub).length);
    expect(enElPlantel).toBeGreaterThanOrEqual(5);
  });

  it('los atributos siguen siendo enteros entre 0 y 100 después de toda la temporada', () => {
    for (const p of final.players) {
      for (const k of ['physical', 'motivation', 'commitment', 'social', 'technique', 'confidence'] as const) {
        expect(Number.isInteger(p[k]), `${p.name}.${k} = ${p[k]}`).toBe(true);
        expect(p[k]).toBeGreaterThanOrEqual(0);
        expect(p[k]).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('la convocatoria', () => {
  it('cita sólo a jugadores del club, una vez cada uno, y siempre deja alguien para jugar', () => {
    let s = partidaNueva(31);
    for (let fecha = 0; fecha < 4; fecha++) {
      const antes = s;
      s = jugarFecha(s);
      const partido = s.history[s.history.length - 1];
      expect(partido.week).toBe(antes.week);
      expect(partido.forfeit).toBeFalsy();
    }
    // La lista de la última fecha jugada sigue en el estado hasta la próxima.
    const ids = s.callUp.map((e) => e.playerId);
    expect(new Set(ids).size).toBe(ids.length);
    const activos = new Set(activePlayers(s.players).map((p) => p.id));
    expect(ids.every((id) => activos.has(id))).toBe(true);
  });
});

describe('el azar con semilla', () => {
  it('la misma semilla da la misma temporada, resultado por resultado', () => {
    const a = jugarTemporada(partidaNueva(77));
    const b = jugarTemporada(partidaNueva(77));
    const marcador = (s: typeof a) => s.history.map((m) => `${m.week}:${m.scoreFor}-${m.scoreAgainst}`);
    expect(marcador(a)).toEqual(marcador(b));
    expect(a.club.money).toBe(b.club.money);
  });

  it('un recluta sale del RNG y del plantel, no de un contador del módulo', () => {
    const taken = ['Lucas Camejo', 'Emi Duarte'];
    const a = createRecruit(new Rng(9), { taken });
    createRecruit(new Rng(1)); // otro recluta en el medio no cambia al siguiente
    const b = createRecruit(new Rng(9), { taken });
    expect(b.id).toBe(a.id);
    expect(b.name).toBe(a.name);
    expect(taken).not.toContain(a.name);
  });

  it('semillas distintas dan temporadas distintas', () => {
    const a = jugarTemporada(partidaNueva(77));
    const b = jugarTemporada(partidaNueva(78));
    const marcador = (s: typeof a) => s.history.map((m) => `${m.scoreFor}-${m.scoreAgainst}`);
    expect(marcador(a)).not.toEqual(marcador(b));
  });
});

describe('la gesta con lo justo no se repite igual (nov 2026)', () => {
  it('con plantel corto toda la temporada, cada momento de "lo justo" se lee distinto', () => {
    let repetidas = 0;
    let gestas = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = partidaNueva(seed);
      // Siete en el plantel: cada fecha es "con lo justo".
      for (const p of s.players.slice(7)) p.leftClub = true;
      const fin = jugarTemporada(s);
      const m = fin.memorableMoments;
      repetidas += m.length - new Set(m.map((t) => t.replace(/^[^:]+: /, ''))).size;
      gestas += m.filter((t) => /con lo justo|ganamos siendo/.test(t)).length;
      expect(m.filter((t) => /ganamos siendo \d/.test(t)).length).toBeLessThanOrEqual(1);
      // Desde la tercera se cuenta ("la tercera ganada con lo justo"): un solo "otra vez".
      expect(m.filter((t) => /otra vez con lo justo/.test(t)).length).toBeLessThanOrEqual(1);
      // La historia del club y la crónica, tampoco (dic 2026: la Historia de
      // una T4 tenía tres "Gesta: victoria ante X con solo 7 jugadores.").
      const historia = fin.clubTimeline.filter((e) => e.kind === 'partido' && /gesta/i.test(e.text)).map((e) => e.text);
      expect(historia.filter((t) => /^Gesta: /.test(t)).length).toBeLessThanOrEqual(1);
      expect(historia.filter((t) => /^Otra gesta/.test(t)).length).toBeLessThanOrEqual(1);
      const cronica = fin.news.map((n) => n.text);
      expect(cronica.filter((t) => /^Gesta con lo justo/.test(t)).length).toBeLessThanOrEqual(1);
      expect(cronica.filter((t) => /^Otra vez con lo justo/.test(t)).length).toBeLessThanOrEqual(1);
      if (historia.length >= 3) expect(historia[2]).toMatch(/^La tercera gesta del año/);
      // Y el vestuario del informe: "Gesta para contar en el asado por años", una vez.
      const vestuario = fin.history.flatMap((h) => h.lockerRoom ?? []);
      expect(vestuario.filter((t) => /asado por años/.test(t)).length).toBeLessThanOrEqual(1);
      if (historia.length >= 2) expect(vestuario.some((t) => /^Otra vez \d y otra vez ganada/.test(t))).toBe(true);
      // Y la ficha de cada uno: dos gestas ante el mismo rival no dejan el mismo renglón.
      for (const p of fin.players) {
        const fichas = p.timeline.filter((e) => /gesta/.test(e.text)).map((e) => e.text);
        expect(new Set(fichas).size, `${p.name}: ${fichas.join(' | ')}`).toBe(fichas.length);
      }
    }
    expect(gestas).toBeGreaterThan(0);
    expect(repetidas).toBe(0);
  });
});

describe('el vestuario de la derrota con lo justo y de la paliza no se repite igual (dic 2026)', () => {
  it('en una temporada, ninguna variante sale de más mientras queden otras', () => {
    // Medido en 24 temporadas: "Con 7 no se podía más…" salía 31 veces de
    // más y "El vestuario quedó en silencio después de la paliza." 14.
    const CORTO = /no se podía más|piernas a la miseria|se miraron y nadie|Si somos \d/;
    const PALIZA = /silencio después de la paliza|Nadie habló en el vestuario|fue un velorio|canillas y nada más/;
    let vistos = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = partidaNueva(seed);
      for (const p of s.players.slice(7)) p.leftClub = true;
      const fin = jugarTemporada(s);
      const vestuario = fin.history.flatMap((h) => h.lockerRoom ?? []);
      for (const familia of [CORTO, PALIZA]) {
        const de = vestuario.filter((t) => familia.test(t));
        vistos += de.length;
        const veces = new Map<string, number>();
        for (const t of de) veces.set(t, (veces.get(t) ?? 0) + 1);
        expect(Math.max(0, ...veces.values()), de.join(' | ')).toBeLessThanOrEqual(Math.ceil(de.length / 4));
      }
    }
    expect(vistos).toBeGreaterThan(0);
  });
});

describe('"Salir campeones" es ganar la copa (dic 2026)', () => {
  const campeones = { id: 'position', label: 'Salir campeones', target: 1 };
  it('campeón de Oro desde el 3° puesto: cumplido; 1° que no ganó la copa: fallado', () => {
    const s = partidaNueva(3);
    const playoffs = { qualified: true, userCup: 'oro' as const, ties: [], champions: { oro: 'club' } };
    expect(objectiveStatus({ ...s, playoffs }, campeones, true)).toBe('cumplido');
    const otro = { ...playoffs, champions: { oro: s.rivals[0].id } };
    expect(objectiveStatus({ ...s, playoffs: otro }, campeones, true)).toBe('fallado');
  });
});

describe('"Ganar al menos N partidos" también viene flojo (dic 2026)', () => {
  const tres = { id: 'wins', label: 'Ganar al menos 3 partidos', target: 3 };
  const con = (s: GameState, wins: number, losses: number): GameState => ({
    ...s,
    week: wins + losses + 1,
    standings: s.standings.map((r) => (r.teamId === 'club' ? { ...r, wins, losses } : r)),
  });

  it('con 0-5 y tres por ganar en cuatro fechas está en riesgo, no "encaminado"', () => {
    const s = partidaNueva(3);
    expect(s.seasonLength).toBe(9);
    expect(objectiveStatus(con(s, 0, 1), tres, false)).toBe('en_curso');
    expect(objectiveStatus(con(s, 1, 4), tres, false)).toBe('en_curso');
    expect(objectiveStatus(con(s, 0, 5), tres, false)).toBe('en_riesgo');
    // Con la copa también cuenta (PR #62): 0-7 todavía puede llegar con las
    // dos fechas y la semifinal y la final; 0-9 ya no.
    expect(objectiveStatus(con(s, 0, 7), tres, false)).toBe('en_riesgo');
    expect(objectiveStatus(con(s, 0, 9), tres, false)).toBe('fallado');
    expect(objectiveStatus(con(s, 3, 2), tres, false)).toBe('cumplido');
  });

  it('una meta de 5 o más en 9 fechas no nace en riesgo con 0-0 (revisión del 20/12)', () => {
    const s = partidaNueva(3);
    for (const target of [5, 6, 7, 8]) {
      const meta = { id: 'wins', label: `Ganar al menos ${target} partidos`, target };
      expect(objectiveStatus(con(s, 0, 0), meta, false)).toBe('en_curso');
    }
    const cinco = { id: 'wins', label: 'Ganar al menos 5 partidos', target: 5 };
    // Al ritmo de la meta (2-1: faltan 3 en 6) sigue en curso; atrasado, no.
    expect(objectiveStatus(con(s, 2, 1), cinco, false)).toBe('en_curso');
    expect(objectiveStatus(con(s, 1, 4), cinco, false)).toBe('en_riesgo');
  });

  it('la visita de la fecha 5 lo nombra entre los que vienen flojos', () => {
    const s = con(partidaNueva(3), 0, 5);
    s.objectives = [tres];
    s.news = [];
    midSeasonObjectiveCheck(s);
    expect(s.news[0].text).toMatch(/Ganar al menos 3 partidos/);
    expect(s.news[0].text).not.toMatch(/encaminados/);
    expect(s.news[0].tone).toBe('bad');
  });
});

describe('empezar de cero desde el cierre (P0-01)', () => {
  it('volver al menú para elegir no crea un club: la partida queda guardada hasta elegir', async () => {
    const { gameReducer } = await import('../src/state/gameReducer');
    const final = jugarTemporada(partidaNueva(3));
    expect(gameReducer(final, { type: 'QUIT_TO_MENU', nueva: true })).toBeNull();
  });

  it('cada modalidad nueva respeta la dificultad elegida', async () => {
    const { gameReducer } = await import('../src/state/gameReducer');
    const directa = gameReducer(null, { type: 'NEW_GAME', difficulty: 'dificil' });
    const pretemporada = gameReducer(null, { type: 'NEW_GAME_PRESEASON', difficulty: 'dificil' });
    const carrera = gameReducer(null, { type: 'NEW_GAME_CAREER', difficulty: 'dificil', clubName: 'Club Prueba', colors: ['#123456', '#ffffff'] });
    for (const s of [directa, pretemporada, carrera]) expect(s?.absenceDifficulty).toBe('dificil');
  });
});

describe('el Día de la Madre pasa una vez por año (dic 2026)', () => {
  it('ni el Día de la Madre ni la final del Mundialito salen dos veces en la misma temporada', () => {
    let momentos = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const fin = jugarTemporada({ ...partidaNueva(seed), club: { ...partidaNueva(seed).club, money: 5000 } });
      const barrio = fin.news.filter((n) => n.tipo === 'barrio').map((n) => n.text);
      momentos += barrio.length;
      expect(barrio.filter((t) => t.startsWith('Día de la Madre:')).length, `semilla ${seed}`).toBeLessThanOrEqual(1);
      expect(barrio.filter((t) => t.startsWith('Final del Mundialito del barrio:')).length, `semilla ${seed}`).toBeLessThanOrEqual(1);
    }
    expect(momentos).toBeGreaterThan(0);
  }, 60000);
});

describe('el momento de la semana dice la franja del partido (dic 2026)', () => {
  it('con partido a la mañana, el clásico no es "a la tardecita" ni la Selección "a la noche"', async () => {
    // En la Liga del Comercio (domingos 10:00) el anuncio decía "Se juega el
    // domingo a la tardecita" y la gente faltaba igual a un partido de la mañana.
    const { momentById, partidoDeMañana, rollWeekMoment } = await import('../src/game/moments');
    const { userFixtureOfWeek } = await import('../src/game/world');
    const s = partidaNueva(5);
    expect(partidoDeMañana(s)).toBe(false);
    userFixtureOfWeek(s.world!, s.week)!.time = '10:00';
    expect(partidoDeMañana(s)).toBe(true);
    const vistos = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const t: GameState = structuredClone(s);
      t.weekMoment = null;
      rollWeekMoment(t, new Rng(seed));
      const m = t.weekMoment;
      if (!m) continue;
      vistos.add(m.id);
      expect(m.text).not.toMatch(/a la noche|tardecita|a la tarde\b/);
    }
    expect(vistos.has('clasico_futbol') && vistos.has('seleccion') && vistos.has('corte_luz')).toBe(true);
    // A la noche, como siempre.
    expect(momentById('clasico_futbol')!.announce('lunes')).toMatch(/lunes a la tardecita/);
    expect(momentById('seleccion')!.announce('domingo', true)).toMatch(/domingo a la mañana/);
  });

  it('con partido a la tarde, la Selección no juega "a la noche" (Liga de la Plaza, sábados 17:00)', async () => {
    // El fuzz en ligas de otros días encontró "Hay repechaje el sábado a la
    // noche — el mismo día de la fecha" con el partido a las 17:00.
    const { momentById, partidoDeTarde, rollWeekMoment } = await import('../src/game/moments');
    const { userFixtureOfWeek } = await import('../src/game/world');
    const s = partidaNueva(5);
    expect(partidoDeTarde(s)).toBe(false);
    userFixtureOfWeek(s.world!, s.week)!.time = '17:00';
    expect(partidoDeTarde(s)).toBe(true);
    let selecciones = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const t: GameState = structuredClone(s);
      t.weekMoment = null;
      rollWeekMoment(t, new Rng(seed));
      if (t.weekMoment?.id !== 'seleccion') continue;
      selecciones++;
      expect(t.weekMoment.text).toMatch(/a la tarde, a la misma hora que el partido/);
      expect(t.weekMoment.text).not.toMatch(/a la noche/);
    }
    expect(selecciones).toBeGreaterThan(0);
    expect(momentById('seleccion')!.announce('lunes')).toMatch(/lunes a la noche/);
  });
});

describe('el Día de la Madre cae en su domingo (dic 2026)', () => {
  it('es el segundo domingo de mayo', async () => {
    const { diaDeLaMadre } = await import('../src/game/moments');
    expect(diaDeLaMadre(2026)).toBe('2026-05-10');
    expect(diaDeLaMadre(2027)).toBe('2027-05-09');
    expect(diaDeLaMadre(2028)).toBe('2028-05-14');
    expect(diaDeLaMadre(2033)).toBe('2033-05-08'); // el 1° de mayo cae domingo
  });

  it('sólo sale la semana en que el partido es el día después, y siempre en domingo', async () => {
    // Salía cualquier semana: "Día de la Madre (domingo)" el 5 de abril en la
    // Partida directa, y "(miércoles)" en una liga de los jueves.
    const { esLaSemanaDelDiaDeLaMadre, rollWeekMoment } = await import('../src/game/moments');
    const { userFixtureOfWeek } = await import('../src/game/world');
    const base = partidaNueva(5);
    const conFecha = (fecha: string) => {
      const t: GameState = structuredClone(base);
      userFixtureOfWeek(t.world!, t.week)!.date = fecha;
      return t;
    };
    const cuantas = (fecha: string) => {
      let n = 0;
      for (let seed = 1; seed <= 400; seed++) {
        const t = conFecha(fecha);
        t.weekMoment = null;
        rollWeekMoment(t, new Rng(seed));
        if (t.weekMoment?.id === 'dia_de_la_madre') {
          n += 1;
          expect(t.weekMoment.day).toBe('domingo');
        }
      }
      return n;
    };
    expect(esLaSemanaDelDiaDeLaMadre(conFecha('2026-05-11'))).toBe(true);
    expect(esLaSemanaDelDiaDeLaMadre(conFecha('2026-05-12'))).toBe(false); // liga de los martes
    expect(cuantas('2026-04-06')).toBe(0);
    expect(cuantas('2026-05-04')).toBe(0);
    expect(cuantas('2026-05-12')).toBe(0);
    expect(cuantas('2026-05-11')).toBeGreaterThan(0);
  });
});

describe('la final del Mundialito dice qué día se juega (dic 2026)', () => {
  it('es la víspera de la fecha, no "este finde" para un partido de martes', async () => {
    const { momentById } = await import('../src/game/moments');
    const m = momentById('mundialito')!;
    expect(m.announce('martes')).toMatch(/^Se juega el lunes, la víspera/);
    expect(m.announce('lunes')).toMatch(/^Se juega el domingo/);
    expect(m.announce('martes')).not.toMatch(/finde/);
    expect(m.day('martes')).toBe('lunes');
  });
});

describe('el momento dentro de una frase respeta los nombres (dic 2026)', () => {
  it('"juega la Selección" y "Día de la Madre", no "juega la selección" ni "día de la madre"', async () => {
    const { momentById, tituloEnFrase } = await import('../src/game/moments');
    expect(tituloEnFrase(momentById('seleccion')!)).toBe('juega la Selección');
    expect(tituloEnFrase(momentById('dia_de_la_madre')!)).toBe('Día de la Madre');
    expect(tituloEnFrase(momentById('mundialito')!)).toBe('final del Mundialito del barrio');
  });
});
