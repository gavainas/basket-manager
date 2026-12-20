import { describe, expect, it } from 'vitest';
import { moodFor, type EmotionContext } from '../src/game/emotions';
import { partidaNueva } from './jugar';

/**
 * La queja por minutos no achica una victoria amplia (dic 2026): después de
 * ganar la semifinal 78-56, el protagonista con bronca decía "Con este equipo,
 * y conmigo adentro, ganábamos por veinte". Y "el partido lo daba vuelta yo"
 * no tiene sentido ganando: no había nada que dar vuelta.
 */
describe('la bronca del que ganó mirando (dic 2026)', () => {
  const s = partidaNueva(11);
  const protagonista = { ...s.players[0], personality: 'protagonista' as const };
  const base: EmotionContext = { won: true, margin: 22, minutes: 0, rating: null, mvp: false, inSquad: false, promisedMinutes: false, bigGame: true };

  /** Todo lo que dice como "masticando bronca por sus minutos", en muchas semillas y minutos. */
  const quejas = (ctx: EmotionContext): string[] => {
    const out: string[] = [];
    for (const minutes of [0, 3, 6, 10]) {
      for (const inSquad of [true, false]) {
        for (let salt = 0; salt < 40; salt++) {
          const m = moodFor(protagonista, { ...ctx, minutes, inSquad }, salt);
          if (m.emotion === 'molesto_minutos') out.push(m.text);
        }
      }
    }
    return out;
  };

  it('ganando por 22 no dice "ganábamos por veinte"; ganando por 5 puede', () => {
    const amplia = quejas(base);
    const ajustada = quejas({ ...base, margin: 5 });
    expect(amplia.length).toBeGreaterThan(0);
    expect(amplia.some((t) => /ganábamos por veinte/.test(t))).toBe(false);
    expect(ajustada.some((t) => /ganábamos por veinte/.test(t))).toBe(true);
  });

  it('perdiendo por 20 nadie dice "perdimos por poco"; perdiendo por 3, sí puede', () => {
    /* Con un mismo registro de lo dicho (como en el vestuario del informe), la
       voz propia se agota y aparecen las genéricas, donde está "por poco". */
    const dichas = (margin: number): string[] => {
      const out: string[] = [];
      for (const personality of ['veterano', 'social', 'cumplidor', 'leal'] as const) {
        const p = { ...s.players[1], personality };
        for (const inSquad of [true, false]) {
          const used = new Set<string>();
          for (let salt = 0; salt < 30; salt++) {
            const m = moodFor(p, { ...base, won: false, margin, minutes: 4, inSquad, grievanceLevel: 1 }, salt, used);
            if (m.emotion === 'molesto_minutos') out.push(m.text);
          }
        }
      }
      return out;
    };
    expect(dichas(20).some((t) => /por poco/.test(t))).toBe(false);
    expect(dichas(3).some((t) => /por poco/.test(t))).toBe(true);
  });

  it('ganando, nadie "da vuelta" un partido', () => {
    for (const margin of [3, 12, 22]) {
      for (const t of quejas({ ...base, margin })) expect(t).not.toMatch(/daba vuelta/);
    }
  });
});
