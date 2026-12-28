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
