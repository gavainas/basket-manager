import { describe, expect, it } from 'vitest';
import { buildMoods, type EmotionContext } from '../src/game/emotions';
import { maybeFriendMessage } from '../src/game/friendsAbroad';
import { Rng } from '../src/game/rng';
import type { Personality, Player } from '../src/game/types';
import { partidaNueva } from './jugar';

const ARQUETIPOS: Personality[] = [
  'competitivo',
  'social',
  'protagonista',
  'leal',
  'mercenario',
  'cumplidor',
  'veterano',
  'talentoso_informal',
];

/** El mismo jugador, con los ocho arquetipos: sólo cambia cómo habla. */
function ochoVoces(ctx: EmotionContext): { personality: Personality; label: string; text: string }[] {
  const base = partidaNueva(3).players[0];
  return ARQUETIPOS.map((personality) => {
    const p: Player = { ...base, personality };
    // Una llamada por arquetipo: `used` no se comparte, así que si dos dicen lo
    // mismo es porque comparten la frase, no porque el anti-repetición los movió.
    const [mood] = buildMoods([p], () => ctx, 0);
    return { personality, label: mood.label, text: mood.text };
  });
}

describe('las voces por arquetipo (sep 2026)', () => {
  it('la figura del partido habla distinto según quién sea', () => {
    // MVP, ganando y con buena nota: la emoción es "orgulloso".
    const voces = ochoVoces({
      won: true,
      margin: 10,
      minutes: 30,
      rating: 8,
      mvp: true,
      inSquad: true,
      promisedMinutes: false,
      bigGame: false,
    });
    expect(voces.every((v) => v.label === 'Orgulloso')).toBe(true);
    expect(new Set(voces.map((v) => v.text)).size).toBe(ARQUETIPOS.length);
    // Y cada una suena a su arquetipo, no a la frase de molde.
    // Cada frase sale del pool de su arquetipo (cuál de las dos la elige la semilla).
    const de = (k: Personality) => voces.find((v) => v.personality === k)!.text;
    expect(de('protagonista')).toMatch(/Cuando la pido|cuando el partido pesa/);
    expect(de('cumplidor')).toMatch(/nada más|con eso me alcanza/);
    expect(de('talentoso_informal')).toMatch(/planilla|no sé/);
  });

  it('el que se comió la noche también: la culpa se administra distinto', () => {
    // Perdió, jugó y le fue mal: la emoción es "decepcionado".
    const voces = ochoVoces({
      won: false,
      margin: 12,
      minutes: 28,
      rating: 4,
      mvp: false,
      inSquad: true,
      promisedMinutes: false,
      bigGame: false,
    });
    expect(voces.every((v) => v.label === 'Decepcionado consigo')).toBe(true);
    expect(new Set(voces.map((v) => v.text)).size).toBe(ARQUETIPOS.length);
    // Cada frase sale del pool de su arquetipo (cuál de las dos la elige la semilla).
    const de = (k: Personality) => voces.find((v) => v.personality === k)!.text;
    expect(de('competitivo')).toMatch(/perdono|el video y la llave/);
    expect(de('mercenario')).toMatch(/no me voy a matar|la ficha para esto/i);
    expect(de('cumplidor')).toMatch(/No hay excusa|primero en el gimnasio/);
  });

  it('la misma semilla dice siempre lo mismo: la frase no cambia al volver a mirar', () => {
    const ctx: EmotionContext = {
      won: true,
      margin: 10,
      minutes: 30,
      rating: 8,
      mvp: true,
      inSquad: true,
      promisedMinutes: false,
      bigGame: false,
    };
    expect(ochoVoces(ctx).map((v) => v.text)).toEqual(ochoVoces(ctx).map((v) => v.text));
  });

  it('en la misma pantalla nadie repite la frase de otro', () => {
    // Doce jugadores del mismo arquetipo en la misma situación: el pool propio
    // tiene dos frases, así que el resto cae en el genérico sin repetirse.
    const base = partidaNueva(5).players;
    const doce = base.slice(0, 12).map((p) => ({ ...p, personality: 'veterano' as Personality }));
    const moods = buildMoods(doce, () => ({
      won: true,
      margin: 10,
      minutes: 30,
      rating: 8,
      mvp: true,
      inSquad: true,
      promisedMinutes: false,
      bigGame: false,
    }));
    const dichas = moods.map((m) => m.text);
    // 2 del arquetipo + 7 genéricas = 9 distintas antes de tener que repetir.
    expect(new Set(dichas.slice(0, 9)).size).toBe(9);
  });
});

describe('el conforme de la derrota no habla como si se hubiera ganado (nov 2026)', () => {
  it('jugó, se perdió y le fue normal: nada de "bien", "contento" ni "partido cumplido"', () => {
    const base = partidaNueva(3).players[0];
    const p: Player = { ...base, personality: 'social', expectedRole: 'rotación' };
    const ctx: EmotionContext = { won: false, margin: 18, minutes: 25, rating: 6, mvp: true, inSquad: true, promisedMinutes: false, bigGame: true };
    for (let salt = 0; salt < 20; salt++) {
      const [mood] = buildMoods([p], () => ctx, salt);
      expect(mood.label).toBe('Conforme');
      expect(mood.text).not.toMatch(/^"Bien\.|Contento|Partido cumplido|Se hizo lo que había que hacer/);
    }
  });
});

describe('con un lesionado nadie dice que salieron todos enteros (nov 2026)', () => {
  it('ni ganando ("salimos todos enteros") ni perdiendo ("no se lesionó nadie")', () => {
    const base = partidaNueva(3).players[0];
    const ctxs: EmotionContext[] = [
      { won: true, margin: 7, minutes: 30, rating: 6, mvp: false, inSquad: true, promisedMinutes: false, bigGame: false },
      { won: false, margin: 4, minutes: 30, rating: 6, mvp: false, inSquad: true, promisedMinutes: false, bigGame: false },
    ];
    let conLesion = 0;
    let sinLesion = 0;
    for (const ctx of ctxs) {
      for (let week = 0; week < 80; week++) {
        const [con] = buildMoods([base], () => ({ ...ctx, huboLesion: true }), week);
        if (/todos enteros|no se lesionó nadie/.test(con.text)) conLesion++;
        const [sin] = buildMoods([base], () => ctx, week);
        if (/todos enteros|no se lesionó nadie/.test(sin.text)) sinLesion++;
      }
    }
    expect(conLesion).toBe(0);
    // Sin lesionados las frases siguen saliendo.
    expect(sinLesion).toBeGreaterThan(0);
  });
});

describe('la bronca por minutos del que jugó poco (nov 2026)', () => {
  it('con 10 minutos nadie dice "no jugué"; sin minutos, sí puede', () => {
    const base = partidaNueva(3).players[0];
    const deCero = /no jugué|Yo miré|ni siquiera me dieron la chance|sin siquiera despeinarme|Perder sin despeinarme|menos jugar|mirar el partido entero|Vine, alenté|dar una mano|ni eso me dejaste|de espectador|hidratarme|precalentamiento más largo|no a aplaudir/;
    let conCero = 0;
    for (const personality of ARQUETIPOS) {
      for (const won of [true, false]) {
        for (let week = 0; week < 30; week++) {
          const p: Player = { ...base, personality, expectedRole: 'titular' };
          const ctx: EmotionContext = { won, margin: 5, minutes: 10, rating: 6, mvp: false, inSquad: true, promisedMinutes: false, bigGame: false };
          const [diez] = buildMoods([p], () => ctx, week);
          expect(diez.label).toMatch(/bronca por sus minutos/i);
          expect(diez.text).not.toMatch(deCero);
          const [cero] = buildMoods([p], () => ({ ...ctx, minutes: 0 }), week);
          if (deCero.test(cero.text)) conCero++;
        }
      }
    }
    expect(conCero).toBeGreaterThan(0);
  });
});

describe('el que salió por el cuerpo o por los jueces no mastica bronca por minutos (nov 2026)', () => {
  it('con salioAntes, el titular que jugó 10 minutos no tiene bronca por minutos', () => {
    const base = partidaNueva(3).players[0];
    for (const personality of ARQUETIPOS) {
      for (const won of [true, false]) {
        const p: Player = { ...base, personality, expectedRole: 'titular' };
        const ctx: EmotionContext = { won, margin: 5, minutes: 10, rating: 6, mvp: false, inSquad: true, promisedMinutes: false, bigGame: false, salioAntes: true };
        const [m] = buildMoods([p], () => ctx, 4);
        expect(m.label).not.toMatch(/bronca por sus minutos/i);
      }
    }
  });
});

describe('la derrota se dice según cómo fue (nov 2026)', () => {
  it('perder por 3 no es "el camión que nos pasó por arriba", y con un 8 no es "ni lo mejor ni lo peor de mí"', () => {
    const base = partidaNueva(3).players[0];
    let camion = 0;
    for (let week = 0; week < 120; week++) {
      const competitivo: Player = { ...base, personality: 'competitivo', expectedRole: 'suplente' };
      const ajustada: EmotionContext = { won: false, margin: 3, minutes: 30, rating: 6, mvp: false, inSquad: true, promisedMinutes: false, bigGame: false };
      expect(buildMoods([competitivo], () => ajustada, week)[0].text).not.toMatch(/camión/);
      if (/camión/.test(buildMoods([competitivo], () => ({ ...ajustada, margin: 20 }), week)[0].text)) camion++;
      const cumplidor: Player = { ...base, personality: 'cumplidor', expectedRole: 'suplente' };
      const figura: EmotionContext = { won: false, margin: 8, minutes: 40, rating: 8, mvp: true, inSquad: true, promisedMinutes: false, bigGame: false };
      const m = buildMoods([cumplidor], () => figura, week)[0];
      expect(m.text).not.toMatch(/Ni lo mejor ni lo peor de mí/);
    }
    expect(camion).toBeGreaterThan(0);
  });
});

describe('los amigos de afuera miran la tabla (nov 2026)', () => {
  it('al último no le dicen que está para pelear arriba, y nadie escribe "desde la costa" en plena temporada', () => {
    const base = partidaNueva(3);
    // Último de la tabla con tres fechas jugadas.
    base.week = 4;
    base.standings = base.standings.map((r) =>
      r.teamId === 'club' ? { ...r, wins: 0, losses: 3, pointsFor: 150, pointsAgainst: 220 } : { ...r, wins: 2, losses: 1, pointsFor: 200, pointsAgainst: 190 }
    );
    const textos: string[] = [];
    for (let seed = 1; seed <= 400; seed++) {
      const s = structuredClone(base);
      const antes = s.news.length;
      maybeFriendMessage(s, new Rng(seed));
      if (s.news.length > antes) textos.push(s.news[0].text);
    }
    expect(textos.length).toBeGreaterThan(0);
    expect(textos.some((t) => t.includes('la tabla no dice todo'))).toBe(true);
    expect(textos.some((t) => t.includes('están para pelear arriba'))).toBe(false);
    expect(textos.some((t) => t.includes('desde la costa'))).toBe(false);
  });
});

describe('después del último partido nadie habla del próximo (nov 2026)', () => {
  it('con la semifinal perdida o la final jugada, ninguna frase del vestuario promete otro partido', () => {
    // Visto en el navegador: la figura de una semifinal perdida (temporada
    // terminada) decía "Uno de esos días. Semana que viene, más."
    const HAY_PROXIMO = /semana que viene|el martes|el jueves|el lunes|la próxima|el próximo|próxima fecha|nos vemos|todas las semanas|mañana laburo|y rápido/i;
    const base = partidaNueva(3).players[0];
    const contextos: Omit<EmotionContext, 'finDeTemporada'>[] = [];
    for (const won of [true, false])
      for (const minutes of [0, 10, 30])
        for (const rating of [3, 6, 8])
          for (const mvp of [false, true])
            contextos.push({ won, margin: 9, minutes, rating, mvp, inSquad: true, promisedMinutes: false, bigGame: true });
    let conProximo = 0;
    for (const ctx of contextos) {
      for (const personality of ARQUETIPOS) {
        for (let salt = 0; salt < 12; salt++) {
          const p: Player = { ...base, id: `p${salt}`, personality };
          const [fin] = buildMoods([p], () => ({ ...ctx, finDeTemporada: true }), salt);
          expect(fin.text).not.toMatch(HAY_PROXIMO);
          const [comun] = buildMoods([p], () => ({ ...ctx, finDeTemporada: false }), salt);
          if (HAY_PROXIMO.test(comun.text)) conProximo++;
        }
      }
    }
    // Sin el último partido, esas frases siguen saliendo.
    expect(conProximo).toBeGreaterThan(0);
  });
});

describe('el citado que no entró no habla como el que quedó afuera (dic 2026)', () => {
  it('el competitivo que perdió mirando desde el banco no está "de saco y corbata"', () => {
    const base = partidaNueva(3).players[0];
    const p: Player = { ...base, personality: 'competitivo', expectedRole: 'suplente' };
    const afuera = /saco y corbata|afuera de la lista|planilla|citado|de afuera|ni jugué|miré|mirando/i;
    for (let salt = 0; salt < 12; salt++) {
      const ctx: EmotionContext = { won: false, margin: 15, minutes: 0, rating: null, mvp: false, inSquad: true, promisedMinutes: false, bigGame: false };
      const [mood] = buildMoods([p], () => ctx, salt);
      expect(mood.label).toBe('Frustrado');
      expect(mood.text, mood.text).not.toMatch(afuera);
    }
  });
});

describe('los amigos de afuera, contestados por arquetipo (dic 2026)', () => {
  it('el video y la charla de madrugada se contestan distinto según quién sea el nuestro', () => {
    const textos = (personality: Personality): string[] => {
      const base = partidaNueva(3);
      base.week = 4;
      for (const p of base.players) p.personality = personality;
      const out: string[] = [];
      for (let seed = 1; seed <= 300; seed++) {
        const s = structuredClone(base);
        const antes = s.news.length;
        maybeFriendMessage(s, new Rng(seed));
        if (s.news.length > antes) out.push(s.news[0].text);
      }
      return out;
    };
    const comp = textos('competitivo');
    const leal = textos('leal');
    expect(comp.some((t) => t.includes('Aprendé') && t.includes('tapa suya'))).toBe(true);
    expect(comp.some((t) => t.includes('tiro cien'))).toBe(true);
    // El leal no agrega nada: el mensaje queda solo, como antes.
    expect(leal.some((t) => t.endsWith('"Aprendé", decía el mensaje.'))).toBe(true);
    expect(leal.some((t) => t.endsWith('Charla larga.'))).toBe(true);
  });
});
