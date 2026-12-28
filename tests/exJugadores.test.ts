import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GameState, Player } from '../src/game/types';
import { DIVISIONS } from '../src/data/worldData';
import { affinity } from '../src/game/relations';
import { leerMotivo, motivoEnFrase, peorCompanero } from '../src/game/motivoSalida';
import { marcarSalida } from '../src/game/timeline';
import { liberarJugador } from '../src/game/plantel';
import { trayectoriaCompleta, trayectoriaDeJugador } from '../src/game/trayectoria';
import { exesAlMercado, leerAlEx, ultimoPasoPorElClub } from '../src/game/exJugadores';
import { PlayerProfile } from '../src/ui/PlayerProfile';
import { jugarTemporada, partidaNueva, paso } from './jugar';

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
    expect(mp.knowledgeSource).toContain('Jugó una temporada en el club');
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
