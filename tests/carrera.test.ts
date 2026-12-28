import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/game/balance';
import { buildLibreta, favorChance } from '../src/game/carrera';
import { marketReference } from '../src/game/conduct';
import { getEvent } from '../src/game/events';
import { activePlayers } from '../src/game/match';
import { createCareerNewGame, createPreseasonNewGame, inscriptionOffer, startPreseason } from '../src/game/preseason';
import { Rng } from '../src/game/rng';
import type { GameState } from '../src/game/types';
import { horariosQueLePisan, USER_CLUB_ID, userFixtureOfWeek, worldPlayerName } from '../src/game/world';
import { rollCallUp } from '../src/game/callup';
import { partidaNueva } from './jugar';
import { CREST_VARIANTS, crestFromSeed, eleccionValida, variantesDeEscudo, type CrestChoice } from '../src/game/crest';
import { CLUB_COLOR_NAMES, CLUB_COLORS, clubConEseNombre } from '../src/data/worldData';
import { jugarFecha, jugarTemporada, paso, resolverEventos } from './jugar';
import { computeSeasonEvaluation } from '../src/game/evaluation';
import { midSeasonObjectiveCheck, settleObjectives } from '../src/game/objectives';
import { watchItems } from '../src/ui/watch';

const C = BALANCE.carrera;
const MIN = BALANCE.preseason.minPlayers;

function fundar(seed: number): GameState {
  return paso(null as unknown as GameState, {
    type: 'LOAD',
    state: createCareerNewGame(seed, 'medio', { clubName: 'Club de Prueba', colors: ['#111111', '#eeeeee'] }),
  });
}

/** Cierra eventos y modales pendientes de la pretemporada. */
function limpiar(s: GameState): GameState {
  let guard = 0;
  while (s.preseason && (s.preseason.pendingEvent || s.preseason.actionOutcome || s.preseason.eventOutcome)) {
    if (++guard > 10) throw new Error('modales sin fin');
    if (s.preseason.pendingEvent) {
      s = paso(s, { type: 'PS_RESOLVE_EVENT', optionIndex: 0 });
      s = paso(s, { type: 'PS_DISMISS_EVENT_OUTCOME' });
    }
    if (s.preseason?.actionOutcome) s = paso(s, { type: 'PS_DISMISS_OUTCOME' });
    if (s.preseason?.eventOutcome) s = paso(s, { type: 'PS_DISMISS_EVENT_OUTCOME' });
  }
  return s;
}

/** Le pide el favor a un contacto y cierra el desenlace. */
function pedir(s: GameState, id: string): GameState {
  s = paso(s, { type: 'PS_OPEN_NEGOTIATION', id, isMarket: true });
  s = paso(s, { type: 'PS_NEGOTIATE', decision: 'accept' });
  return limpiar(s);
}

/** Pide favores a todos los disponibles, semana a semana, hasta cerrar. */
function jugarLibreta(s: GameState, seed: number): GameState {
  const rng = new Rng(seed);
  let guard = 0;
  while (s.phase === 'preseason') {
    if (++guard > 40) throw new Error('la libreta no termina');
    s = limpiar(s);
    const ps = s.preseason!;
    const disponibles = rng.shuffle(ps.market.filter((m) => m.status === 'disponible'));
    if (ps.gestionesLeft > 0 && disponibles.length > 0) {
      s = pedir(s, disponibles[0].id);
      continue;
    }
    s = ps.week >= ps.totalWeeks ? paso(s, { type: 'PS_CLOSE' }) : paso(s, { type: 'PS_ADVANCE' });
  }
  return s;
}

describe('fundar el club (modo Carrera)', () => {
  const s = fundar(3);

  it('arranca sin plantel, con la libreta abierta y el nombre y los colores elegidos', () => {
    expect(s.mode).toBe('carrera');
    expect(s.phase).toBe('preseason');
    expect(s.players).toHaveLength(0);
    expect(s.club.name).toBe('Club de Prueba');
    expect(s.club.colors).toEqual(['#111111', '#eeeeee']);
    expect(s.club.money).toBe(C.startingMoney);
    expect(s.preseason!.libreta).toBe(true);
    expect(s.preseason!.chosenDivisionId).toBeNull();
  });

  it('la libreta tiene entre 6 y 8 contactos, el íntimo primero, todos favores sin pase', () => {
    const libreta = s.preseason!.market;
    expect(libreta.length).toBeGreaterThanOrEqual(C.contactosMin);
    expect(libreta.length).toBeLessThanOrEqual(C.contactosMax);
    expect(libreta[0].knowledge).toBe('muy_conocido');
    expect(libreta[0].relacion).toMatch(/toda la vida/);
    for (const c of libreta) {
      expect(c.signingCost).toBe(0);
      expect(c.viaDe).toBe('vos');
      expect(c.relacion).toBeTruthy();
      expect(c.porQue).toBeTruthy();
    }
    expect(new Set(libreta.map((c) => c.name)).size).toBe(libreta.length);
  });

  it('el íntimo dice que sí siempre; a los demás les cuesta más sin nadie confirmado', () => {
    const [intimo, otro] = s.preseason!.market;
    expect(favorChance(s, intimo)).toBe(1);
    expect(favorChance(s, otro)).toBe(C.favorBase);
  });

  it('la libreta se genera igual con la misma semilla', () => {
    const a = buildLibreta(new Rng(9)).map((c) => c.name);
    const b = buildLibreta(new Rng(9)).map((c) => c.name);
    expect(a).toEqual(b);
  });

  it('la ficha cumple lo que dice el "por qué": el pibe del edificio mide uno noventa y cinco, y nadie es un pívot de 1,72', () => {
    const rangos: Record<string, [number, number]> = {
      Base: [172, 186],
      Escolta: [178, 192],
      Alero: [183, 196],
      'Ala-Pívot': [188, 201],
      Pívot: [192, 207],
    };
    let pibes = 0;
    for (let seed = 1; seed <= 40; seed++) {
      for (const c of buildLibreta(new Rng(seed))) {
        const [min, max] = rangos[c.position];
        expect(c.height).toBeGreaterThanOrEqual(min);
        expect(c.height).toBeLessThanOrEqual(max);
        if (c.relacion === 'El pibe del edificio') {
          pibes++;
          expect(c.height).toBeGreaterThanOrEqual(194);
          expect(c.height).toBeLessThanOrEqual(197);
          expect(['Ala-Pívot', 'Pívot']).toContain(c.position);
          // "Tiene veinte años" (dic 2026: la ficha podía decir 19 o 22).
          expect(c.age).toBe(20);
          // El texto no da una medida exacta que la ficha contradiga (dic 2026:
          // "mide uno noventa y cinco" al lado de "194 cm").
          if (/uno noventa y cinco/.test(c.porQue)) expect(c.height).toBe(195);
          if (/pasa el metro noventa/.test(c.porQue)) expect(c.height).toBeGreaterThan(190);
        }
      }
    }
    expect(pibes).toBeGreaterThan(0);
  });
});

describe('pedir favores', () => {
  it('firmar al íntimo lo suma al plantel confirmado y abre su agenda', () => {
    let s = fundar(3);
    const intimo = s.preseason!.market[0];
    const antes = s.preseason!.market.length;
    s = pedir(s, intimo.id);
    expect(activePlayers(s.players)).toHaveLength(1);
    expect(s.preseason!.continuity[s.players[0].id]).toBe('confirmado');
    expect(s.preseason!.market.find((m) => m.id === intimo.id)!.status).toBe('fichado');
    const nuevos = s.preseason!.market.slice(antes);
    expect(nuevos.length).toBeGreaterThanOrEqual(1);
    for (const n of nuevos) {
      expect(n.viaDe).toBe(intimo.name);
      expect(n.relacion).toContain(intimo.name.split(' ')[0]);
      expect(n.knowledge).toBe('referencias');
    }
    // El registro lo nombra con mayúscula: "primo de Sebastián", no "primo de sebastián" (nov 2026).
    const pila = intimo.name.split(' ')[0];
    const agenda = s.preseason!.log.find((l) => l.includes('abrió su agenda'))!;
    expect(agenda).toContain(`de ${pila})`);
    expect(agenda).not.toContain(`de ${pila.toLowerCase()})`);
  });

  it('el que lo trae lo recomienda como amigo: la referencia miente por lealtad', () => {
    let s = fundar(3);
    s = pedir(s, s.preseason!.market[0].id);
    const traido = s.preseason!.market.find((m) => m.viaDe !== 'vos')!;
    const ref = marketReference(traido);
    expect(ref.who).toContain('que lo trae');
    expect(ref.quote).not.toMatch(/cuando quiere/);
  });

  it('un favor negado deja al contacto disponible con una duda; a la segunda dice que no', () => {
    // Semillas distintas hasta encontrar una negativa: el favor es azar.
    let encontrado = false;
    for (let seed = 1; seed < 40 && !encontrado; seed++) {
      let s = fundar(seed);
      const otro = s.preseason!.market[1];
      s = pedir(s, otro.id);
      const mp = s.preseason!.market.find((m) => m.id === otro.id)!;
      if (mp.status === 'disponible') {
        encontrado = true;
        expect(mp.dudas).toBe(1);
        expect(activePlayers(s.players)).toHaveLength(0);
        expect(s.preseason!.gestionesLeft).toBe(BALANCE.preseason.gestionesPerWeek - 1);
        // Insistir puede terminar en un no definitivo.
        let s2 = pedir(s, otro.id);
        const mp2 = s2.preseason!.market.find((m) => m.id === otro.id)!;
        expect(['fichado', 'disponible', 'rechazo']).toContain(mp2.status);
        if (mp2.status === 'disponible') {
          s2 = pedir(s2, otro.id);
          expect(s2.preseason!.market.find((m) => m.id === otro.id)!.status).toMatch(/fichado|rechazo/);
        }
      }
    }
    expect(encontrado).toBe(true);
  });

  it('con más confirmados el favor es más fácil', () => {
    let s = fundar(3);
    const otro = s.preseason!.market[1];
    const antes = favorChance(s, otro);
    s = pedir(s, s.preseason!.market[0].id);
    expect(favorChance(s, otro)).toBeGreaterThan(antes);
  });
});

describe('ocho en cuatro semanas', () => {
  it('cerrar sin los ocho termina la partida antes de la primera fecha, sin jugadores de emergencia', () => {
    let s = fundar(3);
    s = pedir(s, s.preseason!.market[0].id);
    for (let i = 0; i < 3; i++) s = paso(limpiar(s), { type: 'PS_ADVANCE' });
    s = paso(limpiar(s), { type: 'PS_CLOSE' });
    expect(s.phase).toBe('gameOver');
    expect(s.gameOverReason).toMatch(/no juntaste/i);
    expect(activePlayers(s.players)).toHaveLength(1);
    expect(s.preseason!.summary!.emergency).toHaveLength(0);
  });

  it('pidiendo favores todas las semanas se puede llegar, y la temporada arranca con el club nuevo', () => {
    let llego: GameState | null = null;
    for (let seed = 1; seed < 30 && !llego; seed++) {
      const s = jugarLibreta(fundar(seed), seed);
      if (s.phase === 'preseasonEnd') llego = s;
    }
    expect(llego).not.toBeNull();
    const s = paso(llego!, { type: 'START_SEASON' });
    expect(s.phase).toBe('planning');
    expect(s.mode).toBe('carrera');
    expect(activePlayers(s.players).length).toBeGreaterThanOrEqual(MIN);
    expect(s.club.name).toBe('Club de Prueba');
    expect(s.world.clubs.find((c) => c.isUser)!.colors).toEqual(['#111111', '#eeeeee']);
    // El mundo nace después de la libreta y no repite ningún nombre de ella:
    // ni de los que firmaron ni de los que quedaron pendientes.
    const nuestros = new Set([...s.players.map((p) => p.name), ...(s.libretaPendiente ?? []).map((m) => m.name)]);
    expect(s.world.players.map(worldPlayerName).filter((n) => nuestros.has(n))).toEqual([]);
  });

  it('el club nuevo tiene su propia voz: la liga lo anota como nuevo, los encargos son de fundación y la cancha lleva su nombre', () => {
    const inicio = fundar(3);
    const actual = inscriptionOffer(inicio).find((o) => o.isCurrent)!;
    expect(actual.note).toMatch(/club nuevo/);
    expect(actual.note).not.toMatch(/de siempre/);
    expect(actual.trusts).toBe(true);

    let llego: GameState | null = null;
    for (let seed = 1; seed < 30 && !llego; seed++) {
      const s = jugarLibreta(fundar(seed), seed);
      if (s.phase === 'preseasonEnd') llego = s;
    }
    const s = paso(llego!, { type: 'START_SEASON' });
    expect(s.objectives.map((o) => o.id).sort()).toEqual(['asados', 'retention', 'wins']);
    // La noticia de fundación sale al arrancar; una previa picada de la fecha 1 puede quedar encima.
    expect(s.news.some((n) => /pusieron plata/.test(n.text))).toBe(true);
    const venue = s.world.venues.find((v) => v.id === 'vn_user')!;
    expect(venue.name).toContain('Club de Prueba');
    expect(venue.name).not.toMatch(/Parque/);
    // Ninguna pantalla habla de Atlético El Parque: ni las noticias ni la historia.
    for (const n of s.news) expect(n.text).not.toMatch(/El Parque/);
    for (const e of s.clubTimeline) expect(e.text).not.toMatch(/El Parque/);
  });

  it('y también se puede perder: no todas las carreras llegan', () => {
    const resultados = new Set<string>();
    for (let seed = 1; seed < 30; seed++) resultados.add(jugarLibreta(fundar(seed), seed).phase);
    expect(resultados.has('gameOver')).toBe(true);
    expect(resultados.has('preseasonEnd')).toBe(true);
  });

  it('la libreta sigue viva en la temporada: el que no firmó puede volver a aparecer', () => {
    let llego: GameState | null = null;
    for (let seed = 1; seed < 30 && !llego; seed++) {
      const s = jugarLibreta(fundar(seed), seed);
      if (s.phase === 'preseasonEnd') llego = s;
    }
    // Dic 2026: el que bajaste de la lista por malas referencias (`descartado`) no se guarda.
    const noFirmaron = llego!.preseason!.market.filter((m) => m.status !== 'fichado' && m.status !== 'descartado');
    expect(noFirmaron.length).toBeGreaterThan(0);
    let s = paso(llego!, { type: 'START_SEASON' });
    expect(s.preseason).toBeNull();
    // Se guardan los que dijeron que no, los que dudaron y los que no llamaste; ningún firmado.
    expect(s.libretaPendiente!.map((m) => m.id).sort()).toEqual(noFirmaron.map((m) => m.id).sort());
    for (const m of s.libretaPendiente!) expect(['disponible', 'rechazo']).toContain(m.status);

    // En la primera semana todavía no (el club tiene que ser una cosa real); desde la segunda, sí.
    const def = getEvent('libreta_vuelve');
    expect(def.canFire(s)).toBe(false);
    s = { ...s, week: 2 };
    expect(def.canFire(s)).toBe(true);
    const target = def.pickTargets!(s, new Rng(1));
    expect(target).not.toBeNull();
    expect(s.libretaPendiente!.some((m) => m.id === target!.contactId)).toBe(true);

    // Vuelve uno: si le decís que venga, se suma al plantel y sale de la libreta.
    const mp = s.libretaPendiente![0];
    const antes = activePlayers(s.players).length;
    const forzado: GameState = { ...s, pendingEvent: { defId: 'libreta_vuelve', contactId: mp.id } };
    expect(def.text(forzado, forzado.pendingEvent!)).toContain(mp.name);
    const opciones = def.options(forzado, forzado.pendingEvent!);
    expect(opciones.length).toBe(mp.demand ? 3 : 2);
    const viene = paso(forzado, { type: 'RESOLVE_EVENT', optionIndex: 0 });
    expect(activePlayers(viene.players)).toHaveLength(antes + 1);
    const nuevo = viene.players.find((p) => p.name === mp.name)!;
    expect(nuevo).toBeDefined();
    expect(nuevo.joinedSeason).toBe(1);
    expect(viene.libretaPendiente!.some((m) => m.id === mp.id)).toBe(false);
    expect(viene.eventOutcome).toMatch(/Se suma al plantel/);
    expect(viene.eventOutcomePeople).toContain(nuevo.id);
    if (mp.demand) expect(viene.promises.some((pr) => pr.playerId === nuevo.id && pr.type === mp.demand)).toBe(true);
    else expect(viene.promises.some((pr) => pr.playerId === nuevo.id)).toBe(false);
    expect(viene.news[0].text).toContain(mp.name);

    // Si le decís que el plantel ya está, no se suma y no vuelve a aparecer.
    const noViene = paso(forzado, { type: 'RESOLVE_EVENT', optionIndex: opciones.length - 1 });
    expect(activePlayers(noViene.players)).toHaveLength(antes);
    expect(noViene.libretaPendiente!.some((m) => m.id === mp.id)).toBe(false);
    expect(noViene.eventOutcome).toMatch(/el plantel ya estaba/);
  });

  it('en el club en marcha no hay libreta pendiente, y el evento no sale', () => {
    let s: GameState = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(21) });
    s = paso(s, { type: 'PS_CLOSE' });
    if (s.phase === 'preseasonEnd') s = paso(s, { type: 'START_SEASON' });
    expect(s.libretaPendiente).toBeUndefined();
    expect(getEvent('libreta_vuelve').canFire({ ...s, week: 3 })).toBe(false);
  });

  it('el mercado de verdad llega en la segunda temporada', () => {
    let llego: GameState | null = null;
    for (let seed = 1; seed < 30 && !llego; seed++) {
      const s = jugarLibreta(fundar(seed), seed);
      if (s.phase === 'preseasonEnd') llego = s;
    }
    let s = paso(llego!, { type: 'START_SEASON' });
    s = jugarTemporada({ ...s, club: { ...s.club, money: 3000 } });
    expect(s.phase).toBe('seasonEnd');
    s = startPreseason(s);
    expect(s.mode).toBe('carrera');
    expect(s.preseason!.libreta).toBeFalsy();
    expect(s.preseason!.market.length).toBeGreaterThanOrEqual(10);
    expect(s.club.colors).toEqual(['#111111', '#eeeeee']);
  });
});

describe('la libreta no repite nombres de pila ni apellidos (nov 2026)', () => {
  const pila = (n: string) => n.replace(/"[^"]*"/g, '').trim().split(/\s+/)[0];
  const ape = (n: string) => n.trim().split(/\s+/).slice(1).join(' ');
  it('pidiendo favores a todos, el plantel que se inscribe no tiene dos "Alejo" ni dos Britos', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      let s = createCareerNewGame(seed, 'medio', { clubName: 'Club Prueba', colors: ['#111111', '#eeeeee'] });
      for (let guard = 0; s.phase === 'preseason' && guard < 80; guard++) {
        const ps = s.preseason!;
        if (ps.pendingEvent) {
          s = paso(s, { type: 'PS_RESOLVE_EVENT', optionIndex: 0 });
          s = paso(s, { type: 'PS_DISMISS_EVENT_OUTCOME' });
          continue;
        }
        if (ps.actionOutcome) { s = paso(s, { type: 'PS_DISMISS_OUTCOME' }); continue; }
        if (ps.negotiation) { s = paso(s, { type: 'PS_NEGOTIATE', decision: 'accept' }); continue; }
        const libre = ps.market.find((m) => m.status === 'disponible');
        if (ps.gestionesLeft > 0 && libre) { s = paso(s, { type: 'PS_OPEN_NEGOTIATION', id: libre.id, isMarket: true }); continue; }
        s = paso(s, ps.week >= ps.totalWeeks ? { type: 'PS_CLOSE' } : { type: 'PS_ADVANCE' });
      }
      const nombres = s.players.filter((p) => !p.leftClub).map((p) => p.name);
      expect(nombres.length).toBeGreaterThan(4);
      expect(new Set(nombres.map(pila)).size).toBe(nombres.length);
      expect(new Set(nombres.map(ape)).size).toBe(nombres.length);
    }
  });
});

describe('los colores de la fundación tienen nombre (P1-20, dic 2026)', () => {
  it('cada par de colores tiene el suyo, sin repetir', () => {
    expect(CLUB_COLOR_NAMES).toHaveLength(CLUB_COLORS.length);
    expect(new Set(CLUB_COLOR_NAMES).size).toBe(CLUB_COLOR_NAMES.length);
  });
});

describe('la fundación no repite el nombre de un club del mundo (P1-07, dic 2026)', () => {
  it('sin mirar mayúsculas, tildes ni signos; un nombre nuevo pasa', () => {
    expect(clubConEseNombre('Unión Vecinal')).toBe('Unión Vecinal');
    expect(clubConEseNombre('  union   VECINAL ')).toBe('Unión Vecinal');
    expect(clubConEseNombre('Deportivo La Curva!')).toBe('Deportivo La Curva');
    expect(clubConEseNombre('Los Amigos del Parque')).toBeNull();
    expect(clubConEseNombre('')).toBeNull();
  });
});

describe('la libreta trae de todos los puestos (dic 2026)', () => {
  it('en ninguna semilla falta un puesto, y el pibe de uno noventa y cinco sigue siendo interno', () => {
    const PUESTOS = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];
    for (let seed = 1; seed <= 500; seed++) {
      const libreta = buildLibreta(new Rng(seed));
      const tiene = new Set(libreta.map((c) => c.position));
      expect(PUESTOS.filter((x) => !tiene.has(x as never)), `semilla ${seed}`).toEqual([]);
      const pibe = libreta.find((c) => c.relacion === 'El pibe del edificio');
      if (pibe) expect(['Ala-Pívot', 'Pívot']).toContain(pibe.position);
    }
  });
});

describe('el escudo se elige al fundar (P1-07, dic 2026)', () => {
  const ROMBO: CrestChoice = { shape: 3, partition: 2, charge: 2 };

  it('cada tanda trae seis escudos que se distinguen a la vista, y la primera arranca con el de siempre', () => {
    const base = crestFromSeed(USER_CLUB_ID, 'Club de Prueba');
    const primera = variantesDeEscudo(USER_CLUB_ID, 0);
    expect(primera[0]).toEqual({ shape: base.shape, partition: base.partition, charge: base.charge });
    for (let tanda = 0; tanda < 30; tanda++) {
      const v = variantesDeEscudo(USER_CLUB_ID, tanda);
      expect(v).toHaveLength(6);
      // Ninguna repite silueta y partición: no son seis iguales con otra figura.
      expect(new Set(v.map((e) => `${e.shape}-${e.partition}`)).size).toBe(6);
      for (const e of v) expect(eleccionValida(e)).toEqual(e);
      // La misma tanda da los mismos escudos (no cambian al re-renderizar).
      expect(variantesDeEscudo(USER_CLUB_ID, tanda)).toEqual(v);
    }
    // "Otros escudos" trae otra mano de verdad.
    expect(variantesDeEscudo(USER_CLUB_ID, 1)).not.toEqual(primera);
  });

  it('la elección manda sobre el id; las iniciales siguen saliendo del nombre', () => {
    const d = crestFromSeed(USER_CLUB_ID, 'Club de Prueba', 2025, ROMBO);
    expect([d.shape, d.partition, d.charge]).toEqual([3, 2, 2]);
    expect(d.initials).toBe('PR');
    expect(d.initials).toBe(crestFromSeed(USER_CLUB_ID, 'Club de Prueba').initials);
  });

  it('una elección rota (save tocado a mano) no rompe el escudo: vuelve al de siempre', () => {
    const base = crestFromSeed(USER_CLUB_ID, 'X');
    for (const roto of [{ shape: 9, partition: 0, charge: 0 }, { shape: 1.5, partition: 0, charge: 0 }, { shape: 1 }, null, 'rombo']) {
      expect(eleccionValida(roto)).toBeNull();
      const d = crestFromSeed(USER_CLUB_ID, 'X', undefined, roto as CrestChoice);
      expect([d.shape, d.partition, d.charge]).toEqual([base.shape, base.partition, base.charge]);
    }
    expect(eleccionValida({ shape: CREST_VARIANTS.shape - 1, partition: 0, charge: CREST_VARIANTS.charge - 1 })).not.toBeNull();
  });

  it('la fundación lo guarda en el club, y sin elegir no se guarda nada', () => {
    const s = paso(null as unknown as GameState, {
      type: 'NEW_GAME_CAREER',
      difficulty: 'medio',
      clubName: 'Club de Prueba',
      colors: ['#111111', '#eeeeee'],
      crest: ROMBO,
    });
    expect(s.club.crest).toEqual(ROMBO);
    expect(fundar(1).club.crest).toBeUndefined();
    const roto = createCareerNewGame(1, 'medio', { clubName: 'X', colors: ['#111111', '#eeeeee'], crest: { shape: 7, partition: 0, charge: 0 } });
    expect('crest' in roto.club).toBe(false);
  });

  it('el escudo elegido cruza la temporada y el verano', () => {
    let llego: GameState | null = null;
    for (let seed = 1; seed < 30 && !llego; seed++) {
      const inicio = createCareerNewGame(seed, 'medio', { clubName: 'Club de Prueba', colors: ['#111111', '#eeeeee'], crest: ROMBO });
      const s = jugarLibreta(paso(null as unknown as GameState, { type: 'LOAD', state: inicio }), seed);
      if (s.phase === 'preseasonEnd') llego = s;
    }
    expect(llego).not.toBeNull();
    let s = paso(llego!, { type: 'START_SEASON' });
    expect(s.club.crest).toEqual(ROMBO);
    s = jugarTemporada({ ...s, club: { ...s.club, money: 3000 } });
    expect(s.club.crest).toEqual(ROMBO);
    s = startPreseason(s);
    expect(s.club.crest).toEqual(ROMBO);
  });
});

describe('el aviso de horario de la oferta de ligas es el del motor (dic 2026)', () => {
  it('el turno sólo pisa en día de semana: el domingo a la mañana nadie llega tarde por el laburo', () => {
    expect(horariosQueLePisan(['22:00'], 'domingo', ['10:00', '11:30'])).toEqual([]);
    expect(horariosQueLePisan(['22:00'], 'sábado', ['16:00'])).toEqual([]);
    expect(horariosQueLePisan(['22:00'], 'miércoles', ['20:00', '22:00'])).toEqual(['20:00']);
    expect(horariosQueLePisan([], 'miércoles', ['20:00'])).toEqual([]);
  });

  it('la convocatoria hace lo mismo que dice el aviso', () => {
    const base = partidaNueva(4);
    const conTurno = (s: GameState): GameState => {
      for (const p of s.players) {
        p.agenda = { baseChance: 1, blockedDays: [], onlyTimes: ['22:00'], lateChance: 0, residence: 'Montevideo', distanceKm: 0, notes: [] };
      }
      return s;
    };
    const tardes = (fecha: string, hora: string): number => {
      let n = 0;
      for (let i = 0; i < 20; i++) {
        const s = conTurno(structuredClone(base));
        const fx = userFixtureOfWeek(s.world, s.week)!;
        fx.date = fecha;
        fx.time = hora;
        rollCallUp(s, new Rng(100 + i));
        n += s.callUp.filter((c) => c.lateArrival).length;
      }
      return n;
    };
    // 10/5/2026 es domingo; 11/5/2026, lunes.
    expect(horariosQueLePisan(['22:00'], 'domingo', ['10:00'])).toEqual([]);
    expect(tardes('2026-05-10', '10:00')).toBe(0);
    expect(horariosQueLePisan(['22:00'], 'lunes', ['20:00'])).toEqual(['20:00']);
    expect(tardes('2026-05-11', '20:00')).toBeGreaterThan(0);
    expect(tardes('2026-05-11', '22:00')).toBe(0);
  });
});

/** El club de la Carrera tiene semanas: el sponsor del logo no habla de "los socios" (dic 2026). */
describe('el sponsor del logo en un club recién fundado (dic 2026)', () => {
  it('ninguna opción ni desenlace nombra a los socios', async () => {
    const { getPreseasonEvent } = await import('../src/game/preseasonEvents');
    const ev = getPreseasonEvent('ps_sponsor_logo');
    const s = createCareerNewGame(3, 'medio', { clubName: 'Club de Prueba', colors: ['#111111', '#eeeeee'] });
    const textos = [
      ...ev.options(s, []).map((o) => o.hint ?? ''),
      ev.resolve(structuredClone(s), [], 0, new Rng(1)),
      ev.resolve(structuredClone(s), [], 1, new Rng(1)),
    ];
    for (const t of textos) expect(t).not.toMatch(/socios/);
  });
});

/**
 * Auditoría de la pretemporada (dic 2026): el físico estimado de los de la
 * libreta salía de 70 ± ruido y no del físico real, y la rifa relámpago
 * decía "limpios" del bruto.
 */
describe('lo que la pretemporada dice, es (dic 2026)', () => {
  it('el físico estimado de un contacto sale de su físico real', () => {
    let lejos = 0;
    for (let seed = 1; seed <= 30; seed++) {
      for (const c of buildLibreta(new Rng(seed))) {
        const margen = c.knowledge === 'muy_conocido' ? 3 : c.knowledge === 'conocido' ? 6 : 11;
        if (Math.abs(c.estPhysical - c.physical) > margen + 0.5) lejos++;
      }
    }
    expect(lejos).toBe(0);
  });

  it('la rifa relámpago dice lo que dejó después de los premios', async () => {
    const { getPreseasonEvent } = await import('../src/game/preseasonEvents');
    const s = createCareerNewGame(3, 'medio', { clubName: 'Club de Prueba', colors: ['#111111', '#eeeeee'] });
    s.club.money = 500;
    const antes = s.club.money;
    const texto = getPreseasonEvent('ps_rifa_urgente').resolve(s, [], 0, new Rng(4));
    const limpio = s.club.money - antes;
    if (limpio > 0) expect(texto).toContain(`dejó $${limpio} limpios`);
    else expect(texto).toMatch(/apenas cubrió/);
  });
});

describe('en la primera temporada de la Carrera no hay comisión (dic 2026)', () => {
  /** Una Carrera que llegó a la temporada 1, en la planificación de la fecha 1. */
  function temporadaUno(): GameState {
    for (let seed = 1; seed < 30; seed++) {
      const s = jugarLibreta(fundar(seed), seed);
      if (s.phase === 'preseasonEnd') return paso(s, { type: 'START_SEASON' });
    }
    throw new Error('ninguna Carrera llegó a la temporada');
  }
  /** Dos fechas seguidas cerrando en rojo: el aviso y la quiebra. */
  function quebrar(s: GameState): GameState {
    for (let i = 0; i < 2 && s.phase !== 'gameOver'; i++) {
      s = resolverEventos(s);
      s.club.money = -500;
      s = jugarFecha(s);
    }
    return s;
  }
  const todosLosTextos = (s: GameState) => [
    ...s.news.map((n) => n.text),
    ...s.clubTimeline.map((e) => e.text),
    s.gameOverReason ?? '',
    ...computeSeasonEvaluation(s).dimensions.flatMap((d) => [d.label, d.detail]),
  ];

  it('el aviso de la caja en rojo, la quiebra y la nota del cierre son de los que pusieron plata', () => {
    const s = quebrar(temporadaUno());
    expect(s.phase).toBe('gameOver');
    const textos = todosLosTextos(s);
    expect(textos.filter((t) => /comisi/i.test(t))).toEqual([]);
    expect(s.gameOverReason).toMatch(/Los que pusieron plata ya habían avisado/);
    expect(s.news.some((n) => /los que pusieron plata te juntaron en el bar/.test(n.text))).toBe(true);
    expect(computeSeasonEvaluation(s).dimensions.map((d) => d.label)).toContain('Encargos de los que pusieron plata');
  });

  it('la visita de mitad de temporada y el cobro de los encargos, también', () => {
    const s = temporadaUno();
    midSeasonObjectiveCheck(s);
    settleObjectives(s);
    const textos = s.news.slice(0, 4).map((n) => n.text);
    expect(textos.filter((t) => /comisi/i.test(t))).toEqual([]);
    expect(textos.some((t) => /pusieron plata/.test(t))).toBe(true);
  });

  it('el Tablero tampoco: el aviso de la caja en rojo es de los que pusieron plata', () => {
    const s = resolverEventos(temporadaUno());
    s.club.money = -400;
    const antes = watchItems(s).filter((w) => w.kind === 'plata').map((w) => w.text);
    expect(antes.some((x) => /los que pusieron plata te citan/.test(x))).toBe(true);
    s.semanasEnRojo = 1;
    const avisada = watchItems(s).filter((w) => w.kind === 'plata').map((w) => w.text);
    expect(avisada.some((x) => /Los que pusieron plata ya avisaron/.test(x))).toBe(true);
    expect([...antes, ...avisada].filter((x) => /comisi/i.test(x))).toEqual([]);
  });

  it('desde la segunda temporada (y en el club en marcha) vuelve a ser la comisión', () => {
    const t1 = temporadaUno();
    const t2 = { ...t1, seasonNumber: 2 };
    const s = quebrar(t2);
    expect(s.gameOverReason).toMatch(/La comisión ya había avisado/);
    const club = quebrar(partidaNueva(4));
    expect(club.gameOverReason).toMatch(/La comisión ya había avisado/);
    expect(computeSeasonEvaluation(club).dimensions.map((d) => d.label)).toContain('Objetivos de la comisión');
  });
});

describe('la beca que pide la figura en la primera pretemporada (dic 2026)', () => {
  it('en la T1 de la Carrera no dice "Acá pago cuota como cualquiera": el club tiene días', async () => {
    const { PRESEASON_EVENTS } = await import('../src/game/preseasonEvents');
    const ev = PRESEASON_EVENTS.find((e) => e.id === 'ps_beca_exigida')!;
    const carrera = createCareerNewGame(7, 'medio', { clubName: 'Club Prueba', colors: ['#111111', '#eeeeee'] });
    const p = createPreseasonNewGame(7).players[0];
    const enCarrera: GameState = { ...structuredClone(carrera), players: [p] };
    expect(ev.text(enCarrera, [p.id])).not.toMatch(/Acá pago cuota/);
    expect(ev.text(enCarrera, [p.id])).toMatch(/recién se sumó/);
    const enMarcha: GameState = { ...structuredClone(createPreseasonNewGame(7)) };
    const q = enMarcha.players[0];
    expect(ev.text(enMarcha, [q.id])).toMatch(/Acá pago cuota como cualquiera/);
  });
});

describe('el galpón del barrio: la cancha de la primera temporada (dic 2026, decidido por delegación de Gabi)', () => {
  function temporadaUno(): GameState {
    for (let seed = 1; seed < 30; seed++) {
      const s = jugarLibreta(fundar(seed), seed);
      if (s.phase === 'preseasonEnd') return paso(s, { type: 'START_SEASON' });
    }
    throw new Error('ninguna Carrera llegó a la temporada');
  }

  it('en la T1 la cancha sale lo del galpón, y la cuenta, el libro y la noticia lo dicen', async () => {
    const { weeklyEstimate, gastosFijosDeLaFecha } = await import('../src/game/economy');
    const s = temporadaUno();
    expect(gastosFijosDeLaFecha(s)).toBe(C.canchaPrimeraTemporada + BALANCE.economy.refereeWeekly);
    const cancha = weeklyEstimate(s).expenses.find((e) => /cancha/i.test(e.concept))!;
    expect(cancha.concept).toMatch(/galpón del barrio/);
    expect(cancha.amount).toBe(-C.canchaPrimeraTemporada);
    expect(s.news.some((n) => /galpón del barrio/.test(n.text))).toBe(true);
    const tras = jugarFecha(resolverEventos(s));
    const renglon = tras.ledger.filter((e) => /Alquiler de cancha/.test(e.concept)).at(-1)!;
    expect(renglon.concept).toMatch(/galpón del barrio/);
    expect(renglon.amount).toBe(-C.canchaPrimeraTemporada);
  });

  it('desde la T2 se paga la cancha de la liga (y el verano lo avisa); el club en marcha nunca tiene galpón', async () => {
    const { weeklyEstimate } = await import('../src/game/economy');
    const t1 = temporadaUno();
    const verano = startPreseason({ ...t1, phase: 'seasonEnd' });
    expect(verano.seasonNumber).toBe(2);
    expect(verano.news.some((n) => /Se terminó el galpón del barrio/.test(n.text))).toBe(true);
    const cancha2 = weeklyEstimate(verano).expenses.find((e) => /cancha/i.test(e.concept))!;
    expect(cancha2.concept).toBe('Alquiler de cancha');
    expect(cancha2.amount).toBe(-BALANCE.economy.courtRentWeekly);
    const club = partidaNueva(4);
    expect(weeklyEstimate(club).expenses.find((e) => /cancha/i.test(e.concept))!.amount).toBe(-BALANCE.economy.courtRentWeekly);
  });
});
