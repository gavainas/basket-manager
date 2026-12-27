import { describe, expect, it } from 'vitest';
import { lineupPromiseWarnings } from '../src/game/promises';
import type { GameState } from '../src/game/types';
import { jugarPartidoEntero, partidaNueva, paso, resolverEventos } from './jugar';

/**
 * Una temporada con promesa de titularidad a uno del banco, que arranca según
 * el patrón (0: nunca · 1: una sí y una no · 2: una de cada tres). Devuelve,
 * fecha por fecha, si el Quinteto avisó "hoy se rompe" y si se rompió.
 */
function temporadaConPromesa(seed: number, patron: number): { avisoRompe: boolean; seRompio: boolean; arranco: boolean }[] {
  let s = resolverEventos(partidaNueva(seed));
  let elegido: string | null = null;
  const fechas: { avisoRompe: boolean; seRompio: boolean; arranco: boolean }[] = [];
  for (let w = 0; w < 9; w++) {
    s = resolverEventos(s);
    if (s.phase !== 'planning') break;
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    s = paso(s, { type: 'AUTO_LINEUP' });
    if (!elegido) {
      const p = s.players.find((x) => !x.leftClub && s.rotation.includes(x.id) && x.status === 'disponible');
      if (!p) break;
      elegido = p.id;
      s = { ...s, promises: [...s.promises, { playerId: p.id, playerName: p.name, type: 'titularidad', label: 'Titular', season: s.seasonNumber }] };
    }
    const id = elegido;
    const arranca = patron === 1 ? w % 2 === 1 : patron === 2 ? w % 3 === 2 : false;
    const st: GameState = structuredClone(s);
    const sinEl = st.starters.filter((x) => x !== id);
    if (arranca) st.starters = [...sinEl.slice(0, 4), id];
    else {
      st.starters = sinEl.length === 5 ? sinEl : [...sinEl, ...st.rotation.filter((x) => x !== id)].slice(0, 5);
      st.rotation = [...st.rotation.filter((x) => !st.starters.includes(x) && x !== id), id];
    }
    s = st;
    const avisoRompe = !!lineupPromiseWarnings(s).find((x) => x.playerId === id)?.breaksToday;
    const yaRota = !!s.promises.find((x) => x.playerId === id)!.broken;
    s = paso(s, { type: 'START_MATCH' });
    // Si un titular se baja sobre la hora, el que entra puede ser él: arrancó,
    // y el aviso de la pizarra ya no corre (semilla 26).
    const arrancoDeVerdad = s.starters.includes(id);
    if (s.phase === 'match') {
      s = jugarPartidoEntero(s);
      s = paso(s, { type: 'FINISH_MATCH' });
    }
    s = paso(s, { type: 'NEXT_WEEK' });
    if (yaRota) break;
    fechas.push({ avisoRompe: avisoRompe && !arrancoDeVerdad, seRompio: !!s.promises.find((x) => x.playerId === id)!.broken, arranco: arrancoDeVerdad });
  }
  return fechas;
}

describe('la promesa de titularidad se rompe cuando el Quinteto lo avisa (dic 2026)', () => {
  it('ninguna se rompe la fecha en que arrancó, y cada "hoy se rompe" se cumple', () => {
    let avisos = 0;
    let rotas = 0;
    for (let seed = 1; seed <= 30; seed++) {
      for (const f of temporadaConPromesa(seed, seed % 3)) {
        // Con el registro "1b 2T 5b 7b 8T" la dilución la rompía justo la fecha en que arrancó.
        if (f.arranco) expect(f.seRompio).toBe(false);
        if (f.seRompio) {
          rotas++;
          expect(f.avisoRompe).toBe(true);
        }
        if (f.avisoRompe) {
          avisos++;
          expect(f.seRompio).toBe(true);
        }
      }
    }
    expect(rotas).toBeGreaterThan(12);
    expect(avisos).toBe(rotas);
  });
});

describe('el aviso del Quinteto sabe que primero viene la charla (dic 2026)', () => {
  it('con "una sí y una no" y sin reclamo previo, hoy no se rompe: se viene la charla', () => {
    // El Quinteto decía "Si hoy tampoco arranca, la promesa se rompe" y el
    // motor, como no había hablado todavía, lo hacía reclamar y no la rompía.
    const base = partidaNueva(3);
    const p = base.players.find((x) => !x.leftClub && x.status === 'disponible')!;
    const armar = (warned: boolean): GameState => {
      const s: GameState = structuredClone(base);
      const q = s.players.find((x) => x.id === p.id)!;
      q.promiseLog = [false, true, false, true].map((started, i) => ({ season: s.seasonNumber, week: i + 1, started, inSquad: true }));
      s.promises = [{ playerId: q.id, playerName: q.name, type: 'titularidad', label: 'Titular', season: s.seasonNumber, ...(warned ? { warned: true } : {}) }];
      s.starters = s.starters.filter((x) => x !== q.id).slice(0, 5);
      s.callUp = [];
      return s;
    };
    const sinCharla = lineupPromiseWarnings(armar(false)).find((x) => x.playerId === p.id)!;
    expect(sinCharla.breaksToday).toBe(false);
    expect(sinCharla.text).toMatch(/se viene la charla/);
    const yaHablo = lineupPromiseWarnings(armar(true)).find((x) => x.playerId === p.id)!;
    expect(yaHablo.breaksToday).toBe(true);
  });
});
