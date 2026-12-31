// El "día" de cada jugador cuenta en la fuerza (D-03, dic 2026, Gabi: "el día
// cuenta", sin darle "TANTA importancia"). Se sortea al salto, dura los 40
// minutos, pesa una parte (`BALANCE.dia.peso`) y la planilla muestra una
// lectura con error desde el 2° cuarto.
import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/game/balance';
import { diaDe, factorDelDia, playerEffective, regularidad } from '../src/game/match';
import type { GameState, Player } from '../src/game/types';
import { partidaNueva, paso, resolverEventos } from './jugar';

function hastaElPartido(seed: number): GameState {
  let s = resolverEventos(partidaNueva(seed));
  s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
  s = paso(s, { type: 'PROCEED_TO_LINEUP' });
  s = paso(s, { type: 'AUTO_LINEUP' });
  return paso(s, { type: 'START_MATCH' });
}

/** Le pone a todos los nuestros el mismo día (1 = su nivel de siempre). */
function conDia(s: GameState, dia: number): GameState {
  const c: GameState = JSON.parse(JSON.stringify(s));
  for (const id of Object.keys(c.live!.perfs)) {
    const p = c.players.find((x) => x.id === id)!;
    c.live!.perfs[id] = playerEffective(p) * dia;
  }
  return c;
}

function primerCuarto(s: GameState): GameState {
  let x = s;
  for (let i = 0; i < 12 && x.live!.quarters.length === 0; i++) {
    x = x.live!.pendingIncident ? paso(x, { type: 'INCIDENT_CHOICE', index: 0 }) : paso(x, { type: 'PLAY_QUARTER' });
  }
  return x;
}

describe('el día cuenta (D-03)', () => {
  it('con todo igual, el mismo quinteto con buen día anota más que con mal día', () => {
    let alto = 0;
    let bajo = 0;
    let pierde = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const s = hastaElPartido(seed);
      const a = primerCuarto(conDia(s, 1.25)).live!.quarters[0].for;
      const b = primerCuarto(conDia(s, 0.75)).live!.quarters[0].for;
      alto += a;
      bajo += b;
      if (a < b) pierde++;
    }
    // Con el mismo azar, el buen día casi nunca anota menos, y en total más.
    expect(alto).toBeGreaterThan(bajo * 1.03);
    expect(pierde).toBeLessThanOrEqual(N * 0.1);
    // Pesa, pero no lo define (Gabi: "no le daría TANTA importancia"): los
    // cinco en su peor día contra los cinco en el mejor, menos de un 15%.
    expect(alto / bajo).toBeLessThan(1.15);
  });

  it('pesa una parte: un día extremo mueve al jugador menos que el día entero', () => {
    const s = hastaElPartido(3);
    const live = conDia(s, 1.3).live!;
    const p = s.players.find((x) => x.id === Object.keys(live.perfs)[0]) as Player;
    expect(diaDe(live, p)).toBeCloseTo(1.3, 5);
    expect(factorDelDia(live, p)).toBeCloseTo(1 + 0.3 * BALANCE.dia.peso, 5);
  });

  it('cada uno sortea su día dentro del rango de su personalidad', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const s = hastaElPartido(seed);
      for (const [id, perf] of Object.entries(s.live!.perfs)) {
        const p = s.players.find((x) => x.id === id)!;
        const a = BALANCE.dia.rango[p.personality] ?? 0.22;
        const dia = perf / playerEffective(p);
        // El jugador-DT juega un 6% abajo: se le da margen.
        expect(dia).toBeGreaterThanOrEqual((1 - a) * 0.94 - 1e-9);
        expect(dia).toBeLessThanOrEqual(1 + a + 1e-9);
      }
    }
  });

  it('antes del salto no hay lectura; después del 1er cuarto, sólo de los que jugaron y con lo que se vio', () => {
    const s = hastaElPartido(5);
    expect(s.live!.lectura).toBeUndefined();
    const alto = primerCuarto(conDia(s, 1.3)).live!;
    const jugaron = Object.keys(alto.minutes).filter((id) => (alto.minutes[id] ?? 0) > 0);
    expect(jugaron.length).toBeGreaterThan(0);
    // Con buen día, "enchufado" el que jugó y anotó (el de 0 puntos no: ver abajo).
    const anotaron = jugaron.filter((id) => (alto.stats[id]?.pts ?? 0) > 0);
    expect(anotaron.length).toBeGreaterThan(0);
    for (const id of anotaron) expect(alto.lectura?.[id]).toBe('enchufado');
    for (const id of Object.keys(alto.lectura ?? {})) expect(jugaron).toContain(id);
    const bajo = primerCuarto(conDia(s, 0.7)).live!;
    const jugaronBajo = Object.keys(bajo.minutes).filter((x) => (bajo.minutes[x] ?? 0) > 0);
    const goleo = Math.max(...jugaronBajo.map((id) => bajo.stats[id]?.pts ?? 0));
    for (const id of jugaronBajo.filter((x) => (bajo.stats[x]?.pts ?? 0) < goleo)) expect(bajo.lectura?.[id]).toBe('apagado');
    // Con el día de siempre, la lectura casi nunca dice nada.
    const normal = primerCuarto(conDia(s, 1)).live!;
    expect(Object.keys(normal.lectura ?? {})).toHaveLength(0);
  });

  it('la lectura no contradice la planilla: ni "enchufado" con 0 puntos ni "no le entra" el goleador', () => {
    // Con todos en un día extremo, el que no anotó no sale "enchufado" y el
    // goleador del equipo no sale "no le entra" (dic 2026: pasaba en 11% de
    // cada lectura, casi una por descanso).
    let vistos = 0;
    for (const seed of [3, 4, 5, 6, 7, 8]) {
      const s = hastaElPartido(seed);
      for (const dia of [1.3, 0.7]) {
        const live = primerCuarto(conDia(s, dia)).live!;
        const pts = (id: string) => live.stats[id]?.pts ?? 0;
        const goleo = Math.max(...live.squad.map(pts));
        for (const [id, l] of Object.entries(live.lectura ?? {})) {
          vistos++;
          if (l === 'enchufado') expect(pts(id)).toBeGreaterThan(0);
          else expect(pts(id)).toBeLessThan(goleo);
        }
      }
    }
    expect(vistos).toBeGreaterThan(20);
  });

  it('la ficha dice quién es regular y quién una lotería', () => {
    const base = partidaNueva(1).players[0];
    expect(regularidad({ ...base, personality: 'talentoso_informal' })?.label).toBe('Irregular');
    expect(regularidad({ ...base, personality: 'veterano' })?.label).toBe('Regular');
    expect(regularidad({ ...base, personality: 'competitivo' })).toBeNull();
  });
});
