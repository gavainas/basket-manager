import { describe, expect, it } from 'vitest';
import { watchItems } from '../src/ui/watch';
import { playerNotes } from '../src/game/humanState';
import { RosterList } from '../src/ui/RosterList';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HistoryView } from '../src/ui/HistoryView';
import { ClubView } from '../src/ui/ClubView';
import { PlayerProfile } from '../src/ui/PlayerProfile';
import { PreseasonEndScreen } from '../src/ui/PreseasonEndScreen';
import { createPreseasonNewGame } from '../src/game/preseason';
import { salidasDeLaTemporada, semanaDeLaHistoria } from '../src/game/timeline';
import type { GameState } from '../src/game/types';
import { jugarFecha, partidaNueva, paso } from './jugar';
import { getEvent } from '../src/game/events';
import { Rng } from '../src/game/rng';

/*
 * Las salidas se cuentan igual en todo el juego (dic 2026). El Plantel listaba
 * "Se fueron del club" con los que no confirmaron en la pretemporada, mientras
 * El club e Historia decían "nadie se fue esta temporada".
 */

/** Cierra la pretemporada sin gestionar nada (los que no confirmaron, no siguen). */
function cerrarSinGestionar(s: GameState): GameState {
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
  while (s.phase === 'preseasonEnd') s = paso(s, { type: 'START_SEASON' });
  return s;
}

/** Una temporada empezada con al menos uno que no siguió. */
function temporadaConBajas(): GameState {
  for (let seed = 1; seed < 40; seed++) {
    const s = cerrarSinGestionar(paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(seed) }));
    if (s.phase === 'planning' && s.players.some((p) => p.leftClub)) return s;
  }
  throw new Error('ninguna semilla dejó a alguien afuera de la pretemporada');
}

function resolver(s: GameState, defId: string, playerId: string, optionIndex: number): GameState {
  s = structuredClone(s);
  s.pendingEvent = { defId, playerId };
  s = paso(s, { type: 'RESOLVE_EVENT', optionIndex });
  return paso(s, { type: 'DISMISS_EVENT_OUTCOME' });
}

describe('las salidas de la temporada', () => {
  const inicio = temporadaConBajas();

  it('los que no confirmaron en la pretemporada no siguieron, y no cuentan como idos en la temporada', () => {
    const fuera = inicio.players.filter((p) => p.leftClub);
    for (const p of fuera) {
      // Con su motivo (dic 2026: por qué se fue, ver motivoSalida.ts).
      expect(p.salida).toMatchObject({ season: inicio.seasonNumber, week: 0, como: 'no_siguio' });
      expect(p.salida?.motivo).toBeTruthy();
      expect(p.timeline.some((t) => t.kind === 'salida' && t.week === 0)).toBe(true);
    }
    const sal = salidasDeLaTemporada(inicio);
    expect(sal.noSiguieron.length).toBe(fuera.length);
    expect(sal.seFueron.length).toBe(0);
    expect(inicio.playersLeftCount).toBe(0);
    // La historia del club dice con quiénes no se arrancó.
    const arranque = inicio.clubTimeline.find((t) => t.text.startsWith(`Arranca la temporada ${inicio.seasonNumber} con`))!;
    for (const p of fuera) expect(arranque.text).toContain(p.name);
    expect(arranque.text).toContain(fuera.length === 1 ? '; no siguió ' : '; no siguieron ');
  });

  it('el que se va por un evento cuenta como ido, queda en su ficha y en la historia del club', () => {
    const p = inicio.players.find((x) => !x.leftClub)!;
    const s = resolver(inicio, 'quiere_abandonar', p.id, 1); // "Dejarlo ir sin vueltas"
    const ido = s.players.find((x) => x.id === p.id)!;
    expect(ido.leftClub).toBe(true);
    expect(ido.salida?.como).toBe('se_fue');
    expect(ido.salida?.week).toBe(s.week);
    expect(ido.timeline.some((t) => t.kind === 'salida')).toBe(true);
    expect(s.clubTimeline.some((t) => t.kind === 'salida' && t.text.includes(p.name))).toBe(true);
    const sal = salidasDeLaTemporada(s);
    // El Plantel, El club e Historia cuentan lo mismo que la comisión.
    expect(sal.seFueron.map((x) => x.id)).toEqual([p.id]);
    expect(sal.seFueron.length).toBe(s.playersLeftCount);
  });

  it('el que vino a prueba y no quedó se cuenta aparte, sin sumar a los idos', () => {
    let s = resolver(inicio, 'prueba_jugador', '', 0); // "Tomarlo a prueba unas semanas"
    const nuevo = s.players.find((x) => !inicio.players.some((y) => y.id === x.id))!;
    expect(nuevo).toBeDefined();
    s = resolver(s, 'prueba_veredicto', nuevo.id, 1); // "Agradecerle y soltarlo"
    const sal = salidasDeLaTemporada(s);
    expect(sal.aPrueba.map((x) => x.id)).toEqual([nuevo.id]);
    expect(sal.seFueron.length).toBe(0);
    expect(s.playersLeftCount).toBe(0);
  });

  it('las salidas de una temporada pasada no se cuentan en la nueva', () => {
    const s = structuredClone(inicio);
    for (const p of s.players) if (p.salida) p.salida.season = s.seasonNumber - 1;
    const sal = salidasDeLaTemporada(s);
    expect(sal.noSiguieron.length + sal.seFueron.length + sal.aPrueba.length).toBe(0);
  });
});

describe('las pantallas dicen lo mismo (render)', () => {
  const inicio = temporadaConBajas();
  const n = inicio.players.filter((p) => p.leftClub).length;
  const texto = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el).replace(/<[^>]+>/g, '');

  it('Historia y El club cuentan a los que no siguieron, y no dicen "nadie se fue"', () => {
    for (const vista of [HistoryView, ClubView]) {
      const t = texto(createElement(vista as (p: { state: GameState }) => JSX.Element, { state: inicio }));
      expect(t).toContain(`${n} ${n === 1 ? 'no siguió' : 'no siguieron'} después de la pretemporada`);
      expect(t).not.toContain('nadie se fue');
    }
  });

  it('la ficha del que no siguió no habla en presente', () => {
    const ido = inicio.players.find((p) => p.leftClub)!;
    const t = texto(createElement(PlayerProfile, { state: inicio, playerId: ido.id, onClose: () => {} }));
    expect(t).toContain('No siguió en el club');
    expect(t).toContain('Ya no está en el club');
    expect(t).not.toContain('Rol esperado');
    expect(t).not.toContain('Disponibilidad');
    expect(t).not.toContain('Cómo viene');
  });
});

describe('lo pendiente con el que se va (dic 2026)', () => {
  const inicio = temporadaConBajas();
  const org = inicio.players.find((p) => !p.leftClub)!;

  it('si se va el que organiza la cena show, la cena la toma el manager y se hace igual', () => {
    let s = resolver(inicio, 'cena_propuesta', org.id, 1); // "Que la organice …"
    s.club.money += 1000; // que la caja no corte la temporada antes de la noche de la cena
    expect((s.scheduledEvents ?? []).some((e) => e.defId === 'cena_tarjetas' && e.playerId === org.id)).toBe(true);
    s = resolver(s, 'quiere_abandonar', org.id, 1); // se va
    const cena = (s.scheduledEvents ?? []).find((e) => e.defId === 'cena_tarjetas');
    expect(cena).toBeDefined();
    expect(cena!.playerId).toBeUndefined();
    expect(cena!.payload?.manager).toBe(1);
    expect(s.news.some((n) => n.text.includes('la cena show del club queda en tus manos'))).toBe(true);
    let guard = 0;
    while (!s.ledger.some((l) => l.concept.startsWith('Cena show del club (')) && s.phase === 'planning' && s.week <= s.seasonLength) {
      if (++guard > 8) break;
      s = jugarFecha(s);
    }
    expect(s.ledger.some((l) => l.concept.startsWith('Cena show del club ('))).toBe(true);
  });

  it('si se va el que debe el préstamo de la moto, la deuda se cuenta en vez de esfumarse', () => {
    let s = resolver(inicio, 'prestamo_club', org.id, 0); // "Prestarle la plata del club"
    expect((s.scheduledEvents ?? []).some((e) => e.defId === 'prestamo_saldado')).toBe(true);
    s = resolver(s, 'quiere_abandonar', org.id, 1);
    expect((s.scheduledEvents ?? []).some((e) => e.defId.startsWith('prestamo_'))).toBe(false);
    expect(s.news.some((n) => n.text.includes(`${org.name} se fue del club sin devolver los $70`))).toBe(true);
  });
});

describe('las promesas del que se va (dic 2026)', () => {
  const inicio = temporadaConBajas();

  it('la vigente se va con él; la que se le rompió queda como rota', () => {
    const [a, b] = inicio.players.filter((p) => !p.leftClub);
    let s = structuredClone(inicio);
    s.promises.push({ playerId: a.id, playerName: a.name, type: 'titularidad', label: `${a.name}: Ser titular`, season: s.seasonNumber });
    s.promises.push({ playerId: b.id, playerName: b.name, type: 'titularidad', label: `${b.name}: Ser titular`, season: s.seasonNumber, broken: true });
    s = resolver(s, 'quiere_abandonar', a.id, 1);
    s = resolver(s, 'quiere_abandonar', b.id, 1);
    expect(s.promises.some((pr) => pr.playerId === a.id)).toBe(false);
    expect(s.promises.find((pr) => pr.playerId === b.id)?.broken).toBe(true);
  });
});

describe('el que está a prueba se ve (dic 2026)', () => {
  const inicio = temporadaConBajas();

  it('el plantel y la ficha dicen cuándo se decide si se queda', () => {
    const s = resolver(inicio, 'prueba_jugador', '', 0); // "Tomarlo a prueba unas semanas"
    const nuevo = s.players.find((x) => !inicio.players.some((y) => y.id === x.id))!;
    const nota = playerNotes(s, nuevo).find((n) => n.text.startsWith('A prueba'));
    expect(nota?.text).toBe('A prueba: en 3 semanas decidís si se queda.');
    const t = renderToStaticMarkup(createElement(RosterList, { state: s, players: s.players.filter((p) => !p.leftClub) })).replace(/<[^>]+>/g, '');
    expect(t).toContain('A prueba: en 3 semanas decidís si se queda.');
    // Los demás no llevan la nota.
    const otro = s.players.find((x) => !x.leftClub && x.id !== nuevo.id)!;
    expect(playerNotes(s, otro).some((n) => n.text.startsWith('A prueba'))).toBe(false);
  });
});

describe('el que le debe plata al club se ve (dic 2026)', () => {
  const inicio = temporadaConBajas();

  it('la ficha dice cuándo vence el préstamo de la moto', () => {
    const p = inicio.players.find((x) => !x.leftClub)!;
    const s = resolver(inicio, 'prestamo_club', p.id, 0); // "Prestarle la plata del club"
    const nota = playerNotes(s, s.players.find((x) => x.id === p.id)!).find((n) => n.text.includes('$70 de la moto'));
    expect(nota?.text).toBe('Le debe al club los $70 de la moto: el plazo se cumple en 4 semanas.');
  });
});

describe('la multa impaga de la liga se ve (dic 2026)', () => {
  const inicio = temporadaConBajas();

  it('el Tablero avisa cuándo llega el segundo mail', () => {
    const s = resolver(inicio, 'multa_liga', '', 2); // "No pagar"
    const aviso = watchItems(s).find((w) => w.text.startsWith('La multa de la liga sigue impaga'));
    expect(aviso?.text).toBe('La multa de la liga sigue impaga ($20): en 2 semanas llega el segundo mail, con el doble.');
    expect(watchItems(inicio).some((w) => w.text.startsWith('La multa de la liga'))).toBe(false);
  });
});

describe('las salidas en una partida guardada antes de la marca (dic 2026)', () => {
  it('el que se fue sin marca cuenta como ido en la temporada, y la ficha no se rompe', () => {
    const s = structuredClone(temporadaConBajas());
    for (const p of s.players) delete p.salida;
    const sal = salidasDeLaTemporada(s);
    expect(sal.seFueron.length).toBe(s.players.filter((p) => p.leftClub).length);
    expect(sal.noSiguieron.length + sal.aPrueba.length).toBe(0);
    const ido = s.players.find((p) => p.leftClub)!;
    const t = renderToStaticMarkup(createElement(PlayerProfile, { state: s, playerId: ido.id, onClose: () => {} })).replace(/<[^>]+>/g, '');
    expect(t).toContain('Se fue del club');
    expect(t).toContain(`Llegó en la temporada ${ido.joinedSeason}`);
  });
});

describe('los reclutas de mitad de temporada dicen cómo llegaron (revisión del 20/12)', () => {
  /** Resuelve un evento a mano y devuelve al que se sumó. */
  function llegado(s: GameState, defId: string, ev: Record<string, unknown>, opt: number): { s: GameState; nuevo: GameState['players'][number] } {
    const antes = new Set(s.players.map((p) => p.id));
    const t = structuredClone(s);
    getEvent(defId).resolve(t, { defId, ...ev }, opt, new Rng(3));
    return { s: t, nuevo: t.players.find((p) => !antes.has(p.id))! };
  }

  it('el sobrino, el que viene a prueba, el amigo que se probó y el hijo del sponsor', () => {
    let base = jugarFecha(jugarFecha(partidaNueva(5)));
    base = structuredClone(base);
    const casos: { s: GameState; nuevo: GameState['players'][number] }[] = [];
    casos.push(llegado(base, 'sobrino_socio', {}, 0));
    casos.push(llegado(base, 'prueba_jugador', {}, 0));
    // El amigo: primero se prueba, después se suma.
    const invita = base.players.find((p) => !p.leftClub)!;
    const conPrueba = structuredClone(base);
    getEvent('amigo_talentoso').resolve(conPrueba, { defId: 'amigo_talentoso', playerId: invita.id }, 0, new Rng(3));
    conPrueba.trialCandidate!.practiceRating = 70;
    casos.push(llegado(conPrueba, 'prueba_amigo', {}, 0));
    // El hijo del sponsor: hace falta un sponsor.
    const conSponsor = structuredClone(base);
    conSponsor.sponsor = { id: 'x', name: 'Panadería La Espiga', weekly: 40, weeksLeft: 6, condicion: 'ninguna' } as unknown as GameState['sponsor'];
    casos.push(llegado(conSponsor, 'sponsor_hijo', {}, 0));
    for (const { s, nuevo } of casos) {
      expect(nuevo, 'se sumó alguien').toBeDefined();
      const llegada = nuevo.timeline.filter((e) => e.kind === 'llegada');
      expect(llegada).toHaveLength(1);
      expect(llegada[0].week).toBe(s.week);
      expect(llegada[0].text).not.toBe('Se sumó al club.');
      expect(llegada[0].text).toMatch(/^Llegó a mitad de temporada/);
    }
  });
});

describe('el que colgó las zapatillas no "no siguió" (dic 2026)', () => {
  /** Una pretemporada donde uno se retira, otro no confirma y el resto sigue. */
  function conRetiro(): { s: GameState; retirado: string; noSiguio: string } {
    let s = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(7) });
    s = structuredClone(s);
    const [a, b] = s.players.filter((p) => !p.leftClub);
    for (const p of s.players) s.preseason!.continuity[p.id] = 'confirmado';
    s.preseason!.continuity[a.id] = 'retirado';
    s.preseason!.continuity[b.id] = 'no_respondio';
    return { s: cerrarSinGestionar(s), retirado: a.id, noSiguio: b.id };
  }
  const { s, retirado, noSiguio } = conRetiro();
  const texto = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el).replace(/<[^>]+>/g, '');

  it('queda marcado como retiro y se cuenta aparte', () => {
    expect(s.players.find((p) => p.id === retirado)!.salida?.como).toBe('retiro');
    expect(s.players.find((p) => p.id === noSiguio)!.salida?.como).toBe('no_siguio');
    const sal = salidasDeLaTemporada(s);
    expect(sal.seRetiraron.map((p) => p.id)).toEqual([retirado]);
    expect(sal.noSiguieron.map((p) => p.id)).toEqual([noSiguio]);
    const arranque = s.clubTimeline.find((t) => t.text.startsWith(`Arranca la temporada ${s.seasonNumber} con`))!;
    expect(arranque.text).toContain('; colgó las zapatillas ');
    expect(arranque.text).toContain('; no siguió ');
  });

  it('Historia, El club y la ficha dicen que colgó las zapatillas', () => {
    for (const vista of [HistoryView, ClubView]) {
      const t = texto(createElement(vista as (p: { state: GameState }) => JSX.Element, { state: s }));
      expect(t).toContain('1 no siguió después de la pretemporada y 1 colgó las zapatillas');
    }
    const ficha = texto(createElement(PlayerProfile, { state: s, playerId: retirado, onClose: () => {} }));
    expect(ficha).toContain('Colgó las zapatillas');
    expect(ficha).not.toContain('No siguió en el club');
  });

  it('el cierre de la lista lo dice: "Uno no siguió y uno colgó las zapatillas", y la fila "Se retiró"', () => {
    let c = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(7) });
    c = structuredClone(c);
    const [a, b] = c.players.filter((p) => !p.leftClub);
    for (const p of c.players) c.preseason!.continuity[p.id] = 'confirmado';
    c.preseason!.continuity[a.id] = 'retirado';
    c.preseason!.continuity[b.id] = 'no_respondio';
    let guard = 0;
    while (c.phase === 'preseason' && ++guard < 12) {
      const ps = c.preseason!;
      if (ps.pendingEvent) {
        c = paso(c, { type: 'PS_RESOLVE_EVENT', optionIndex: 0 });
        c = paso(c, { type: 'PS_DISMISS_EVENT_OUTCOME' });
        continue;
      }
      c = ps.week >= ps.totalWeeks ? paso(c, { type: 'PS_CLOSE' }) : paso(c, { type: 'PS_ADVANCE' });
    }
    expect(c.phase).toBe('preseasonEnd');
    const t = texto(createElement(PreseasonEndScreen, { state: c, dispatch: () => {} }));
    expect(t).toContain('Uno no siguió y uno colgó las zapatillas.');
    expect(t).toContain('Se retiró');
    expect(t.match(/No siguió/g)?.length).toBe(1);
  });

  it('en un guardado de antes (marcado no_siguio) se lo reconoce por su historia', () => {
    const viejo = structuredClone(s);
    viejo.players.find((p) => p.id === retirado)!.salida!.como = 'no_siguio';
    const sal = salidasDeLaTemporada(viejo);
    expect(sal.seRetiraron.map((p) => p.id)).toEqual([retirado]);
    expect(sal.noSiguieron.map((p) => p.id)).toEqual([noSiguio]);
  });
});

describe('en los playoffs, la historia anota la semana real (dic 2026)', () => {
  it('lo que pasa en la semana de las semis queda como "Semis", no como la última fecha de la liga', () => {
    const inicio = temporadaConBajas();
    const s0 = structuredClone(inicio);
    s0.week = s0.seasonLength + 1;
    const p = s0.players.find((x) => !x.leftClub)!;
    const s = resolver(s0, 'quiere_abandonar', p.id, 0);
    const ultimo = s.players.find((x) => x.id === p.id)!.timeline.at(-1)!;
    expect(ultimo.kind).toBe('social');
    expect(ultimo.week).toBe(s.seasonLength + 1);
    expect(semanaDeLaHistoria({ week: s.seasonLength + 2, seasonLength: s.seasonLength, preseason: null })).toBe(s.seasonLength + 2);
    expect(semanaDeLaHistoria({ week: s.seasonLength + 5, seasonLength: s.seasonLength, preseason: null })).toBe(s.seasonLength + 2);
  });
});

describe('los de emergencia cubren el puesto vacío (dic 2026)', () => {
  it('si se fueron todos los bases, uno de los que se salen a buscar es base', () => {
    let s = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(11) });
    s = structuredClone(s);
    const sinBases = s.players.filter((p) => !p.leftClub && p.position !== 'Base');
    for (const p of s.players) s.preseason!.continuity[p.id] = 'no_respondio';
    for (const p of sinBases.slice(0, 5)) s.preseason!.continuity[p.id] = 'confirmado';
    s = cerrarSinGestionar(s);
    const plantel = s.players.filter((p) => !p.leftClub);
    expect(plantel.length).toBe(8);
    const nuevos = plantel.filter((p) => !sinBases.some((x) => x.id === p.id));
    expect(nuevos.length).toBe(3);
    expect(nuevos.some((p) => p.position === 'Base')).toBe(true);
    for (const pos of ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot']) {
      if (!sinBases.slice(0, 5).some((p) => p.position === pos)) expect(plantel.some((p) => p.position === pos)).toBe(true);
    }
  });
});
