import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Hub, hubReadiness, sugerenciaTranquila } from '../src/ui/Hub';
import { partidaNueva, paso, resolverEventos } from './jugar';
import { objectiveProgress } from '../src/game/objectives';
import { watchItems } from '../src/ui/watch';
import type { GameState } from '../src/game/types';

describe('tablero A', () => {
  it('no confunde sanos con confirmados ni arrastra la convocatoria anterior', () => {
    let s = resolverEventos(partidaNueva(11));
    expect(hubReadiness(s).confirmed).toBeNull();
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    expect(hubReadiness(s).confirmed).toBe(s.callUp.filter(p => p.status === 'confirmado').length);
    s.phase = 'matchResult';
    expect(hubReadiness(s).confirmed).toBeNull();
  });
  it('con la lista pasada, "de baja" cuenta a los que no vienen, no sólo a lesionados y suspendidos', () => {
    let s = resolverEventos(partidaNueva(11));
    const plantel = s.players.filter((p) => !p.leftClub).length;
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    // Que haya al menos un ausente para que la cuenta signifique algo.
    const e = s.callUp.find((c) => c.status === 'confirmado')!;
    e.status = 'ausente';
    const r = hubReadiness(s);
    const confirmados = s.callUp.filter((c) => c.status === 'confirmado').length;
    expect(r.confirmed).toBe(confirmados);
    expect(r.unavailable).toBe(plantel - confirmados);
    expect(r.confirmed! + r.unavailable).toBe(plantel);
  });
  it('descuenta bajas y suspensiones de la disponibilidad', () => {
    const s = partidaNueva(11);
    const p = s.players.find(p => !p.leftClub && p.status !== 'lesionado')!;
    const before = hubReadiness(s).available;
    p.suspendedWeeks = 1;
    expect(hubReadiness(s).available).toBe(before - 1);
  });
  it('muestra rival y preparación al debut, y resuelve calendarios sin próximo cruce', () => {
    const s = resolverEventos(partidaNueva(11));
    const html = renderToStaticMarkup(createElement(Hub, { state: s }));
    expect(html).toContain('Preparar el partido');
    expect(html).toContain('disponibles · sin confirmar');
    expect(html).toContain('La historia empieza en la cancha');
    s.schedule = [];
    expect(renderToStaticMarkup(createElement(Hub, { state: s }))).toContain('Sin partido programado');
  });
  it('de la temporada 2 en adelante, sin partidos jugados, cuenta la temporada pasada en vez de "la historia empieza"', () => {
    const s = resolverEventos(partidaNueva(11));
    s.seasonNumber = 2;
    s.lastMatch = null;
    s.pastSeasons = [
      {
        season: 1,
        record: '8-1',
        position: 1,
        outcome: '¡Campeones de la Copa de Oro!',
        money: 1256,
        division: 'Liga Universitaria · Divisional B',
        moved: { kind: 'ascenso', to: 'Divisional A' },
      },
    ];
    const html = renderToStaticMarkup(createElement(Hub, { state: s }));
    expect(html).toContain('La temporada pasada');
    expect(html).toContain('Temporada 1 · Divisional B');
    expect(html).toContain('¡Campeones de la Copa de Oro!');
    expect(html).toContain('Subimos a la Divisional A.');
    expect(html).not.toContain('La historia empieza en la cancha');
    // Un save viejo sin categoría ni movimiento tampoco inventa nada.
    s.pastSeasons = [{ season: 1, record: '4-5', position: 6, outcome: 'Temporada para el olvido', money: 80 }];
    const viejo = renderToStaticMarkup(createElement(Hub, { state: s }));
    expect(viejo).toContain('Temporada 1</span>');
    expect(viejo).not.toContain('Subimos');
    expect(viejo).not.toContain('Bajamos');
  });
});

describe('el que se rompió en el partido no "sigue" en la enfermería (dic 2026)', () => {
  it('después del partido, el recién lesionado sale como tal y el de antes como siempre', () => {
    const base = partidaNueva(11);
    const s: GameState = structuredClone({ ...base, phase: 'matchResult' as const });
    const [hoy, antes] = s.players.filter((p) => !p.leftClub);
    for (const p of [hoy, antes]) {
      p.status = 'lesionado';
      p.injuryWeeks = 2;
      p.injuryReason = 'fisica';
    }
    hoy.timeline.push({ season: s.seasonNumber, week: s.week, kind: 'lesion', text: 'Se lesionó en pleno partido: se dobló el tobillo.' });
    const textos = watchItems(s).map((i) => i.text).join(' | ');
    expect(textos).toContain(`${hoy.name} salió lesionado del partido: 2 semanas afuera.`);
    expect(textos).toContain(`${antes.name} sigue en la enfermería: le faltan 2 semanas.`);
    expect(watchItems({ ...s, phase: 'planning' }).map((i) => i.text).join(' | ')).toContain(`${hoy.name} y ${antes.name} siguen en la enfermería`);
  });
});

describe('la semana tranquila sugiere lo que la caja deja hacer (dic 2026)', () => {
  it('no propone el asado si no alcanza, ni nada fuera de la planificación', () => {
    const s = resolverEventos(partidaNueva(11));
    expect(sugerenciaTranquila({ ...s, club: { ...s.club, money: 1000 } })).toMatch(/entrenar o hacer un asado/);
    const justo = sugerenciaTranquila({ ...s, club: { ...s.club, money: 106 } });
    expect(justo).toMatch(/entrenar/);
    expect(justo).not.toMatch(/hacer un asado/);
    expect(sugerenciaTranquila({ ...s, club: { ...s.club, money: 5 } })).toMatch(/sponsor/);
    expect(sugerenciaTranquila({ ...s, phase: 'callUp' })).toBe('');
  });
});

describe('lo que pide la comisión dice cómo va (dic 2026)', () => {
  it('cada encargo tiene su número al lado, sin NaN ni undefined', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = partidaNueva(seed);
      for (const obj of s.objectives) {
        const p = objectiveProgress(s, obj);
        expect(p, obj.id).toBeTruthy();
        expect(p).not.toMatch(/NaN|undefined|\$-/);
      }
    }
  });
});
