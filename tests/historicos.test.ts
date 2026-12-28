import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GameState } from '../src/game/types';
import { marcarSalida } from '../src/game/timeline';
import { carinoDelBarrio, historicosDelClub, rachaMasLarga, topHistorico } from '../src/game/historicos';
import { HistoryView } from '../src/ui/HistoryView';
import { jugarTemporada, partidaNueva, paso } from './jugar';

/*
 * Los históricos del club (dic 2026, pedido de Gabi): los que más partidos,
 * puntos, temporadas y asados tienen con el club, estén o no.
 */

const texto = (s: GameState) => renderToStaticMarkup(createElement(HistoryView, { state: s })).replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');

function veranoConUnIdo(): { s: GameState; idoId: string; pts: number; pj: number } {
  for (let seed = 1; seed < 40; seed++) {
    let s = jugarTemporada(partidaNueva(seed));
    if (s.phase !== 'seasonEnd') continue;
    s = structuredClone(s);
    const ido = s.players.filter((p) => !p.leftClub).sort((a, b) => b.matchLog.length - a.matchLog.length)[0];
    if (!ido || ido.matchLog.length < 4) continue;
    const pts = ido.matchLog.reduce((t, m) => t + m.points, 0);
    const pj = ido.matchLog.length;
    marcarSalida(ido, s, 'se_fue', 'Se fue.');
    s = paso(s, { type: 'NEW_SEASON' });
    return { s, idoId: ido.id, pts, pj };
  }
  throw new Error('ninguna semilla cerró la temporada');
}

describe('los históricos del club (dic 2026)', () => {
  it('la racha más larga de temporadas seguidas', () => {
    expect(rachaMasLarga([])).toBe(0);
    expect(rachaMasLarga([3])).toBe(1);
    expect(rachaMasLarga([2, 3, 4, 7, 8])).toBe(3);
    expect(rachaMasLarga([1, 3, 5])).toBe(1);
  });

  it('el cariño del barrio sube con los años, los asados y los títulos', () => {
    const base = { temp: 2, asados: 1, movidas: 0, mvp: 0, titulos: 0 };
    expect(carinoDelBarrio({ ...base, temp: 5 })).toBeGreaterThan(carinoDelBarrio(base));
    expect(carinoDelBarrio({ ...base, asados: 4 })).toBeGreaterThan(carinoDelBarrio(base));
    expect(carinoDelBarrio({ ...base, titulos: 1 })).toBeGreaterThan(carinoDelBarrio(base));
  });

  it('el que se fue sigue en los históricos con sus números, después del verano', () => {
    const { s, idoId, pts, pj } = veranoConUnIdo();
    // El plantel ya lo soltó…
    expect(s.players.some((p) => p.id === idoId)).toBe(false);
    // …pero el club se acuerda.
    const h = s.historicos?.[idoId];
    expect(h).toBeDefined();
    expect(h).toMatchObject({ pj, pts, desde: 1, hasta: 1, temp: 1, racha: 1, salida: 'se_fue' });
    const lista = historicosDelClub(s);
    expect(lista.find((x) => x.id === idoId)?.sigue).toBe(false);
    expect(topHistorico(lista, (x) => x.pj)[0].pj).toBeGreaterThanOrEqual(pj);
    // Los que siguen se cuentan en vivo y aparecen con la T2.
    const sigue = lista.find((x) => x.sigue && x.pj > 0)!;
    expect(sigue.hasta).toBe(2);
    expect(sigue.temp).toBe(2);
    expect(sigue.racha).toBe(2);
  });

  it('la planilla de Historia muestra los rubros, con el que se fue', () => {
    const { s, idoId } = veranoConUnIdo();
    const t = texto(s);
    for (const rubro of ['Los históricos', 'Más partidos', 'Más puntos', 'Más temporadas seguidas', 'El más querido del barrio', 'Más asados']) {
      expect(t).toContain(rubro);
    }
    expect(t).toContain(s.historicos![idoId].name);
    expect(t).toContain('T1 · se fue');
  });

  it('el que se retira en la pretemporada no suma esa temporada', () => {
    const { s } = veranoConUnIdo();
    const p = structuredClone(s.players.find((x) => !x.leftClub && x.matchLog.length > 0)!);
    p.leftClub = true;
    p.salida = { season: 2, week: 0, como: 'retiro' } as typeof p.salida;
    const h = historicosDelClub({ ...s, players: [p] }).find((x) => x.id === p.id)!;
    expect(h).toMatchObject({ hasta: 1, temp: 1, salida: 'retiro' });
  });

  it('una partida nueva (o un guardado de antes) arranca con lo que tiene el plantel', () => {
    const s = partidaNueva(5);
    expect(s.historicos).toBeUndefined();
    const lista = historicosDelClub(s);
    expect(lista.length).toBe(s.players.length);
    expect(lista.every((h) => h.sigue && h.pj === 0 && h.temp === 1)).toBe(true);
    expect(texto(s)).toContain('Los históricos');
  });

  it('el registro no se achica si al que vuelve le falta algo de antes', () => {
    const { s, idoId } = veranoConUnIdo();
    const antes = s.historicos![idoId];
    const vuelve = structuredClone(s.players.find((p) => !p.leftClub)!);
    vuelve.id = idoId;
    vuelve.matchLog = [];
    const reg = historicosDelClub({ ...s, players: [...s.players, vuelve] });
    const h = reg.find((x) => x.id === idoId)!;
    expect(h.pj).toBe(antes.pj);
    expect(h.pts).toBe(antes.pts);
    expect(h.sigue).toBe(true);
  });
});
