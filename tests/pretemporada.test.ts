import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/game/balance';
import { projectedWeekClose, weeklyFee } from '../src/game/economy';
import { activePlayers } from '../src/game/match';
import { computeSeasonEvaluation, figuraDeLaTemporada } from '../src/game/evaluation';
import { applyPromotionRelegation, userSeasonFate } from '../src/game/pyramid';
import { rivalryWith } from '../src/game/leagueLife';
import { closePreseason, confirmedPlayers, createPreseasonNewGame, inscriptionOffer, promesaDe, signMarketPlayer, startSeasonFromPreseason } from '../src/game/preseason';
import { PRESEASON_EVENTS } from '../src/game/preseasonEvents';
import type { GameState } from '../src/game/types';
import { buildMarket, MARKET_SEED_NAMES, marketToPlayer, ORIGIN_SITUATIONS, worldToMarket } from '../src/data/market';
import { Rng } from '../src/game/rng';
import { fechaCorta, semanaDeCierre } from '../src/game/timeline';
import { largoDeTemporada } from '../src/ui/Timeline';
import { weekShort } from '../src/ui/helpers';
import { closingRisks } from '../src/ui/PreseasonView';
import { jugarFecha, jugarTemporada, partidaNueva, paso } from './jugar';

/** Avanza la pretemporada semana a semana sin contactar a nadie y la cierra. */
function cerrarSinJugarla(s: GameState): GameState {
  let guard = 0;
  while (s.phase === 'preseason') {
    if (++guard > 12) throw new Error('la pretemporada no cierra nunca');
    const ps = s.preseason!;
    if (ps.pendingEvent) {
      s = paso(s, { type: 'PS_RESOLVE_EVENT', optionIndex: 0 });
      s = paso(s, { type: 'PS_DISMISS_EVENT_OUTCOME' });
      continue;
    }
    s = ps.week >= ps.totalWeeks ? paso(s, { type: 'PS_CLOSE' }) : paso(s, { type: 'PS_ADVANCE' });
  }
  return s;
}

describe('la pretemporada de una partida nueva', () => {
  const inicio = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(5) });

  it('arranca con la inscripción abierta y sin liga elegida', () => {
    expect(inicio.phase).toBe('preseason');
    expect(inicio.preseason!.week).toBe(1);
    expect(inicio.preseason!.chosenDivisionId).toBeNull();
    expect(inicio.preseason!.gestionesLeft).toBe(BALANCE.preseason.gestionesPerWeek);
  });

  it('la oferta de ligas tiene al menos la de siempre (abierta) y una alternativa', () => {
    const offer = inscriptionOffer(inicio);
    expect(offer.length).toBeGreaterThanOrEqual(2);
    const actual = offer.find((o) => o.isCurrent)!;
    expect(actual).toBeDefined();
    expect(actual.locked).toBeFalsy();
    expect(actual.trusts).toBe(true);
    for (const o of offer) {
      expect(o.weeks).toBeGreaterThan(0);
      expect(o.gameTimes.length).toBeGreaterThan(0);
    }
  });

  it('no deja elegir una liga que no está en la oferta o que te rechaza', () => {
    const cerrada = inscriptionOffer(inicio).find((o) => o.locked);
    const s1 = paso(inicio, { type: 'PS_CHOOSE_LEAGUE', divisionId: 'dv_no_existe' });
    expect(s1.preseason!.chosenDivisionId).toBeNull();
    if (cerrada) {
      const s2 = paso(inicio, { type: 'PS_CHOOSE_LEAGUE', divisionId: cerrada.divisionId });
      expect(s2.preseason!.chosenDivisionId).toBeNull();
    }
  });

  it('elegir la liga de siempre y cerrar deja al club inscripto y con plantel para jugar', () => {
    const actual = inscriptionOffer(inicio).find((o) => o.isCurrent)!;
    let s = paso(inicio, { type: 'PS_CHOOSE_LEAGUE', divisionId: actual.divisionId });
    expect(s.preseason!.chosenDivisionId).toBe(actual.divisionId);

    s = cerrarSinJugarla(s);
    expect(s.phase).toBe('preseasonEnd');
    expect(s.preseason!.summary).not.toBeNull();

    s = paso(s, { type: 'START_SEASON' });
    expect(s.phase).toBe('planning');
    expect(s.week).toBe(1);
    // "Arrancaste con" es la caja del arranque de la temporada, no la de antes de la pretemporada.
    expect(s.startingMoney).toBe(s.club.money);
    expect(s.divisionId).toBe(actual.divisionId);
    expect(activePlayers(s.players).length).toBeGreaterThanOrEqual(BALANCE.preseason.minPlayers);
    // La temporada que arranca es coherente con la liga elegida.
    expect(s.seasonLength).toBe(s.rivals.length);
    expect(s.schedule).toHaveLength(s.seasonLength);
    expect(s.standings).toHaveLength(s.rivals.length + 1);
    expect(s.standings.every((r) => r.wins === 0 && r.losses === 0)).toBe(true);
  });

  it('cerrar sin elegir liga te anota igual en la de siempre, con recargo', () => {
    const cajaAntes = inicio.club.money;
    const s = cerrarSinJugarla(inicio);
    expect(s.phase).toBe('preseasonEnd');
    const actual = inscriptionOffer(inicio).find((o) => o.isCurrent)!;
    const jugando = paso(s, { type: 'START_SEASON' });
    expect(jugando.divisionId).toBe(actual.divisionId);
    expect(jugando.club.money).toBeLessThan(cajaAntes);
    expect(confirmedPlayers(s).length).toBeGreaterThanOrEqual(BALANCE.preseason.minPlayers);
  });
});

describe('el nivel de cada liga se lee contra el plantel propio (oct 2026)', () => {
  // Antes era absoluto: la Divisional C decía "Nivel para pasear" a un club
  // recién descendido con 1-8, que en la C la iba a pelear.
  const base = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(5) });
  const conTecnica = (technique: number): GameState => ({
    ...base,
    players: base.players.map((p) => ({ ...p, technique })),
  });
  const ORDEN = ['Nivel para pasear', 'Nivel accesible', 'Nivel parejo', 'Nivel duro', 'Nivel muy duro'];

  it('la misma liga se lee más dura para un plantel flojo que para uno fuerte', () => {
    const flojo = inscriptionOffer(conTecnica(45));
    const fuerte = inscriptionOffer(conTecnica(90));
    for (const o of flojo) {
      const f = fuerte.find((x) => x.divisionId === o.divisionId)!;
      expect(ORDEN).toContain(o.levelLabel);
      expect(ORDEN.indexOf(o.levelLabel)).toBeGreaterThanOrEqual(ORDEN.indexOf(f.levelLabel));
    }
    // Con 45 de técnica ninguna liga es para pasear; con 90, ninguna es muy dura.
    expect(flojo.some((o) => o.levelLabel === 'Nivel para pasear')).toBe(false);
    expect(fuerte.some((o) => o.levelLabel === 'Nivel muy duro')).toBe(false);
  });

  it('el que se quiere ir no cuenta para medir el plantel', () => {
    // El mejor jugador con 99 y todos los demás con 40: si se va, el plantel es el de 40.
    const s: GameState = structuredClone(conTecnica(40));
    const crack = s.players.find((p) => !p.leftClub)!;
    crack.technique = 99;
    const conCrack = inscriptionOffer(s);
    s.preseason!.continuity[crack.id] = 'quiere_irse';
    const sinCrack = inscriptionOffer(s);
    expect(sinCrack.map((o) => o.levelLabel)).toEqual(inscriptionOffer(conTecnica(40)).map((o) => o.levelLabel));
    expect(sinCrack.some((o, i) => ORDEN.indexOf(o.levelLabel) > ORDEN.indexOf(conCrack[i].levelLabel))).toBe(true);
  });
});

describe('la tesorera mira la ficha de verdad', () => {
  const evento = PRESEASON_EVENTS.find((e) => e.id === 'ps_rifa_urgente')!;
  const base = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(5) });
  const actual = inscriptionOffer(base).find((o) => o.isCurrent)!;
  const conCaja = (money: number, week = base.preseason!.totalWeeks - 1): GameState => {
    const s: GameState = structuredClone(base);
    s.club.money = money;
    s.preseason!.week = week;
    s.preseason!.chosenDivisionId = actual.divisionId;
    return s;
  };

  it('no avisa que "la caja no llega" cuando la caja cubre la ficha y el mantenimiento que queda', () => {
    // Una semana antes del cierre queda un mantenimiento por pagar.
    const sobra = conCaja(actual.fee + BALANCE.preseason.weeklyUpkeep + 10);
    expect(evento.canFire(sobra)).toBe(false);
  });

  it('avisa cuando falta, y dice cuánto cuesta la ficha de la liga elegida', () => {
    const corta = conCaja(actual.fee - 50);
    expect(evento.canFire(corta)).toBe(true);
    expect(evento.text(corta, [])).toContain(`hay $${actual.fee - 50} y la inscripción cuesta $${actual.fee}`);
    // Cubre la ficha pero no el mantenimiento que queda: lo dice con las dos cifras.
    const justa = conCaja(actual.fee + 10);
    expect(evento.canFire(justa)).toBe(true);
    expect(evento.text(justa, [])).toContain(`de acá al cierre se van otros $${BALANCE.preseason.weeklyUpkeep}`);
  });
});

describe('el cierre no se contradice con el que firmó y después se borró', () => {
  it('no lo lista como fichaje ni le deja una promesa viva: está en "no siguieron"', () => {
    let s = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(5) });
    s = { ...s, club: { ...s.club, money: 5000 } };
    const mp = s.preseason!.market.find((m) => m.status === 'disponible')!;
    s = paso(s, { type: 'PS_OPEN_NEGOTIATION', id: mp.id, isMarket: true });
    s = paso(s, { type: 'PS_NEGOTIATE', decision: 'accept' });
    s = paso(s, { type: 'PS_DISMISS_OUTCOME' });
    const fichado = s.players.find((p) => !p.leftClub && p.name === mp.name)!;
    expect(fichado).toBeDefined();
    expect(s.preseason!.continuity[fichado.id]).toBe('confirmado');
    // Se borra antes del cierre (el evento "Un confirmado se borró"), con una
    // promesa hecha en la negociación.
    const conPromesa: GameState = structuredClone(s);
    conPromesa.preseason!.continuity[fichado.id] = 'no_respondio';
    if (!conPromesa.promises.some((pr) => pr.playerId === fichado.id)) {
      conPromesa.promises.push({ playerId: fichado.id, playerName: fichado.name, type: 'cuota', label: `${fichado.name}: Pagar media cuota`, season: s.seasonNumber });
    }
    const fin = cerrarSinJugarla(conPromesa);
    expect(fin.phase).toBe('preseasonEnd');
    const summary = fin.preseason!.summary!;
    expect(summary.lost.some((e) => e.id === fichado.id)).toBe(true);
    expect(summary.signed.some((e) => e.label === fichado.name)).toBe(false);
    expect(summary.roster.some((e) => e.id === fichado.id)).toBe(false);
    expect(summary.promises.some((l) => l.includes(fichado.name))).toBe(false);
    expect(fin.promises.some((pr) => pr.playerId === fichado.id)).toBe(false);
    // El que firmó y sigue, en cambio, es fichaje con ficha.
    const sigue = cerrarSinJugarla(s).preseason!.summary!;
    expect(sigue.signed.some((e) => e.id === fichado.id)).toBe(true);
  });
});

describe('de una temporada a la siguiente', () => {
  it('el cierre abre la pretemporada con el mismo plantel, y el verano mueve al mundo', () => {
    // Sin gestión del manager la caja puede quebrar antes del cierre (hallazgo
    // 13 del diagnóstico): acá se mide el paso de temporada, no la economía.
    const arranque = partidaNueva(9);
    const fin = jugarTemporada({ ...arranque, club: { ...arranque.club, money: 3000 } });
    expect(fin.phase).toBe('seasonEnd');
    const personasAntes = new Set(fin.world.players.map((p) => p.id));

    const ps = paso(fin, { type: 'NEW_SEASON' });
    expect(ps.phase).toBe('preseason');
    expect(ps.seasonNumber).toBe(fin.seasonNumber + 1);
    expect(ps.pastSeasons).toHaveLength(fin.pastSeasons.length + 1);
    // Los que estaban siguen siendo los mismos ids: nadie se regenera.
    const idsAntes = new Set(activePlayers(fin.players).map((p) => p.id));
    for (const p of activePlayers(ps.players)) expect(idsAntes.has(p.id)).toBe(true);
    // El mundo tiene memoria: la mayoría de las personas del año pasado siguen ahí.
    const siguen = ps.world.players.filter((p) => personasAntes.has(p.id)).length;
    expect(siguen / personasAntes.size).toBeGreaterThan(0.6);
  });

  it('la historia del club anota el cierre después de los playoffs, con su etiqueta, y recuerda cuántas fechas tuvo cada temporada', () => {
    // Antes: "T1 · Sem 9 · Cierra la temporada 1" encima de "T1 · Sem 10 ·
    // Quedamos afuera en la semifinal", y la semifinal decía "Sem 10".
    const arranque = partidaNueva(9);
    const fin = jugarTemporada({ ...arranque, club: { ...arranque.club, money: 3000 } });
    const ps = paso(fin, { type: 'NEW_SEASON' });
    const cierre = ps.clubTimeline.find((e) => /^Cierra la temporada 1/.test(e.text))!;
    expect(cierre.week).toBe(semanaDeCierre(fin));
    expect(fechaCorta(cierre.week, fin.seasonLength)).toBe('Cierre');
    expect(fechaCorta(fin.seasonLength + 1, fin.seasonLength)).toBe('Semis');
    expect(fechaCorta(fin.seasonLength + 2, fin.seasonLength)).toBe('Final');
    expect(fechaCorta(fin.seasonLength, fin.seasonLength)).toBe(`Sem ${fin.seasonLength}`);
    expect(fechaCorta(0, fin.seasonLength)).toBe('Pretemp.');
    // La columna corta de la crónica, los movimientos y los últimos partidos.
    expect(weekShort(4, 9)).toBe('S4');
    expect(weekShort(0, 9)).toBe('Pret.');
    expect(weekShort(10, 9)).toBe('Semis');
    expect(weekShort(11, 9)).toBe('Final');
    expect(weekShort(8, 7)).toBe('Semis');
    // Ningún hito de la temporada 1 quedó anotado después del cierre.
    const idx = ps.clubTimeline.indexOf(cierre);
    for (const e of ps.clubTimeline.slice(0, idx)) if (e.season === 1) expect(e.week).toBeLessThanOrEqual(cierre.week);
    // Y el palmarés recuerda las fechas de la temporada, para etiquetar sus semanas.
    expect(ps.pastSeasons.at(-1)!.seasonLength).toBe(fin.seasonLength);
    expect(largoDeTemporada({ ...ps, seasonLength: 7 })(1)).toBe(fin.seasonLength);
    expect(largoDeTemporada({ ...ps, seasonLength: 7 })(2)).toBe(7);
  });

  it('el dúo que viene junto desde el mundo se muda al club: el pool no los tiene dos veces', () => {
    // El fuzz lo encontró: firmados por el evento, seguían en el pool como
    // libres, y al verano siguiente "se acomodaban solos" en otro club con tu
    // mismo jugador adentro (dos "Alejo Camejo", uno nuestro y uno rival).
    const arranque = partidaNueva(9);
    const fin = jugarTemporada({ ...arranque, club: { ...arranque.club, money: 3000 } });
    let s = paso(fin, { type: 'NEW_SEASON' });
    const rng = new Rng(3);
    const [wa, wb] = s.world.players.slice(0, 2);
    const a = { ...worldToMarket(wa, 'Otro Club', rng), demand: null };
    const b = { ...worldToMarket(wb, 'Otro Club', rng), demand: null };
    s = {
      ...s,
      club: { ...s.club, money: 5000 },
      preseason: { ...s.preseason!, market: [...s.preseason!.market, a, b], pendingEvent: { defId: 'ps_duo_amigos', targetIds: [a.id, b.id] } },
    };
    s = paso(s, { type: 'PS_RESOLVE_EVENT', optionIndex: 0 });
    expect(s.players.map((p) => p.name)).toEqual(expect.arrayContaining([a.name, b.name]));
    expect(s.world.players.some((wp) => wp.id === wa.id || wp.id === wb.id)).toBe(false);
  });
});

describe('la memoria entre temporadas: el título y la bronca cruzan el verano', () => {
  const arranque = partidaNueva(9);
  const fin = jugarTemporada({ ...arranque, club: { ...arranque.club, money: 3000 } });
  const confirmados = (s: GameState) => Object.values(s.preseason!.continuity).filter((c) => c === 'confirmado').length;

  it('el que se fue masticando bronca no vuelve como si nada, y la pretemporada lo cuenta', () => {
    // Un leal, que siempre confirma, con una ruptura viva al cierre.
    const leal = activePlayers(fin.players).find((p) => p.personality === 'leal') ?? activePlayers(fin.players)[0];
    const conBronca: GameState = structuredClone(fin);
    const p = conBronca.players.find((x) => x.id === leal.id)!;
    p.grievance = { cause: 'minutos', level: 3, hits: 4, season: fin.seasonNumber, sinceWeek: 3, lastHitWeek: fin.seasonLength };
    p.grudge = null;
    let vistos = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const ps = paso({ ...conBronca, seed }, { type: 'NEW_SEASON' });
      const st = ps.preseason!.continuity[leal.id];
      // Red de seguridad aparte (mínimo de confirmados), la bronca nunca deja un "confirmado" limpio.
      if (st === 'confirmado') continue;
      vistos += 1;
      expect(['quiere_irse', 'pide_condicion', 'dudando']).toContain(st);
      if (st === 'pide_condicion') expect(ps.preseason!.playerDemands[leal.id]).toBe('minutos');
      expect(ps.preseason!.log.some((l) => l.includes(leal.name) && /bronca|cuenta hecha|bolso/.test(l))).toBe(true);
    }
    expect(vistos).toBeGreaterThan(0);
    // Sin bronca, el leal confirma siempre.
    const sinBronca = paso({ ...fin, seed: 1 }, { type: 'NEW_SEASON' });
    expect(sinBronca.preseason!.continuity[leal.id]).toBe('confirmado');
  });

  it('el campeón vuelve con más ganas y menos ganas de irse', () => {
    // La base sin título tampoco puede venir de un ascenso (que también pesa):
    // la primera temporada que termine sin subir.
    let base = fin;
    for (let seed = 9; seed <= 40 && applyPromotionRelegation({ ...base, playoffs: null }).userMoved === 'ascenso'; seed++) {
      const a = partidaNueva(seed);
      base = jugarTemporada({ ...a, club: { ...a.club, money: 3000 } });
    }
    const fin_ = base;
    const campeon: GameState = structuredClone(fin_);
    campeon.playoffs = { qualified: true, userCup: 'oro', ties: [], champions: { oro: 'club' } };
    let conTitulo = 0;
    let sinTitulo = 0;
    let logs = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const a = paso({ ...campeon, seed }, { type: 'NEW_SEASON' });
      const b = paso({ ...fin_, playoffs: null, seed }, { type: 'NEW_SEASON' });
      conTitulo += confirmados(a);
      sinTitulo += confirmados(b);
      if (a.preseason!.log.some((l) => /El título pesa/.test(l))) logs += 1;
      const moralA = activePlayers(a.players).reduce((t, p) => t + p.motivation, 0) / activePlayers(a.players).length;
      const moralB = activePlayers(b.players).reduce((t, p) => t + p.motivation, 0) / activePlayers(b.players).length;
      expect(moralA).toBeGreaterThan(moralB);
    }
    expect(conTitulo).toBeGreaterThan(sinTitulo);
    expect(logs).toBeGreaterThan(0);
  });

  it('el subcampeón que sube sin copa lo cuenta como ascenso, no como título', () => {
    // Perdió la final de la Copa de Oro: no hay título, pero los dos finalistas suben.
    const rival = fin.rivals[0];
    const subcampeon: GameState = structuredClone(fin);
    subcampeon.playoffs = {
      qualified: true,
      userCup: 'oro',
      ties: [
        { id: 'f', cup: 'oro', round: 'final', week: fin.seasonLength + 2, homeId: 'club', awayId: rival.id, scoreHome: 60, scoreAway: 70, winnerId: rival.id, isUserMatch: true },
      ],
      champions: { oro: rival.id },
    };
    // El cierre lo llama subcampeón sólo si la final perdida fue la de Oro:
    // la de Plata (los del 5° al 8°) es "Finalistas de la Copa de Plata".
    expect(computeSeasonEvaluation(subcampeon).outcomeTitle).toMatch(/Subcampeones/);
    const plata: GameState = structuredClone(subcampeon);
    plata.playoffs = { ...plata.playoffs!, userCup: 'plata', ties: [{ ...plata.playoffs!.ties[0], cup: 'plata' }], champions: { plata: rival.id } };
    expect(computeSeasonEvaluation(plata).outcomeTitle).toMatch(/Finalistas de la Copa de Plata/);
    expect(computeSeasonEvaluation(plata).outcomeTitle).not.toMatch(/Subcampeones/);
    let ascensos = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const a = paso({ ...subcampeon, seed }, { type: 'NEW_SEASON' });
      const log = a.preseason!.log;
      expect(log.some((l) => /El título pesa/.test(l))).toBe(false);
      if (log.some((l) => /El ascenso pesa/.test(l))) ascensos += 1;
      // Y la inscripción no le dice "tu categoría de siempre" a la divisional
      // que pisa por primera vez: le dice que subió, y de dónde.
      expect(a.divisionId).not.toBe(fin.divisionId);
      expect(a.preseason!.movido).toEqual({ kind: 'ascenso', fromDivisionId: fin.divisionId });
      // Y el palmarés anota en qué categoría se jugó y que el año terminó subiendo.
      const ultima = a.pastSeasons[a.pastSeasons.length - 1];
      expect(ultima.division).toMatch(/Liga Universitaria · Divisional/);
      expect(ultima.moved?.kind).toBe('ascenso');
      expect(ultima.moved?.to).toBeTruthy();
      const actual = inscriptionOffer(a).find((o) => o.isCurrent)!;
      expect(actual.note).toMatch(/La categoría a la que subiste/);
      expect(actual.note).not.toMatch(/de siempre/);
      expect(actual.trusts).toBe(true);
    }
    expect(ascensos).toBeGreaterThan(0);
    // Sin movimiento, la de siempre sigue siendo la de siempre.
    // A mitad de tabla y sin playoffs: ni sube ni baja. (Antes usaba la tabla de `fin` tal
    // cual, y si la semilla dejaba al club entre los dos últimos, el "quieto" descendía.)
    const rivalesOrdenados = fin.standings
      .filter((r) => r.teamId !== 'club')
      .sort((a, b) => b.wins - a.wins || b.pointsFor - b.pointsAgainst - (a.pointsFor - a.pointsAgainst));
    const medio = rivalesOrdenados[4];
    // Y con victorias que dejen al menos dos arriba y dos abajo: copiar la fila
    // del 5° no alcanza si hay seis empatados en victorias (la minitabla con los
    // resultados de verdad puede dejar al club último y hacerlo descender).
    const ws = rivalesOrdenados.map((r) => r.wins);
    const enElMedio = (w: number) => ws.filter((x) => x > w).length >= 2 && ws.filter((x) => x < w).length >= 2;
    const w = Array.from({ length: ws[0] + 1 }, (_, i) => i).find(enElMedio) ?? (ws[1] + ws[ws.length - 2]) / 2;
    const mitad = fin.standings.map((r) => (r.teamId === 'club' ? { ...medio, teamId: 'club', wins: w, losses: medio.wins + medio.losses - w } : r));
    const quieto = paso({ ...fin, standings: mitad, playoffs: null, seed: 1 }, { type: 'NEW_SEASON' });
    expect(quieto.preseason!.movido).toBeUndefined();
    expect(inscriptionOffer(quieto).find((o) => o.isCurrent)!.note).toMatch(/de siempre/);
    expect(quieto.pastSeasons[quieto.pastSeasons.length - 1].moved).toBeUndefined();
  });

  it('el que desciende no lee "el club está mejor que como lo encontraste" (nov 2026)', () => {
    // Último de la tabla, sin playoffs, con caja sana y nadie que se fue: antes
    // titulaba "Club ordenado y sostenible" al lado del sello del descenso.
    const ultimo: GameState = structuredClone(fin);
    ultimo.playoffs = null;
    ultimo.club.money = 3000;
    ultimo.standings = ultimo.standings.map((r) =>
      r.teamId === 'club' ? { ...r, wins: 0, losses: r.wins + r.losses, pointsFor: 0 } : r
    );
    expect(userSeasonFate(ultimo)?.kind).toBe('descenso');
    const ev = computeSeasonEvaluation(ultimo);
    expect(ev.outcomeTitle).toMatch(/descenso|más abajo/);
    expect(ev.outcomeText).not.toMatch(/mejor que al arrancar la temporada/);
  });

  it('con la caja más flaca que al arrancar no dice "caja sana" (dic 2026)', () => {
    // $213 → $137, nadie se fue, mitad de tabla: leía "Club ordenado y
    // sostenible. Caja sana…" al lado del aviso de que no llegaba a la ficha.
    const flaca: GameState = structuredClone(fin);
    flaca.playoffs = null;
    flaca.playersLeftCount = 0;
    flaca.memorableMoments = [];
    flaca.startingMoney = 213;
    flaca.club.money = 137;
    const ev = computeSeasonEvaluation(flaca);
    expect(ev.outcomeText).not.toMatch(/Caja sana|mejor que al arrancar la temporada/);
    const sana: GameState = structuredClone(flaca);
    sana.club.money = 400;
    expect(computeSeasonEvaluation(sana).outcomeTitle).not.toBe('Club ordenado, con la caja justa');
    // Ordenado y sostenible se compara con el arranque de la temporada, no con
    // "como lo encontraste" (en una Carrera el club lo fundaste vos).
    const ordenado = computeSeasonEvaluation(sana);
    if (ordenado.outcomeTitle === 'Club ordenado y sostenible') {
      expect(ordenado.outcomeText).toMatch(/mejor que al arrancar la temporada/);
    }
    expect(ordenado.outcomeText).not.toMatch(/lo encontraste/);
  });

  it('arrancando con $0, $31 al cierre no es "Salud financiera: Excelente" (Carrera T1, dic 2026)', () => {
    // La T1 de la Carrera arranca con la caja en cero: $31 al cierre daba
    // Excelente y "La caja está sana" al lado del aviso de que no llega a la ficha.
    const cero: GameState = structuredClone(fin);
    cero.playoffs = null;
    cero.playersLeftCount = 0;
    cero.memorableMoments = [];
    cero.startingMoney = 0;
    cero.club.money = 31;
    const ev = computeSeasonEvaluation(cero);
    const caja = ev.dimensions.find((d) => d.key === 'finance')!;
    expect(caja.grade).not.toBe('Excelente');
    expect(caja.grade).not.toBe('Buena');
    expect(caja.detail).toMatch(/la inscripción del año que viene es de \$\d+/);
    expect(ev.outcomeText).not.toMatch(/caja está sana|Caja sana/i);
    // Con la ficha cubierta y más, sí está bien.
    cero.club.money = 700;
    expect(computeSeasonEvaluation(cero).dimensions.find((d) => d.key === 'finance')!.grade).toBe('Excelente');
    // Con la partida terminada (quiebra) no hay "año que viene" (dic 2026).
    const quebrado: GameState = { ...structuredClone(cero), phase: 'gameOver' };
    quebrado.club.money = -215;
    const detalle = computeSeasonEvaluation(quebrado).dimensions.find((d) => d.key === 'finance')!.detail;
    expect(detalle).not.toMatch(/año que viene/);
    expect(detalle).toMatch(/^Caja final:/);
  });
});

/**
 * El id del fichado lleva la temporada: los ids de mercado (mk1, mk2…) se
 * repiten cada verano, y sin ella el mk5 de la T2 heredaba el id del mk5 de la
 * T1 si los nombres medían lo mismo. Dos personas con un id: las estadísticas
 * se sumaban en una y la ficha abría la otra. Lo encontró el fuzz (sep 2026).
 */
describe('el id del fichado es único entre temporadas (sep 2026)', () => {
  it('el mismo lugar del mercado da ids distintos en la T1 y la T2', () => {
    const s = createPreseasonNewGame(5);
    const mp = s.preseason!.market[0];
    const t1 = marketToPlayer(mp, 'pagada', 'suplente', 1, new Rng(1));
    const t2 = marketToPlayer(mp, 'pagada', 'suplente', 2, new Rng(1));
    expect(t1.id).not.toBe(t2.id);
    expect(t1.id).toMatch(/^sg_1_/);
    expect(t2.id).toMatch(/^sg_2_/);
    // Y dos lugares distintos del mismo mercado tampoco se pisan.
    const otro = marketToPlayer(s.preseason!.market[1], 'pagada', 'suplente', 1, new Rng(1));
    expect(otro.id).not.toBe(t1.id);
  });
});

describe('la figura del año en el cierre (nov 2026)', () => {
  it('es el que más veces fue figura del partido, jugó la mitad o más y tiene promedios de verdad', () => {
    for (const seed of [3, 7, 21]) {
      const fin = jugarTemporada(partidaNueva(seed));
      const f = figuraDeLaTemporada(fin);
      expect(f).not.toBeNull();
      const jugados = fin.history.filter((m) => !m.forfeit);
      const mvps = new Map<string, number>();
      for (const m of jugados) if (m.mvpId) mvps.set(m.mvpId, (mvps.get(m.mvpId) ?? 0) + 1);
      expect(f!.mvps).toBe(mvps.get(f!.playerId) ?? 0);
      expect(f!.partidos).toBeGreaterThanOrEqual(Math.ceil(jugados.length / 2));
      // Nadie que haya jugado la mitad tiene más figuras que él.
      for (const [id, n] of mvps) {
        const partidos = jugados.filter((m) => m.box.some((l) => l.playerId === id && l.minutes > 0)).length;
        if (partidos >= Math.ceil(jugados.length / 2)) expect(n).toBeLessThanOrEqual(f!.mvps);
      }
      for (const v of [f!.pts, f!.reb, f!.ast]) expect(Number.isFinite(v) && v >= 0).toBe(true);
    }
  });

  it('la vitrina de la Historia la guarda con la temporada', () => {
    const fin = jugarTemporada(partidaNueva(3));
    const siguiente = paso({ ...fin, seed: 1 }, { type: 'NEW_SEASON' });
    expect(siguiente.pastSeasons.at(-1)!.figura).toBe(figuraDeLaTemporada(fin)!.name);
  });

  it('sin partidos jugados no hay figura', () => {
    expect(figuraDeLaTemporada({ ...partidaNueva(4), history: [] })).toBeNull();
  });
});

describe('negociar con el plantel (nov 2026)', () => {
  it('con alguien que no pide nada no se abre ni se gasta la gestión', () => {
    const s = createPreseasonNewGame(5);
    const ps = s.preseason!;
    const sinPedido = s.players.find((p) => !ps.playerDemands[p.id])!;
    const despues = paso(s, { type: 'PS_OPEN_NEGOTIATION', id: sinPedido.id, isMarket: false });
    expect(despues.preseason!.negotiation).toBeNull();
    expect(despues.preseason!.gestionesLeft).toBe(ps.gestionesLeft);
    const conPedido = Object.keys(ps.playerDemands)[0];
    if (conPedido) {
      const abierta = paso(s, { type: 'PS_OPEN_NEGOTIATION', id: conPedido, isMarket: false });
      expect(abierta.preseason!.negotiation?.targetId).toBe(conPedido);
      expect(abierta.preseason!.gestionesLeft).toBe(ps.gestionesLeft - 1);
    }
  });
});

describe('el ascenso es una historia (nov 2026)', () => {
  it('perder la final de Oro y subir deja el ascenso entre los momentos memorables', () => {
    // Se busca la primera semilla en la que el club juega y pierde la final de Oro (con el
    // motor de nov 2026, la 17; si quiebra antes de jugarla, no cuenta); el ascenso queda.
    let vistas = 0;
    for (let seed = 1; seed <= 60 && vistas === 0; seed++) {
      const s = jugarTemporada(partidaNueva(seed));
      const final = s.playoffs?.ties.find((t) => t.cup === 'oro' && t.round === 'final');
      if (!final?.winnerId || !(final.homeId === 'club' || final.awayId === 'club') || final.winnerId === 'club') continue;
      vistas++;
      expect(userSeasonFate(s)?.kind).toBe('ascenso');
      expect(s.memorableMoments.some((m) => /^El ascenso a la Divisional A de la temporada 1/.test(m))).toBe(true);
      expect(computeSeasonEvaluation(s).dimensions.find((d) => /memorables/i.test(d.label))!.detail).not.toMatch(/sin grandes historias/);
    }
    expect(vistas).toBe(1);
  });
});

describe('la final de Plata perdida es una historia (dic 2026)', () => {
  it('jugar y perder la final de la Copa de Plata la deja entre los momentos memorables', () => {
    let vistas = 0;
    for (let seed = 1; seed <= 80 && vistas === 0; seed++) {
      const s = jugarTemporada(partidaNueva(seed));
      const final = s.playoffs?.ties.find((t) => t.cup === 'plata' && t.round === 'final');
      if (!final?.winnerId || !(final.homeId === 'club' || final.awayId === 'club') || final.winnerId === 'club') continue;
      vistas++;
      const m = s.memorableMoments.find((x) => /^La final de la Copa de Plata de la temporada 1: se escapó con /.test(x));
      expect(m).toBeDefined();
      expect(m).toMatch(/\(\d+-\d+\)/);
      expect(computeSeasonEvaluation(s).dimensions.find((d) => /memorables/i.test(d.label))!.detail).not.toMatch(/sin grandes historias/);
    }
    expect(vistas).toBe(1);
  });
});

describe('la espina clavada cruza el verano con el club correcto (nov 2026)', () => {
  it('al año siguiente la previa "Espina clavada" sale sólo contra el club que ganó la final', () => {
    let vistas = 0;
    for (let seed = 1; seed <= 60 && vistas === 0; seed++) {
      const fin = jugarTemporada(partidaNueva(seed));
      const final = fin.playoffs?.ties.find((t) => t.cup === 'oro' && t.round === 'final');
      if (!final?.winnerId || !(final.homeId === 'club' || final.awayId === 'club') || final.winnerId === 'club') continue;
      vistas++;
      const campeon = fin.rivals.find((r) => r.id === final.winnerId)!.name;
      expect(fin.nemesis?.rivalName).toBe(campeon);
      const t2 = paso(fin, { type: 'NEW_SEASON' });
      expect(t2.nemesis?.rivalName).toBe(campeon);
      // Los ids se reasignan por fuerza: la espina no puede caer en otro club por tener su id viejo.
      for (const r of t2.rivals) {
        const riv = rivalryWith(t2, r.id);
        if (r.name === campeon) expect(riv?.text).toMatch(/Espina clavada/);
        else expect(riv?.text ?? '').not.toMatch(/Espina clavada/);
      }
    }
    expect(vistas).toBe(1);
  });
});

describe('el mercado de la T2 no inventa un pasado con el mundo (nov 2026)', () => {
  it('los del pool no vienen de un club del mundo ni dicen haberte cruzado; en la T1 sí pueden', () => {
    const t1 = createPreseasonNewGame(4);
    // En la primera temporada de un club en marcha, la prehistoria vale.
    expect(t1.preseason!.market.some((m) => MARKET_SEED_NAMES.includes(m.name) && /Viene de|tu club|el año pasado|liga|campeón|enfrentaste/i.test(`${m.previousTeam} ${m.knowledgeSource}`))).toBe(true);

    for (const seed of [9, 11, 21]) {
      const arranque = partidaNueva(seed);
      const fin = jugarTemporada({ ...arranque, club: { ...arranque.club, money: 3000 } });
      const ps = paso(fin, { type: 'NEW_SEASON' });
      const clubesDelMundo = new Set(ps.world.clubs.map((c) => c.name));
      const delPool = ps.preseason!.market.filter((m) => MARKET_SEED_NAMES.includes(m.name));
      expect(delPool.length).toBeGreaterThan(0);
      // Y no hay dos con la misma frase (salvo "Lo enfrentaste…", que es un dato).
      const frases = ps.preseason!.market.map((m) => m.knowledgeSource ?? '').filter((f) => !f.startsWith('Lo enfrentaste'));
      expect(frases.filter((f, i) => frases.indexOf(f) !== i)).toEqual([]);
      for (const m of delPool) {
        expect(clubesDelMundo.has(m.previousTeam)).toBe(false);
        expect(m.knowledgeSource ?? '').not.toMatch(/tu club|tu capitán|tu banco|Chino|el año pasado|esta liga|campeón|enfrentaste|cruces|marcándote/i);
      }
    }
  });

  it('ni dos del pool con el mismo origen sin club (dic 2026)', () => {
    // En el mercado de una T4 salían dos "Viene del torneo de los comercios,
    // el de los domingos de mañana." y dos "Este año se quedó sin club…".
    for (const seed of [4, 7, 9, 11, 21, 30]) {
      const ps = paso(jugarTemporada(partidaNueva(seed)), { type: 'NEW_SEASON' });
      const situaciones = ps.preseason!.market.map((m) => m.previousTeam).filter((t) => t in ORIGIN_SITUATIONS);
      expect(situaciones.filter((t, i) => situaciones.indexOf(t) !== i), `semilla ${seed}`).toEqual([]);
    }
  });
});

describe('el mercado sin historia no repite la frase de lo que se sabe (dic 2026)', () => {
  it('en 300 mercados del pool, ninguna frase sale dos veces en el mismo mercado', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const market = buildMarket(new Rng(seed), { sinHistoriaPrevia: true });
      const frases = market.map((m) => m.knowledgeSource ?? '');
      expect(frases.filter((f, i) => frases.indexOf(f) !== i), `semilla ${seed}`).toEqual([]);
    }
  });
});

describe('el cierre avisa si las cuotas no llegan a los gastos (nov 2026)', () => {
  it('con cuotas entre el 60% y el 100% de los gastos, "Ojo con" lo dice; si cubren, "A favor"', () => {
    const costs = BALANCE.economy.courtRentWeekly + BALANCE.economy.refereeWeekly;
    let cortas = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let s = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(seed) });
      // Uno becado por semilla par: las cuotas quedan un poco por debajo de los gastos.
      if (seed % 2 === 0) s.players.filter((p) => !p.leftClub).slice(0, 2).forEach((p) => { p.feeStatus = 'beca_total'; });
      s = paso(s, { type: 'PS_CLOSE' });
      const sum = s.preseason!.summary!;
      const fees = s.players.filter((p) => !p.leftClub).reduce((t, p) => t + weeklyFee(p), 0);
      if (fees >= costs) expect(sum.strengths).toContain('Las cuotas cubren los gastos fijos semanales.');
      else {
        expect(sum.risks.some((r) => /cuotas/i.test(r))).toBe(true);
        if (fees >= costs * 0.6) cortas++;
      }
    }
    expect(cortas).toBeGreaterThan(0);
  });
});

describe('el Griego vuelve una sola vez, y sólo a un club con historia (nov 2026)', () => {
  it('no sale en la Carrera ni con el Griego ya en el plantel', () => {
    const evento = PRESEASON_EVENTS.find((e) => e.id === 'ps_veterano_vuelve')!;
    const enMarcha = createPreseasonNewGame(5);
    expect(evento.canFire(enMarcha)).toBe(true);
    // La Carrera: el club tiene semanas, no "históricos".
    expect(evento.canFire({ ...enMarcha, mode: 'carrera' })).toBe(false);
    // Ya volvió (o volvió y se fue): no hay un segundo Griego.
    const conGriego = structuredClone(enMarcha);
    conGriego.players[0].name = '"Griego" Kalitis';
    conGriego.players[0].leftClub = true;
    expect(evento.canFire(conGriego)).toBe(false);
  });
});

describe('el cierre lee al quinteto contra la liga donde se anotó (dic 2026)', () => {
  it('el plantel de arranque en la Divisional B no "pelea arriba"; contra rivales mucho más fuertes, luce flojo', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const base = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(seed) });
      // Todos los de arranque siguen (sin confirmar, al cierre se van).
      for (const p of base.players) base.preseason!.continuity[p.id] = 'confirmado';
      // El de arranque, en su liga de siempre: rinde para la mitad de la tabla.
      const mitad = paso(base, { type: 'PS_CLOSE' }).preseason!.summary!;
      expect(mitad.strengths.join(' ')).not.toMatch(/pelear/);
      expect(mitad.risks.join(' ')).not.toMatch(/flojo/);
      // Los mismos contra rivales diez puntos más fuertes (un recién ascendido).
      const arriba = structuredClone(base);
      arriba.rivals = arriba.rivals.map((r) => ({ ...r, strength: r.strength + 12 }));
      const flojo = paso(arriba, { type: 'PS_CLOSE' }).preseason!.summary!;
      expect(flojo.risks.join(' ')).toMatch(/flojo para esta liga/);
      // Y contra rivales mucho más débiles, sí pelea arriba.
      const abajo = structuredClone(base);
      abajo.rivals = abajo.rivals.map((r) => ({ ...r, strength: r.strength - 12 }));
      const fuerte = paso(abajo, { type: 'PS_CLOSE' }).preseason!.summary!;
      expect(fuerte.strengths.join(' ')).toMatch(/pelear arriba en esta liga/);
    }
  });
});

describe('el pase libre no pide caja (dic 2026)', () => {
  it('con la caja en rojo se puede fichar a uno que no cuesta nada, y no al que cuesta', () => {
    const s = createPreseasonNewGame(3);
    s.club.money = -20;
    const libre = s.preseason!.market.find((m) => m.status === 'disponible')!;
    const r = signMarketPlayer(s, libre, new Rng(1), { demandApplied: null, cost: 0 });
    expect(r.ok).toBe(true);
    expect(r.text).not.toMatch(/necesitás \$0/);
    expect(s.players.some((p) => p.name === libre.name)).toBe(true);
    const otro = s.preseason!.market.find((m) => m.status === 'disponible')!;
    expect(signMarketPlayer(s, otro, new Rng(1), { demandApplied: null, cost: 40 }).ok).toBe(false);
  });
});

describe('el dúo con pase libre tampoco pide caja (dic 2026)', () => {
  it('con la caja en rojo y los dos libres, vienen; el texto no dice "$0"', () => {
    const evento = PRESEASON_EVENTS.find((e) => e.id === 'ps_duo_amigos')!;
    const s = createPreseasonNewGame(3);
    s.club.money = -20;
    const libres = s.preseason!.market.filter((m) => m.status === 'disponible' && !m.demand).slice(0, 2);
    expect(libres).toHaveLength(2);
    for (const m of libres) m.signingCost = 0;
    const ids = libres.map((m) => m.id);
    expect(evento.text(s, ids)).not.toMatch(/\$0/);
    expect(evento.options(s, ids)[0].label).toBe('Fichar a los dos (pase libre)');
    const antes = s.players.length;
    const texto = evento.resolve(s, ids, 0, new Rng(1));
    expect(texto).not.toMatch(/No te alcanza/);
    expect(s.players.length).toBe(antes + 2);
    expect(s.club.money).toBe(-20);
  });
});

describe('negociar con uno del plantel (dic 2026)', () => {
  it('nadie pide la beca que ya tiene', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = createPreseasonNewGame(seed);
      for (const [id, d] of Object.entries(s.preseason!.playerDemands)) {
        const p = s.players.find((x) => x.id === id)!;
        if (p.feeStatus === 'beca_parcial') expect(d).not.toBe('beca_parcial');
        if (p.feeStatus === 'beca_total') expect(['beca', 'beca_parcial']).not.toContain(d);
      }
    }
  });

  it('dejarla pendiente devuelve la gestión (lo que pide ya estaba a la vista)', () => {
    let probadas = 0;
    for (let seed = 1; seed <= 20 && probadas < 3; seed++) {
      const s = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(seed) });
      const id = Object.keys(s.preseason!.playerDemands)[0];
      if (!id) continue;
      probadas++;
      const abierta = paso(s, { type: 'PS_OPEN_NEGOTIATION', id, isMarket: false });
      expect(abierta.preseason!.gestionesLeft).toBe(s.preseason!.gestionesLeft - 1);
      const despues = paso(abierta, { type: 'PS_NEGOTIATE', decision: 'later' });
      expect(despues.preseason!.negotiation).toBeNull();
      expect(despues.preseason!.gestionesLeft).toBe(s.preseason!.gestionesLeft);
      expect(despues.preseason!.continuity[id]).toBe('pide_condicion');
    }
    expect(probadas).toBeGreaterThan(0);
  });
});

/** La primera semilla, desde `desde`, cuya temporada llega al cierre (el manager de los tests no junta plata y a veces quiebra). */
function temporadaCerrada(desde: number): GameState {
  for (let seed = desde; seed < desde + 30; seed++) {
    const fin = jugarTemporada(partidaNueva(seed));
    if (fin.phase === 'seasonEnd') return fin;
  }
  throw new Error('ninguna semilla cerró la temporada');
}

describe('lo que estaba en curso cruza el verano (P0-02, dic 2026)', () => {
  const fin = temporadaCerrada(31);

  it('el sponsor con semanas de contrato sigue en la temporada nueva, con lo que llevaba', () => {
    expect(fin.phase).toBe('seasonEnd');
    const s = structuredClone(fin);
    s.sponsor = { id: 'pizzeria', name: 'Pizzería Don Tito', weekly: 30, weeksLeft: 4, weeksTotal: 8, condicion: 'ganar', meta: 3, progreso: 2, renovaciones: 1 };
    s.sponsorWeeks = 4;

    const verano = paso(s, { type: 'NEW_SEASON' });
    expect(verano.sponsor).toEqual(s.sponsor);
    expect(verano.sponsorWeeks).toBe(4);
    expect(verano.news.some((n) => n.text.startsWith('Pizzería Don Tito sigue con el club: pone $30 por semana y le quedan 4 semanas'))).toBe(true);

    let t = cerrarSinJugarla(verano);
    t = paso(t, { type: 'START_SEASON' });
    expect(t.sponsor?.weeksLeft).toBe(4);
    // Y en la fecha 1 cobra.
    t = jugarFecha(t);
    expect(t.ledger.some((l) => l.concept.includes('Don Tito') && l.amount === 30)).toBe(true);
    expect(t.sponsor?.weeksLeft).toBe(3);
  });

  it('sin sponsor no aparece ninguno', () => {
    const s = structuredClone(fin);
    s.sponsor = null;
    s.sponsorWeeks = 0;
    const verano = paso(s, { type: 'NEW_SEASON' });
    expect(verano.sponsor).toBeNull();
    expect(verano.sponsorWeeks).toBe(0);
  });

  it('la reacción diferida que no llegó a salir se cuenta en el verano, si el jugador sigue', () => {
    const s = structuredClone(fin);
    const [a, b] = s.players.filter((p) => !p.leftClub);
    s.delayed = [
      { season: s.seasonNumber, week: s.week + 3, text: `${a.name} sigue hablando del asado de la otra vez.`, tone: 'good', playerId: a.id, motivation: 3 },
      { season: s.seasonNumber, week: s.week + 2, text: 'En el barrio todavía se comenta la final.', tone: 'neutral', climate: 2 },
      { season: s.seasonNumber - 1, week: 2, text: 'Una vieja que ya prescribió.', tone: 'neutral' },
    ];
    b.leftClub = true;
    s.delayed.push({ season: s.seasonNumber, week: s.week + 1, text: `${b.name} manda saludos.`, tone: 'neutral', playerId: b.id });

    const verano = paso(s, { type: 'NEW_SEASON' });
    const textos = verano.news.map((n) => n.text);
    expect(textos).toContain(`${a.name} sigue hablando del asado de la otra vez.`);
    expect(textos).toContain('En el barrio todavía se comenta la final.');
    expect(textos).not.toContain('Una vieja que ya prescribió.');
    expect(textos).not.toContain(`${b.name} manda saludos.`);
    const ficha = verano.players.find((p) => p.id === a.id)!;
    expect(ficha.timeline.some((e) => e.text === `${a.name} sigue hablando del asado de la otra vez.`)).toBe(true);
  });
});

describe('la progresión del verano se ve (P0-16, dic 2026)', () => {
  it('la valoración visible se mueve sólo con la técnica real, y el que cambia se cuenta', () => {
    let contados = 0;
    for (const seed of [31, 32, 33]) {
      const fin = jugarTemporada(partidaNueva(seed));
      if (fin.phase !== 'seasonEnd') continue;
      const verano = paso(fin, { type: 'NEW_SEASON' });
      for (const np of verano.players) {
        const antes = fin.players.find((p) => p.id === np.id)!;
        // El error de estimación de cada uno se conserva: no hay sorteo nuevo.
        const esperado = Math.max(0, Math.min(100, antes.visibleRating + (np.technique - antes.technique)));
        expect(np.visibleRating).toBe(esperado);
        const delta = np.visibleRating - antes.visibleRating;
        const linea = np.timeline.find((e) => e.week === 0 && /Volvió del verano/.test(e.text));
        // El que se retira no "vuelve": se despide (ver el test de abajo).
        if (verano.preseason!.continuity[np.id] === 'retirado') {
          expect(linea).toBeUndefined();
          continue;
        }
        if (Math.abs(delta) >= 2) {
          contados++;
          expect(linea?.text).toContain(`≈${antes.visibleRating} → ≈${np.visibleRating}`);
          const log = verano.preseason!.log.join(' ');
          expect(log).toContain(`${np.name} (≈${antes.visibleRating} → ≈${np.visibleRating})`);
        } else {
          expect(linea).toBeUndefined();
        }
      }
    }
    expect(contados).toBeGreaterThan(0);
  });

  it('el que cuelga las zapatillas no "vuelve con un paso menos": se despide (dic 2026)', () => {
    // Jugando la T4: "Los años pesan: … y \"Flaco\" Morales (≈46 → ≈43)
    // volvieron con un paso menos" y, en la pestaña Plantel, Morales "Se retiró".
    let vistos = 0;
    for (const seed of [41, 42, 43, 44, 45, 46]) {
      const fin = jugarTemporada(partidaNueva(seed));
      if (fin.phase !== 'seasonEnd') continue;
      // Todos veteranos de 40: la mitad se retira en el verano.
      const viejos = { ...fin, players: fin.players.map((p) => ({ ...p, age: 40 })) };
      const verano = paso(viejos, { type: 'NEW_SEASON' });
      const log = verano.preseason!.log.join(' ');
      const noticias = verano.news.map((n) => n.text).join(' ');
      for (const np of verano.players) {
        if (verano.preseason!.continuity[np.id] !== 'retirado') continue;
        vistos++;
        expect(np.timeline.some((e) => /Volvió del verano/.test(e.text))).toBe(false);
        expect(log).toMatch(/Colg(ó|aron) las zapatillas/);
        expect(log).toContain(np.name);
        expect(noticias).toContain(np.name);
        for (const linea of verano.preseason!.log.filter((l) => /Los años pesan|les sentó bien/.test(l))) {
          expect(linea).not.toContain(np.name);
        }
      }
    }
    expect(vistos).toBeGreaterThan(0);
  });

  it('la historia del club dice quién se retiró, no que "no siguió" (dic 2026)', () => {
    let vistos = 0;
    for (const seed of [41, 42, 43, 44, 45, 46]) {
      const fin = jugarTemporada(partidaNueva(seed));
      if (fin.phase !== 'seasonEnd') continue;
      const viejos = { ...fin, players: fin.players.map((p) => ({ ...p, age: 40 })) };
      const verano = paso(viejos, { type: 'NEW_SEASON' });
      const retirados = verano.players.filter((p) => verano.preseason!.continuity[p.id] === 'retirado').map((p) => p.name);
      if (retirados.length === 0) continue;
      const arranque = startSeasonFromPreseason(closePreseason(verano));
      const linea = arranque.clubTimeline.find((e) => e.season === arranque.seasonNumber && /^Arranca la temporada/.test(e.text))!;
      expect(linea.text).toMatch(/colg(ó|aron) las zapatillas/);
      for (const n of retirados) {
        vistos++;
        expect(linea.text).toContain(n);
        const noSiguio = linea.text.split(';').find((t) => /^ no sigui/.test(t)) ?? '';
        expect(noSiguio).not.toContain(n);
      }
    }
    expect(vistos).toBeGreaterThan(0);
  });
});

describe('el plantel corto dice la cuenta de verdad (dic 2026)', () => {
  it('con 8 o 9, cuántas bajas en la misma fecha dejan sin cinco', () => {
    let vistos = 0;
    for (let seed = 1; seed <= 40 && vistos < 3; seed++) {
      const s = cerrarSinJugarla(paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(seed) }));
      const summary = s.preseason?.summary;
      if (!summary) continue;
      const n = summary.roster.length;
      const riesgo = summary.risks.find((r) => r.startsWith('Plantel corto'));
      if (n > 9) {
        expect(riesgo).toBeUndefined();
        continue;
      }
      vistos++;
      expect(riesgo).toBe(`Plantel corto: con ${n}, ${n === 9 ? 'cinco' : n === 8 ? 'cuatro' : '?'} bajas en la misma fecha (faltas o lesiones) y no hay cinco para jugar.`);
    }
    expect(vistos).toBeGreaterThan(0);
  });
});

describe('el cierre de la lista avisa la caja justa (dic 2026)', () => {
  /** Pretemporada del club en marcha con `n` confirmados que pagan entera y el resto dudando. */
  function conConfirmados(n: number): GameState {
    const s: GameState = structuredClone(createPreseasonNewGame(21));
    const ps = s.preseason!;
    activePlayers(s.players).forEach((p, i) => {
      ps.continuity[p.id] = i < n ? 'confirmado' : 'dudando';
      if (i < n) p.feeStatus = 'pagada';
    });
    // La liga de siempre, elegida, para que la ficha no lleve recargo.
    ps.chosenDivisionId = inscriptionOffer(s).find((o) => o.isCurrent)!.divisionId;
    return s;
  }
  const ficha = (s: GameState) => inscriptionOffer(s).find((o) => o.divisionId === s.preseason!.chosenDivisionId)!.fee;
  const caja = (s: GameState) => closingRisks(s).find((r) => r.short === 'La caja arranca justa');

  it('con la caja en cero después de la inscripción, dice cuántas cuotas que falten la ponen en rojo', () => {
    const nueve = conConfirmados(9);
    nueve.club.money = ficha(nueve);
    expect(caja(nueve)?.long).toMatch(/la caja queda en cero y cada semana deja \$25 si pagan todos: con uno que no pague la cuota, la primera fecha cierra en rojo/);
    const diez = conConfirmados(10);
    diez.club.money = ficha(diez);
    expect(caja(diez)?.long).toMatch(/con dos que no paguen la cuota/);
    const once = conConfirmados(11);
    once.club.money = ficha(once);
    expect(caja(once)).toBeUndefined();
    const sobrada = conConfirmados(9);
    sobrada.club.money = ficha(sobrada) + 500;
    expect(caja(sobrada)).toBeUndefined();
  });

  it('y es verdad: cerrando así, con uno que no pague la cuota la primera semana cierra en rojo', () => {
    let s = conConfirmados(9);
    s.club.money = ficha(s);
    s.preseason!.week = s.preseason!.totalWeeks;
    s = paso(s, { type: 'PS_CLOSE' });
    s = paso(s, { type: 'START_SEASON' });
    expect(s.club.money).toBe(0);
    const uno = activePlayers(s.players).find((p) => p.feeStatus === 'pagada')!;
    uno.feeStatus = 'pendiente';
    expect(projectedWeekClose(s).close).toBeLessThan(0);
  });
});

describe('el aviso de las promesas dice de quiénes (dic 2026)', () => {
  it('"Hay 3 promesas que se juegan en la temporada" nombra a los tres, y no cuenta la media cuota', () => {
    const base = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(3) });
    for (const p of base.players) base.preseason!.continuity[p.id] = 'confirmado';
    const [a, b, c, d] = base.players;
    const prometer = (p: GameState['players'][number], type: GameState['promises'][number]['type']) => ({
      playerId: p.id,
      playerName: p.name,
      type,
      label: `${p.name}: algo`,
      season: base.seasonNumber,
    });
    base.promises = [prometer(a, 'minutos'), prometer(b, 'titularidad'), prometer(c, 'minutos'), prometer(d, 'beca_parcial')];
    const resumen = paso(base, { type: 'PS_CLOSE' }).preseason!.summary!;
    const aviso = resumen.risks.find((r) => /promesas/.test(r))!;
    expect(aviso).toMatch(/^Hay 3 promesas que se juegan en la temporada \(/);
    const ap = (n: string) => n.replace(/"[^"]*"\s*/g, '').trim().split(/\s+/).pop()!;
    for (const p of [a, b, c]) expect(aviso).toContain(ap(p.name));
    expect(aviso).not.toContain(ap(d.name));
    expect(resumen.promises).toHaveLength(4);
  });
});

describe('la beca dura la temporada (dic 2026, decidido por delegación de Gabi)', () => {
  const finConBecas = (): { fin: GameState; total: string; media: string } => {
    const fin = temporadaCerrada(31);
    expect(fin.phase).toBe('seasonEnd');
    const vivos = fin.players.filter((p) => !p.leftClub && p.age < 33);
    const [a, b] = vivos;
    const players = fin.players.map((p) =>
      p.id === a.id ? { ...p, feeStatus: 'beca_total' as const } : p.id === b.id ? { ...p, feeStatus: 'beca_parcial' as const } : p
    );
    return { fin: { ...fin, players }, total: a.id, media: b.id };
  };

  it('en el verano el becado y el de media beca vuelven a pagar la cuota entera, y se dice', () => {
    const { fin, total, media } = finConBecas();
    const verano = paso(fin, { type: 'NEW_SEASON' });
    const a = verano.players.find((p) => p.id === total)!;
    const b = verano.players.find((p) => p.id === media)!;
    const sigue = (id: string) => verano.preseason!.continuity[id] !== 'retirado';
    if (sigue(total)) {
      expect(a.feeStatus).toBe('pagada');
      expect(verano.news.some((n) => n.text.startsWith(`Se terminó la beca de ${a.name}: vuelve a pagar la cuota entera`))).toBe(true);
      expect(verano.preseason!.log.some((l) => l.includes(`Se terminó la beca de ${a.name}`))).toBe(true);
      expect(a.timeline!.some((e) => /Se terminó su beca de la temporada 1: vuelve a pagar la cuota/.test(e.text))).toBe(true);
    }
    if (sigue(media)) {
      expect(b.feeStatus).toBe('pagada');
      // (El plantel de arranque ya trae uno con media beca: pueden ser dos.)
      expect(verano.news.some((n) => /^Se terminó la media beca de |^Se terminaron las medias becas de /.test(n.text) && n.text.includes(b.name))).toBe(true);
    }
    // La cuota que se proyecta en la pretemporada ya es la entera.
    expect(weeklyFee(a)).toBe(BALANCE.economy.feeWeekly);
  });

  it('el que quería la beca puede volver a pedirla: el pedido ya no se da por cumplido', () => {
    // El mercenario pide beca o media beca casi siempre; con la beca de antes,
    // el pedido de media beca se daba por cumplido (no había qué negociar).
    let pidieron = 0;
    for (const seed of [31, 32, 33, 34, 35, 36]) {
      const fin = jugarTemporada(partidaNueva(seed));
      if (fin.phase !== 'seasonEnd') continue;
      const players = fin.players.map((p) => (!p.leftClub ? { ...p, personality: 'mercenario' as const, feeStatus: 'beca_total' as const } : p));
      const verano = paso({ ...fin, players }, { type: 'NEW_SEASON' });
      const ps = verano.preseason!;
      for (const p of verano.players.filter((x) => !x.leftClub)) {
        const d = ps.playerDemands[p.id];
        if (d === 'beca' || d === 'beca_parcial') pidieron++;
      }
    }
    expect(pidieron).toBeGreaterThan(0);
  });

  it('la promesa y el diario dicen "por esta temporada"', () => {
    expect(promesaDe('beca')).toBe('No pagar cuota por esta temporada (beca total)');
    expect(promesaDe('beca_parcial')).toBe('Pagar media cuota por esta temporada');
    expect(promesaDe('titularidad')).toBe('Ser titular');
  });
});

describe('el pase lo paga el jugador, salvo que pida que lo pague el club (dic 2026, decidido por delegación de Gabi)', () => {
  /** La pretemporada con la negociación abierta con ese fichable. */
  const negociando = (seed: number, elegir: (m: GameState['preseason'] extends infer P ? NonNullable<P>['market'][number] : never) => boolean) => {
    const s = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(seed) });
    s.club.money = 500;
    const mp = s.preseason!.market.find((m) => m.status === 'disponible' && elegir(m));
    if (!mp) return null;
    mp.contacted = true;
    mp.flexibility = 1; // "vení igual" siempre sale bien
    s.preseason!.negotiation = { targetId: mp.id, isMarket: true };
    return { s, mp };
  };
  const fichaje = (s: GameState, nombre: string) => s.ledger.filter((e) => e.concept === `Fichaje de ${nombre}`);

  it('el que no pide nada se paga su pase: ficharlo no le cuesta al club', () => {
    const n = negociando(3, (m) => !m.demand && m.signingCost > 0)!;
    expect(n).not.toBeNull();
    const t = paso(n.s, { type: 'PS_NEGOTIATE', decision: 'accept' });
    expect(t.players.some((p) => p.name === n.mp.name)).toBe(true);
    expect(t.club.money).toBe(500);
    expect(fichaje(t, n.mp.name)).toHaveLength(0);
  });

  it('el que pide que el club le pague el pase cuesta el pase; "vení igual" se lo paga él', () => {
    for (const decision of ['accept', 'reject'] as const) {
      let n = null;
      for (let seed = 1; seed <= 30 && !n; seed++) n = negociando(seed, (m) => m.signingCost > 0 && m.demand === 'fichaje_pagado');
      expect(n).not.toBeNull();
      const cost = n!.mp.signingCost;
      const t = paso(n!.s, { type: 'PS_NEGOTIATE', decision });
      expect(t.players.some((p) => p.name === n!.mp.name)).toBe(true);
      if (decision === 'accept') {
        expect(t.club.money).toBe(500 - cost);
        expect(fichaje(t, n!.mp.name)[0].amount).toBe(-cost);
      } else {
        expect(t.club.money).toBe(500);
        expect(t.preseason!.actionOutcome).toContain(`se paga él el pase ($${cost})`);
      }
    }
  });

  it('con otra condición, ni aceptarla ni "vení igual" pagan el pase (antes el club lo pagaba siempre)', () => {
    for (const decision of ['accept', 'reject'] as const) {
      let n = null;
      for (let seed = 1; seed <= 30 && !n; seed++) {
        n = negociando(seed, (m) => m.signingCost > 0 && !!m.demand && m.demand !== 'fichaje_pagado' && m.demand !== 'amigo');
      }
      expect(n).not.toBeNull();
      const t = paso(n!.s, { type: 'PS_NEGOTIATE', decision });
      expect(t.players.some((p) => p.name === n!.mp.name)).toBe(true);
      expect(t.club.money).toBe(500);
    }
  });

  it('el que exige la beca, sin ella pagaría: no "no piensa pagar cuota"', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = createPreseasonNewGame(seed);
      for (const m of s.preseason!.market) if (m.demand === 'beca') expect(m.feeAttitude).toBe('completa');
    }
    // Y los que salen del mundo: el mercenario que pide beca paga sin ella; el del pase pagado, no.
    let becas = 0;
    for (const seed of [31, 32, 33, 34, 35, 36]) {
      const fin = jugarTemporada(partidaNueva(seed));
      if (fin.phase !== 'seasonEnd') continue;
      const verano = paso(fin, { type: 'NEW_SEASON' });
      for (const m of verano.preseason!.market) {
        if (m.demand === 'beca') {
          becas++;
          expect(m.feeAttitude).toBe('completa');
        }
        // El del mundo no paga cuota ('beca'); Rolando Núñez, el fichable fijo, paga media ('parcial').
        if (m.demand === 'fichaje_pagado' && m.personality === 'mercenario') expect(m.feeAttitude).not.toBe('completa');
      }
    }
    expect(becas).toBeGreaterThan(0);
  });
});
