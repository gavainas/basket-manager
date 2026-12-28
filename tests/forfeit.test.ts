import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Hub } from '../src/ui/Hub';
import { LeagueView } from '../src/ui/LeagueView';
import { CalendarView } from '../src/ui/CalendarView';
import type { GameState } from '../src/game/types';
import { USER_TEAM_ID } from '../src/game/world';
import { condicionTexto, SPONSORS } from '../src/game/sponsors';
import { jugarFecha, partidaNueva, paso, resolverEventos } from './jugar';

/*
 * El forfeit no es un partido (dic 2026): el informe y la ficha del rival
 * decían "Forfeit", pero el fixture de la Liga y el Calendario mostraban
 * "P 20-60" y el Tablero "Venimos de perder 20–60", como si se hubiera jugado.
 */

/** Una partida con la fecha 1 perdida por forfeit (se arma sobre una jugada: el motor no cambia). */
function conForfeit(): GameState {
  let s = jugarFecha(partidaNueva(3));
  s = resolverEventos(s);
  s = structuredClone(s);
  const m = s.history.find((h) => h.week === 1)!;
  Object.assign(m, { forfeit: true, won: false, scoreFor: 0, scoreAgainst: 20, box: [], quarters: [] });
  if (s.lastMatch?.week === 1) Object.assign(s.lastMatch, { forfeit: true, won: false, scoreFor: 0, scoreAgainst: 20 });
  const fx = s.world.fixtures.find((f) => f.week === 1 && (f.homeTeamId === USER_TEAM_ID || f.awayTeamId === USER_TEAM_ID) && f.status === 'jugado');
  if (fx) {
    if (fx.homeTeamId === USER_TEAM_ID) Object.assign(fx, { scoreHome: 0, scoreAway: 20 });
    else Object.assign(fx, { scoreHome: 20, scoreAway: 0 });
  }
  return s;
}

const texto = (html: string) => html.replace(/<[^>]+>/g, '');

describe('el forfeit se dice como forfeit', () => {
  const s = conForfeit();

  it('en el fixture de la Liga', () => {
    const t = texto(renderToStaticMarkup(createElement(LeagueView, { state: s, dispatch: () => {} })));
    expect(t).toContain('Forfeit');
    expect(t).not.toContain('P 0-20');
  });

  it('en el Calendario', () => {
    const t = texto(renderToStaticMarkup(createElement(CalendarView, { state: s })));
    expect(t).not.toContain('P 0-20');
    expect(t).toContain('Forfeit');
  });

  it('en el marcador grande del Calendario, mientras es la fecha del forfeit (revisión del 20/12)', () => {
    // Con el informe abierto la semana todavía no avanzó: el héroe muestra la fecha 1.
    const html = renderToStaticMarkup(createElement(CalendarView, { state: { ...s, week: 1 } }));
    const heroe = texto(html.slice(0, html.indexOf('</section>')));
    expect(heroe).toContain('Forfeit');
    expect(heroe).not.toMatch(/(^|\D)0 – 20(\D|$)|(^|\D)20 – 0(\D|$)/);
  });

  it('en el Tablero de la semana siguiente', () => {
    expect(s.phase).toBe('planning');
    const t = texto(renderToStaticMarkup(createElement(Hub, { state: s })));
    expect(t).toContain('perder por forfeit con');
    expect(t).not.toMatch(/(^|\D)0–20(\D|$)/);
  });
});

describe('el forfeit es 20-0 y es papelón (dic 2026)', () => {
  /** La fecha 1 sin cinco disponibles: se juega por el reducer y se pierde en la mesa. */
  const sinCinco = (s: GameState): GameState => {
    s = resolverEventos(s);
    s = structuredClone(s);
    const activos = s.players.filter((p) => !p.leftClub);
    for (const p of activos.slice(4)) Object.assign(p, { status: 'lesionado', injuryWeeks: 3 });
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    s = paso(s, { type: 'AUTO_LINEUP' });
    return paso(s, { type: 'START_MATCH' });
  };

  it('el que no se presenta pierde 20-0 (FIBA): en el informe, en el fixture y en la tabla', () => {
    const s = sinCinco(partidaNueva(3));
    expect(s.phase).toBe('matchResult');
    const m = s.lastMatch!;
    expect(m.forfeit).toBe(true);
    expect([m.scoreFor, m.scoreAgainst]).toEqual([0, 20]);
    const fx = s.world.fixtures.find((f) => f.week === 1 && (f.homeTeamId === USER_TEAM_ID || f.awayTeamId === USER_TEAM_ID))!;
    const nuestro = fx.homeTeamId === USER_TEAM_ID ? fx.scoreHome : fx.scoreAway;
    const suyo = fx.homeTeamId === USER_TEAM_ID ? fx.scoreAway : fx.scoreHome;
    expect([nuestro, suyo]).toEqual([0, 20]);
    const fila = s.standings.find((r) => r.teamId === 'club')!;
    expect(fila.losses).toBe(1);
  });

  it('el sponsor que pide "sin papelón" corta el contrato con el forfeit', () => {
    let s = partidaNueva(3);
    s = structuredClone(s);
    const ferreteria = SPONSORS.find((x) => x.condicion === 'sin_papelon')!;
    s.sponsor = {
      id: ferreteria.id, name: ferreteria.name, weekly: ferreteria.weekly, weeksTotal: ferreteria.weeks, weeksLeft: ferreteria.weeks,
      condicion: 'sin_papelon', meta: ferreteria.meta, progreso: 0, renovaciones: 0,
    } as GameState['sponsor'];
    s.sponsorWeeks = ferreteria.weeks;
    expect(condicionTexto(s.sponsor!)).toContain('ni por forfeit');
    s = sinCinco(s);
    s = paso(s, { type: 'NEXT_WEEK' });
    expect(s.sponsor).toBeNull();
    expect(s.news.some((n) => /cortó el contrato después del forfeit/.test(n.text))).toBe(true);
  });
});
