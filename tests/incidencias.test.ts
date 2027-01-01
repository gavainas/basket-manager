import { describe, expect, it } from 'vitest';
import { canEnterCourt } from '../src/game/match';
import { esCalenton, rollRefIncident } from '../src/game/narrative';
import { Rng } from '../src/game/rng';
import { USER_TEAM_ID, userFixtureOfWeek } from '../src/game/world';
import type { GameState, PendingRefIncident } from '../src/game/types';
import { jugarPartidoEntero, partidaNueva, paso, resolverEventos } from './jugar';
import { textoNota, tipoNota } from '../src/game/notas';

function hastaElPartido(seed = 11) {
  let s = resolverEventos(partidaNueva(seed));
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = paso(s, { type: 'PROCEED_TO_LINEUP' });
  s = paso(s, { type: 'AUTO_LINEUP' });
  return paso(s, { type: 'START_MATCH' });
}

/** Un cuarto jugado y una incidencia puesta a mano, para decidir sobre ella. */
function conIncidencia(s: GameState, inc: Omit<PendingRefIncident, 'text' | 'options'>, refStyle?: GameState['live'] extends infer L ? (L extends { refStyle?: infer R } ? R : never) : never): GameState {
  s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
  s = paso(s, { type: 'PLAY_QUARTER' });
  return { ...s, live: { ...s.live!, refStyle: refStyle ?? s.live!.refStyle, pendingIncident: { ...inc, text: 'prueba', options: [] } } };
}

describe('las incidencias del partido (sep 2026)', () => {
  it('con cuatro faltas, sacarlo lo guarda en el banco y puede volver; dejarlo deja un riesgo de quinta', () => {
    let s = hastaElPartido(11);
    const p = s.live!.onCourt[0];
    s = conIncidencia(s, { kind: 'cuatro_faltas', playerId: p });
    const guardado = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
    expect(guardado.live!.onCourt).not.toContain(p);
    expect(guardado.live!.onCourt).toHaveLength(5);
    expect(canEnterCourt(guardado.live!, p)).toBe(true);
    const aFull = paso(s, { type: 'INCIDENT_CHOICE', index: 2 });
    expect(aFull.live!.onCourt).toContain(p);
    expect(aFull.live!.riesgos?.some((r) => r.playerId === p && r.kind === 'quinta')).toBe(true);
    const conCuidado = paso(s, { type: 'INCIDENT_CHOICE', index: 1 });
    expect(conCuidado.live!.defModNext).toBeGreaterThan(1);
  });

  it('la quinta falta se cumple en algún tramo del cuarto siguiente (en alguna semilla) y el jugador no vuelve', () => {
    let quintas = 0;
    for (let seed = 1; seed <= 16; seed++) {
      // Plan a mano: si el plan lo rota al banco, el riesgo no corre (no está en cancha).
      let s = paso(hastaElPartido(seed), { type: 'SET_MATCH_PLAN', plan: 'manual' });
      const p = s.live!.onCourt[0];
      s = conIncidencia(s, { kind: 'cuatro_faltas', playerId: p });
      s = paso(s, { type: 'INCIDENT_CHOICE', index: 2 });
      s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
      s = paso(s, { type: 'PLAY_QUARTER' });
      const q = s.live!.quarters[1];
      const nota = (q.tramos ?? []).some((t) => (t.notes ?? []).some((n) => tipoNota(n) === 'roja' && /quinta/.test(textoNota(n))));
      if (nota) {
        quintas += 1;
        expect(s.live!.fueraDelPartido).toContain(p);
        expect(s.live!.onCourt).not.toContain(p);
        expect(canEnterCourt(s.live!, p)).toBe(false);
        // Y no se lo puede meter de nuevo.
        const entra = s.live!.onCourt[0];
        const igual = paso(s, { type: 'SUBSTITUTE', outId: entra, inId: p });
        expect(igual.live!.onCourt).not.toContain(p);
      }
      // Desde dic 2026 la quinta no se borra en el descanso: si se cumplió, ya
      // no queda; si no, sigue en pie para el cuarto que viene (antes se
      // consumía en el primer cuarto y este test pedía que no quedara nada).
      const quedo = (s.live!.riesgos ?? []).some((r) => r.playerId === p && r.kind === 'quinta' && r.persiste);
      expect(quedo).toBe(!nota);
    }
    expect(quintas).toBeGreaterThan(0);
  });

  it('lo que pasa en el cuarto se cuenta después de los cambios del descanso, no antes', () => {
    // El informe decía "🟥 X expulsado. Entra Y" y recién después "el DT movió
    // el banco: entra X", como si hubiera entrado expulsado.
    let s = hastaElPartido(11);
    s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
    s = paso(s, { type: 'PLAY_QUARTER' });
    s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
    // Un cambio armado en el descanso y un riesgo seguro de expulsión para el que entra.
    const sale = s.live!.onCourt[0];
    const entra = s.live!.squad.find((id) => !s.live!.onCourt.includes(id))!;
    s = paso(s, { type: 'SUBSTITUTE', outId: sale, inId: entra });
    s = { ...s, live: { ...s.live!, plan: 'manual', riesgos: [{ playerId: entra, kind: 'expulsion', chance: 1 }] } };
    s = paso(s, { type: 'PLAY_QUARTER' });
    const notas = s.live!.quarters[1].notes;
    const cambio = notas.findIndex((n) => textoNota(n).startsWith('Cambio: entra'));
    const roja = notas.findIndex((n) => tipoNota(n) === 'roja');
    expect(cambio).toBeGreaterThanOrEqual(0);
    expect(roja).toBeGreaterThan(cambio);
  });

  it('el resentido que sacás queda afuera sin lesión; el que sigue, juega con más riesgo', () => {
    let s = hastaElPartido(11);
    const p = s.live!.onCourt[1];
    s = conIncidencia(s, { kind: 'resentido', playerId: p });
    const afuera = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
    expect(afuera.live!.fueraDelPartido).toContain(p);
    expect(afuera.live!.onCourt).not.toContain(p);
    expect(afuera.players.find((x) => x.id === p)!.status).not.toBe('lesionado');
    const sigue = paso(s, { type: 'INCIDENT_CHOICE', index: 1 });
    expect(sigue.live!.onCourt).toContain(p);
    expect(sigue.live!.riesgoLesion?.[p]).toBeGreaterThan(1);
  });

  it('respaldar la protesta con un árbitro estricto a veces termina en técnica; con uno permisivo, nunca', () => {
    let tecnicasEstricto = 0;
    let tecnicasPermisivo = 0;
    for (let seed = 1; seed <= 16; seed++) {
      // El cuarto ya jugado es el mismo para los dos árbitros: sólo cambia quién decide después.
      const jugado = conIncidencia(hastaElPartido(seed), { kind: 'falta_dudosa' });
      const calenton = jugado.live!.onCourt.map((id) => jugado.players.find((p) => p.id === id)!).find(esCalenton);
      if (!calenton) continue;
      const antes = calenton.seasonTechs ?? 0;
      const conArbitro = (refStyle: 'estricto' | 'permisivo') => ({ ...jugado, live: { ...jugado.live!, refStyle } });
      const estricto = paso(conArbitro('estricto'), { type: 'INCIDENT_CHOICE', index: 1 });
      if ((estricto.players.find((p) => p.id === calenton.id)!.seasonTechs ?? 0) > antes) tecnicasEstricto += 1;
      const permisivo = paso(conArbitro('permisivo'), { type: 'INCIDENT_CHOICE', index: 1 });
      if ((permisivo.players.find((p) => p.id === calenton.id)!.seasonTechs ?? 0) > antes) tecnicasPermisivo += 1;
      expect(permisivo.live!.rageBoost).toBe(true);
    }
    expect(tecnicasEstricto).toBeGreaterThan(0);
    expect(tecnicasPermisivo).toBe(0);
  });

  it('bancar al calentón con técnica deja el riesgo de la segunda; cambiarlo lo saca', () => {
    let s = hastaElPartido(11);
    const calenton = s.live!.onCourt.map((id) => s.players.find((p) => p.id === id)!).find(esCalenton) ?? s.players.find((p) => s.live!.onCourt.includes(p.id))!;
    s = conIncidencia(s, { kind: 'tecnica', playerId: calenton.id, playerName: calenton.name });
    const cambiado = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
    expect(cambiado.live!.onCourt).not.toContain(calenton.id);
    const bancado = paso(s, { type: 'INCIDENT_CHOICE', index: 1 });
    expect(bancado.live!.onCourt).toContain(calenton.id);
    if (esCalenton(calenton)) expect(bancado.live!.riesgos?.some((r) => r.kind === 'expulsion')).toBe(true);
    const bronca = paso(s, { type: 'INCIDENT_CHOICE', index: 2 });
    expect(bronca.live!.rageBoost).toBe(true);
    expect(bronca.live!.riesgos?.some((r) => r.kind === 'expulsion')).toBe(true);
  });

  it('con el árbitro casero, meter zona cambia la defensa', () => {
    let s = hastaElPartido(11);
    s = paso(s, { type: 'SET_TACTIC', defense: 'presion' });
    s = conIncidencia(s, { kind: 'casero' }, 'casero');
    const zona = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
    expect(zona.live!.defense).toBe('zona');
  });

  it('a lo largo de muchos partidos aparecen incidencias de varias clases, y nunca en el último cuarto', () => {
    const clases = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      let s = hastaElPartido(seed);
      let guard = 0;
      while (s.live && !s.live.finished && ++guard < 40) {
        if (s.live.pendingIncident) {
          clases.add(s.live.pendingIncident.kind);
          expect(s.live.quarters.length).toBeLessThan(4);
          s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
        } else {
          s = paso(s, { type: 'PLAY_QUARTER' });
        }
      }
      expect(s.live!.finished).toBe(true);
    }
    expect(clases.size).toBeGreaterThanOrEqual(3);
  });

  it('el partido entero sigue cerrando con el informe', () => {
    let s = jugarPartidoEntero(hastaElPartido(7));
    s = paso(s, { type: 'FINISH_MATCH' });
    expect(s.phase).toBe('matchResult');
  });
});

describe('el juez casero cobra para el local (nov 2026)', () => {
  it('"cobra todo en contra y el gimnasio festeja" sólo sale de visitante', () => {
    const base = hastaElPartido(11);
    const fx = userFixtureOfWeek(base.world, base.week)!;
    const conLocalia = (local: boolean): GameState => {
      const s: GameState = structuredClone(base);
      const f = s.world.fixtures.find((x) => x.id === fx.id)!;
      const otro = f.homeTeamId === USER_TEAM_ID ? f.awayTeamId : f.homeTeamId;
      f.homeTeamId = local ? USER_TEAM_ID : otro;
      f.awayTeamId = local ? otro : USER_TEAM_ID;
      // Desde dic 2026 la localía es la cancha (la fecha mudada por el acto escolar).
      f.venueId = local ? 'vn_user' : s.world.teams.find((t) => t.id === otro)!.venueId;
      s.live = { ...s.live!, refStyle: 'casero', refName: 'Cacho Ferreira', refTension: 0, pendingIncident: undefined };
      return s;
    };
    const caseros = (local: boolean) => {
      let n = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const s = conLocalia(local);
        const enCancha = s.players.filter((p) => s.live!.onCourt.includes(p.id));
        rollRefIncident(s, s.live!, enCancha, 1, new Rng(seed));
        if (s.live!.pendingIncident?.kind === 'casero') n += 1;
      }
      return n;
    };
    expect(caseros(true)).toBe(0);
    expect(caseros(false)).toBeGreaterThan(0);
  });
});

describe('el roce con juez severo es roja directa, no "segunda técnica" (dic 2026)', () => {
  it('dejar que se calienten deja un riesgo de roja; si se cumple, el relato no inventa una primera técnica', () => {
    let rojas = 0;
    for (let seed = 1; seed <= 24; seed++) {
      let s = paso(hastaElPartido(seed), { type: 'SET_MATCH_PLAN', plan: 'manual' });
      const p = s.live!.onCourt[0];
      s = conIncidencia(s, { kind: 'roce', playerId: p }, 'estricto');
      s = paso(s, { type: 'INCIDENT_CHOICE', index: 2 });
      expect(s.live!.riesgos?.some((r) => r.playerId === p && r.kind === 'roja')).toBe(true);
      expect(s.live!.riesgos?.some((r) => r.playerId === p && r.kind === 'expulsion')).toBe(false);
      s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
      s = paso(s, { type: 'PLAY_QUARTER' });
      const notas = (s.live!.quarters[1].tramos ?? []).flatMap((t) => t.notes ?? []);
      expect(notas.some((n) => /Segunda técnica/.test(textoNota(n)))).toBe(false);
      if (notas.some((n) => /roja directa/.test(textoNota(n)))) {
        rojas += 1;
        expect(s.live!.fueraDelPartido).toContain(p);
      }
    }
    expect(rojas).toBeGreaterThan(0);
  });
});

describe('las cuatro faltas dicen cuánto falta (dic 2026)', () => {
  it('después del 2° cuarto "falta medio partido"; después del 3°, queda el último cuarto', () => {
    const base = hastaElPartido(11);
    const onCourt = base.players.filter((p) => base.live!.onCourt.includes(p.id));
    const vistos = { 1: 0, 2: 0 };
    for (const qIndex of [1, 2] as const) {
      for (let seed = 1; seed <= 400; seed++) {
        const live = { ...base.live!, defense: 'presion' as const, pendingIncident: null };
        rollRefIncident(base, live, onCourt, qIndex, new Rng(seed));
        const inc = live.pendingIncident as PendingRefIncident | null;
        if (inc?.kind !== 'cuatro_faltas') continue;
        vistos[qIndex] += 1;
        if (qIndex === 1) expect(inc.text).toContain('falta medio partido');
        else {
          expect(inc.text).not.toContain('medio partido');
          expect(inc.text).toContain('último cuarto');
        }
      }
    }
    expect(vistos[1]).toBeGreaterThan(0);
    expect(vistos[2]).toBeGreaterThan(0);
  });
});

/**
 * El relato avisaba "si vuelve a protestar es la segunda técnica, y afuera",
 * pero nadie contaba las técnicas del partido: la técnica que quedaba
 * pendiente ("Usar la bronca", un riesgo del descanso) o una incidencia nueva
 * le daban "la primera" otra vez al mismo, y seguía en cancha (dic 2026).
 */
describe('dos técnicas en el mismo partido son la expulsión (dic 2026)', () => {
  it('con una técnica hoy, la que se cumple después lo deja afuera', async () => {
    const { partidaNueva, paso, resolverEventos } = await import('./jugar');
    let s = resolverEventos(partidaNueva(5));
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    s = paso(s, { type: 'AUTO_LINEUP' });
    s = paso(s, { type: 'START_MATCH' });
    expect(s.phase).toBe('match');
    const live = s.live!;
    const id = live.onCourt[0];
    s = { ...s, live: { ...live, pendingIncident: null, tecnicasHoy: [id], riesgos: [{ playerId: id, kind: 'tecnica', chance: 1 }] } };
    s = paso(s, { type: 'PLAY_QUARTER' });
    expect((s.live!.expulsados ?? []).map((e) => e.playerId)).toContain(id);
    expect(s.live!.onCourt).not.toContain(id);
  });
});

describe('el panel de la incidencia dice quién dirige (dic 2026)', () => {
  it('si las opciones nombran al juez, nombraAlJuez lo avisa; si no, no', async () => {
    const { nombraAlJuez } = await import('../src/game/narrative');
    const s = hastaElPartido(3);
    const live = { ...s.live!, refName: 'Barreto' };
    const con = {
      ...live,
      pendingIncident: {
        kind: 'tecnica' as const,
        text: 'Técnica para Viera por protestar.',
        options: [
          { label: 'Cambiarlo ya', hint: 'Seguro: se enfría en el banco.' },
          { label: 'Usar la bronca', hint: 'Más intensidad este cuarto. Con Barreto es jugar con fuego.' },
        ],
      },
    } as typeof live;
    expect(nombraAlJuez(con)).toBe(true);
    const sin = {
      ...con,
      pendingIncident: { ...con.pendingIncident!, options: [con.pendingIncident!.options[0]] },
    } as typeof live;
    expect(nombraAlJuez(sin)).toBe(false);
    expect(nombraAlJuez({ ...live, pendingIncident: undefined } as typeof live)).toBe(false);
  });

  it('jugando, toda incidencia cuyas opciones nombran al juez prende el aviso', async () => {
    const { nombraAlJuez } = await import('../src/game/narrative');
    let vistas = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let s = hastaElPartido(seed);
      let guard = 0;
      while (s.live && !s.live.finished && ++guard < 40) {
        const inc = s.live.pendingIncident;
        if (inc) {
          const juez = s.live.refName!;
          if (inc.options.some((o) => o.hint.includes(juez))) {
            vistas++;
            expect(nombraAlJuez(s.live)).toBe(true);
          }
          s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
        } else s = paso(s, { type: 'PLAY_QUARTER' });
      }
    }
    expect(vistas).toBeGreaterThan(0);
  });
});

describe('el que entra en el descanso juega el cuarto que viene (dic 2026)', () => {
  it('con "Rota solo", sacar al de la técnica en el descanso mete a uno de los que el plan pone: nadie "entró" y "no entró"', () => {
    let casos = 0;
    for (const seed of [11, 12, 13, 14, 15, 16]) {
      let s = hastaElPartido(seed);
      if ((s.live!.plan ?? 'manual') !== 'rotar') s = paso(s, { type: 'SET_MATCH_PLAN', plan: 'rotar' });
      // Tres cuartos jugados: el descanso antes de los cerradores.
      for (let q = 0; q < 3 && !s.live!.finished; ) {
        if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
        else { s = paso(s, { type: 'PLAY_QUARTER' }); q++; }
      }
      if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
      if (s.live!.finished || s.live!.enCurso) continue;
      for (const p of s.live!.onCourt) {
        const conTecnica: GameState = { ...s, live: { ...s.live!, pendingIncident: { kind: 'tecnica', playerId: p, playerName: '', text: 'prueba', options: [] } } };
        const despues = paso(conTecnica, { type: 'INCIDENT_CHOICE', index: 0 });
        const entro = despues.live!.onCourt.find((id) => !s.live!.onCourt.includes(id));
        if (!entro) continue;
        casos++;
        const minutos = despues.live!.minutes[entro] ?? 0;
        const jugado = paso(despues, { type: 'PLAY_QUARTER' });
        expect((jugado.live!.minutes[entro] ?? 0) > minutos, `el que entró por ${p} (semilla ${seed}) juega el 4° cuarto`).toBe(true);
      }
    }
    expect(casos).toBeGreaterThan(10);
  });

  it('con el DT al mando, lo mismo: el que entra en el descanso no sale antes de jugar', () => {
    let casos = 0;
    for (const seed of [11, 12, 13, 14, 15, 16, 17, 18]) {
      let s = paso(hastaElPartido(seed), { type: 'SET_AUTO_ROTATION', on: true });
      for (let q = 0; q < 3 && !s.live!.finished; ) {
        if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
        else { s = paso(s, { type: 'PLAY_QUARTER' }); q++; }
      }
      if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
      if (s.live!.finished || s.live!.enCurso) continue;
      for (const p of s.live!.onCourt) {
        const conTecnica: GameState = { ...s, live: { ...s.live!, pendingIncident: { kind: 'tecnica', playerId: p, playerName: '', text: 'prueba', options: [] } } };
        const despues = paso(conTecnica, { type: 'INCIDENT_CHOICE', index: 0 });
        const entro = despues.live!.onCourt.find((id) => !s.live!.onCourt.includes(id));
        if (!entro) continue;
        casos++;
        const minutos = despues.live!.minutes[entro] ?? 0;
        const jugado = paso(despues, { type: 'PLAY_QUARTER' });
        expect((jugado.live!.minutes[entro] ?? 0) > minutos, `el que entró por ${p} (semilla ${seed}) juega el 4° cuarto`).toBe(true);
      }
    }
    expect(casos).toBeGreaterThan(10);
  });
});

describe('la falta dudosa no habla de "otra técnica" si no hubo ninguna (dic 2026)', () => {
  it('con juez severo: "otra técnica" sólo si alguien ya tiene una hoy', () => {
    const base = hastaElPartido(11);
    const onCourt = base.players.filter((p) => base.live!.onCourt.includes(p.id));
    const vistos = { sin: 0, con: 0 };
    for (const conTecnica of [false, true]) {
      for (let seed = 1; seed <= 400; seed++) {
        const live = { ...base.live!, refStyle: 'estricto' as const, pendingIncident: null, tecnicasHoy: conTecnica ? [onCourt[0].id] : [] };
        rollRefIncident(base, live, onCourt, 1, new Rng(seed));
        const inc = live.pendingIncident as PendingRefIncident | null;
        if (inc?.kind !== 'falta_dudosa') continue;
        const pista = inc.options[1].hint;
        if (!pista.includes('cortito')) continue;
        vistos[conTecnica ? 'con' : 'sin'] += 1;
        if (conTecnica) expect(pista).toContain('otra técnica');
        else expect(pista).not.toContain('otra técnica');
      }
    }
    expect(vistos.sin).toBeGreaterThan(0);
    expect(vistos.con).toBeGreaterThan(0);
  });
});

/**
 * "Hablarle desde el banco", "Bancarlo y calmarlo", "Dejarlo, que juegue con
 * cuidado", "Usar la bronca"… dejaban un riesgo que sólo se tira si arranca el
 * cuarto en cancha, y con "Rota solo" el plan lo sentaba la mitad de las veces:
 * la decisión salía gratis. Desde dic 2026 (decidido por delegación de Gabi) juega el cuarto
 * que viene entero, salvo que quede afuera del partido.
 */
describe('el que dejás en cancha en la incidencia juega el cuarto que viene (dic 2026)', () => {
  const casos: { kind: PendingRefIncident['kind']; index: number }[] = [
    { kind: 'tecnica', index: 1 },
    { kind: 'tecnica', index: 2 },
    { kind: 'roce', index: 1 },
    { kind: 'roce', index: 2 },
    { kind: 'cuatro_faltas', index: 1 },
    { kind: 'cuatro_faltas', index: 2 },
    { kind: 'resentido', index: 1 },
  ];
  for (const dt of [false, true]) {
    it(dt ? 'con el DT al mando, el DT no lo sienta' : 'con "Rota solo", el plan no lo sienta', () => {
      let sentaba = 0;
      let jugados = 0;
      for (const seed of [11, 12, 13, 14]) {
        let s = hastaElPartido(seed);
        s = dt ? paso(s, { type: 'SET_AUTO_ROTATION', on: true }) : paso(s, { type: 'SET_MATCH_PLAN', plan: 'rotar' });
        s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
        s = paso(s, { type: 'PLAY_QUARTER' });
        if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
        if (s.live!.finished || s.live!.enCurso) continue;
        // Sin decidir nada, ¿a quiénes sentaba el cambio del 2° cuarto?
        const sinNada = paso(s, { type: 'PLAY_QUARTER' });
        const titularesQ2 = sinNada.live!.quarters[1].onCourt ?? [];
        for (const p of s.live!.onCourt) {
          if (!titularesQ2.includes(p)) sentaba++;
          for (const c of casos) {
            const inc: GameState = { ...s, live: { ...s.live!, pendingIncident: { kind: c.kind, playerId: p, playerName: '', text: 'prueba', options: [] } } };
            const decidido = paso(inc, { type: 'INCIDENT_CHOICE', index: c.index });
            expect(decidido.live!.sostener).toContain(p);
            const antes = decidido.live!.minutes[p] ?? 0;
            const jugado = paso(decidido, { type: 'PLAY_QUARTER' });
            const q = jugado.live!.quarters[1];
            expect(q.tramos?.[0]?.onCourt, `${c.kind}/${c.index}: ${p} arranca el 2° (semilla ${seed})`).toContain(p);
            // El que se lesiona en el cuarto no lo juega entero: sale (y desde
            // dic 2026 el que entra se lleva la mitad de ese tramo).
            const lesionado = (jugado.live!.injuries ?? []).some((i) => i.playerId === p);
            if (!(jugado.live!.fueraDelPartido ?? []).includes(p) && !lesionado) {
              expect(jugado.live!.minutes[p] - antes, `${c.kind}/${c.index}: ${p} juega el 2° entero`).toBeCloseTo(10, 5);
              jugados++;
            }
            expect(jugado.live!.sostener).toBeUndefined();
          }
        }
      }
      // La regla importa: sin ella, el cambio del cuarto sentaba a alguno.
      if (!dt) expect(sentaba).toBeGreaterThan(0);
      expect(jugados).toBeGreaterThan(20);
    });
  }

  it('las opciones que lo dejan en cancha lo dicen; las que lo sacan, no', () => {
    const base = hastaElPartido(11);
    const onCourt = base.players.filter((p) => base.live!.onCourt.includes(p.id));
    const vistas = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const live = { ...base.live!, defense: 'presion' as const, pendingIncident: null };
      rollRefIncident(base, live, onCourt, 1, new Rng(seed));
      const inc = live.pendingIncident as PendingRefIncident | null;
      if (!inc || !['tecnica', 'roce', 'cuatro_faltas', 'resentido'].includes(inc.kind)) continue;
      vistas.add(inc.kind);
      expect(inc.options[0].hint).not.toContain('Juega todo');
      for (const o of inc.options.slice(1)) expect(o.hint).toContain('Juega todo el 3° cuarto.');
    }
    expect(vistas.size).toBe(4);
  });

  it('si lo sacás a mano en el descanso, manda tu cambio', () => {
    let s = paso(hastaElPartido(11), { type: 'SET_MATCH_PLAN', plan: 'rotar' });
    const p = s.live!.onCourt[0];
    s = conIncidencia(s, { kind: 'cuatro_faltas', playerId: p });
    s = paso(s, { type: 'INCIDENT_CHOICE', index: 1 });
    const entra = s.live!.squad.find((id) => !s.live!.onCourt.includes(id))!;
    s = paso(s, { type: 'SUBSTITUTE', outId: p, inId: entra });
    expect(s.live!.sostener ?? []).not.toContain(p);
    s = paso(s, { type: 'PLAY_QUARTER' });
    expect(s.live!.quarters[1].onCourt).not.toContain(p);
  });
});

/**
 * Las cuatro faltas no se borran en el descanso (dic 2026, decidido por
 * Gabi): el riesgo de la quinta se tiraba una vez en el cuarto siguiente y
 * después el jugador quedaba limpio para el resto del partido.
 */
describe('con cuatro faltas, la quinta acecha el resto del partido (dic 2026)', () => {
  it('el riesgo que no se cumplió sigue para el cuarto siguiente, y se cumple ahí', () => {
    let s = paso(hastaElPartido(11), { type: 'SET_MATCH_PLAN', plan: 'manual' });
    s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
    const p = s.live!.onCourt[0];
    s = { ...s, live: { ...s.live!, riesgos: [{ playerId: p, kind: 'quinta', chance: 0, persiste: true }] } };
    s = paso(s, { type: 'PLAY_QUARTER' });
    expect(s.live!.riesgos?.some((r) => r.playerId === p && r.kind === 'quinta')).toBe(true);
    s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 1 }) : s;
    if (!s.live!.onCourt.includes(p)) return;
    s = { ...s, live: { ...s.live!, riesgos: (s.live!.riesgos ?? []).map((r) => (r.playerId === p ? { ...r, chance: 1 } : r)) } };
    s = paso(s, { type: 'PLAY_QUARTER' });
    expect(s.live!.fueraDelPartido).toContain(p);
    expect(s.live!.riesgos?.some((r) => r.playerId === p) ?? false).toBe(false);
  });

  it('jugando a full desde el 2° cuarto, la quinta cae también en el 4° y no sólo en el 3°', () => {
    const porCuarto: Record<number, number> = {};
    for (let seed = 1; seed <= 40; seed++) {
      let s = paso(hastaElPartido(seed), { type: 'SET_MATCH_PLAN', plan: 'manual' });
      s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
      s = paso(s, { type: 'PLAY_QUARTER' });
      s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
      s = paso(s, { type: 'PLAY_QUARTER' });
      const p = s.live!.onCourt[0];
      s = conIncidenciaSinJugar(s, { kind: 'cuatro_faltas', playerId: p });
      s = paso(s, { type: 'INCIDENT_CHOICE', index: 2 });
      for (let q = 2; q < 4 && !s.live!.finished; q++) {
        s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
        s = paso(s, { type: 'PLAY_QUARTER' });
        const cuarto = s.live!.quarters[q];
        if ((cuarto.tramos ?? []).some((t) => (t.notes ?? []).some((n) => tipoNota(n) === 'roja' && /quinta/.test(textoNota(n))))) {
          porCuarto[q] = (porCuarto[q] ?? 0) + 1;
          break;
        }
      }
    }
    expect(porCuarto[2] ?? 0).toBeGreaterThan(0);
    expect(porCuarto[3] ?? 0).toBeGreaterThan(0);
  });

  it('guardarlo para el final no le borra las faltas: si lo volvés a meter, la quinta sigue en pie', () => {
    let s = hastaElPartido(11);
    const p = s.live!.onCourt[0];
    s = conIncidencia(s, { kind: 'cuatro_faltas', playerId: p });
    s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
    expect(s.live!.onCourt).not.toContain(p);
    expect(s.live!.riesgos?.some((r) => r.playerId === p && r.kind === 'quinta' && r.persiste)).toBe(true);
  });
});

/** Como `conIncidencia`, pero sin jugar otro cuarto antes. */
function conIncidenciaSinJugar(s: GameState, inc: Omit<PendingRefIncident, 'text' | 'options'>): GameState {
  return { ...s, live: { ...s.live!, pendingIncident: { ...inc, text: 'prueba', options: [] } } };
}
