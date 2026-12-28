import { describe, expect, it } from 'vitest';
import { getAction } from '../src/game/actions';
import { BALANCE } from '../src/game/balance';
import { getEvent } from '../src/game/events';
import { Rng } from '../src/game/rng';
import { buildSocialMap, worstPair } from '../src/game/socialMap';
import { affinity, FRIEND_THRESHOLD, pairKey, RIVALRY_THRESHOLD } from '../src/game/relations';
import type { GameState } from '../src/game/types';
import { jugarFecha, jugarTemporada, partidaNueva, paso } from './jugar';

/**
 * Ids de los que el mapa nombra en las mesas, entre los sueltos, entre los
 * aislados y, si no tienen mesa, entre los puentes (nov 2026: el puente sin
 * mesa ya no se repite entre los sueltos).
 */
function nombrados(s: GameState) {
  const map = buildSocialMap(s);
  const enMesa = new Set(map.groups.flatMap((g) => g.members.map((m) => m.id)));
  return {
    map,
    ids: [
      ...enMesa,
      ...map.sueltos.map((e) => e.p.id),
      ...map.loners.map((e) => e.p.id),
      ...map.bridges.filter((b) => !enMesa.has(b.p.id)).map((b) => b.p.id),
    ],
  };
}

describe('el vestuario por dentro (sep 2026: cuenta a todo el plantel)', () => {
  it('cada jugador del plantel aparece exactamente una vez: en una mesa, suelto o por la suya', () => {
    for (const seed of [1, 7, 42, 123, 2026]) {
      let s = partidaNueva(seed);
      const activos = s.players.filter((p) => !p.leftClub).map((p) => p.id).sort();
      const antes = nombrados(s);
      expect([...antes.ids].sort()).toEqual(activos);

      // Después de unas fechas (asados no, pero sí peleas y sociedades del
      // partido mueven las afinidades) sigue cerrando la cuenta.
      for (let i = 0; i < 3; i++) s = jugarFecha(s);
      const despues = nombrados(s);
      const activosDespues = s.players.filter((p) => !p.leftClub).map((p) => p.id).sort();
      expect([...despues.ids].sort()).toEqual(activosDespues);
    }
  });

  it('el suelto se junta con su compañero más cercano, y el texto lo nombra', () => {
    const s = partidaNueva(42);
    const { map } = nombrados(s);
    const activos = s.players.filter((p) => !p.leftClub);
    expect(map.sueltos.length + map.loners.length + map.groups.length).toBeGreaterThan(0);
    for (const e of map.sueltos) {
      expect(e.closest.id).not.toBe(e.p.id);
      const v = affinity(e.p, e.closest, s.affinityBonus);
      for (const q of activos) {
        if (q.id === e.p.id) continue;
        expect(affinity(e.p, q, s.affinityBonus)).toBeLessThanOrEqual(v);
      }
      expect(e.text).toContain(e.closest.name);
      // Un suelto no es aislado: con alguien se lleva bien.
      expect(v).toBeGreaterThanOrEqual(50);
      // Y no forma grupo con nadie: ningún lazo llega al umbral de mesa (77).
      expect(v).toBeLessThan(77);
      if (e.mesa) {
        expect(e.mesa.members.some((m) => m.id === e.closest.id)).toBe(true);
        // A mitad de frase va en minúscula ("se arrima a la banda de Batista").
        expect(e.text).toContain(e.mesa.label.charAt(0).toLowerCase() + e.mesa.label.slice(1));
      }
      if (v >= FRIEND_THRESHOLD) expect(e.text).toMatch(/Amigo de|Se junta con/);
    }
  });

  it('en un plantel donde nadie se lleva bien con nadie, todos van por la suya y no hay sueltos', () => {
    const s = partidaNueva(3);
    const frio: GameState = structuredClone(s);
    // Sin nada compartido y con lo social por el piso, ningún lazo llega a 50.
    frio.affinityBonus = {};
    for (const p of frio.players) p.social = 0;
    const map = buildSocialMap(frio);
    expect(map.groups).toEqual([]);
    expect(map.sueltos).toEqual([]);
    expect(map.loners.length).toBe(frio.players.filter((p) => !p.leftClub).length);
  });
});

/** Un plantel con una pareja que no se banca: los dos primeros, con lo vivido en contra. */
function conRoce(seed: number): { s: GameState; a: string; b: string } {
  const s: GameState = structuredClone(partidaNueva(seed));
  const activos = s.players.filter((p) => !p.leftClub);
  const [a, b] = activos;
  s.affinityBonus = { ...(s.affinityBonus ?? {}), [pairKey(a.id, b.id)]: -12 };
  a.social = 20;
  b.social = 20;
  if (affinity(a, b, s.affinityBonus) > RIVALRY_THRESHOLD) throw new Error('el par de prueba no llega a roce');
  return { s, a: a.id, b: b.id };
}

describe('el mapa social juega (sep 2026): las peleas caen sobre el roce real y las charlas lo mueven', () => {
  it('"Se fueron a las manos" elige a los dos que no se bancan, si los hay', () => {
    for (const seed of [1, 2, 3]) {
      const { s, a, b } = conRoce(seed);
      const map = buildSocialMap(s);
      const roce = map.pairs.find((p) => p.kind === 'roce')!;
      expect([roce.a.id, roce.b.id].sort()).toEqual([a, b].sort());
      const t = getEvent('bronca_fuerte').pickTargets!(s, new Rng(seed))!;
      expect([t.playerId, t.playerId2].sort()).toEqual([a, b].sort());
    }
  });

  it('sin roce, la pelea sigue cayendo entre dos al azar', () => {
    const s = partidaNueva(4);
    for (const p of s.players) p.social = 90;
    expect(buildSocialMap(s).pairs.some((p) => p.kind === 'roce')).toBe(false);
    const t = getEvent('bronca_fuerte').pickTargets!(s, new Rng(4))!;
    expect(t.playerId).toBeTruthy();
    expect(t.playerId2).toBeTruthy();
    expect(t.playerId).not.toBe(t.playerId2);
  });

  it('enterrar el hacha sube la afinidad del par y el roce desaparece del vestuario; mirar para otro lado la baja', () => {
    const { s, a, b } = conRoce(1);
    const key = pairKey(a, b);
    // El desenlace de la secuela: la charla a fondo, con una semilla que la hace funcionar.
    let enterrado: GameState | null = null;
    for (let seed = 1; seed <= 40 && !enterrado; seed++) {
      const conEvento: GameState = { ...structuredClone(s), seed, pendingEvent: { defId: 'bronca_secuela', playerId: a, playerId2: b } };
      const r = paso(conEvento, { type: 'RESOLVE_EVENT', optionIndex: 2 });
      if (/enterraron el hacha/.test(r.memorableMoments.join(' '))) enterrado = r;
    }
    expect(enterrado).not.toBeNull();
    expect(enterrado!.affinityBonus[key]).toBeGreaterThan(s.affinityBonus[key]);
    expect(buildSocialMap(enterrado!).pairs.some((p) => p.kind === 'roce' && [p.a.id, p.b.id].sort().join() === [a, b].sort().join())).toBe(false);

    // Mirar para otro lado en la pelea: el par queda peor (el bonus ya estaba en el piso: no baja de -12, pero no sube).
    const pelea: GameState = { ...structuredClone(s), seed: 7, pendingEvent: { defId: 'bronca_fuerte', playerId: a, playerId2: b } };
    const vista = paso(pelea, { type: 'RESOLVE_EVENT', optionIndex: 2 });
    expect(vista.affinityBonus[key]).toBeLessThanOrEqual(s.affinityBonus[key]);
    // Y con un par que arranca en cero, la vista gorda lo baja de verdad.
    const neutro: GameState = { ...structuredClone(s), seed: 7, affinityBonus: {}, pendingEvent: { defId: 'bronca_fuerte', playerId: a, playerId2: b } };
    expect(paso(neutro, { type: 'RESOLVE_EVENT', optionIndex: 2 }).affinityBonus[key]).toBeLessThan(0);
  });
});

describe('el radar avisa del roce cuando el ambiente está bajo (sep 2026)', () => {
  it('con dos que no se bancan y el clima flojo, el tile del vestuario lo dice; con buen clima, no', async () => {
    const { watchItems } = await import('../src/ui/watch');
    const { s, a, b } = conRoce(1);
    const nombres = s.players.filter((p) => p.id === a || p.id === b).map((p) => p.name);
    const frio: GameState = { ...s, club: { ...s.club, socialClimate: 45 } };
    const aviso = watchItems(frio).find((i) => /no se bancan/.test(i.text));
    expect(aviso).toBeTruthy();
    // Lleva a La semana, que es donde está la acción que los sienta.
    expect(aviso!.tile).toBe('lista');
    expect(aviso!.text).toMatch(/Sentarlos a los dos/);
    for (const n of nombres) expect(aviso!.text).toContain(n);
    const calido: GameState = { ...s, club: { ...s.club, socialClimate: 75 } };
    expect(watchItems(calido).some((i) => /no se bancan/.test(i.text))).toBe(false);
  });
});

describe('"Sentar a los dos que no se bancan" (sep 2026, decidido por Gabi): la acción de la semana', () => {
  const mediar = () => getAction('mediate');

  it('sólo está disponible con un par con roce, y sienta a esa pareja', () => {
    const { s, a, b } = conRoce(1);
    expect(mediar().available(s).ok).toBe(true);
    expect(worstPair(s)!.map((p) => p.id).sort()).toEqual([a, b].sort());
    const sinRoce = partidaNueva(4);
    for (const p of sinRoce.players) p.social = 90;
    expect(worstPair(sinRoce)).toBeNull();
    expect(mediar().available(sinRoce)).toEqual({ ok: false, reason: 'No hay dos que no se banquen' });
  });

  it('si sale bien, lo vivido entre los dos sube hasta que el roce deja de serlo y el ambiente mejora', () => {
    const { s, a, b } = conRoce(1);
    const key = pairKey(a, b);
    let bien: GameState | null = null;
    let texto = '';
    for (let seed = 1; seed <= 40 && !bien; seed++) {
      const t: GameState = structuredClone(s);
      const r = mediar().apply(t, new Rng(seed));
      if (/dejó de serlo|el vestuario respira/.test(r)) {
        bien = t;
        texto = r;
      }
    }
    expect(bien).not.toBeNull();
    expect(bien!.affinityBonus![key]).toBeGreaterThan(s.affinityBonus![key]);
    // El par de prueba arranca con lo social por el piso y -12 de lo vivido: aun así, el hacha se entierra.
    expect(affinity(bien!.players.find((p) => p.id === a)!, bien!.players.find((p) => p.id === b)!, bien!.affinityBonus)).toBeGreaterThan(RIVALRY_THRESHOLD);
    expect(texto).toMatch(/dejó de serlo/);
    expect(buildSocialMap(bien!).pairs.some((p) => p.kind === 'roce' && [p.a.id, p.b.id].sort().join() === [a, b].sort().join())).toBe(false);
    // Si queda otro par con roce, la acción sigue, pero ya no sienta a estos dos.
    expect(worstPair(bien!)?.map((p) => p.id).sort()).not.toEqual([a, b].sort());
    expect(bien!.club.socialClimate).toBe(s.club.socialClimate + BALANCE.actions.mediate.climateGain);
    expect(bien!.news[0].tone).toBe('good');
    for (const id of [a, b]) {
      const p = bien!.players.find((x) => x.id === id)!;
      expect(p.timeline.at(-1)!.text).toMatch(/Se sentó con/);
    }
  });

  it('si sale mal, el par queda peor, el ambiente baja y uno se pudre con el grupo', () => {
    const { s } = conRoce(2);
    // Con -12 de lo vivido ya está en el piso: se prueba desde cero para ver la caída.
    s.affinityBonus = {};
    const [a, b] = worstPair(s)!.map((p) => p.id);
    const key = pairKey(a, b);
    let mal: GameState | null = null;
    let texto = '';
    for (let seed = 1; seed <= 60 && !mal; seed++) {
      const t: GameState = structuredClone(s);
      const r = mediar().apply(t, new Rng(seed));
      if (/se levantó a los cinco minutos/.test(r)) {
        mal = t;
        texto = r;
      }
    }
    expect(mal).not.toBeNull();
    expect(mal!.affinityBonus![key]).toBe(BALANCE.actions.mediate.failPairHit);
    expect(mal!.club.socialClimate).toBe(s.club.socialClimate + BALANCE.actions.mediate.climateHit);
    const podridos = [a, b].map((id) => mal!.players.find((p) => p.id === id)!).filter((p) => p.grievance?.cause === 'grupo');
    expect(podridos).toHaveLength(1);
    expect(texto).toContain(podridos[0].name);
    expect(mal!.news[0].tone).toBe('bad');
    // Sigue habiendo roce: la acción queda para volver a intentarlo.
    expect(mediar().available(mal!).ok).toBe(true);
  });

  it('por el reducer: se elige en La semana y se aplica al pasar lista', () => {
    const { s } = conRoce(3);
    const elegida = paso({ ...s, pendingEvent: null }, { type: 'TOGGLE_ACTION', id: 'mediate' });
    expect(elegida.actionsChosen).toContain('mediate');
    const lista = paso(elegida, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    expect(lista.actionsLog.some((l) => l.startsWith('Sentar a los dos que no se bancan: '))).toBe(true);
  });
});

describe('la acción que elige sola dice a quién (nov 2026)', () => {
  it('con el asado elegido antes, la mesa sienta a la pareja que se mostró (dic 2026)', () => {
    for (const seed of [1, 2, 3]) {
      const { s } = conRoce(seed);
      const linea = getAction('mediate').objetivo!(s)!;
      let t = paso({ ...s, pendingEvent: null, club: { ...s.club, money: 1000 } }, { type: 'TOGGLE_ACTION', id: 'asado' });
      t = paso(t, { type: 'TOGGLE_ACTION', id: 'mediate' });
      expect(t.actionsChosen).toEqual(['asado', 'mediate']);
      const lista = paso(t, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      const log = lista.actionsLog.find((l) => l.startsWith('Sentar a los dos que no se bancan: '))!;
      for (const n of linea.split(' y ')) expect(log).toContain(n);
      // La mesa va antes que el asado: el asado mueve lo vivido entre los que
      // fueron, y con eso podía cambiar quiénes son "los dos que no se bancan".
      expect(lista.actionsLog.findIndex((l) => l.startsWith('Sentar'))).toBeLessThan(lista.actionsLog.findIndex((l) => l.startsWith('Organizar asado')));
    }
  });

  it('la mesa nombra a la misma pareja que después sienta', () => {
    const { s, a, b } = conRoce(1);
    const nombres = [a, b].map((id) => s.players.find((p) => p.id === id)!.name);
    const linea = getAction('mediate').objetivo!(s)!;
    for (const n of nombres) expect(linea).toContain(n);
  });

  it('la beca nombra al que después queda becado', () => {
    const s = partidaNueva(5);
    const linea = getAction('scholarship').objetivo!(s)!;
    const t: GameState = structuredClone(s);
    getAction('scholarship').apply(t, new Rng(1));
    const becado = t.players.find((p) => p.feeStatus === 'beca_total' && s.players.find((q) => q.id === p.id)!.feeStatus !== 'beca_total')!;
    // El que ya tenía media beca lo dice (dic 2026).
    const teniaMedia = s.players.find((q) => q.id === becado.id)!.feeStatus === 'beca_parcial';
    expect(linea).toBe(`Sería para ${becado.name}${teniaMedia ? ': de media beca a beca total' : ''}`);
  });

  it('la gorra nombra a los que deben, y sin deudores no dice nada', () => {
    const s = partidaNueva(6);
    for (const p of s.players) p.feeStatus = 'pagada';
    expect(getAction('collect').objetivo!(s)).toBeUndefined();
    s.players[0].feeStatus = 'pendiente';
    expect(getAction('collect').objetivo!(s)).toBe(`Deben: ${s.players[0].name}`);
  });
});

describe('la banda lleva el artículo que corresponde (nov 2026)', () => {
  it('"del" con apodo ("del Chino") y "de" con apellido ("de Acosta"), nunca al revés', () => {
    let bandas = 0;
    for (let seed = 1; seed <= 30; seed++) {
      let s = partidaNueva(seed);
      for (let f = 0; f < 3 && s.phase === 'planning'; f++) s = jugarFecha(s);
      const mapa = buildSocialMap(s);
      // A mitad de frase el rótulo va en minúscula: "se arrima a la mesa del asado".
      for (const x of mapa.sueltos) expect(x.text).not.toMatch(/ (a|de|con) (La|Los|Las) /);
      for (const g of mapa.groups) {
        const m = g.label.match(/^La banda (del|de) (.+)$/);
        if (!m) continue;
        bandas += 1;
        const lider = s.players.find((p) => p.name.includes(`"${m[2]}"`) || p.name.endsWith(` ${m[2]}`));
        expect(lider).toBeDefined();
        expect(m[1]).toBe(/"[^"]+"/.test(lider!.name) ? 'del' : 'de');
      }
    }
    expect(bandas).toBeGreaterThan(0);
  });
});

describe('el puente sin mesa no se contradice (nov 2026)', () => {
  it('el que tiende puente entre dos mesas sin tener la suya se nombra una sola vez, como puente', () => {
    // Visto en la T2 de una Partida directa: Chino "se sienta en cualquier mesa"
    // entre los puentes y, abajo, "saluda a todos y no se queda con nadie".
    // Se arma a mano: dos parejas íntimas (dos mesas) y uno con buena onda
    // (60) con alguien de cada una; el resto, lejos.
    const s = structuredClone(partidaNueva(1));
    const ps = s.players.filter((p) => !p.leftClub);
    const objetivo = (a: number, b: number, v: number) => {
      const base = affinity(ps[a], ps[b], {});
      s.affinityBonus[pairKey(ps[a].id, ps[b].id)] = v - base;
    };
    s.affinityBonus = {};
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) objetivo(i, j, 40);
    objetivo(0, 1, 90);
    objetivo(2, 3, 90);
    objetivo(4, 0, 60);
    objetivo(4, 2, 60);
    const map = buildSocialMap(s);
    expect(map.groups.map((g) => g.members.length)).toEqual([2, 2]);
    const puente = map.bridges.find((b) => b.p.id === ps[4].id);
    expect(puente?.text).toMatch(/^No tiene mesa fija/);
    expect(map.sueltos.some((e) => e.p.id === ps[4].id)).toBe(false);
    // Y en cualquier vestuario, nadie está a la vez entre los puentes y los sueltos.
    for (const seed of [1, 7, 42]) {
      let t = partidaNueva(seed);
      for (let i = 0; i < 3; i++) t = jugarFecha(t);
      const m = buildSocialMap(t);
      const sueltos = new Set(m.sueltos.map((e) => e.p.id));
      for (const b of m.bridges) expect(sueltos.has(b.p.id)).toBe(false);
    }
  });
});

describe('la charla baja la espuma, no cura (dic 2026)', () => {
  it('el lesionado con bronca sigue lesionado aunque la charla salga bien', () => {
    let probados = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s: GameState = { ...partidaNueva(2), week: 4 };
      const p = s.players.find((x) => !x.leftClub)!;
      p.status = 'lesionado';
      p.injuryWeeks = 3;
      p.grievance = { cause: 'minutos', level: 3, hits: 9, season: s.seasonNumber, sinceWeek: 1, lastHitWeek: 3 };
      const motivacion = p.motivation;
      getAction('talk').apply(s, new Rng(seed));
      if (p.motivation <= motivacion) continue; // la charla salió mal: no es el caso
      expect(p.status).toBe('lesionado');
      expect(p.injuryWeeks).toBe(3);
      probados++;
    }
    expect(probados).toBeGreaterThan(0);
  });
});

describe('la charla dice por qué todavía no (dic 2026)', () => {
  it('con bronca recién empezada, no dice "No hay jugadores molestos": nombra a quién y cuándo sirve', () => {
    const s: GameState = { ...partidaNueva(3), week: 3 };
    for (const x of s.players) x.grievance = undefined;
    for (const x of s.players) if (x.status === 'molesto' || x.status === 'al_borde') x.status = 'disponible';
    expect(getAction('talk').available(s)).toEqual({ ok: false, reason: 'No hay jugadores molestos' });
    const p = s.players.find((x) => !x.leftClub)!;
    p.grievance = { cause: 'minutos', level: 1, hits: 1, season: s.seasonNumber, sinceWeek: 2, lastHitWeek: 2 };
    const r = getAction('talk').available(s);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Nadie caliente todavía');
    expect(r.detalle).toContain(p.name);
    expect(r.detalle).toMatch(/mastica bronca, todavía tibia: si lo que le molesta se repite, se calienta/);
    // Cuando se calienta, la charla se habilita y va con él.
    p.grievance.level = 2;
    expect(getAction('talk').available(s).ok).toBe(true);
    expect(getAction('talk').objetivo?.(s)).toContain(p.name);
  });
});

describe('nadie repite su frase en la temporada (dic 2026)', () => {
  it('en cinco temporadas, las frases repetidas por el mismo jugador son la excepción', () => {
    let repetidas = 0;
    let frases = 0;
    for (let seed = 1; seed <= 5; seed++) {
      let s = partidaNueva(seed);
      let guard = 0;
      while (s.phase !== 'seasonEnd' && s.phase !== 'gameOver' && guard++ < 30) s = jugarFecha(s);
      const dichas = new Map<string, number>();
      for (const m of s.history) {
        for (const x of m.moods ?? []) {
          const k = `${x.playerId}|${x.text}`;
          dichas.set(k, (dichas.get(k) ?? 0) + 1);
          frases++;
        }
      }
      for (const n of dichas.values()) repetidas += n - 1;
    }
    // Antes de recordar lo dicho, eran unas quince por temporada (75 en cinco).
    expect(frases).toBeGreaterThan(200);
    expect(repetidas).toBeLessThanOrEqual(10);
  });
});

describe('el vestuario del informe no repite su festejo (dic 2026)', () => {
  it('las frases con variantes (el festejo, el aplauso a la figura, la bronca del competitivo) no se repiten hasta agotarlas', () => {
    // Plantillas sin el nombre: "Batista propuso unas birras…" salía cuatro veces en diez partidos.
    const PLANTILLAS = [
      /organizó unas pizzas post partido/,
      /armó la juntada en la cantina/,
      /propuso unas birras en el bar de la esquina/,
      /despidió a .* con aplausos: partidazo/,
      /lo recibieron aplaudiendo: partidazo/,
      /"¡Que hable, que hable!"/,
      /pateó un bolso/,
      /con la toalla en la cabeza/,
      /se fue sin bañarse y sin saludar/,
      /manotazo a la puerta del locker/,
      /^Ganada en la hora/,
      /^Ganada en la última/,
      /^En la hora y con el corazón en la boca/,
    ];
    // Cada grupo tiene tres o cuatro variantes: hasta agotarlas, ninguna se repite.
    const GRUPOS = [[0, 1, 2], [3, 4, 5], [6, 7, 8, 9], [10, 11, 12]];
    let vistas = 0;
    for (let seed = 1; seed <= 6; seed++) {
      let s = partidaNueva(seed);
      let guard = 0;
      while (s.phase !== 'seasonEnd' && s.phase !== 'gameOver' && guard++ < 30) s = jugarFecha(s);
      const usos = PLANTILLAS.map(() => 0);
      for (const m of s.history) for (const linea of m.lockerRoom) PLANTILLAS.forEach((re, i) => { if (re.test(linea)) usos[i] += 1; });
      for (const g of GRUPOS) {
        const total = g.reduce((t, i) => t + usos[i], 0);
        vistas += total;
        // Con `total` apariciones y `g.length` variantes, ninguna sale más de ceil(total / variantes) veces.
        for (const i of g) expect(usos[i], `semilla ${seed}, ${PLANTILLAS[i]}`).toBeLessThanOrEqual(Math.ceil(total / g.length));
      }
    }
    expect(vistas).toBeGreaterThan(10);
  });
});

describe('la ronda la paga uno solo (dic 2026)', () => {
  it('en el mismo vestuario, una sola frase de pagar la ronda', async () => {
    // Informe de la fecha 8 de una T4: la figura "me van a hacer pagar la
    // ronda", Núñez "¡La ronda la pago yo!, no acepto discusión" y Viera "la
    // próxima ronda la pago yo".
    const { buildMoods } = await import('../src/game/emotions');
    const base = partidaNueva(7).players;
    let conRonda = 0;
    for (let salt = 0; salt < 60; salt++) {
      const plantel = base.slice(0, 8).map((p, i) => ({ ...p, id: `${p.id}-${salt}-${i}`, personality: 'social' as const, expectedRole: 'suplente' as const }));
      const moods = buildMoods(plantel, (p) => ({
        won: true,
        margin: 8,
        minutes: 30,
        rating: 9,
        mvp: p.id === plantel[0].id,
        inSquad: true,
        promisedMinutes: false,
        bigGame: false,
      }), salt);
      const ronda = moods.filter((m) => /\bronda\b/i.test(m.text));
      expect(ronda.length, ronda.map((m) => m.text).join(' / ')).toBeLessThanOrEqual(1);
      if (ronda.length) conRonda++;
    }
    // La frase sigue existiendo: sólo no se repite el tema.
    expect(conRonda).toBeGreaterThan(0);
  });
});

describe('el que no entra en el grupo no sale igual dos veces (dic 2026)', () => {
  it('con el mismo jugador, la noticia cambia de una vez a la otra', () => {
    // Medido en 24 temporadas: "Nico Sanguinetti no termina de entrar en el
    // grupo: llega, entrena y se va…" salía tres veces igual en una temporada.
    // Dic 2026: con el fixture de cada partida (P1-17), la semilla 15 ya no da
    // dos noticias del grupo; se buscan temporadas que tengan dos o más.
    let conVarias = 0;
    for (let seed = 1; seed <= 30 && conVarias < 2; seed++) {
      const fin = jugarTemporada({ ...partidaNueva(seed), club: { ...partidaNueva(seed).club, money: 5000 } });
      const grupo = fin.news.map((n) => n.text).filter((t) => /no termina de entrar en el grupo|sigue afuera del grupo|solo en un rincón del vestuario/.test(t));
      if (grupo.length > 1) conVarias++;
      expect(new Set(grupo).size).toBe(grupo.length);
    }
    expect(conVarias).toBeGreaterThan(0);
  });
});

describe('la ficha no repite el mismo renglón en la temporada (dic 2026)', () => {
  it('ni "se le pasó la bronca… fueron hechos" ni el festejo post victoria salen iguales mientras queden otros', async () => {
    // Auditoría de seis partidas × cuatro temporadas: "Se le pasó la bronca
    // por los minutos: esta vez fueron hechos, no charla." y "Armó el
    // festejo post victoria para todo el grupo." se repetían en la ficha.
    const { closePreseason, startPreseason, startSeasonFromPreseason } = await import('../src/game/preseason');
    const FAMILIAS = [/fueron hechos, no charla|Con hechos y no con charla|lo que vio en la cancha le alcanzó/, /pizzas post partido para todo|juntada en la cantina después de la victoria|birras en el bar de la esquina después de ganar/];
    let vistos = 0;
    for (const seed of [11, 15]) {
      let s = partidaNueva(seed);
      for (let t = 0; t < 3; t++) {
        s = jugarTemporada({ ...s, club: { ...s.club, money: 5000 } });
        if (s.phase !== 'seasonEnd') break;
        for (const p of s.players) {
          for (const f of FAMILIAS) {
            const de = p.timeline.filter((e) => e.season === s.seasonNumber && f.test(e.text)).map((e) => e.text);
            vistos += de.length;
            const veces = new Map<string, number>();
            for (const x of de) veces.set(x, (veces.get(x) ?? 0) + 1);
            expect(Math.max(0, ...veces.values()), `${p.name}: ${de.join(' | ')}`).toBeLessThanOrEqual(Math.ceil(de.length / 3));
          }
        }
        if (t < 2) s = startSeasonFromPreseason(closePreseason(startPreseason(s)));
      }
    }
    expect(vistos).toBeGreaterThan(0);
  }, 60000);
});

describe('siguienteEnLaFicha (dic 2026)', () => {
  it('da el renglón que sigue a los que el jugador ya tiene esa temporada', async () => {
    const { siguienteEnLaFicha } = await import('../src/game/mood');
    const p = partidaNueva(3).players[0];
    const v = ['Uno.', 'Dos.', 'Tres.'];
    const con = (textos: string[], season = 1) => ({ ...p, timeline: textos.map((text) => ({ season, week: 1, kind: 'hito' as const, text })) });
    expect(siguienteEnLaFicha(con([]), 1, v)).toBe('Uno.');
    expect(siguienteEnLaFicha(con(['Uno.']), 1, v)).toBe('Dos.');
    expect(siguienteEnLaFicha(con(['Uno.', 'Dos.']), 1, v)).toBe('Tres.');
    expect(siguienteEnLaFicha(con(['Uno.', 'Dos.', 'Tres.']), 1, v)).toBe('Uno.');
    // Lo de otra temporada no cuenta.
    expect(siguienteEnLaFicha(con(['Uno.'], 1), 2, v)).toBe('Uno.');
  });
});
