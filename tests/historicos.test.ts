import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GameState } from '../src/game/types';
import { marcarSalida } from '../src/game/timeline';
import { BALANCE } from '../src/game/balance';
import { emptyRecord } from '../src/game/conduct';
import { evaluateTeam } from '../src/game/match';
import { carinoDelBarrio, estatusDelClub, hayEmpateEnElCorte, historicosDelClub, paresDelQuinteto, rachaMasLarga, topHistorico, vozDelGrupo, type Historico } from '../src/game/historicos';
import { HistoryView } from '../src/ui/HistoryView';
import { LineupPanel } from '../src/ui/semana/Quinteto';
import { jugarFecha, jugarTemporada, partidaNueva, paso, resolverEventos } from './jugar';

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

  it('el cariño del barrio sube con los años, la racha y la vida de grupo; pelearse resta poco', () => {
    const base = { temp: 2, racha: 2, asados: 1, movidas: 0 };
    expect(carinoDelBarrio({ ...base, temp: 5 })).toBeGreaterThan(carinoDelBarrio(base));
    expect(carinoDelBarrio({ ...base, racha: 3 })).toBeGreaterThan(carinoDelBarrio(base));
    expect(carinoDelBarrio({ ...base, asados: 4 })).toBeGreaterThan(carinoDelBarrio(base));
    expect(carinoDelBarrio({ ...base, movidas: 2 })).toBeGreaterThan(carinoDelBarrio(base));
    // Poquitos puntos: menos que una temporada más en el club.
    const peleado = carinoDelBarrio({ ...base, temp: 3, peleado: true });
    expect(peleado).toBeLessThan(carinoDelBarrio({ ...base, temp: 3 }));
    expect(peleado).toBeGreaterThan(carinoDelBarrio(base));
  });

  it('la escalera: Referente, Favorito del barrio, Ídolo y Leyenda, sin títulos ni planilla', () => {
    expect(estatusDelClub({ temp: 2, racha: 2, asados: 9, movidas: 9 })).toBeUndefined();
    expect(estatusDelClub({ temp: 3, racha: 3, asados: 0, movidas: 0 })?.id).toBe('referente');
    expect(estatusDelClub({ temp: 4, racha: 4, asados: 2, movidas: 2 })?.id).toBe('favorito');
    expect(estatusDelClub({ temp: 6, racha: 5, asados: 4, movidas: 3 })?.id).toBe('idolo');
    // Seis temporadas salteadas no son ídolo: hace falta quedarse.
    expect(estatusDelClub({ temp: 6, racha: 3, asados: 4, movidas: 3 })?.id).toBe('favorito');
    expect(estatusDelClub({ temp: 8, racha: 4, asados: 6, movidas: 4 })?.id).toBe('leyenda');
    // Pelearse no baja el escalón.
    expect(estatusDelClub({ temp: 8, racha: 4, asados: 6, movidas: 4, peleado: true })?.id).toBe('leyenda');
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

  it('el que se va peleado queda marcado, y su escalón aparece en Historia', () => {
    const { s } = veranoConUnIdo();
    const p = structuredClone(s.players.find((x) => !x.leftClub && x.matchLog.length > 0)!);
    p.leftClub = true;
    p.salida = { season: 2, week: 3, como: 'se_fue', motivo: 'companero', enojado: false } as typeof p.salida;
    const reg = historicosDelClub({ ...s, players: [p] });
    expect(reg.find((x) => x.id === p.id)?.peleado).toBe(true);
    // Un histórico de 8 temporadas con vida de grupo sale como Leyenda en la planilla.
    const conLeyenda = structuredClone(s);
    conLeyenda.historicos = {
      ...conLeyenda.historicos,
      viejo: { name: 'Ruben Pintos', personality: p.personality, desde: -6, hasta: 1, temp: 8, racha: 8, pj: 90, pts: 600, reb: 300, ast: 100, min: 2000, mvp: 5, asados: 7, movidas: 4, titulos: 0, salida: 'retiro' },
    };
    const t = texto(conLeyenda);
    expect(t).toMatch(/Ruben Pintos .{0,80}Leyenda/);
  });

  it('el que se fue y volvió no muestra el tramo como si nunca se hubiera ido', () => {
    // "T1–T5 · sigue" escondía las dos temporadas que jugó en otro club.
    const { s, idoId } = veranoConUnIdo();
    const t = structuredClone(s);
    t.historicos = { ...t.historicos, [idoId]: { ...t.historicos![idoId], desde: 1, hasta: 4, temp: 2, pj: 90, mvp: 9 } };
    expect(texto(t)).toContain('T1–T4 · fue y volvió · se fue');
    // Sin idas y vueltas, el tramo de siempre.
    expect(texto(s)).not.toContain('fue y volvió');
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

/*
 * El escalón y la química pesan en el juego (dic 2026, Gabi: "un equipo unido
 * con buena química tiene que ser algo muy bueno en el juego").
 */
describe('el grupo en la cancha (dic 2026)', () => {
  const todos = (s: GameState, valor: number): Record<string, number> => {
    const ids = s.players.map((p) => p.id);
    const b: Record<string, number> = {};
    for (let i = 0; i < ids.length; i++) for (let k = i + 1; k < ids.length; k++) b[[ids[i], ids[k]].sort().join('|')] = valor;
    return b;
  };
  /** Le da años y asados en el club a un jugador para ponerlo en un escalón. */
  const conAnios = (s: GameState, id: string, temporadas: number, asados: number): GameState => {
    const t = structuredClone(s);
    const p = t.players.find((x) => x.id === id)!;
    p.joinedSeason = t.seasonNumber - temporadas + 1;
    p.record = { ...(p.record ?? emptyRecord()), asadosFue: asados };
    return t;
  };

  it('los pares del quinteto: la amistad suma, la pelea resta, los dos con tope', () => {
    const s = partidaNueva(3);
    const cinco = s.players.slice(0, 5);
    expect(paresDelQuinteto(cinco, todos(s, 60)).amigos).toBe(10);
    expect(paresDelQuinteto(cinco, todos(s, 60)).suma).toBeCloseTo(BALANCE.quimica.topeAmigos);
    expect(paresDelQuinteto(cinco, todos(s, -60)).rivales).toBe(10);
    expect(paresDelQuinteto(cinco, todos(s, -60)).suma).toBeCloseTo(-BALANCE.quimica.topeRivales);
  });

  it('el Quinteto dice quiénes son amigos, quiénes no se bancan y de quién es la voz, antes de salir', () => {
    // Pesaba en el partido y sólo lo contaba el informe (dic 2026).
    let s = resolverEventos(partidaNueva(3));
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    s = paso(s, { type: 'AUTO_LINEUP' });
    const cinco = s.players.filter((p) => s.starters.includes(p.id));
    const [a, b, c, d] = cinco;
    const par = (x: { id: string }, y: { id: string }) => [x.id, y.id].sort().join('|');
    const neutro = todos(s, 0);
    const conPares = { ...neutro, [par(a, b)]: 80, [par(c, d)]: -80 };
    const pantalla = (t: GameState) =>
      renderToStaticMarkup(createElement(LineupPanel, { state: t, dispatch: () => {} })).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const r = paresDelQuinteto(cinco, conPares);
    expect(r.paresAmigos).toEqual([[a, b]]);
    expect(r.paresRivales[0]).toEqual([c, d]);
    expect(r.peor).toEqual([c, d]);
    const con = pantalla({ ...s, affinityBonus: conPares });
    expect(con).toMatch(/Amigos en cancha: .+\. Se buscan solos\./);
    expect(con).toMatch(/No se bancan: .+\. La pelota no va a circular entre ellos\./);
    // Todos amigos: sólo la buena, con los dos pares más unidos y la cuenta del resto.
    const unidos = pantalla({ ...s, affinityBonus: todos(s, 80) });
    expect(unidos).toMatch(/Amigos en cancha: [^:]+; [^:]+ \(y 8 pares más\)\. Se buscan solos\./);
    expect(unidos).not.toMatch(/No se bancan|La voz/);
    // La voz: el de más escalón entre los citados.
    const conVoz = conAnios({ ...s, affinityBonus: neutro }, a.id, 8, 10);
    expect(pantalla(conVoz)).toMatch(/La voz: .+ \(Leyenda\) ordena al equipo\./);
  });

  it('el que sube de escalón se anuncia una vez; un guardado de antes no anuncia a todos de golpe', () => {
    const base = partidaNueva(3);
    const [a] = base.players;
    // Un guardado de antes, con una Leyenda ya hecha: se arma callado.
    const viejo = jugarFecha(conAnios(base, a.id, 8, 10));
    expect(viejo.escalonesAnunciados?.[a.id]).toBe('leyenda');
    expect(viejo.news.some((n) => /ya es Leyenda/.test(n.text))).toBe(false);
    // Con el registro al día, el que llega a Leyenda se anuncia: noticia, su historia y la del club.
    const alDia = conAnios({ ...base, escalonesAnunciados: {} }, a.id, 8, 10);
    const tras = jugarFecha(alDia);
    const nombre = a.name;
    expect(tras.news.filter((n) => n.text.startsWith(`${nombre} ya es Leyenda del club: 8 temporadas`)).length).toBe(1);
    expect(tras.players.find((p) => p.id === a.id)!.timeline.some((t) => t.kind === 'hito' && /^Ya es Leyenda del club/.test(t.text))).toBe(true);
    expect(tras.clubTimeline.some((t) => t.text.startsWith(`${nombre} ya es Leyenda`))).toBe(true);
    // Y no se repite la fecha siguiente.
    const otra = jugarFecha(tras);
    expect(otra.news.filter((n) => /ya es Leyenda/.test(n.text)).length).toBe(1);
    // Lo anunciado cruza el verano (el verano arma el estado campo por campo).
    const verano = paso(jugarTemporada(otra), { type: 'NEW_SEASON' });
    expect(verano.escalonesAnunciados?.[a.id]).toBe('leyenda');
    // Referente va sólo a su historia, sin noticia.
    const ref = jugarFecha(conAnios({ ...base, escalonesAnunciados: {} }, a.id, 3, 0));
    expect(ref.players.find((p) => p.id === a.id)!.timeline.some((t) => /^Ya es Referente del club: 3 temporadas/.test(t.text))).toBe(true);
    expect(ref.news.some((n) => /ya es Referente/.test(n.text))).toBe(false);
  });

  it('la voz es la del escalón más alto, no la suma de todos', () => {
    let s = partidaNueva(3);
    const [a, b] = s.players;
    expect(vozDelGrupo(s.players, s.seasonNumber).suma).toBe(0);
    s = conAnios(s, a.id, 3, 0);
    s = conAnios(s, b.id, 8, 10);
    const voz = vozDelGrupo(s.players, s.seasonNumber);
    expect(voz.escalon?.id).toBe('leyenda');
    expect(voz.quien?.id).toBe(b.id);
    expect(voz.suma).toBe(BALANCE.quimica.voz.leyenda);
  });

  it('un quinteto de amigos con una Leyenda juega más fuerte que uno partido', () => {
    let s = partidaNueva(3);
    s = paso(s, { type: 'AUTO_LINEUP' });
    const normal = evaluateTeam(s, s.starters).strength;
    const amigos = conAnios({ ...s, affinityBonus: todos(s, 60) }, s.starters[0], 8, 10);
    const partido = { ...s, affinityBonus: todos(s, -60) };
    const fAmigos = evaluateTeam(amigos, amigos.starters);
    expect(fAmigos.strength).toBeGreaterThan(normal * 1.05);
    expect(fAmigos.voz?.escalon).toBe('Leyenda');
    expect(evaluateTeam(partido, partido.starters).strength).toBeLessThan(normal * 0.99);
  });

  it('se va un Referente: el vestuario lo siente', () => {
    let s = partidaNueva(3);
    const id = s.players[0].id;
    s = conAnios(s, id, 3, 0);
    const p = s.players.find((x) => x.id === id)!;
    const clima = s.club.socialClimate;
    marcarSalida(p, s, 'se_fue', 'Se fue.');
    expect(s.club.socialClimate).toBe(clima - BALANCE.quimica.salida.referente);
    expect(s.clubTimeline.some((e) => e.text.includes('referente del club'))).toBe(true);
  });

  it('se retira una Leyenda: la despedida queda entre los momentos del club', () => {
    let s = partidaNueva(3);
    const id = s.players[0].id;
    // Nueve: retirarse en la pretemporada no suma la temporada que arranca.
    s = conAnios(s, id, 9, 10);
    const p = s.players.find((x) => x.id === id)!;
    const clima = s.club.socialClimate;
    marcarSalida(p, s, 'retiro', 'Se retiró.');
    expect(s.club.socialClimate).toBe(clima);
    expect(s.memorableMoments.some((m) => m.includes('leyenda del club'))).toBe(true);
  });
});

describe('los empates en los históricos (ene 2027)', () => {
  const h = (name: string, temp: number, asados = 0): Historico =>
    ({ id: name, name, sigue: true, personality: 'lider' as Historico['personality'], desde: 1, hasta: temp, temp, racha: temp, pj: 0, pts: 0, reb: 0, ast: 0, min: 0, mvp: 0, asados, titulos: 0 }) as Historico;

  it('en la primera temporada nadie es "el más querido" ni el de más temporadas: están todos parejos', () => {
    const s = resolverEventos(partidaNueva(4242));
    const lista = historicosDelClub(s);
    expect(lista.length).toBeGreaterThan(5);
    expect(topHistorico(lista, (x) => x.temp)).toEqual([]);
    expect(topHistorico(lista, carinoDelBarrio)).toEqual([]);
    expect(hayEmpateEnElCorte(lista, (x) => x.temp)).toBe(true);
    const t = texto(s);
    expect(t).toContain('Por ahora están todos parejos: se desempata con los años.');
    expect(t).not.toMatch(/Más temporadas seguidas 1 "/);
  });

  it('con empate en el corte entran sólo los que están arriba de él; sin empate, los cinco', () => {
    const lista = [h('A', 3), h('B', 2), h('C', 1), h('D', 1), h('E', 1), h('F', 1), h('G', 1)];
    expect(topHistorico(lista, (x) => x.temp).map((x) => x.name)).toEqual(['A', 'B']);
    const sinEmpate = [h('A', 6), h('B', 5), h('C', 4), h('D', 3), h('E', 2), h('F', 1)];
    expect(topHistorico(sinEmpate, (x) => x.temp)).toHaveLength(5);
    // Con cinco o menos que sumaron, entran todos aunque empaten.
    expect(topHistorico([h('A', 1), h('B', 1)], (x) => x.temp)).toHaveLength(2);
  });

  it('el desempate por nombre no pone primero al que tiene apodo entre comillas', () => {
    const lista = [h('"Tato" Fernández', 2), h('Bruno Acosta', 2)];
    expect(topHistorico(lista, (x) => x.temp)[0].name).toBe('Bruno Acosta');
  });
});

describe('los empatados comparten el puesto (ene 2027)', () => {
  it('tres con "1 vez" van 1, 1, 1 y el que sigue con menos es el 4', async () => {
    const { Ranking } = await import('../src/ui/RankingsView');
    const rows = [
      { id: 'a', name: 'A', value: '2 veces' },
      { id: 'b', name: 'B', value: '1 vez' },
      { id: 'c', name: 'C', value: '1 vez' },
      { id: 'd', name: 'D', value: '1 vez' },
    ];
    const html = renderToStaticMarkup(createElement(Ranking, { title: 'Más veces figura', icon: 'estrella', rows, empty: '' }));
    const puestos = [...html.matchAll(/lg-rk-pos">(\d+)</g)].map((m) => m[1]);
    expect(puestos).toEqual(['1', '2', '2', '2']);
    const empatados = renderToStaticMarkup(createElement(Ranking, { title: 'Más veces figura', icon: 'estrella', rows: rows.slice(1), empty: '' }));
    expect([...empatados.matchAll(/lg-rk-pos">(\d+)</g)].map((m) => m[1])).toEqual(['1', '1', '1']);
    // Los tres empatados arriba llevan el realce del primero, no uno solo.
    expect(empatados.match(/class="primero"/g)).toHaveLength(3);
  });
});
