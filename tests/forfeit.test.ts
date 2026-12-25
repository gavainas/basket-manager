import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Hub } from '../src/ui/Hub';
import { LeagueView } from '../src/ui/LeagueView';
import { CalendarView } from '../src/ui/CalendarView';
import type { GameState } from '../src/game/types';
import { USER_TEAM_ID } from '../src/game/world';
import { jugarFecha, partidaNueva, resolverEventos } from './jugar';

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
  Object.assign(m, { forfeit: true, won: false, scoreFor: 20, scoreAgainst: 60, box: [], quarters: [] });
  if (s.lastMatch?.week === 1) Object.assign(s.lastMatch, { forfeit: true, won: false, scoreFor: 20, scoreAgainst: 60 });
  const fx = s.world.fixtures.find((f) => f.week === 1 && (f.homeTeamId === USER_TEAM_ID || f.awayTeamId === USER_TEAM_ID) && f.status === 'jugado');
  if (fx) {
    if (fx.homeTeamId === USER_TEAM_ID) Object.assign(fx, { scoreHome: 20, scoreAway: 60 });
    else Object.assign(fx, { scoreHome: 60, scoreAway: 20 });
  }
  return s;
}

const texto = (html: string) => html.replace(/<[^>]+>/g, '');

describe('el forfeit se dice como forfeit', () => {
  const s = conForfeit();

  it('en el fixture de la Liga', () => {
    const t = texto(renderToStaticMarkup(createElement(LeagueView, { state: s, dispatch: () => {} })));
    expect(t).toContain('Forfeit');
    expect(t).not.toContain('P 20-60');
  });

  it('en el Calendario', () => {
    const t = texto(renderToStaticMarkup(createElement(CalendarView, { state: s })));
    expect(t).not.toContain('P 20-60');
    expect(t).toContain('Forfeit');
  });

  it('en el marcador grande del Calendario, mientras es la fecha del forfeit (revisión del 20/12)', () => {
    // Con el informe abierto la semana todavía no avanzó: el héroe muestra la fecha 1.
    const html = renderToStaticMarkup(createElement(CalendarView, { state: { ...s, week: 1 } }));
    const heroe = texto(html.slice(0, html.indexOf('</section>')));
    expect(heroe).toContain('Forfeit');
    expect(heroe).not.toMatch(/20 – 60|60 – 20/);
  });

  it('en el Tablero de la semana siguiente', () => {
    expect(s.phase).toBe('planning');
    const t = texto(renderToStaticMarkup(createElement(Hub, { state: s })));
    expect(t).toContain('perder por forfeit con');
    expect(t).not.toContain('20–60');
  });
});
