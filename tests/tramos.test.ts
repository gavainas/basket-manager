import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/game/balance';
import { cuartosDe, marcador, MINUTOS_POR_PARTIDO, TRAMOS_POR_CUARTO } from '../src/game/match';
import { jugadasDelCuarto } from '../src/game/relato';
import type { GameState } from '../src/game/types';
import { jugarPartidoEntero, partidaNueva, paso, resolverEventos } from './jugar';
import { textoNota, tipoNota } from '../src/game/notas';

function hastaElPartido(seed = 11) {
  let s = resolverEventos(partidaNueva(seed));
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = paso(s, { type: 'PROCEED_TO_LINEUP' });
  s = paso(s, { type: 'AUTO_LINEUP' });
  return paso(s, { type: 'START_MATCH' });
}

function tramo(s: GameState) {
  s = s.live!.pendingIncident ? paso(s, { type: 'INCIDENT_CHOICE', index: 0 }) : s;
  return paso(s, { type: 'PLAY_TRAMO' });
}

describe('el motor por tramos (sep 2026)', () => {
  it('un tramo abre el cuarto en curso y el quinto lo cierra, con el marcador y los minutos que suman', () => {
    let s = hastaElPartido(11);
    for (let k = 1; k < TRAMOS_POR_CUARTO; k++) {
      s = tramo(s);
      expect(s.live!.quarters).toHaveLength(0);
      expect(s.live!.enCurso).toBeDefined();
      expect(s.live!.enCurso!.tramos).toHaveLength(k);
      const m = marcador(s.live!);
      expect(m.f).toBe(s.live!.enCurso!.for);
      expect(m.a).toBe(s.live!.enCurso!.against);
    }
    s = tramo(s);
    expect(s.live!.enCurso).toBeUndefined();
    expect(s.live!.quarters).toHaveLength(1);
    const q = s.live!.quarters[0];
    expect(q.tramos).toHaveLength(TRAMOS_POR_CUARTO);
    expect(q.tramos!.reduce((t, x) => t + x.for, 0)).toBe(q.for);
    expect(q.tramos!.reduce((t, x) => t + x.against, 0)).toBe(q.against);
    expect(Object.values(q.box!).reduce((t, n) => t + n, 0)).toBe(q.for);
    for (const id of q.onCourt!) expect(s.live!.minutes[id]).toBe(10);
  });

  it('jugar el cuarto de una es lo mismo que jugar sus cinco tramos: cierra donde estaba', () => {
    let s = hastaElPartido(11);
    s = tramo(s);
    s = tramo(s);
    s = paso(s, { type: 'PLAY_QUARTER' });
    expect(s.live!.enCurso).toBeUndefined();
    expect(s.live!.quarters).toHaveLength(1);
    expect(s.live!.quarters[0].tramos).toHaveLength(TRAMOS_POR_CUARTO);
    // Y el próximo cuarto arranca de cero.
    s = tramo(s);
    expect(s.live!.quarters).toHaveLength(1);
    expect(s.live!.enCurso!.tramos).toHaveLength(1);
  });

  it('un cambio con la pelota en juego entra en el próximo tramo, y queda en el relato en su minuto', () => {
    let s = hastaElPartido(11);
    s = tramo(s);
    s = tramo(s);
    const sale = s.live!.onCourt[0];
    const entra = s.live!.squad.find((id) => !s.live!.onCourt.includes(id))!;
    s = paso(s, { type: 'SUBSTITUTE', outId: sale, inId: entra });
    s = tramo(s);
    const t = s.live!.enCurso!.tramos![2];
    expect(t.onCourt).toContain(entra);
    expect(t.onCourt).not.toContain(sale);
    expect(t.notes?.some((n) => /^Cambio: entra/.test(n))).toBe(true);
    // El que entró suma minutos desde ese tramo; el que salió, no.
    expect(s.live!.minutes[entra]).toBe(2);
    expect(s.live!.minutes[sale]).toBe(4);
    const filas = jugadasDelCuarto(s, s.live!, 0);
    const cambio = filas.find((j) => j.tipo === 'cambio');
    expect(cambio).toBeDefined();
    expect(cambio!.t).toBe(4);
    // Las canastas del tramo nuevo son del quinteto nuevo.
    for (const j of filas.filter((j) => !j.tipo && j.lado === 'nosotros' && j.t >= 4)) expect(t.onCourt).toContain(j.quienId);
  });

  it('pedir minuto corre en el próximo tramo, hay dos por partido, y sólo con la pelota en juego', () => {
    let s = hastaElPartido(11);
    // Antes del salto no se puede.
    s = paso(s, { type: 'PEDIR_MINUTO' });
    expect(s.live!.minutoPedido).toBeFalsy();
    s = tramo(s);
    s = paso(s, { type: 'PEDIR_MINUTO' });
    expect(s.live!.minutoPedido).toBe(true);
    expect(s.live!.minutosPedidos).toBe(1);
    // No se acumulan dos seguidos.
    s = paso(s, { type: 'PEDIR_MINUTO' });
    expect(s.live!.minutosPedidos).toBe(1);
    s = tramo(s);
    expect(s.live!.minutoPedido).toBe(false);
    expect(s.live!.enCurso!.tramos![1].notes?.some((n) => /Minuto pedido/.test(n))).toBe(true);
    s = paso(s, { type: 'PEDIR_MINUTO' });
    s = tramo(s);
    expect(s.live!.minutosPedidos).toBe(MINUTOS_POR_PARTIDO);
    s = paso(s, { type: 'PEDIR_MINUTO' });
    expect(s.live!.minutoPedido).toBeFalsy();
    expect(s.live!.minutosPedidos).toBe(MINUTOS_POR_PARTIDO);
  });

  it('el partido entero cierra igual que antes: cuatro cuartos con tramos, el marcador es la suma, y el informe sale', () => {
    let s = jugarPartidoEntero(hastaElPartido(11));
    expect(s.live!.finished).toBe(true);
    expect(s.live!.enCurso).toBeUndefined();
    const regulares = s.live!.quarters.filter((q) => !q.overtime);
    expect(regulares).toHaveLength(4);
    for (const q of regulares) expect(q.tramos).toHaveLength(TRAMOS_POR_CUARTO);
    expect(cuartosDe(s.live!)).toEqual(s.live!.quarters);
    const mins = s.live!.onCourt.reduce((t, id) => t + s.live!.minutes[id], 0);
    expect(mins).toBeGreaterThan(0);
    s = paso(s, { type: 'FINISH_MATCH' });
    expect(s.phase).toBe('matchResult');
    expect(s.lastMatch!.scoreFor).toBe(regulares.reduce((t, q) => t + q.for, 0) + (s.lastMatch!.quarters.length > 4 ? s.lastMatch!.quarters[4].for : 0));
  });

  it('el minuto pedido del rival sólo existe si está prendido en balance.ts (hoy está apagado)', () => {
    let pidio = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = jugarPartidoEntero(hastaElPartido(seed));
      if (s.live!.quarters.some((q) => (q.tramos ?? []).some((t) => (t.notes ?? []).some((n) => /pide minuto/.test(n))))) pidio += 1;
    }
    if (BALANCE.liveMatch.rivalPideMinuto) expect(pidio).toBeGreaterThan(0);
    else expect(pidio).toBe(0);
  });
});

describe('la pizarra avisa en el relato (sep 2026)', () => {
  it('cambiar la defensa con la pelota en juego deja la nota en la próxima pelota muerta, como cambio', () => {
    let s = hastaElPartido(11);
    s = tramo(s);
    expect(s.live!.enCurso!.tramos![0].notes?.some((n) => tipoNota(n) === 'pizarra')).toBeFalsy();
    s = paso(s, { type: 'SET_TACTIC', defense: 'presion' });
    s = tramo(s);
    const t = s.live!.enCurso!.tramos![1];
    expect(t.defense).toBe('presion');
    expect(t.notes).toContainEqual({ texto: 'Pizarra: salimos a presionar.', tipo: 'pizarra' });
    const filas = jugadasDelCuarto(s, s.live!, 0);
    const nota = filas.find((j) => j.linea === 'pizarra');
    expect(nota?.tipo).toBe('cambio');
    expect(nota?.t).toBe(2);
    // Sin tocar nada, el tramo siguiente no repite la nota.
    s = tramo(s);
    expect(s.live!.enCurso!.tramos![2].notes?.some((n) => tipoNota(n) === 'pizarra')).toBeFalsy();
  });

  it('cambiar las dos cosas en el descanso da una sola frase, en las notas del cuarto', () => {
    let s = hastaElPartido(11);
    s = paso(s, { type: 'PLAY_QUARTER' });
    // Si el cuarto dejó una incidencia, se resuelve antes de tocar la pizarra.
    if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
    s = paso(s, { type: 'SET_TACTIC', defense: 'zona', attack: 'correr' });
    s = paso(s, { type: 'SET_TACTIC', defense: 'hombre' });
    s = paso(s, { type: 'PLAY_QUARTER' });
    const q = s.live!.quarters[1];
    const notas = q.notes.filter((n) => tipoNota(n) === 'pizarra');
    expect(notas).toHaveLength(1);
    expect(textoNota(notas[0])).toBe('Pizarra: pasamos a marcar hombre y a correr.');
  });
});

describe('el minuto pedido se nota (P0-14, dic 2026)', () => {
  it('vale alrededor de un punto en los dos minutos que siguen, y el relato dice cómo salieron', () => {
    let dif = 0;
    let n = 0;
    for (let seed = 1; seed <= 150; seed++) {
      let s = hastaElPartido(seed);
      if (s.phase !== 'match') continue;
      s = tramo(s);
      if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
      // La misma pelota muerta, con y sin minuto: el azar es el mismo.
      const sin = tramo(s);
      const con = tramo(paso(s, { type: 'PEDIR_MINUTO' }));
      const ultimo = (x: GameState) => x.live!.enCurso!.tramos!.at(-1)!;
      dif += ultimo(con).for - ultimo(con).against - (ultimo(sin).for - ultimo(sin).against);
      n++;
      expect((ultimo(con).notes ?? []).some((t) => /Minuto pedido/.test(t))).toBe(true);
      // Cómo salió se cuenta en la pelota muerta siguiente, debajo de esas jugadas.
      expect(con.live!.pendingSubNotes.some((t) => /los dos minutos que siguieron|dos minutos parejos/.test(t))).toBe(true);
      expect(sin.live!.pendingSubNotes.some((t) => /minutos que siguieron/.test(t))).toBe(false);
    }
    expect(n).toBeGreaterThan(100);
    expect(dif / n).toBeGreaterThanOrEqual(1);
  });
});

describe('el suplementario se juega (P1-02, dic 2026)', () => {
  /** Un partido que terminó empatado los 40 minutos, jugado por el reducer. */
  function conSuplementario(): GameState[] {
    const out: GameState[] = [];
    for (let seed = 1; seed <= 400 && out.length < 3; seed++) {
      let s = hastaElPartido(seed);
      if (s.phase !== 'match') continue;
      s = jugarPartidoEntero(s);
      if (s.live!.quarters.some((q) => q.overtime)) out.push(s);
    }
    return out;
  }
  const partidos = conSuplementario();

  it('aparece en algunos partidos y se juega por tramos, con planilla, piernas y minutos', () => {
    expect(partidos.length).toBeGreaterThan(0);
    for (const s of partidos) {
      const live = s.live!;
      expect(live.finished).toBe(true);
      const regulares = live.quarters.filter((q) => !q.overtime);
      const sup = live.quarters.filter((q) => q.overtime);
      expect(regulares).toHaveLength(4);
      // Al cierre de los 40 minutos estaban iguales.
      const f40 = regulares.reduce((t, q) => t + q.for, 0);
      const a40 = regulares.reduce((t, q) => t + q.against, 0);
      expect(f40).toBe(a40);
      for (const q of sup) {
        expect(q.tramos).toHaveLength(TRAMOS_POR_CUARTO);
        expect(q.tramos!.reduce((t, x) => t + x.for, 0)).toBe(q.for);
        expect(Object.values(q.box!).reduce((t, n) => t + n, 0)).toBe(q.for);
        // Cinco minutos: menos puntos que un cuarto, pero puntos al fin.
        expect(q.for + q.against).toBeGreaterThan(0);
        expect(q.for + q.against).toBeLessThan(40);
      }
      // El partido no termina empatado.
      const m = marcador(live);
      expect(m.f).not.toBe(m.a);
      // Los minutos suman 40 más cinco por suplementario, de a cinco jugadores.
      const total = Object.values(live.minutes).reduce((t, n) => t + n, 0);
      expect(Math.round(total)).toBe(5 * (40 + 5 * sup.length));
      // El relato del suplementario tiene sus jugadas.
      const qi = live.quarters.findIndex((q) => q.overtime);
      expect(jugadasDelCuarto(s, live, qi).length).toBeGreaterThan(0);
      expect(live.quarters[qi].notes.some((n) => /uplementario/.test(n))).toBe(true);
    }
  });

  it('el informe lo cuenta: el partido cierra con el resultado del suplementario', () => {
    for (const s0 of partidos) {
      const s = paso(s0, { type: 'FINISH_MATCH' });
      const m = s.lastMatch!;
      expect(m.scoreFor).not.toBe(m.scoreAgainst);
      expect(m.quarters.length).toBe(s0.live!.quarters.length);
    }
  });
});

describe('el minuto del último tramo no queda colgado (dic 2026)', () => {
  it('si el partido termina, cómo salió el minuto queda en el último tramo y no "para el suplementario"', () => {
    let vistos = 0;
    for (let seed = 1; seed <= 40 && vistos < 3; seed++) {
      let s = hastaElPartido(seed);
      if (s.phase !== 'match') continue;
      let guard = 0;
      while (!(s.live!.quarters.length === 3 && (s.live!.enCurso?.tramos?.length ?? 0) === TRAMOS_POR_CUARTO - 1) && ++guard < 60) s = tramo(s);
      if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
      s = paso(s, { type: 'PEDIR_MINUTO' });
      s = tramo(s);
      if (!s.live!.finished) continue; // empate: hay suplementario y la nota va ahí
      vistos++;
      expect(s.live!.pendingSubNotes).toEqual([]);
      const ultimo = s.live!.quarters[3].tramos!.at(-1)!;
      expect((ultimo.notes ?? []).some((n) => /minutos que siguieron|dos minutos parejos/.test(n))).toBe(true);
    }
    expect(vistos).toBeGreaterThan(0);
  });
});

describe('el minuto del suplementario dura un minuto (dic 2026)', () => {
  it('la nota de cómo salió el minuto no habla de "dos minutos" en el suplementario', () => {
    let vistos = 0;
    for (let seed = 1; seed <= 400 && vistos < 2; seed++) {
      let s = hastaElPartido(seed);
      if (s.phase !== 'match') continue;
      let guard = 0;
      while (!s.live!.finished && s.live!.quarters.length < 4 && ++guard < 60) s = tramo(s);
      if (s.live!.finished || s.live!.quarters.length !== 4) continue;
      // El minuto se pide con el cuarto en curso: un tramo del suplementario primero.
      s = tramo(s);
      if (s.live!.pendingIncident) s = paso(s, { type: 'INCIDENT_CHOICE', index: 0 });
      s = paso(s, { type: 'PEDIR_MINUTO' });
      expect(s.live!.minutoPedido).toBe(true);
      s = tramo(s);
      const notas = [...s.live!.pendingSubNotes, ...(s.live!.enCurso?.tramos?.flatMap((t) => t.notes ?? []) ?? [])];
      const delMinuto = notas.filter((n) => /el minuto que siguió|un minuto parejo|dos minutos/.test(n));
      expect(delMinuto.length).toBeGreaterThan(0);
      expect(delMinuto.some((n) => /dos minutos/.test(n))).toBe(false);
      vistos++;
    }
    expect(vistos).toBeGreaterThan(0);
  });
});
