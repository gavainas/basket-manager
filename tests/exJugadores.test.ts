import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GameState, Player } from '../src/game/types';
import { DIVISIONS } from '../src/data/worldData';
import { affinity, temporadasPrevias } from '../src/game/relations';
import { leerMotivo, motivoEnFrase, peorCompanero } from '../src/game/motivoSalida';
import { marcarSalida } from '../src/game/timeline';
import { esMarginal, liberarJugador } from '../src/game/plantel';
import { trayectoriaCompleta, trayectoriaDeJugador } from '../src/game/trayectoria';
import { exEnElRival, exesAlMercado, leerAlEx, reencuentroDespues, ultimoPasoPorElClub } from '../src/game/exJugadores';
import { buildScoutView } from '../src/game/scouting';
import { jugadasDelCuarto } from '../src/game/relato';
import { roceConElEx, rollRefIncident } from '../src/game/narrative';
import type { Rng } from '../src/game/rng';
import { rivalLineup } from '../src/game/match';
import { textoNota } from '../src/game/notas';
import { PlayerProfile } from '../src/ui/PlayerProfile';
import { jugarFecha, jugarPartidoEntero, jugarTemporada, partidaNueva, paso, resolverEventos } from './jugar';

/*
 * Los ex del club (dic 2026, pedido de Gabi): cada persona guarda su
 * trayectoria, el que se va deja dicho por qué, y cuando vuelve a cruzarse
 * con el club —en el mercado o en la cancha— se acuerda.
 */

const texto = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Cierra la pretemporada sin gestionar nada. */
export function cerrarSinGestionar(s: GameState): GameState {
  let guard = 0;
  while (s.phase === 'preseason') {
    if (++guard > 14) throw new Error('la pretemporada no cierra nunca');
    const ps = s.preseason!;
    if (ps.pendingEvent) {
      s = paso(s, { type: 'PS_RESOLVE_EVENT', optionIndex: 0 });
      s = paso(s, { type: 'PS_DISMISS_EVENT_OUTCOME' });
      continue;
    }
    s = ps.week >= ps.totalWeeks ? paso(s, { type: 'PS_CLOSE' }) : paso(s, { type: 'PS_ADVANCE' });
  }
  while (s.phase === 'preseasonEnd') s = paso(s, { type: 'START_SEASON' });
  return s;
}

function activos(s: GameState): Player[] {
  return s.players.filter((p) => !p.leftClub);
}

describe('por qué se fue (dic 2026)', () => {
  const base = partidaNueva(11);

  it('la interna con un compañero: se fue porque no se bancaba al que peor le cae', () => {
    const s = structuredClone(base);
    const [p] = activos(s);
    p.grievance = { cause: 'grupo', level: 2, hits: 2, season: s.seasonNumber, sinceWeek: 1, lastHitWeek: 1 };
    const peor = activos(s)
      .filter((o) => o.id !== p.id)
      .sort((a, b) => affinity(p, a, s.affinityBonus) - affinity(p, b, s.affinityBonus))[0];
    // Que se lleven mal de verdad.
    s.affinityBonus = { ...(s.affinityBonus ?? {}), [[p.id, peor.id].sort().join('|')]: -60 };
    expect(peorCompanero(s, p)?.id).toBe(peor.id);
    marcarSalida(p, s, 'se_fue', 'Se fue.');
    expect(p.salida?.motivo).toBe('companero');
    expect(p.salida?.conQuien).toEqual({ id: peor.id, name: peor.name });
    expect(motivoEnFrase(p.salida!)).toBe(`no se bancaba a ${peor.name}`);
  });

  it('la queja por minutos, la promesa rota, la oferta y la baja', () => {
    const s = structuredClone(base);
    const [a, b, c, d] = activos(s);
    a.grievance = { cause: 'minutos', level: 2, hits: 2, season: s.seasonNumber, sinceWeek: 1, lastHitWeek: 1 };
    expect(leerMotivo(s, a, 'se_fue').motivo).toBe('minutos');
    b.grudge = { season: s.seasonNumber, type: 'titularidad', label: 'titularidad' };
    expect(leerMotivo(s, b, 'no_siguio')).toEqual({ motivo: 'promesa', enojado: true });
    c.seFueA = 'Unión Vecinal';
    expect(leerMotivo(s, c, 'se_fue').motivo).toBe('oferta');
    expect(leerMotivo(s, d, 'baja')).toEqual({ motivo: 'baja', enojado: true });
    // El evento que sabe por qué se va lo dice: el que se muda por trabajo.
    expect(leerMotivo(s, d, 'se_fue', 'trabajo').motivo).toBe('trabajo');
  });

  it('la agenda que le pisa el día del partido: no le daban los horarios', () => {
    const s = structuredClone(base);
    const [p] = activos(s);
    const div = DIVISIONS.find((x) => x.id === s.divisionId)!;
    p.grievance = null;
    p.grudge = null;
    p.agenda = { baseChance: 0.8, blockedDays: [div.gameDay], onlyTimes: [], lateChance: 0, distanceKm: 5, residence: 'Centro', notes: [] };
    marcarSalida(p, s, 'no_siguio', 'No siguió.');
    expect(p.salida?.motivo).toBe('horarios');
    expect(motivoEnFrase(p.salida!)).toBe('no le daban los horarios');
  });

  it('sin nada que lo explique, "otro": no se inventa un motivo', () => {
    const s = structuredClone(base);
    const p = activos(s).find((x) => !x.agenda)!;
    p.grievance = null;
    p.grudge = null;
    expect(leerMotivo(s, p, 'se_fue').motivo).toBe('otro');
    expect(motivoEnFrase({ motivo: 'otro' })).toBeNull();
  });

  it('la baja desde la ficha deja el motivo y la ficha lo cuenta en la trayectoria', () => {
    let s = structuredClone(base);
    s = jugarTemporada(s);
    const s2 = structuredClone(s);
    s2.phase = 'planning';
    const quien = activos(s2).find((p) => p.matchLog.length > 0)!;
    const despues = liberarJugador(s2, quien.id);
    const ido = despues.players.find((p) => p.id === quien.id)!;
    expect(ido.salida?.motivo).toBe('baja');
    const tramo = trayectoriaDeJugador(ido, despues.club.name)[0];
    expect(tramo.tuClub).toBe(true);
    expect(tramo.motivo).toBe('baja');
    expect(tramo.pj).toBe(ido.matchLog.length);
  });
});

describe('la trayectoria (dic 2026)', () => {
  it('los del mundo nacen con pasado, y es el mismo cada vez que se arma', () => {
    const s = partidaNueva(5);
    const veteranos = s.world.players.filter((p) => p.age >= 30 && p.clubName);
    expect(veteranos.length).toBeGreaterThan(5);
    for (const p of veteranos) {
      const t1 = trayectoriaCompleta(p, s.seasonNumber);
      const t2 = trayectoriaCompleta(structuredClone(p), s.seasonNumber);
      expect(t1).toEqual(t2);
      expect(t1.length).toBeGreaterThanOrEqual(2);
      // Arrancó entre los 18 y los 20, sin tramos que se pisen.
      const nacio = s.seasonNumber - p.age;
      expect(t1[0].desde - nacio).toBeGreaterThanOrEqual(18);
      expect(t1[0].desde - nacio).toBeLessThanOrEqual(20);
      for (let i = 1; i < t1.length; i++) expect(t1[i].desde).toBe((t1[i - 1].hasta ?? 0) + 1);
      expect(t1[t1.length - 1].club).toBe(p.clubName);
      expect(t1[t1.length - 1].hasta).toBeUndefined();
    }
  });
});

/**
 * Una pretemporada de la T2 con un ex del club en el mundo: el que se fue en
 * la T1 por no bancarse a un compañero (que sigue en el plantel).
 */
function veranoConUnEx(): { s: GameState; exId: string; otroId: string } {
  for (let seed = 1; seed < 60; seed++) {
    let s = jugarTemporada(partidaNueva(seed));
    if (s.phase !== 'seasonEnd') continue;
    s = structuredClone(s);
    const ex = activos(s).find((p) => p.age <= 30 && p.matchLog.length >= 4);
    if (!ex) continue;
    const otro = activos(s).find((p) => p.id !== ex.id)!;
    s.affinityBonus = { ...(s.affinityBonus ?? {}), [[ex.id, otro.id].sort().join('|')]: -80 };
    ex.grievance = { cause: 'grupo', level: 2, hits: 2, season: s.seasonNumber, sinceWeek: 3, lastHitWeek: 5 };
    marcarSalida(ex, s, 'se_fue', 'Se fue por la interna.');
    if (ex.salida?.conQuien?.id !== otro.id) continue;
    s = paso(s, { type: 'NEW_SEASON' });
    if (s.world.players.some((w) => w.id === `wp_x_${ex.id}`)) return { s, exId: ex.id, otroId: otro.id };
  }
  throw new Error('ninguna semilla dejó un ex en el mundo');
}

describe('el ex en el mercado (dic 2026)', () => {
  const { s: verano, exId, otroId } = veranoConUnEx();
  const wpId = `wp_x_${exId}`;

  it('el que se va al mundo se lleva su ficha y su trayectoria con el motivo', () => {
    const wp = verano.world.players.find((w) => w.id === wpId)!;
    expect(wp.ficha?.id).toBe(exId);
    expect(wp.ficha?.planilla.length).toBeGreaterThanOrEqual(4);
    const enElClub = ultimoPasoPorElClub(wp)!;
    expect(enElClub).toMatchObject({ tuClub: true, desde: 1, hasta: 1, motivo: 'companero' });
    expect(enElClub.conQuien?.id).toBe(otroId);
    expect(enElClub.pj).toBe(wp.ficha!.planilla.length);
    // Y el club nuevo, abierto desde la T2.
    expect(wp.trayectoria![wp.trayectoria!.length - 1]).toMatchObject({ club: wp.clubName, desde: 2 });
  });

  it('si el compañero sigue, no vuelve; si ya no está, vuelve; con años en el club, puertas abiertas; con la baja, resentido', () => {
    const base = structuredClone(verano);
    const wp = () => base.world.players.find((w) => w.id === wpId)!;
    const tramo = ultimoPasoPorElClub(wp())!;
    delete tramo.titulos;
    const nombreDelOtro = base.players.find((p) => p.id === otroId)!.name;

    const sigue = leerAlEx(base, wp());
    expect(sigue).toMatchObject({ disposicion: 'sigue', viene: false });
    expect(sigue.texto).toContain(`Mientras esté ${nombreDelOtro}, no vuelvo`);

    const sinElOtro = structuredClone(base);
    sinElOtro.players.find((p) => p.id === otroId)!.leftClub = true;
    const yaNoEsta = leerAlEx(sinElOtro, sinElOtro.world.players.find((w) => w.id === wpId)!);
    expect(yaNoEsta).toMatchObject({ disposicion: 'ya_no_esta', viene: true });
    expect(yaNoEsta.texto).toContain(`Ahora que ${nombreDelOtro} no está, vuelvo`);

    const largo = structuredClone(sinElOtro);
    const t2 = ultimoPasoPorElClub(largo.world.players.find((w) => w.id === wpId)!)!;
    t2.desde = -2;
    const abiertas = leerAlEx(largo, largo.world.players.find((w) => w.id === wpId)!);
    expect(abiertas).toMatchObject({ disposicion: 'abiertas', viene: true, temporadas: 4 });
    expect(abiertas.texto).toContain('4 temporadas en el club no se olvidan');

    const baja = structuredClone(base);
    const t3 = ultimoPasoPorElClub(baja.world.players.find((w) => w.id === wpId)!)!;
    t3.motivo = 'baja';
    t3.enojado = true;
    expect(leerAlEx(baja, baja.world.players.find((w) => w.id === wpId)!).disposicion).toBe('resentido');
  });

  it('hablar con él cuesta una gestión; si vuelve, vuelve el mismo jugador con su historia', () => {
    let s = structuredClone(verano);
    s.players.find((p) => p.id === otroId)!.leftClub = true;
    const wp = s.world.players.find((w) => w.id === wpId)!;
    // Que esté en el mercado: lo dijo en el reencuentro ("si me llamás, vengo").
    wp.puertaAbierta = s.seasonNumber - 1;
    s.preseason!.market = s.preseason!.market.filter((m) => m.worldPlayerId !== wpId);
    exesAlMercado(s);
    const mp = s.preseason!.market.find((m) => m.worldPlayerId === wpId)!;
    expect(mp.ex).toBe(true);
    expect(mp.knowledgeSource).toContain('Jugó una temporada con nosotros');
    // Que entre en el plantel.
    for (const p of s.players.filter((x) => !x.leftClub).slice(10)) p.leftClub = true;
    const antes = s.preseason!.gestionesLeft;
    s = paso(s, { type: 'PS_OPEN_NEGOTIATION', id: mp.id, isMarket: true });
    expect(s.preseason!.gestionesLeft).toBe(antes - 1);
    const hablado = s.preseason!.market.find((m) => m.id === mp.id)!;
    // Dijo "si me llamás, vengo": las puertas abiertas, sin pedir nada ni pase.
    expect(hablado.charla?.disposicion).toBe('abiertas');
    expect(hablado.demand).toBeNull();
    expect(hablado.signingCost).toBe(0);
    expect(s.preseason!.negotiation?.targetId).toBe(mp.id);
    s = paso(s, { type: 'PS_NEGOTIATE', decision: 'accept' });
    const vuelto = s.players.find((p) => p.id === exId)!;
    expect(vuelto).toBeTruthy();
    expect(vuelto.leftClub).toBe(false);
    expect(vuelto.salida).toBeUndefined();
    expect(vuelto.matchLog.length).toBe(wp.ficha!.planilla.length);
    // La valoración de la ficha es la que se vio en el mercado, como cualquier fichaje.
    expect(vuelto.visibleRating).toBe(Math.round(hablado.estTechnique));
    expect(vuelto.timeline.some((t) => t.kind === 'salida')).toBe(true);
    expect(vuelto.timeline[vuelto.timeline.length - 1].text).toContain('Volvió al club');
    expect(s.world.players.some((w) => w.id === wpId)).toBe(false);
    expect(s.players.filter((p) => p.name === vuelto.name).length).toBe(1);
    // La trayectoria: su paso por el club, el club del mundo, y el tramo nuevo en casa.
    const tray = trayectoriaDeJugador(vuelto, s.club.name);
    expect(tray[0]).toMatchObject({ tuClub: true, desde: 2 });
    expect(tray.filter((t) => t.tuClub).length).toBe(2);
    // La ficha lo cuenta.
    const ficha = texto(createElement(PlayerProfile, { state: s, playerId: exId, onClose: () => {} }));
    expect(ficha).toContain(vuelto.name);
    // Y no dice "Primera temporada", como si nunca hubiera estado (dic 2026).
    expect(ficha).toContain('Volvió este año, en la temporada 2 · antes jugó la temporada 1');
    expect(ficha).not.toContain('Primera temporada');
    // Ni el vestuario ni la baja lo tratan de recién llegado.
    expect(temporadasPrevias(vuelto, s.seasonNumber)).toBe(1);
    expect(esMarginal(s, vuelto)).toBe(false);
  });

  it('si dice que no, se gasta la gestión y no hay negociación', () => {
    let s = structuredClone(verano);
    const wp = s.world.players.find((w) => w.id === wpId)!;
    wp.puertaAbierta = s.seasonNumber - 1;
    s.preseason!.market = s.preseason!.market.filter((m) => m.worldPlayerId !== wpId);
    exesAlMercado(s);
    const mp = s.preseason!.market.find((m) => m.worldPlayerId === wpId)!;
    for (const p of s.players.filter((x) => !x.leftClub && x.id !== otroId).slice(9)) p.leftClub = true;
    const antes = s.preseason!.gestionesLeft;
    s = paso(s, { type: 'PS_OPEN_NEGOTIATION', id: mp.id, isMarket: true });
    expect(s.preseason!.gestionesLeft).toBe(antes - 1);
    expect(s.preseason!.negotiation).toBeNull();
    expect(s.preseason!.market.find((m) => m.id === mp.id)!.status).toBe('rechazo');
    expect(s.preseason!.actionOutcome).toContain('no vuelvo');
  });
});

describe('el reencuentro (dic 2026)', () => {
  const { s: verano, exId, otroId } = veranoConUnEx();
  const wpId = `wp_x_${exId}`;

  /** La temporada nueva, con el ex anotado en el rival de la fecha y sin faltar. */
  function fechaContraElEx(): GameState {
    let s = cerrarSinGestionar(structuredClone(verano));
    s = resolverEventos(s);
    const rivalId = s.schedule[s.week - 1];
    const team = s.world.teams.find((t) => t.legacyRivalId === rivalId)!;
    const wp = s.world.players.find((w) => w.id === wpId)!;
    wp.injuryWeeks = 0;
    wp.availability = { ...wp.availability, baseChance: 1, blockedDays: [], distanceKm: 0 };
    const reg = s.world.registrations.find((r) => r.playerId === wpId && r.status === 'activa');
    if (reg) reg.teamId = team.id;
    else s.world.registrations.push({ ...s.world.registrations.find((r) => r.teamId === team.id)!, playerId: wpId });
    wp.clubName = team.name;
    // Que sea de los que juegan: el mejor del rival.
    wp.level = Math.max(...s.world.players.map((w) => w.level)) + 5;
    return s;
  }

  it('el scouting y la previa cuentan quién es y por qué se fue', () => {
    const s = fechaContraElEx();
    const wp = s.world.players.find((w) => w.id === wpId)!;
    const nombre = `${wp.firstName} ${wp.lastName}`;
    const otro = s.players.find((p) => p.id === otroId)!;
    const view = buildScoutView(s)!;
    expect(view.teamLines.some((l) => l.startsWith(`Juega ${nombre}, ex del club: una temporada con nosotros, se fue después de la T1 porque no se bancaba a ${otro.name}`))).toBe(true);

    let m = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    m = paso(m, { type: 'PROCEED_TO_LINEUP' });
    m = paso(m, { type: 'AUTO_LINEUP' });
    m = paso(m, { type: 'START_MATCH' });
    expect(m.live?.exRival?.id).toBe(wpId);
    const previa = (m.live!.previa ?? []).map(textoNota);
    expect(previa.some((t) => t.startsWith(`Del otro lado juega ${nombre}, el ex: una temporada con nosotros`))).toBe(true);
    // Se fue sin bronca (el compañero, no la baja): no hay empujón.
    expect(m.live!.exRival!.bronca).toBe(false);

    m = jugarPartidoEntero(m);
    // El relato lo nombra una vez en su primera canasta (si anotó).
    const jugadas = m.live!.quarters.flatMap((_, q) => jugadasDelCuarto(m, m.live!, q));
    const suyas = jugadas.filter((j) => j.quienId === wpId);
    const nombrado = jugadas.filter((j) => /Primera del ex|El ex abre su cuenta/.test(j.texto));
    expect(suyas.length).toBeGreaterThan(0);
    expect(nombrado.length).toBe(1);
    expect(nombrado[0]).toBe(suyas[0]);
    expect(jugadas.filter((j) => /Justo él/.test(j.texto)).length).toBeLessThanOrEqual(1);
    // Si el que no se bancaba no vino, no hay cruce; si vino, a lo sumo uno.
    const cruces = jugadas.filter((j) => /en la cara de/.test(j.texto)).length;
    if (m.live!.squad.includes(otroId)) expect(cruces).toBeLessThanOrEqual(1);
    else expect(cruces).toBe(0);
    // Si el que no se bancaba estuvo en cancha toda la tarde, el cruce sale una vez.
    const enCancha = m.live!.quarters.flatMap((q) => (q.tramos ?? []).map((t) => t.onCourt));
    const siempre = m.live!.squad.find((id) => enCancha.every((c) => c.includes(id)));
    const fijo = siempre ?? m.live!.squad.find((id) => enCancha.some((c) => c.includes(id)))!;
    const conElOtro = structuredClone(m);
    conElOtro.live!.exRival!.conQuien = { id: fijo, name: conElOtro.players.find((p) => p.id === fijo)!.name };
    const duelos = conElOtro.live!.quarters.flatMap((_, q) => jugadasDelCuarto(conElOtro, conElOtro.live!, q)).filter((j) => /en la cara de/.test(j.texto));
    expect(duelos.length).toBeLessThanOrEqual(1);
    if (siempre) expect(duelos.length).toBe(1);
    // El partido cierra con el ex en la planilla de ellos.
    const fin = paso(m, { type: 'FINISH_MATCH' });
    const ultimo = fin.history[fin.history.length - 1];
    expect(ultimo.rivalBox?.some((l) => l.playerId === wpId)).toBe(true);
  });

  it('si hay roce y están en cancha el ex y el que no se bancaba, el roce es entre ellos', () => {
    const s = fechaContraElEx();
    let m = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    m = paso(m, { type: 'PROCEED_TO_LINEUP' });
    m = paso(m, { type: 'AUTO_LINEUP' });
    m = paso(m, { type: 'START_MATCH' });
    const live = m.live!;
    const cinco = m.players.filter((p) => m.starters.includes(p.id));
    const court = rivalLineup(m, live).court;
    expect(court.some((w) => w.id === wpId)).toBe(true);
    // Sin el compañero en cancha, nada.
    expect(roceConElEx({ ...live, exRival: { ...live.exRival!, conQuien: undefined } }, cinco, court)).toBeNull();
    const conElOtro = { ...live, exRival: { ...live.exRival!, conQuien: { id: cinco[0].id, name: cinco[0].name } } };
    const r = roceConElEx(conElOtro, cinco, court)!;
    expect(r.elOtro.id).toBe(cinco[0].id);
    expect(r.ex.id).toBe(wpId);
    // Expulsado, ya no se cruza con nadie.
    expect(roceConElEx({ ...conElOtro, fueraDelPartido: [cinco[0].id] }, cinco, court)).toBeNull();
    // Y en el sorteo de la incidencia: un azar que dice que sí a todo, y el
    // punto del sorteo que cae en el roce.
    let roce: GameState | null = null;
    for (let k = 0; k < 100 && !roce; k++) {
      const t = structuredClone(m);
      t.live = { ...structuredClone(conElOtro), refTension: 0 };
      const falso = { next: () => k / 100, chance: () => true, pick: <T,>(a: readonly T[]) => a[0], int: (a: number) => a, range: (a: number) => a, shuffle: <T,>(a: readonly T[]) => [...a], nextSeed: () => 1 };
      rollRefIncident(t, t.live, cinco, 1, falso as unknown as Rng);
      if (t.live.pendingIncident?.kind === 'roce') roce = t;
    }
    expect(roce).not.toBeNull();
    const inc = roce!.live!.pendingIncident!;
    expect(inc.playerId).toBe(cinco[0].id);
    expect(inc.text).toMatch(/, el ex, chocan en una pelota dividida y se quedan mirando de cerca: lo de ellos no se arregló/);
  });

  it('el que se fue con la baja viene con bronca: le quiere ganar, y el rival juega un poco mejor', () => {
    const s = fechaContraElEx();
    const wp = s.world.players.find((w) => w.id === wpId)!;
    const tramo = ultimoPasoPorElClub(wp)!;
    tramo.motivo = 'baja';
    tramo.enojado = true;
    delete tramo.conQuien;
    const ir = (x: GameState) => {
      let m = paso(x, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      m = paso(m, { type: 'PROCEED_TO_LINEUP' });
      m = paso(m, { type: 'AUTO_LINEUP' });
      return paso(m, { type: 'START_MATCH' });
    };
    const conBronca = ir(s);
    expect(conBronca.live!.exRival!.bronca).toBe(true);
    expect((conBronca.live!.previa ?? []).map(textoNota).some((t) => t.includes('Viene con bronca: le quiere ganar.'))).toBe(true);
    const sinEl = structuredClone(s);
    sinEl.world.registrations = sinEl.world.registrations.filter((r) => r.playerId !== wpId);
    const normal = ir(sinEl);
    expect(normal.live!.exRival).toBeUndefined();
  });

  it('después del partido, a veces se queda charlando y queda con la puerta abierta para el verano', () => {
    const s = fechaContraElEx();
    const wp = s.world.players.find((w) => w.id === wpId)!;
    const ex = exEnElRival(s, [wpId])!;
    // Con el compañero que no se bancaba en el club, no dice "vengo".
    let charlas = 0;
    for (let week = 1; week <= 30; week++) {
      const x = structuredClone(s);
      x.week = week;
      const t = reencuentroDespues(x, ex, 4, true);
      if (t?.includes('si lo llamás, viene')) charlas += 1;
    }
    expect(charlas).toBe(0);
    // Sin él, sí: y lo deja marcado.
    s.players.find((p) => p.id === otroId)!.leftClub = true;
    let marcado = false;
    for (let week = 1; week <= 30 && !marcado; week++) {
      s.week = week;
      const t = reencuentroDespues(s, ex, 4, true);
      if (t?.includes(`${wp.firstName} ${wp.lastName} se quedó charlando con los pibes: dice que si lo llamás, viene.`)) marcado = true;
    }
    expect(marcado).toBe(true);
    expect(wp.puertaAbierta).toBe(s.seasonNumber);
    // Y el que se fue mal, si nos hizo muchos y perdimos:
    const broncudo = { ...ex, bronca: true };
    expect(reencuentroDespues(s, broncudo, 22, false)).toBe('"Nos hizo 22 el desagradecido", se escuchó en el vestuario.');
  });

  it('una partida guardada sin trayectoria ni ex carga y juega una fecha', () => {
    const viejo = structuredClone(verano);
    for (const p of viejo.players) {
      delete p.trayectoria;
      if (p.salida) {
        delete p.salida.motivo;
        delete p.salida.conQuien;
      }
    }
    for (const w of viejo.world.players) {
      delete w.trayectoria;
      delete w.ficha;
      delete w.puertaAbierta;
    }
    for (const m of viejo.preseason!.market) {
      delete m.ex;
      delete m.charla;
    }
    let s = paso(null as unknown as GameState, { type: 'LOAD', state: JSON.parse(JSON.stringify(viejo)) });
    s = cerrarSinGestionar(s);
    s = jugarFecha(s);
    expect(s.phase === 'planning' || s.phase === 'event' || s.phase === 'seasonEnd').toBe(true);
    expect(JSON.stringify(s)).not.toContain('NaN');
  });
});
