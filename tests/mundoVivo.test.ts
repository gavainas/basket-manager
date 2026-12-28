// El mundo vivo (dic 2026): las decisiones que Gabi dejó en nuestra cancha
// ("hacé las que entiendas que son mejores para que el juego se sienta real y
// el mundo esté vivo"). Cada regla, con su test.
import { describe, expect, it } from 'vitest';
import { eventTitle, getEvent } from '../src/game/events';
import { loreOf } from '../src/data/clubLore';
import { buildWorld, clubIdentity, coloresSinChoque, horariosQueLePisan, llegaALaHora, userFixtureOfWeek } from '../src/game/world';
import { createNewGame } from '../src/game/week';
import { CLUB_COLORS, RIVAL_COLORS } from '../src/data/worldData';
import { scheduleFor, semillaDelFixture } from '../src/game/pyramid';
import { SCHEDULE_ORDER } from '../src/data/rivals';
import { Rng } from '../src/game/rng';
import type { GameState } from '../src/game/types';
import { resolveIncident, rollRefIncident } from '../src/game/narrative';
import { refereeOfWeek } from '../src/game/leagueLife';
import { jugarFecha, jugarTemporada, partidaNueva, paso, resolverEventos } from './jugar';
import { rollCallUp } from '../src/game/callup';
import { asadoConMasDeLaMitad, resolveAsado } from '../src/game/asado';
import { getPreseasonEvent } from '../src/game/preseasonEvents';
import { isMarketFigure, startPreseason } from '../src/game/preseason';
import { PLAZA_DIVISION_ID, USER_DIVISION_ID } from '../src/data/worldData';
import { BALANCE } from '../src/game/balance';
import { libretaPendienteAlCerrar } from '../src/game/carrera';

describe('el clásico del barrio existe en la Partida directa (dic 2026)', () => {
  it('Bohemios del Parque es de Parque Batlle, como el club', () => {
    expect(loreOf('Bohemios del Parque')?.barrio).toBe('Parque Batlle');
  });

  it('la semana que Bohemios viene a nuestro gimnasio, el clásico se puede dar', () => {
    const ev = getEvent('clasico_barrio');
    let semanas = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const base = partidaNueva(seed);
      const bohemios = base.rivals.find((r) => r.name === 'Bohemios del Parque')!;
      const w = base.schedule.indexOf(bohemios.id) + 1;
      if (userFixtureOfWeek(base.world, w)?.venueId !== 'vn_user') continue;
      semanas++;
      expect(ev.canFire({ ...base, week: w })).toBe(true);
      // Y ninguna otra semana: es contra el vecino, y en casa.
      for (let o = 1; o <= base.seasonLength; o++) if (o !== w) expect(ev.canFire({ ...base, week: o })).toBe(false);
    }
    expect(semanas).toBeGreaterThan(0);
  });
});

describe('cada partida tiene su mundo (P1-17, dic 2026)', () => {
  it('el fixture cambia de una partida a otra, y con la misma semilla es el mismo', () => {
    const primeros = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const s = partidaNueva(seed);
      expect(partidaNueva(seed).schedule).toEqual(s.schedule);
      expect(s.worldSeed).toBe(seed);
      primeros.add(s.schedule[0]);
    }
    // Antes, las veinte arrancaban contra Unión Vecinal.
    expect(primeros.size).toBeGreaterThan(2);
  });

  it('arranca accesible y termina bravo: el primero de la mitad floja, los dos últimos los más fuertes', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = partidaNueva(seed);
      const porFuerza = [...s.rivals].sort((a, b) => a.strength - b.strength).map((r) => r.id);
      expect([...s.schedule].sort()).toEqual([...porFuerza].sort());
      expect(porFuerza.slice(0, 5)).toContain(s.schedule[0]);
      expect([...s.schedule.slice(-2)].sort()).toEqual([...porFuerza.slice(-2)].sort());
    }
  });

  it('un save de antes conserva el fixture de la temporada en juego, y el verano le da el suyo', () => {
    const base = partidaNueva(6);
    // Un save de antes: el orden histórico, con su mundo armado con ese orden.
    const viejo: GameState = { ...base, worldSeed: undefined, schedule: SCHEDULE_ORDER };
    viejo.world = buildWorld(viejo, new Rng(1));
    const cargado = paso(null as unknown as GameState, { type: 'LOAD', state: viejo });
    expect(cargado.schedule).toEqual(SCHEDULE_ORDER);
    expect(cargado.world.fixtures).toEqual(viejo.world.fixtures);
    const fin = jugarTemporada(cargado);
    expect(fin.phase).toBe('seasonEnd');
    const verano = paso(fin, { type: 'NEW_SEASON' });
    expect(verano.worldSeed).toBe(fin.seed);
    expect(verano.schedule).toEqual(scheduleFor(verano.rivals, semillaDelFixture(fin.seed, 2, verano.divisionId)));
  });

  it('los delegados no votan igual en todas las partidas', () => {
    const ev = getEvent('asamblea_liga');
    const salidas = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const s = { ...partidaNueva(seed), week: 4 };
      salidas.add(ev.resolve(structuredClone(s), { defId: 'asamblea_liga' }, 0, new Rng(1)));
    }
    expect(salidas.size).toBeGreaterThan(1);
    // Y la misma partida vota igual si se relee.
    const s = { ...partidaNueva(3), week: 4 };
    expect(ev.resolve(structuredClone(s), { defId: 'asamblea_liga' }, 0, new Rng(1))).toBe(ev.resolve(structuredClone(s), { defId: 'asamblea_liga' }, 0, new Rng(1)));
  });
});

describe('lo que se arregla con el juez de la fecha se cumple en el partido (dic 2026)', () => {
  function enElPartido(seed = 11): GameState {
    let s = resolverEventos(partidaNueva(seed));
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    s = paso(s, { type: 'AUTO_LINEUP' });
    s = paso(s, { type: 'START_MATCH' });
    // Todos los de la cancha, calentones; el juez, de los que sacan la técnica fácil.
    for (const id of s.live!.onCourt) s.players.find((p) => p.id === id)!.personality = 'competitivo';
    return { ...s, live: { ...s.live!, refStyle: 'estricto', pendingIncident: null } };
  }

  /** Sortea muchas incidencias del 2° cuarto y cuenta técnicas (las de todos y las del callado). */
  function sortear(s: GameState, callado: string, n = 250): { tecnicas: number; delCallado: number; roces: number } {
    let tecnicas = 0, delCallado = 0, roces = 0;
    for (let seed = 1; seed <= n; seed++) {
      const c = structuredClone(s);
      const live = c.live!;
      const onCourt = live.onCourt.map((id) => c.players.find((p) => p.id === id)!);
      rollRefIncident(c, live, onCourt, 1, new Rng(seed));
      const inc = live.pendingIncident;
      if (inc?.kind === 'tecnica') tecnicas++;
      if ((live.tecnicasHoy ?? []).includes(callado)) delCallado++;
      if (inc?.kind === 'roce' && inc.playerId === callado) roces++;
    }
    return { tecnicas, delCallado, roces };
  }

  it('"ni una palabra con el juez": ese partido no se come una técnica ni se cruza con nadie', () => {
    const s = enElPartido();
    const callado = s.live!.onCourt[0];
    const sinArreglo = sortear(s, callado);
    expect(sinArreglo.delCallado).toBeGreaterThan(0);
    const conArreglo = sortear({ ...s, juezDeLaFecha: { season: s.seasonNumber, week: s.week, bocaCerrada: callado } }, callado);
    expect(conArreglo.delCallado).toBe(0);
    expect(conArreglo.roces).toBe(0);
    // Los demás siguen protestando: la técnica sale igual, para otro.
    expect(conArreglo.tecnicas).toBeGreaterThan(0);
    // La fecha siguiente ya no vale.
    const otraFecha = sortear({ ...s, juezDeLaFecha: { season: s.seasonNumber, week: s.week - 1, bocaCerrada: callado } }, callado);
    expect(otraFecha.delCallado).toBeGreaterThan(0);
  });

  it('el que prometió callarse tampoco es "el que más gritaba" cuando se respalda la protesta', () => {
    const s = enElPartido();
    const callado = s.live!.onCourt[0];
    const base: GameState = {
      ...s,
      juezDeLaFecha: { season: s.seasonNumber, week: s.week, bocaCerrada: callado },
      live: { ...s.live!, pendingIncident: { kind: 'falta_dudosa', text: 'prueba', options: [] } },
    };
    for (let seed = 1; seed <= 60; seed++) {
      const r = resolveIncident(base, 1, new Rng(seed));
      expect(r.live!.tecnicasHoy ?? []).not.toContain(callado);
    }
  });

  it('saludar al juez baja las técnicas de ese partido', () => {
    const s = enElPartido();
    const callado = s.live!.onCourt[0];
    const sinSaludo = sortear(s, callado, 400);
    const conSaludo = sortear({ ...s, juezDeLaFecha: { season: s.seasonNumber, week: s.week, saludo: true } }, callado, 400);
    expect(conSaludo.tecnicas).toBeLessThan(sinSaludo.tecnicas * 0.8);
    expect(conSaludo.tecnicas).toBeGreaterThan(0);
  });

  it('el evento deja anotado el arreglo para esta fecha', () => {
    const ev = getEvent('arbitro_de_la_fecha');
    const s = partidaNueva(4);
    const p = s.players[0];
    const callado = structuredClone(s);
    ev.resolve(callado, { defId: 'arbitro_de_la_fecha', playerId: p.id }, 0, new Rng(1));
    expect(callado.juezDeLaFecha).toEqual({ season: s.seasonNumber, week: s.week, bocaCerrada: p.id });
    const saludo = structuredClone(s);
    ev.resolve(saludo, { defId: 'arbitro_de_la_fecha', playerId: p.id }, 2, new Rng(1));
    expect(saludo.juezDeLaFecha).toEqual({ season: s.seasonNumber, week: s.week, saludo: true });
  });
});

describe('los árbitros pagos sacan al casero (dic 2026)', () => {
  it('desde la fecha que sigue a la asamblea y hasta el fin de la temporada, el casero no dirige', () => {
    const base = partidaNueva(2);
    let caseroSin = 0;
    for (let season = 1; season <= 12; season++) {
      for (let week = 1; week <= 11; week++) {
        const sin = { ...base, seasonNumber: season, week };
        if (refereeOfWeek(sin).style === 'casero') caseroSin++;
        const pagos = { ...sin, arbitrosPagos: { season, desde: 4 } };
        if (week >= 4) expect(refereeOfWeek(pagos).style).not.toBe('casero');
        else expect(refereeOfWeek(pagos)).toEqual(refereeOfWeek(sin));
        // La temporada siguiente vuelve el sorteo de siempre.
        expect(refereeOfWeek({ ...sin, arbitrosPagos: { season: season - 1, desde: 1 } })).toEqual(refereeOfWeek(sin));
      }
    }
    expect(caseroSin).toBeGreaterThan(0);
  });

  it('si la moción sale en la asamblea, queda anotada desde la fecha siguiente', () => {
    const ev = getEvent('asamblea_liga');
    let salio = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = structuredClone({ ...partidaNueva(seed), week: 4 });
      const texto = ev.resolve(s, { defId: 'asamblea_liga' }, 1, new Rng(1));
      if (!/cuota extra para los árbitros/.test(texto)) {
        expect(s.arbitrosPagos).toBeUndefined();
        continue;
      }
      salio++;
      expect(s.arbitrosPagos).toEqual({ season: s.seasonNumber, desde: 5 });
      expect(texto).toMatch(/Cacho Ferreira no dirige más/);
    }
    expect(salio).toBeGreaterThan(0);
  });
});

describe('la comisión vuelve a las dos fechas (dic 2026)', () => {
  const aprieta = getEvent('comision_aprieta');
  const vuelve = getEvent('comision_vuelve');
  function partido(week: number, won: boolean) {
    return {
      week, rivalId: 'r1', rivalName: 'Unión Vecinal', scoreFor: won ? 70 : 60, scoreAgainst: won ? 60 : 70,
      quarters: [], highlights: [], won, forfeit: false, mvpId: null, mvpName: null, summary: '', reasons: [],
      lockerRoom: [], effects: [], box: [],
    } as GameState['history'][number];
  }
  function conHistorial(resultados: boolean[]): GameState {
    const s = partidaNueva(4);
    return { ...s, week: resultados.length + 1, history: resultados.map((won, i) => partido(i + 1, won)) };
  }

  it('dar la cara deja agendada la vuelta para dos fechas después, y mientras tanto no vuelve a citarte', () => {
    const s = structuredClone(conHistorial([false, false, false]));
    const texto = aprieta.resolve(s, { defId: 'comision_aprieta' }, 0, new Rng(1));
    expect(texto).toMatch(/Seguimos hablando en dos fechas/);
    expect(s.scheduledEvents).toContainEqual(expect.objectContaining({ defId: 'comision_vuelve', week: 6, fromWeek: 4, season: s.seasonNumber }));
    expect(aprieta.canFire({ ...s, week: 5, history: [...s.history, partido(4, false)] })).toBe(false);
    // Las otras dos salidas no dejan nada agendado.
    for (const opt of [1, 2]) {
      const otro = structuredClone(conHistorial([false, false, false]));
      aprieta.resolve(otro, { defId: 'comision_aprieta' }, opt, new Rng(1));
      expect((otro.scheduledEvents ?? []).some((e) => e.defId === 'comision_vuelve')).toBe(false);
    }
  });

  it('a la vuelta juzga lo que pasó desde la charla: con la mitad ganada, el plan anduvo', () => {
    const ev = { defId: 'comision_vuelve', fromWeek: 4 };
    const bien = { ...conHistorial([false, false, false, true, false]), week: 6 };
    expect(vuelve.text(bien, ev)).toMatch(/1 de 2\. El plan que nos mostraste parece que anda/);
    expect(vuelve.text(bien, ev)).not.toContain('60-70, 60-70, 60-70'); // las de antes no cuentan
    const mal = { ...conHistorial([false, false, false, false, false]), week: 6 };
    expect(vuelve.text(mal, ev)).toMatch(/Ni una\. Nos mostraste un plan/);
    expect(vuelve.options(bien, ev).map((o) => o.label)).not.toEqual(vuelve.options(mal, ev).map((o) => o.label));
    // Pedir tiempo con el plan que no anduvo cuesta organización; reconocerlo, no.
    const tiempo = structuredClone(mal);
    vuelve.resolve(tiempo, ev, 1, new Rng(1));
    expect(tiempo.club.organization).toBeLessThan(mal.club.organization);
    const reconocer = structuredClone(mal);
    vuelve.resolve(reconocer, ev, 0, new Rng(1));
    expect(reconocer.club.organization).toBeGreaterThan(mal.club.organization);
  });

  it('por el reducer: dos fechas después de dar la cara, la comisión es el evento de la semana', () => {
    let s = partidaNueva(4);
    // Tres derrotas en el historial y el evento puesto a mano en la fecha 4.
    s = { ...s, week: 4, history: [partido(1, false), partido(2, false), partido(3, false)], pendingEvent: { defId: 'comision_aprieta' } };
    s = paso(s, { type: 'RESOLVE_EVENT', optionIndex: 0 });
    s = resolverEventos(s);
    s = jugarFecha(s);
    s = resolverEventos(s);
    s = jugarFecha(s);
    expect(s.week).toBe(6);
    expect(s.pendingEvent?.defId).toBe('comision_vuelve');
  });

  it('en la primera temporada de la Carrera no hay sede ni "los tres de la comisión": son los que pusieron plata', () => {
    const base = conHistorial([false, false, false]);
    const carrera: GameState = { ...base, mode: 'carrera', seasonNumber: 1 };
    const textos = [
      eventTitle(aprieta, carrera),
      aprieta.text(carrera, { defId: 'comision_aprieta' }),
      ...aprieta.options(carrera, { defId: 'comision_aprieta' }).flatMap((o) => [o.label, o.hint ?? '']),
    ];
    for (let opt = 0; opt < 3; opt++) {
      const c = structuredClone(carrera);
      textos.push(aprieta.resolve(c, { defId: 'comision_aprieta' }, opt, new Rng(1)), ...c.news.slice(0, 1).map((n) => n.text), ...c.clubTimeline.slice(-1).map((e) => e.text));
    }
    const ev = { defId: 'comision_vuelve', fromWeek: 1 };
    textos.push(eventTitle(vuelve, carrera), vuelve.text(carrera, ev));
    for (let opt = 0; opt < 2; opt++) textos.push(vuelve.resolve(structuredClone(carrera), ev, opt, new Rng(1)));
    for (const t of textos) {
      expect(t).not.toMatch(/comisi|sede/i);
    }
    expect(textos.join(' ')).toMatch(/los que pusieron plata/i);
    // Los mismos efectos que con comisión.
    const conComision = structuredClone(base);
    const sinComision = structuredClone(carrera);
    aprieta.resolve(conComision, { defId: 'comision_aprieta' }, 0, new Rng(1));
    aprieta.resolve(sinComision, { defId: 'comision_aprieta' }, 0, new Rng(1));
    expect(sinComision.club.organization - carrera.club.organization).toBe(conComision.club.organization - base.club.organization);
    expect(sinComision.scheduledEvents?.some((e) => e.defId === 'comision_vuelve')).toBe(true);
    // Fuera de la T1 de la Carrera, la comisión sigue siendo la comisión.
    expect(aprieta.text(base, { defId: 'comision_aprieta' })).toMatch(/los tres de la comisión/);
  });
});

describe('el que bajaste de la libreta no vuelve como "el que te dijo que no" (dic 2026)', () => {
  it('"Bajarlo de la lista" lo deja descartado, y la libreta de la temporada no lo guarda', () => {
    const ev = getPreseasonEvent('ps_malas_referencias');
    const s = startPreseason(jugarTemporada(partidaNueva(3)));
    const mp = s.preseason!.market.find((m) => m.status === 'disponible')!;
    const texto = ev.resolve(s, [mp.id], 0, new Rng(1));
    expect(texto).toMatch(/queda descartado/);
    expect(mp.status).toBe('descartado');
    expect(libretaPendienteAlCerrar(s.preseason!.market).map((m) => m.id)).not.toContain(mp.id);
    // El "no" del jugador sí queda en la libreta: ése puede volver.
    const otro = s.preseason!.market.find((m) => m.status === 'disponible')!;
    otro.status = 'rechazo';
    expect(libretaPendienteAlCerrar(s.preseason!.market).map((m) => m.id)).toContain(otro.id);
  });
});

describe('el dúo de amigos respeta la plaza y la caja (dic 2026)', () => {
  const duo = getPreseasonEvent('ps_duo_amigos');
  function verano(): GameState {
    return startPreseason(jugarTemporada(partidaNueva(3)));
  }

  it('con el club rumbo a la plaza no ofrece una figura', () => {
    const s = verano();
    s.preseason!.chosenDivisionId = PLAZA_DIVISION_ID;
    const disponibles = s.preseason!.market.filter((m) => m.status === 'disponible');
    // Todos sin pedido, y la mitad figuras: el dúo sólo puede salir de los otros.
    disponibles.forEach((m, i) => {
      m.demand = undefined;
      m.sportRep = i % 2 === 0 ? BALANCE.plaza.figureRep + 5 : BALANCE.plaza.figureRep - 10;
    });
    for (let seed = 1; seed <= 40; seed++) {
      const ids = duo.pickTargets!(s, new Rng(seed))!;
      for (const id of ids) expect(isMarketFigure(s.preseason!.market.find((m) => m.id === id)!)).toBe(false);
    }
    // Con una sola no figura, no hay dúo.
    disponibles.forEach((m, i) => (m.sportRep = i === 1 ? BALANCE.plaza.figureRep - 10 : BALANCE.plaza.figureRep + 5));
    expect(duo.canFire(s)).toBe(false);
    // Fuera de la plaza, las figuras sí vienen de a dos.
    s.preseason!.chosenDivisionId = undefined;
    s.divisionId = USER_DIVISION_ID;
    expect(duo.canFire(s)).toBe(true);
  });

  it('sin plata para los dos, la oferta se cierra: arreglan juntos con otro club', () => {
    const s = verano();
    const [a, b] = s.preseason!.market.filter((m) => m.status === 'disponible');
    a.signingCost = 60;
    b.signingCost = 60;
    // Desde dic 2026 el pase lo paga el jugador, salvo que pida que lo pague el club.
    a.demand = 'fichaje_pagado';
    b.demand = 'fichaje_pagado';
    s.club.money = 50;
    expect(duo.options(s, [a.id, b.id])[0].hint).toMatch(/se van juntos a otro club/);
    const texto = duo.resolve(s, [a.id, b.id], 0, new Rng(1));
    expect(texto).toMatch(/arreglaron juntos con otro club/);
    expect(a.status).toBe('perdido');
    expect(b.status).toBe('perdido');
    expect(s.club.money).toBe(50);
  });
});

describe('el asado del encargo cuenta "más de la mitad del grupo" (dic 2026)', () => {
  it('7 de 13 cuenta; 6 de 12, no', () => {
    expect(asadoConMasDeLaMitad(7 / 13)).toBe(true);
    expect(asadoConMasDeLaMitad(6 / 12)).toBe(false);
    expect(asadoConMasDeLaMitad(0.55)).toBe(true);
  });

  it('cada asado jugado queda como bueno si y sólo si fue más de la mitad', () => {
    let vistos = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = structuredClone(partidaNueva(seed));
      resolveAsado(s, new Rng(seed));
      for (const a of s.asadoHistory ?? []) {
        vistos++;
        expect(a.good).toBe(a.ratio > 0.5);
      }
    }
    expect(vistos).toBe(30);
  });
});

describe('el que viene en semana de parciales o el Día de la Madre llega con menos piernas (dic 2026)', () => {
  function conMomento(id: string, seed = 5): GameState {
    const s = resolverEventos(partidaNueva(seed));
    return { ...s, weekMoment: { id, title: 'x', text: 'x', day: 'sábado' } };
  }

  it('parciales: los pibes que vienen, vienen cansados; los grandes, no', () => {
    for (const [id, toca] of [['parciales', (a: number) => a <= 24], ['dia_de_la_madre', (a: number) => a >= 30]] as const) {
      const s = structuredClone(conMomento(id));
      rollCallUp(s, new Rng(3));
      let cansados = 0;
      for (const e of s.callUp) {
        const p = s.players.find((x) => x.id === e.playerId)!;
        if (e.status === 'confirmado' && !e.lateArrival && toca(p.age)) {
          expect(e.cansado).toBe(true);
          expect(e.note).toBeTruthy();
          cansados++;
        } else expect(e.cansado).toBeFalsy();
      }
      expect(cansados).toBeGreaterThan(0);
    }
    // Sin momento que cansa, nadie.
    const otro = structuredClone(conMomento('seleccion'));
    rollCallUp(otro, new Rng(3));
    expect(otro.callUp.some((e) => e.cansado)).toBe(false);
  });

  it('el cansado arranca el partido con menos frescura, y al rival le pesa lo mismo', () => {
    let s = conMomento('parciales');
    // Que todos tengan edad de facultad para que el rival también sienta el golpe.
    for (const wp of s.world.players) wp.age = 22;
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    s = paso(s, { type: 'AUTO_LINEUP' });
    const cansado = s.callUp.find((e) => e.cansado);
    expect(cansado).toBeDefined();
    const sinCansancio = { ...s, callUp: s.callUp.map((e) => ({ ...e, cansado: false })), weekMoment: null };
    const con = paso(s, { type: 'START_MATCH' });
    const sin = paso(sinCansancio, { type: 'START_MATCH' });
    if (con.live!.squad.includes(cansado!.playerId)) {
      expect(con.live!.playerFresh[cansado!.playerId]).toBeLessThan(sin.live!.playerFresh[cansado!.playerId]);
    }
    expect(con.live!.rivalFreshness).toBeLessThan(sin.live!.rivalFreshness);
  });
});

describe('el club que tienta a tu figura tiene nombre, y se va ahí (dic 2026)', () => {
  it('el rumor nombra al club, y si se va, juega ahí la temporada que viene', () => {
    const ev = getEvent('oferta_rival');
    let seFue = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = structuredClone(partidaNueva(seed));
      const p = [...s.players].sort((a, b) => b.technique - a.technique)[0];
      p.personality = 'mercenario';
      const texto = ev.text(s, { defId: 'oferta_rival', playerId: p.id });
      const club = s.rivals.find((r) => texto.includes(r.name))?.name;
      expect(club, texto).toBeDefined();
      const desenlace = ev.resolve(s, { defId: 'oferta_rival', playerId: p.id }, 2, new Rng(seed));
      if (!p.leftClub) continue;
      seFue++;
      expect(p.seFueA).toBe(club);
      expect(desenlace).toContain(club!);
    }
    expect(seFue).toBeGreaterThan(0);
  });
});

describe('"solo llega a los de 22:00" llega también a los más tarde (dic 2026)', () => {
  it('llega a las 22:00 y a las 23:00; a las 20:00, no', () => {
    expect(llegaALaHora(['22:00'], '22:00')).toBe(true);
    expect(llegaALaHora(['22:00'], '23:00')).toBe(true);
    expect(llegaALaHora(['22:00'], '22:45')).toBe(true);
    expect(llegaALaHora(['22:00'], '21:30')).toBe(false);
    expect(llegaALaHora([], '10:00')).toBe(true);
    // La liga de 21:30 y 23:00: sólo le pisa el primero.
    expect(horariosQueLePisan(['22:00'], 'martes', ['21:30', '23:00'])).toEqual(['21:30']);
  });

  it('en la convocatoria, a un partido de las 23:00 no llega para el segundo tiempo por el turno', () => {
    let vistos = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = structuredClone(resolverEventos(partidaNueva(seed)));
      const fx = userFixtureOfWeek(s.world, s.week)!;
      fx.time = '23:00';
      fx.date = '2026-03-03'; // un martes
      for (const p of s.players) if (p.agenda) p.agenda = { ...p.agenda, onlyTimes: ['22:00'], lateChance: 0, blockedDays: [] };
      rollCallUp(s, new Rng(seed));
      vistos += s.callUp.filter((e) => e.status === 'confirmado').length;
      expect(s.callUp.some((e) => e.lateArrival)).toBe(false);
    }
    expect(vistos).toBeGreaterThan(0);
  });
});

describe('las opciones que no convenían nunca, segunda tanda (dic 2026)', () => {
  /** Resuelve la opción `opt` en `n` semillas y devuelve los estados. */
  function resolverVarias(base: GameState, defId: string, ev: Partial<{ playerId: string; playerId2: string }>, opt: number, n = 40): GameState[] {
    const def = getEvent(defId);
    return Array.from({ length: n }, (_, i) => {
      const s = structuredClone(base);
      def.resolve(s, { defId, ...ev }, opt, new Rng(i + 1));
      return s;
    });
  }

  it('"Dejarlo ir sin vueltas": se va bien y a los de su puesto se les abren minutos', () => {
    const base = partidaNueva(4);
    const p = base.players[0];
    const [s] = resolverVarias(base, 'quiere_abandonar', { playerId: p.id }, 1, 1);
    const delPuesto = s.players.filter((x) => !x.leftClub && x.position === p.position);
    expect(delPuesto.length).toBeGreaterThan(0);
    for (const x of delPuesto) expect(x.motivation).toBeGreaterThan(base.players.find((y) => y.id === x.id)!.motivation);
    // Respetarle la decisión no hunde el clima como antes (−4).
    expect(s.club.socialClimate).toBeGreaterThanOrEqual(base.club.socialClimate - 1);
  });

  it('"No hay lugar" para el amigo: los de abajo respiran', () => {
    const base = partidaNueva(4);
    const inviter = base.players[0];
    const [s] = resolverVarias(base, 'amigo_talentoso', { playerId: inviter.id }, 1, 1);
    const suplente = s.players.find((x) => x.id !== inviter.id && x.expectedRole !== 'titular')!;
    expect(suplente.motivation).toBeGreaterThan(base.players.find((y) => y.id === suplente.id)!.motivation);
  });

  it('"Acá nadie está por encima del club" ordena el club y el resto lo banca', () => {
    const base = partidaNueva(4);
    const [a, b, c] = base.players;
    a.personality = 'mercenario';
    b.personality = 'mercenario';
    c.personality = 'cumplidor';
    const [s] = resolverVarias(base, 'dos_mercenarios', { playerId: a.id, playerId2: b.id }, 1, 1);
    expect(s.club.organization).toBeGreaterThan(base.club.organization);
    expect(s.players.find((x) => x.id === c.id)!.motivation).toBeGreaterThan(c.motivation);
  });

  it('dejar que se desahoguen a veces une al grupo; otras, no', () => {
    const base = partidaNueva(4);
    const climas = resolverVarias(base, 'grupo_caliente', {}, 1).map((s) => s.club.socialClimate - base.club.socialClimate);
    expect(climas.some((d) => d > 0)).toBe(true);
    expect(climas.some((d) => d < 0)).toBe(true);
  });

  it('hacerse el distraído con la nota del barrio a veces sale gratis', () => {
    const base = { ...partidaNueva(4), week: 6 };
    base.history = [1, 2, 3, 4, 5].map((w) => ({ ...({} as GameState['history'][number]), week: w, won: false, forfeit: false, scoreFor: 60, scoreAgainst: 70 }));
    const estados = resolverVarias(base, 'racha_factura', {}, 1);
    const gratis = estados.filter((s) => s.club.socialPrestige === base.club.socialPrestige && s.club.socialClimate === base.club.socialClimate);
    expect(gratis.length).toBeGreaterThan(0);
    expect(gratis.length).toBeLessThan(estados.length);
  });

  it('mirar para otro lado en la pelea a veces fue el calor del momento: sin secuela', () => {
    const base = partidaNueva(4);
    const [a, b] = base.players;
    const estados = resolverVarias(base, 'bronca_fuerte', { playerId: a.id, playerId2: b.id }, 2);
    const conSecuela = estados.filter((s) => (s.scheduledEvents ?? []).some((e) => e.defId === 'bronca_secuela'));
    expect(conSecuela.length).toBeGreaterThan(0);
    expect(conSecuela.length).toBeLessThan(estados.length);
  });

  it('decirle que no al hijo del sponsor dice algo del club, y el sponsor se va menos', () => {
    const base = partidaNueva(4);
    base.sponsor = { name: 'Ferretería Don Pepe', weekly: 40 } as GameState['sponsor'];
    const estados = resolverVarias(base, 'sponsor_hijo', {}, 2, 80);
    for (const s of estados) expect(s.club.sportPrestige).toBe(Math.min(100, base.club.sportPrestige + 2));
    const sinSponsor = estados.filter((s) => !s.sponsor).length;
    expect(sinSponsor).toBeGreaterThan(0);
    expect(sinSponsor).toBeLessThan(80 * 0.4);
  });

  it('no pagar la multa: a veces se traspapela y no vuelve', () => {
    const base = partidaNueva(4);
    const estados = resolverVarias(base, 'multa_liga', {}, 2);
    const vuelve = estados.filter((s) => (s.scheduledEvents ?? []).some((e) => e.defId === 'multa_duplicada')).length;
    expect(vuelve).toBeGreaterThan(0);
    expect(vuelve).toBeLessThan(estados.length);
  });

  it('que descuenten la multa duplicada: cobra aunque no haya caja y no te anota entre los deudores', () => {
    const base = partidaNueva(4);
    base.club.money = 10;
    const [pagar] = resolverVarias(base, 'multa_duplicada', {}, 0, 1);
    const [descontar] = resolverVarias(base, 'multa_duplicada', {}, 1, 1);
    expect(pagar.clubTimeline.some((e) => /deudores/.test(e.text))).toBe(true);
    expect(descontar.clubTimeline.some((e) => /deudores/.test(e.text))).toBe(false);
    expect(descontar.club.money).toBe(10 - 50);
    expect(descontar.club.sportPrestige).toBeGreaterThan(pagar.club.sportPrestige);
  });

  it('la rifa relámpago se come una gestión; "no hay tiempo" la guarda', () => {
    const ev = getPreseasonEvent('ps_rifa_urgente');
    const s = startPreseason(jugarTemporada(partidaNueva(3)));
    s.club.money = 200;
    const rifa = structuredClone(s);
    ev.resolve(rifa, [], 0, new Rng(1));
    expect(rifa.preseason!.gestionesLeft).toBe(s.preseason!.gestionesLeft - 1);
    const nada = structuredClone(s);
    ev.resolve(nada, [], 1, new Rng(1));
    expect(nada.preseason!.gestionesLeft).toBe(s.preseason!.gestionesLeft);
  });

  it('el confirmado que se borró: llamarlo es una gestión, y darle espacio a veces alcanza', () => {
    const ev = getPreseasonEvent('ps_confirmado_desaparece');
    const s = startPreseason(jugarTemporada(partidaNueva(3)));
    const p = s.players.find((x) => !x.leftClub)!;
    s.preseason!.continuity[p.id] = 'confirmado';
    const llamar = structuredClone(s);
    ev.resolve(llamar, [p.id], 0, new Rng(1));
    expect(llamar.preseason!.gestionesLeft).toBe(s.preseason!.gestionesLeft - 1);
    let volvio = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const c = structuredClone(s);
      ev.resolve(c, [p.id], 1, new Rng(seed));
      if (c.preseason!.continuity[p.id] === 'confirmado') volvio++;
      expect(c.preseason!.gestionesLeft).toBe(s.preseason!.gestionesLeft);
    }
    expect(volvio).toBeGreaterThan(0);
    expect(volvio).toBeLessThan(40);
  });
});

describe('ninguna divisional con dos camisetas iguales (P1-09, dic 2026)', () => {
  const key = (c: [string, string]) => c.join('|').toLowerCase();
  function porDivision(s: GameState): Map<string, { name: string; colors: [string, string]; isUser?: boolean }[]> {
    const out = new Map<string, { name: string; colors: [string, string]; isUser?: boolean }[]>();
    for (const e of s.world.entries) {
      const t = s.world.teams.find((x) => x.id === e.teamId)!;
      const c = s.world.clubs.find((x) => x.id === t.clubId)!;
      (out.get(e.divisionId) ?? out.set(e.divisionId, []).get(e.divisionId)!).push(c);
    }
    return out;
  }

  it('en todas las divisionales del mundo, cada club con su par; el del usuario, intacto', () => {
    for (const par of CLUB_COLORS) {
      for (const seed of [1, 2, 3, 4]) {
        const s = createNewGame(seed);
        s.club.colors = par;
        s.world = buildWorld(s, new Rng(seed));
        for (const [div, clubes] of porDivision(s)) {
          const pares = clubes.map((c) => key(c.colors));
          expect(new Set(pares).size, `${div}: ${pares.join(', ')}`).toBe(pares.length);
          const user = clubes.find((c) => c.isUser);
          if (user) expect(user.colors).toEqual(par);
          // Y nadie choca con el usuario (P1-16 sigue valiendo).
          for (const c of clubes) {
            if (c.isUser) continue;
            expect(c.colors[0].toLowerCase()).not.toBe(par[0].toLowerCase());
          }
        }
      }
    }
  });

  it('el que no repetía se queda con su camiseta de siempre', () => {
    const s = createNewGame(5);
    const antes = new Map(s.world.clubs.map((c) => [c.name, key(coloresSinChoque(clubIdentity(c.name).colors, s.club.colors ?? CLUB_COLORS[0]))]));
    let iguales = 0;
    let cambiados = 0;
    for (const clubes of porDivision(s).values()) {
      const cuenta = new Map<string, number>();
      for (const c of clubes) if (!c.isUser) cuenta.set(antes.get(c.name)!, (cuenta.get(antes.get(c.name)!) ?? 0) + 1);
      for (const c of clubes) {
        if (c.isUser) continue;
        const original = antes.get(c.name)!;
        if (cuenta.get(original) === 1) {
          expect(key(c.colors)).toBe(original);
          iguales++;
        } else if (key(c.colors) !== original) cambiados++;
      }
    }
    expect(iguales).toBeGreaterThan(0);
    expect(cambiados).toBeGreaterThan(0);
    // Las camisetas nuevas son sólo para los rivales: la fundación sigue ofreciendo las diez.
    expect(RIVAL_COLORS.slice(0, CLUB_COLORS.length)).toEqual(CLUB_COLORS);
    expect(RIVAL_COLORS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(RIVAL_COLORS.map(key)).size).toBe(RIVAL_COLORS.length);
    expect(RIVAL_COLORS.flat().map((c) => c.toLowerCase())).not.toContain('#e07a2a');
  });
});
