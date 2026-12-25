import { describe, expect, it } from 'vitest';
import { attemptAbsenceAction } from '../src/game/absences';
import { rollLateDrops } from '../src/game/callup';
import { CUANDO_QUIERE, conductLabel, conductScore, emptyRecord, marketReference, presenciaDe, recordCallUpConduct, recordOf } from '../src/game/conduct';
import { createPreseasonNewGame } from '../src/game/preseason';
import { pairKey } from '../src/game/relations';
import { Rng } from '../src/game/rng';
import type { CallUpEntry, ConductRecord, GameState, Player } from '../src/game/types';
import { watchItems } from '../src/ui/watch';
import { jugarFecha, jugarTemporada, partidaNueva, paso, resolverEventos } from './jugar';

/** Un jugador de mentira con la ficha que se le pase. */
function conFicha(record: Partial<ConductRecord> | undefined): Player {
  return { record: record ? { ...emptyRecord(), ...record } : undefined } as unknown as Player;
}

const entrada = (extra: Partial<CallUpEntry>): CallUpEntry => ({ playerId: 'x', playerName: 'X', status: 'ausente', note: null, ...extra });

describe('la ficha de conducta (T2)', () => {
  it('sin ficha, el club no sabe nada (y no dice "recién llega": puede ser del club de siempre)', () => {
    const c = conductLabel(conFicha(undefined));
    expect(c.nivel).toBe('nada');
    expect(c.label).toMatch(/todavía no sabemos/);
    expect(c.label).not.toMatch(/Recién llega/);
    expect(recordOf(conFicha(undefined)).convocado).toBe(0);
    expect(conductScore(conFicha(undefined))).toBe(-1);
  });

  it('con dos fechas todavía no dice nada, con tres empieza a opinar', () => {
    expect(conductLabel(conFicha({ convocado: 2, presente: 2 })).nivel).toBe('nada');
    const tres = conductLabel(conFicha({ convocado: 3, presente: 3 }));
    expect(tres.nivel).toBe('primeras');
    expect(tres.label).toBe('Parece de los que están');
    expect(conductLabel(conFicha({ convocado: 4, presente: 2, faltoSinAvisar: 2 })).label).toBe('Ya faltó 2 veces');
  });

  it('con seis o más fechas el veredicto es firme', () => {
    expect(conductLabel(conFicha({ convocado: 8, presente: 8, ultimas: ['p', 'p', 'p'] })).label).toBe('De los que están siempre');
    expect(conductLabel(conFicha({ convocado: 8, presente: 5, avisoATiempo: 2, faltoSinAvisar: 1 })).label).toBe('Va cuando puede');
    const faltador = conductLabel(conFicha({ convocado: 9, presente: 4, faltoSinAvisar: 5, ultimas: ['f', 'p', 'f'] }));
    expect(faltador.label).toBe('Aparece cuando quiere');
    expect(faltador.cls).toBe('bad');
  });

  it('la primera impresión puede mentir: el que estaba siempre y ahora falla, y el que se endereza', () => {
    const afloja = conductLabel(conFicha({ convocado: 20, presente: 18, faltoSinAvisar: 2, ultimas: ['p', 'p', 'p', 'p', 'p', 'p', 'f', 'p', 'f'] }));
    expect(afloja.label).toBe('De los que están siempre');
    expect(afloja.cls).toBe('warn');
    expect(afloja.detail).toMatch(/Ojo/);
    const endereza = conductLabel(conFicha({ convocado: 9, presente: 5, faltoSinAvisar: 4, ultimas: ['f', 'f', 'p', 'p', 'p'] }));
    expect(endereza.label).toBe('Aparece cuando quiere');
    expect(endereza.detail).toMatch(/enderezándose/);
  });

  it('el detalle cuenta los hechos, no el número', () => {
    const c = conductLabel(conFicha({ convocado: 6, presente: 5, avisoATiempo: 1, cuotaEnFecha: 4, cuotaTarde: 2, asadosInvitado: 2, asadosFue: 1 }));
    expect(c.detail).toContain('Vino a 5 de 6 fechas, avisó 1.');
    expect(c.detail).toContain('Debió la cuota 2 de 6 semanas.');
    expect(c.detail).toContain('Asados: fue a 1 de 2.');
    expect(c.detail).not.toMatch(/\b(commitment|compromiso)\b/i);
  });

  it('cómo se cuenta cada respuesta a la convocatoria', () => {
    expect(presenciaDe(entrada({ status: 'confirmado' }))).toBe('p');
    expect(presenciaDe(entrada({ status: 'confirmado', lateArrival: true }))).toBe('p');
    expect(presenciaDe(entrada({ status: 'lesionado' }))).toBeNull();
    expect(presenciaDe(entrada({ reasonId: 'enfermo' }))).toBe('a');
    expect(presenciaDe(entrada({ reasonId: 'agenda' }))).toBe('a');
    expect(presenciaDe(entrada({ reasonId: 'momento' }))).toBe('a');
    expect(presenciaDe(entrada({ reasonId: 'vago' }))).toBe('f');
    expect(presenciaDe(entrada({ reasonId: 'mecanico' }))).toBe('f');
    expect(presenciaDe(entrada({ lastMinute: true }))).toBe('f');
    // El fundido al que mandaste a descansar vino: es tu decisión, no su falta.
    expect(presenciaDe(entrada({ exhausted: true, resolved: true }))).toBe('p');
  });
});

describe('la charla y el compañero también escriben en la ficha', () => {
  it('el detalle cuenta las veces que hubo que ir a buscarlo', () => {
    expect(conductLabel(conFicha({ convocado: 6, presente: 6, convencido: 2 })).detail).toContain('Iba a faltar 2 veces y lo diste vuelta vos.');
    expect(conductLabel(conFicha({ convocado: 6, presente: 6, buscado: 1 })).detail).toContain('Iba a faltar una vez y un compañero lo pasó a buscar.');
    expect(conductLabel(conFicha({ convocado: 6, presente: 6, convencido: 2, buscado: 1 })).detail).toContain(
      'Iba a faltar 3 veces: 2 lo convenciste vos, una lo fue a buscar un compañero.'
    );
  });

  it('el que viene porque lo fuiste a buscar no es "de los que están siempre"', () => {
    const buscado = conductLabel(conFicha({ convocado: 6, presente: 6, convencido: 1, buscado: 1 }));
    expect(buscado.label).toBe('Está, si lo vas a buscar');
    expect(buscado.cls).toBe('warn');
    // Una sola vez no dice nada; dos de seis, sí.
    expect(conductLabel(conFicha({ convocado: 6, presente: 6, convencido: 1 })).label).toBe('De los que están siempre');
    // Dos de doce es una de cada seis: sigue siendo de los que están.
    expect(conductLabel(conFicha({ convocado: 12, presente: 12, convencido: 2 })).label).toBe('De los que están siempre');
    // Con las primeras fechas, la misma señal en gris.
    const primeras = conductLabel(conFicha({ convocado: 4, presente: 4, buscado: 2 }));
    expect(primeras.label).toBe('Viene, si lo vas a buscar');
    expect(primeras.nivel).toBe('primeras');
  });

  it('resolver la ausencia con éxito anota en la ficha: charla o compañero, según cómo', () => {
    let s = partidaNueva(15);
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    expect(s.phase).toBe('callUp');
    const p = s.players.find((x) => !x.leftClub && x.status !== 'lesionado')!;
    // Una ausencia floja armada a mano, para no depender del sorteo.
    const base: GameState = {
      ...s,
      callUp: [{ playerId: p.id, playerName: p.name, status: 'ausente', note: 'Se colgó.', reasonId: 'vago' }],
    };
    const resolver = (actionId: 'convencer' | 'companero') => {
      for (let seed = 1; seed < 200; seed++) {
        const next = attemptAbsenceAction(base, p.id, actionId, new Rng(seed));
        if (next.callUp[0].status === 'confirmado') return next;
      }
      throw new Error(`ninguna semilla dio vuelta la ausencia con ${actionId}`);
    };
    const charla = resolver('convencer');
    expect(recordOf(charla.players.find((x) => x.id === p.id)!).convencido).toBe(1);
    expect(recordOf(charla.players.find((x) => x.id === p.id)!).buscado).toBeUndefined();

    const companero = resolver('companero');
    const r = recordOf(companero.players.find((x) => x.id === p.id)!);
    // Si alguien del grupo fue a buscarlo, cuenta como buscado; si nadie se
    // ofreció y vino igual, fue la charla.
    const fueUnAmigo = /lo pasó a buscar/.test(companero.callUp[0].resolution ?? '');
    expect(fueUnAmigo ? r.buscado : r.convencido).toBe(1);

    // La convocatoria después lo cuenta como presente: vino.
    const conFecha = structuredClone(charla);
    recordCallUpConduct(conFecha);
    expect(recordOf(conFecha.players.find((x) => x.id === p.id)!).presente).toBe(1);
  });
});

describe('el inicio avisa cuando alguien pasa a "aparece cuando quiere"', () => {
  it('la fecha que lo vuelve faltador queda anotada, el aviso dura dos semanas y se apaga si se endereza', () => {
    const s0 = partidaNueva(15);
    const p = s0.players.find((x) => !x.leftClub && x.status !== 'lesionado')!;
    // Cinco fechas con dos faltas: todavía "primeras". La sexta, sin avisar, lo vuelve firme y malo.
    const s: GameState = structuredClone(s0);
    const pl = s.players.find((x) => x.id === p.id)!;
    pl.record = { ...emptyRecord(), convocado: 5, presente: 3, faltoSinAvisar: 2, ultimas: ['p', 'f', 'p', 'f', 'p'] };
    s.callUp = [{ playerId: p.id, playerName: p.name, status: 'ausente', note: 'Se colgó.', reasonId: 'vago' }];
    expect(watchItems(s).some((i) => i.text.includes(p.name) && i.text.includes('cuando quiere'))).toBe(false);

    recordCallUpConduct(s);
    const r = recordOf(pl);
    expect(conductLabel(pl).label).toBe(CUANDO_QUIERE);
    expect(r.cuandoQuiereDesde).toEqual({ season: s.seasonNumber, week: s.week });
    expect(pl.timeline.at(-1)!.text).toMatch(/aparece cuando quiere/);

    // Las dos semanas siguientes el inicio lo dice, en el tile de la plantilla.
    for (const week of [s.week, s.week + 1, s.week + 2]) {
      const aviso = watchItems({ ...s, week }).find((i) => i.text.includes(p.name) && i.text.includes('cuando quiere'));
      expect(aviso, `semana ${week}`).toBeDefined();
      expect(aviso!.tile).toBe('plantilla');
      expect(aviso!.text).toContain('3 faltas sin avisar en 6 fechas');
    }
    expect(watchItems({ ...s, week: s.week + 3 }).some((i) => i.text.includes(p.name) && i.text.includes('cuando quiere'))).toBe(false);

    // Otra fecha, y el mismo veredicto: no se vuelve a anotar (el aviso no se estira).
    const s2: GameState = structuredClone(s);
    s2.week += 1;
    s2.callUp = [{ playerId: p.id, playerName: p.name, status: 'ausente', note: 'Se colgó.', reasonId: 'vago' }];
    recordCallUpConduct(s2);
    expect(recordOf(s2.players.find((x) => x.id === p.id)!).cuandoQuiereDesde).toEqual(r.cuandoQuiereDesde);

    // Se endereza (tres presentes seguidos): el veredicto se ablanda y el aviso se apaga.
    const s3: GameState = structuredClone(s);
    for (let i = 0; i < 3; i++) {
      s3.week += 1;
      s3.callUp = [{ playerId: p.id, playerName: p.name, status: 'confirmado', note: null }];
      recordCallUpConduct(s3);
    }
    expect(recordOf(s3.players.find((x) => x.id === p.id)!).cuandoQuiereDesde).toBeUndefined();
  });
});

describe('la ficha se llena jugando', () => {
  let s = partidaNueva(15);
  for (let i = 0; i < 6; i++) s = jugarFecha(s);
  const activos = s.players.filter((p) => !p.leftClub);

  it('después de seis fechas todos los del plantel tienen historial, y las cuentas cierran', () => {
    for (const p of activos) {
      const r = recordOf(p);
      expect(r.convocado, p.name).toBeGreaterThan(0);
      expect(r.presente + r.avisoATiempo + r.faltoSinAvisar).toBe(r.convocado);
      expect(r.ultimas.length).toBe(Math.min(8, r.convocado));
      // Los becados no juegan a la cuota: su ficha no la cuenta.
      if (p.feeStatus === 'pagada' || p.feeStatus === 'pendiente') {
        expect(r.cuotaEnFecha + r.cuotaTarde, p.name).toBeGreaterThan(0);
      }
    }
  });

  it('el club ya opina de los que convocó seis veces, y de alguno no está seguro', () => {
    const firmes = activos.filter((p) => recordOf(p).convocado >= 6);
    expect(firmes.length).toBeGreaterThan(0);
    for (const p of firmes) expect(conductLabel(p).nivel).toBe('firme');
  });

  it('el reducer no toca la ficha cuando no hay partido: se escribe una vez por fecha', () => {
    const antes = recordOf(activos[0]).convocado;
    const s2 = paso(s, { type: 'TOGGLE_ACTION', id: 'training' });
    expect(recordOf(s2.players.find((p) => p.id === activos[0].id)!).convocado).toBe(antes);
  });
});

describe('las referencias al fichar son interesadas', () => {
  const s: GameState = paso(null as unknown as GameState, { type: 'LOAD', state: createPreseasonNewGame(21) });
  const market = s.preseason!.market;

  it('cada fichable tiene una referencia estable y sin número', () => {
    for (const mp of market) {
      const a = marketReference(mp);
      const b = marketReference(mp);
      expect(a).toEqual(b);
      expect(a.quote.length).toBeGreaterThan(10);
      expect(a.quote).not.toMatch(/\d{2}/);
    }
  });

  it('del desconocido nadie habla; de los demás habla alguien con interés', () => {
    const who = new Map(market.map((mp) => [mp.knowledge, marketReference(mp).who]));
    if (who.has('desconocido')) expect(who.get('desconocido')).toBe('Nadie que conozcas');
    if (who.has('muy_conocido')) expect(who.get('muy_conocido')).toBe('Tu gente del plantel');
    if (who.has('referencias')) expect(who.get('referencias')).toBe('Su ex DT');
  });

  it('el amigo miente por lealtad: a un colgado lo pinta mejor de lo que es', () => {
    const colgado = { ...market[0], id: 'mk_test', name: 'Prueba', knowledge: 'muy_conocido' as const, commitment: 45 };
    // El sesgo del amigo es de +8 a +20: nunca lo describe como faltador.
    expect(marketReference(colgado).quote).not.toMatch(/cuando quiere/);
    const desconocido = { ...colgado, knowledge: 'desconocido' as const };
    expect(marketReference(desconocido).quote).toMatch(/apuesta/);
  });
});

describe('el Uber que vuelve vacío lo dice (dic 2026)', () => {
  it('si no viene igual, el desenlace nombra los $25 que se fueron', () => {
    let s = partidaNueva(15);
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    const p = s.players.find((x) => !x.leftClub && x.status !== 'lesionado')!;
    const base: GameState = {
      ...s,
      club: { ...s.club, money: 100 },
      callUp: [{ playerId: p.id, playerName: p.name, status: 'ausente', note: 'Se le rompió el auto.', reasonId: 'mecanico' }],
    };
    let fallo: GameState | undefined;
    for (let seed = 1; seed < 200 && !fallo; seed++) {
      const next = attemptAbsenceAction(base, p.id, 'uber', new Rng(seed));
      if (next.callUp[0].status !== 'confirmado') fallo = next;
    }
    expect(fallo).toBeDefined();
    expect(fallo!.club.money).toBe(75);
    expect(fallo!.callUp[0].resolution).toContain('$25 perdidos');
  });
});

describe('el que diste vuelta entra al banco (nov 2026)', () => {
  it('si hay lugar en el banco, el que iba a faltar y viene queda en la rotación, no "sin lugar"', () => {
    let s = partidaNueva(15);
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    const p = s.players.find((x) => !x.leftClub && x.status !== 'lesionado' && !s.starters.includes(x.id))!;
    const base: GameState = {
      ...s,
      rotation: s.rotation.filter((id) => id !== p.id).slice(0, 3),
      callUp: [{ playerId: p.id, playerName: p.name, status: 'ausente', note: 'Se colgó.', reasonId: 'vago' }],
    };
    let vino: GameState | undefined;
    for (let seed = 1; seed < 200 && !vino; seed++) {
      const next = attemptAbsenceAction(base, p.id, 'convencer', new Rng(seed));
      if (next.callUp[0].status === 'confirmado') vino = next;
    }
    expect(vino).toBeDefined();
    expect(vino!.rotation).toContain(p.id);
    expect(vino!.rotation.length).toBe(4);
    // Con el banco lleno no saca a nadie de los que elegiste.
    const lleno: GameState = { ...base, rotation: s.players.filter((x) => !x.leftClub && x.id !== p.id && !s.starters.includes(x.id)).slice(0, 5).map((x) => x.id) };
    for (let seed = 1; seed < 200; seed++) {
      const next = attemptAbsenceAction(lleno, p.id, 'convencer', new Rng(seed));
      if (next.callUp[0].status === 'confirmado') {
        expect(next.rotation).toEqual(lleno.rotation);
        break;
      }
    }
  });
});

describe('el aviso del fundido es para antes de pasar lista (nov 2026)', () => {
  it('en la planificación avisa; con la lista pasada o el partido jugado, no', () => {
    const s = partidaNueva(15);
    const p = s.players.find((x) => !x.leftClub && x.status !== 'lesionado')!;
    const fundido: GameState = { ...s, players: s.players.map((x) => (x.id === p.id ? { ...x, physical: 10 } : x)) };
    const avisa = (st: GameState) => watchItems(st).some((i) => i.text.includes('fundido') && i.text.includes('al pasar lista'));
    expect(avisa({ ...fundido, phase: 'planning' })).toBe(true);
    expect(avisa({ ...fundido, phase: 'callUp' })).toBe(false);
    expect(avisa({ ...fundido, phase: 'matchResult' })).toBe(false);
  });
});

describe('el momento del mundo llega al Tablero (dic 2026)', () => {
  it('el recital del día del partido nombra a los pibes antes de pasar lista, y después ya no', () => {
    const s = partidaNueva(15);
    const conRecital: GameState = { ...s, phase: 'planning', weekMoment: { id: 'recital', title: 'Recital en el parque', text: 'x', day: 'lunes' } };
    const aviso = (st: GameState) => watchItems(st).find((i) => i.kind === 'agenda' && i.text.startsWith('Recital en el parque'));
    const a = aviso(conRecital);
    expect(a).toBeDefined();
    const pibes = s.players.filter((p) => !p.leftClub && p.status !== 'lesionado' && p.age <= 25);
    expect(a!.who?.sort()).toEqual(pibes.map((p) => p.id).sort());
    expect(aviso({ ...conRecital, phase: 'callUp' })).toBeUndefined();
    expect(aviso({ ...s, phase: 'planning', weekMoment: null })).toBeUndefined();
  });

  it('el finde largo, que le pega a cualquiera, no inventa nombres', () => {
    const s = partidaNueva(15);
    const finde: GameState = { ...s, phase: 'planning', weekMoment: { id: 'finde_largo', title: 'Finde largo', text: 'x', day: 'domingo' } };
    const a = watchItems(finde).find((i) => i.kind === 'agenda' && i.text.startsWith('Finde largo'));
    expect(a?.text).toMatch(/cualquiera del plantel/);
    expect(a?.who ?? []).toEqual([]);
  });
});

describe('la baja de último momento mira la agenda (nov 2026)', () => {
  it('el que "confirma temprano y no falla" se cae mucho menos que el que viene cuando puede', () => {
    let firmes = 0;
    let flojos = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const s = structuredClone(partidaNueva(7));
      s.callUpTiming = 'temprana';
      s.players.forEach((p, i) => {
        p.agenda = {
          baseChance: i % 2 === 0 ? 0.95 : 0.65,
          blockedDays: [],
          onlyTimes: [],
          lateChance: 0,
          residence: 'Montevideo',
          distanceKm: 0,
          notes: [],
        };
      });
      s.callUp = s.players.map((p) => ({ playerId: p.id, playerName: p.name, status: 'confirmado' }) as CallUpEntry);
      rollLateDrops(s, new Rng(seed));
      s.players.forEach((p, i) => {
        if (!s.callUp.find((c) => c.playerId === p.id)?.lastMinute) return;
        if (i % 2 === 0) firmes++;
        else flojos++;
      });
    }
    expect(flojos).toBeGreaterThan(0);
    expect(firmes * 3).toBeLessThan(flojos);
  });
});

describe('el que va a buscar al que falta viene él mismo (dic 2026)', () => {
  it('el mejor amigo que también falta no es el que "lo pasó a buscar"', () => {
    let s = partidaNueva(15);
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    const [p, amigo] = s.players.filter((x) => !x.leftClub && x.status !== 'lesionado');
    const base: GameState = {
      ...s,
      affinityBonus: { ...(s.affinityBonus ?? {}), [pairKey(p.id, amigo.id)]: 200 },
      callUp: s.players
        .filter((x) => !x.leftClub)
        .map<CallUpEntry>((x) =>
          x.id === p.id || x.id === amigo.id
            ? { playerId: x.id, playerName: x.name, status: 'ausente', note: 'Se colgó.', reasonId: 'vago' }
            : { playerId: x.id, playerName: x.name, status: 'confirmado' }
        ),
    };
    for (let seed = 1; seed < 60; seed++) {
      const next = attemptAbsenceAction(base, p.id, 'companero', new Rng(seed));
      const res = next.callUp.find((c) => c.playerId === p.id)!.resolution ?? '';
      expect(res).not.toContain(amigo.name);
    }
  });
});

describe('la charla cierra con lo suyo (dic 2026)', () => {
  it('la bronca por la cuota no termina "mirando la pizarra"; la de minutos, sí puede', () => {
    const vistos: Record<string, number> = { plata: 0, minutos: 0 };
    for (const cause of ['plata', 'minutos'] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        let s = resolverEventos(partidaNueva(seed));
        const p = s.players.find((x) => !x.leftClub && x.status === 'disponible')!;
        s = {
          ...s,
          players: s.players.map((x) =>
            x.id === p.id
              ? { ...x, status: 'molesto' as const, grievance: { cause, level: 3, hits: 3, season: s.seasonNumber, sinceWeek: 1, lastHitWeek: s.week } }
              : x
          ),
        };
        s = paso(s, { type: 'TOGGLE_ACTION', id: 'talk' });
        s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
        const linea = s.actionsLog.find((l) => l.includes('Bajó la espuma'));
        if (!linea) continue;
        vistos[cause]++;
        if (cause === 'plata') expect(linea).not.toMatch(/pizarra/);
        else expect(linea).toMatch(/pizarra/);
      }
    }
    expect(vistos.plata).toBeGreaterThan(0);
    expect(vistos.minutos).toBeGreaterThan(0);
  });
});

describe('la baja de último momento no repite la excusa del mismo jugador (dic 2026)', () => {
  it('en tres temporadas, nadie pone dos veces el mismo mensaje mientras le queden otros', async () => {
    const { closePreseason, startPreseason, startSeasonFromPreseason } = await import('../src/game/preseason');
    let bajas = 0;
    for (const seed of [1, 2, 3, 4]) {
      let s = partidaNueva(seed);
      for (let t = 0; t < 3; t++) {
        s = { ...s, club: { ...s.club, money: 5000 } };
        s = jugarTemporada(s);
        if (s.phase !== 'seasonEnd') break;
        if (t < 2) s = startSeasonFromPreseason(closePreseason(startPreseason(s)));
      }
      for (const p of s.players) {
        const notas = p.timeline.filter((e) => e.text.startsWith('Se bajó a último momento.')).map((e) => e.text);
        bajas += notas.length;
        // Son cinco mensajes: hasta el quinto, ninguno repetido.
        const primeros = notas.slice(-5);
        expect(new Set(primeros).size, `${p.name}: ${primeros.join(' | ')}`).toBe(primeros.length);
      }
    }
    expect(bajas).toBeGreaterThan(0);
  }, 60000);
});
