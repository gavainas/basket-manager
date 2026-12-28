import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { DIVISION_SEEDS, WORLD_DIVISION_IDS } from '../src/data/worldData';
import type { GameState } from '../src/game/types';
import { jugarFecha, jugarPartidoEntero, partidaNueva, paso } from './jugar';
import { createNewGame, SAVE_VERSION } from '../src/game/week';
import { salidasDeLaTemporada } from '../src/game/timeline';
import {
  backupInfo,
  backupSave,
  clearSave,
  exportFileName,
  exportSave,
  importSave,
  loadGame,
  migrarNoticia,
  readSave,
  restoreBackup,
  saveGame,
  saveStatus,
} from '../src/persistence/storage';

/** Un localStorage de mentira: el motor no lo tiene y los tests corren en Node. */
const store = new Map<string, string>();
const fakeStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  get length() {
    return store.size;
  },
};
(globalThis as unknown as { localStorage: typeof fakeStorage }).localStorage = fakeStorage;

const KEY = 'basket-manager-save-v1';

describe('guardar y cargar', () => {
  beforeEach(() => store.clear());

  it('sin partida guardada no hay nada que continuar', () => {
    expect(saveStatus()).toBe('none');
    expect(loadGame()).toBeNull();
  });

  it('lo que se guarda es lo que se carga', () => {
    const s = createNewGame(123);
    expect(saveGame(s)).toBe('ok');
    expect(saveStatus()).toBe('ok');
    expect(loadGame()).toEqual(s);
    clearSave();
    expect(saveStatus()).toBe('none');
  });

  it('un save de una versión más nueva que esta build se declara futuro, no se pisa', () => {
    const s = { ...createNewGame(123), saveVersion: SAVE_VERSION + 1 };
    store.set(KEY, JSON.stringify(s));
    expect(loadGame()).toBeNull();
    expect(saveStatus()).toBe('future');
    expect(store.get(KEY)).toBe(JSON.stringify(s));
  });

  it('un save de antes de lo que se sabe migrar se declara viejo', () => {
    store.set(KEY, JSON.stringify({ ...createNewGame(123), saveVersion: 1 }));
    expect(loadGame()).toBeNull();
    expect(saveStatus()).toBe('old');
  });

  it('un save roto no tira el juego abajo y se declara roto', () => {
    store.set(KEY, '{esto no es json');
    expect(loadGame()).toBeNull();
    expect(saveStatus()).toBe('broken');
    for (const raro of ['null', '[]', '42', '{"saveVersion":"x"}', `{"saveVersion":${SAVE_VERSION}}`]) {
      store.set(KEY, raro);
      expect(saveStatus(), raro).toBe('broken');
    }
  });

  it('un save de antes de la planilla del rival carga igual: el informe viejo no la tiene y no rompe', () => {
    // sep 2026: `MatchResult.rivalBox` es opcional justamente para esto. Un
    // informe guardado antes no la trae, y lo que la usa (el informe, los
    // Rankings, la ficha del rival) tiene que aguantarlo sin migración.
    const s = createNewGame(555);
    s.history = [
      {
        week: 1,
        rivalId: 'r1',
        rivalName: 'Unión Vecinal',
        scoreFor: 70,
        scoreAgainst: 60,
        quarters: [],
        highlights: [],
        won: true,
        forfeit: false,
        mvpId: null,
        mvpName: null,
        summary: '',
        reasons: [],
        lockerRoom: [],
        effects: [],
        box: [],
      },
    ];
    s.lastMatch = s.history[0];
    expect(saveGame(s)).toBe('ok');

    const cargado = loadGame();
    expect(cargado).not.toBeNull();
    expect(cargado!.lastMatch!.rivalBox).toBeUndefined();
    // Así lo leen las pantallas: sin planilla del rival, lista vacía.
    expect(cargado!.lastMatch!.rivalBox ?? []).toEqual([]);
    expect(cargado!.history.flatMap((m) => m.rivalBox ?? [])).toEqual([]);
  });

  it('un save de antes de la pirámide (v21) migra hasta la versión actual con el mundo entero', () => {
    const viejo = createNewGame(321) as unknown as Record<string, unknown>;
    viejo.saveVersion = 21;
    delete viejo.worldDivisions;
    delete viejo.heldDivisionIds;
    for (const p of viejo.players as Record<string, unknown>[]) {
      delete p.grievance;
      // La basura de punto flotante que limpiaba la v23.
      p.physical = 77.96101502049714;
    }
    store.set(KEY, JSON.stringify(viejo));

    const s = loadGame();
    expect(s).not.toBeNull();
    expect(s!.saveVersion).toBe(SAVE_VERSION);
    expect(s!.heldDivisionIds).toEqual([]);
    expect(s!.players.every((p) => p.grievance === null)).toBe(true);
    expect(s!.players.every((p) => Number.isInteger(p.physical))).toBe(true);
    for (const id of WORLD_DIVISION_IDS) {
      if (id === s!.divisionId) expect(s!.worldDivisions[id]).toBeUndefined();
      else expect(Array.isArray(s!.worldDivisions[id])).toBe(true);
    }
    expect(s!.world.clubs.length).toBeGreaterThan(0);
  });

  it('migrar deja el original en el respaldo, y el respaldo se puede recuperar', () => {
    const viejo = createNewGame(321) as unknown as Record<string, unknown>;
    viejo.saveVersion = 21;
    const original = JSON.stringify(viejo);
    store.set(KEY, original);

    const s = loadGame();
    expect(s!.saveVersion).toBe(SAVE_VERSION);
    const info = backupInfo();
    expect(info?.motivo).toBe('migracion');
    expect(info?.status).toBe('ok');
    expect(JSON.parse(store.get(`${KEY}-backup`)!).save).toBe(original);

    // Se juega: el guardado automático pisa el original, el respaldo sigue.
    saveGame(s!);
    expect(loadGame()).not.toBeNull();
    expect(JSON.parse(store.get(`${KEY}-backup`)!).save).toBe(original);
  });

  it('un save al día no genera respaldo al cargarse', () => {
    saveGame(createNewGame(5));
    loadGame();
    expect(backupInfo()).toBeNull();
  });

  it('borrar y empezar otra dejan el respaldo; recuperarlo intercambia los casilleros', () => {
    const a = createNewGame(1);
    a.club.name = 'Club A';
    saveGame(a);
    clearSave();
    expect(saveStatus()).toBe('none');
    expect(backupInfo()?.motivo).toBe('borrado');
    expect(backupInfo()?.state?.club.name).toBe('Club A');

    expect(restoreBackup()).toBe(true);
    expect(loadGame()?.club.name).toBe('Club A');
    // No había nada guardado: el respaldo queda vacío.
    expect(backupInfo()).toBeNull();

    const b = createNewGame(2);
    b.club.name = 'Club B';
    backupSave('nueva');
    saveGame(b);
    expect(backupInfo()?.motivo).toBe('nueva');
    expect(restoreBackup()).toBe(true);
    expect(loadGame()?.club.name).toBe('Club A');
    // La que se pisó al recuperar queda en el respaldo: se puede volver.
    expect(backupInfo()?.motivo).toBe('recuperacion');
    expect(backupInfo()?.state?.club.name).toBe('Club B');
  });

  it('el respaldo guarda también un save ilegible, tal cual', () => {
    store.set(KEY, '{roto');
    backupSave('nueva');
    expect(backupInfo()?.status).toBe('broken');
    expect(restoreBackup()).toBe(false);
    expect(store.get(KEY)).toBe('{roto');
  });

  it('ida y vuelta por archivo: exportar, importar y seguir igual', () => {
    const s = createNewGame(77);
    saveGame(s);
    const texto = exportSave()!;
    clearSave();
    store.clear();

    const r = importSave(texto);
    expect(r.ok).toBe(true);
    expect(loadGame()).toEqual(s);
    expect(backupInfo()).toBeNull();
  });

  it('importar sobre una partida la deja en el respaldo; un archivo malo no toca nada', () => {
    const a = createNewGame(3);
    saveGame(a);
    const antes = store.get(KEY);

    expect(importSave('no es json')).toEqual({ ok: false, problem: 'broken' });
    expect(importSave(JSON.stringify({ ...a, saveVersion: SAVE_VERSION + 3 }))).toEqual({ ok: false, problem: 'future' });
    expect(importSave(JSON.stringify({ ...a, saveVersion: 1 }))).toEqual({ ok: false, problem: 'old' });
    expect(store.get(KEY)).toBe(antes);
    expect(backupInfo()).toBeNull();

    const b = createNewGame(4);
    expect(importSave(JSON.stringify(b)).ok).toBe(true);
    expect(loadGame()).toEqual(b);
    expect(backupInfo()?.motivo).toBe('importacion');
    expect(backupInfo()?.state).toEqual(a);
  });

  it('un archivo viejo se importa migrado', () => {
    const viejo = createNewGame(9) as unknown as Record<string, unknown>;
    viejo.saveVersion = 21;
    const r = importSave(JSON.stringify(viejo));
    expect(r.ok).toBe(true);
    expect(JSON.parse(store.get(KEY)!).saveVersion).toBe(SAVE_VERSION);
  });

  it('el nombre del archivo exportado es legible y sin caracteres raros', () => {
    const s = createNewGame(1);
    s.club.name = 'Atlético Ñandú & Cía.';
    s.seasonNumber = 3;
    expect(exportFileName(s, new Date('2026-12-08T10:00:00Z'))).toBe('basket-manager-atletico-nandu-cia-t3-2026-12-08.json');
    expect(exportFileName(null, new Date('2026-12-08T10:00:00Z'))).toBe('basket-manager-2026-12-08.json');
  });

  it('sin espacio, la partida en curso le gana al respaldo', () => {
    const a = createNewGame(1);
    saveGame(a);
    backupSave('nueva');
    // Un storage que se llena: con el respaldo adentro no entra el save nuevo.
    const original = fakeStorage.setItem;
    fakeStorage.setItem = (k: string, v: string) => {
      if (k === KEY && store.has(`${KEY}-backup`)) throw new Error('QuotaExceededError');
      original(k, v);
    };
    try {
      const b = createNewGame(2);
      // Guarda, pero avisa que soltó el respaldo (antes lo hacía en silencio).
      expect(saveGame(b)).toBe('sinRespaldo');
      expect(loadGame()).toEqual(b);
      expect(backupInfo()).toBeNull();
    } finally {
      fakeStorage.setItem = original;
    }
  });

  it('si suelta el respaldo y aun así no entra, lo dice (revisión del 20/12)', () => {
    const a = createNewGame(1);
    saveGame(a);
    backupSave('nueva');
    expect(backupInfo()).not.toBeNull();
    const original = fakeStorage.setItem;
    fakeStorage.setItem = (k: string, v: string) => {
      if (k === KEY) throw new Error('QuotaExceededError');
      original(k, v);
    };
    try {
      expect(saveGame(createNewGame(2))).toBe('falloSinRespaldo');
      expect(backupInfo()).toBeNull();
      expect(loadGame()).toEqual(a);
    } finally {
      fakeStorage.setItem = original;
    }
    // Sin respaldo de entrada, el fallo es un fallo a secas.
    fakeStorage.setItem = (k: string, v: string) => {
      if (k === KEY) throw new Error('QuotaExceededError');
      original(k, v);
    };
    try {
      expect(saveGame(createNewGame(3))).toBe('fallo');
    } finally {
      fakeStorage.setItem = original;
    }
  });

  it('importar con el storage lleno no suelta el respaldo: falla y deja todo como estaba', () => {
    const a = createNewGame(1);
    saveGame(a);
    const antes = store.get(KEY);
    const original = fakeStorage.setItem;
    fakeStorage.setItem = (k: string, v: string) => {
      if (k === KEY) throw new Error('QuotaExceededError');
      original(k, v);
    };
    try {
      expect(importSave(JSON.stringify(createNewGame(2)))).toEqual({ ok: false, problem: 'storage' });
      expect(store.get(KEY)).toBe(antes);
      expect(backupInfo()?.state).toEqual(a);
    } finally {
      fakeStorage.setItem = original;
    }
  });

  /** Un storage donde escribir en `clave` falla mientras `falla()` diga que sí. */
  function conEscrituraRota(clave: string, falla: () => boolean, fn: () => void): void {
    const original = fakeStorage.setItem;
    fakeStorage.setItem = (k: string, v: string) => {
      if (k === clave && falla()) throw new Error('QuotaExceededError');
      original(k, v);
    };
    try {
      fn();
    } finally {
      fakeStorage.setItem = original;
    }
  }

  it('borrar sin poder dejar el respaldo no borra; con sinRespaldo, sí (dic 2026)', () => {
    const a = createNewGame(1);
    saveGame(a);
    const antes = store.get(KEY);
    conEscrituraRota(`${KEY}-backup`, () => true, () => {
      expect(clearSave()).toBe(false);
      expect(store.get(KEY)).toBe(antes);
      expect(backupInfo()).toBeNull();
      expect(clearSave({ sinRespaldo: true })).toBe(true);
      expect(saveStatus()).toBe('none');
    });
  });

  it('empezar otra sin poder dejar el respaldo lo dice (backupSave devuelve false)', () => {
    saveGame(createNewGame(1));
    conEscrituraRota(`${KEY}-backup`, () => true, () => {
      expect(backupSave('nueva')).toBe(false);
    });
  });

  it('recuperar el respaldo no pierde la partida de ahora si una escritura falla (dic 2026)', () => {
    const a = createNewGame(1);
    a.club.name = 'Club A';
    const b = createNewGame(2);
    b.club.name = 'Club B';
    saveGame(a);
    backupSave('nueva');
    saveGame(b);
    const casillero = store.get(KEY);
    const respaldo = store.get(`${KEY}-backup`);
    // Falla la escritura de la partida recuperada.
    conEscrituraRota(KEY, () => true, () => {
      expect(restoreBackup()).toBe(false);
    });
    expect(store.get(KEY)).toBe(casillero);
    expect(store.get(`${KEY}-backup`)).toBe(respaldo);
    // Falla la escritura del respaldo (la de ahora no entra): no se pisa nada.
    conEscrituraRota(`${KEY}-backup`, () => true, () => {
      expect(restoreBackup()).toBe(false);
    });
    expect(loadGame()?.club.name).toBe('Club B');
    expect(backupInfo()?.state?.club.name).toBe('Club A');
    // Sin fallas, intercambia.
    expect(restoreBackup()).toBe(true);
    expect(loadGame()?.club.name).toBe('Club A');
    expect(backupInfo()?.state?.club.name).toBe('Club B');
  });

  it('readSave no toca el storage', () => {
    const s = createNewGame(8);
    const r = readSave(JSON.stringify(s));
    expect(r.ok && r.migratedFrom).toBe(null);
    expect(store.size).toBe(0);
  });
});

describe('los saves de v20 en adelante migran y se juegan (dic 2026)', () => {
  /**
   * Un save "de época": la partida de hoy llevada a la forma que tenía en esa
   * versión (sin los campos que se agregaron después), con lo que la migración
   * tiene que reconstruir. v20 a v23 se soportan en cualquier opción de D-06.
   */
  function saveDeVersion(v: 20 | 21 | 22 | 23): Record<string, unknown> {
    const s = jugarFecha(partidaNueva(55)) as unknown as Record<string, unknown>;
    s.saveVersion = v;
    // v24: la pirámide. Antes había una sola "otra" divisional y el lugar guardado era una foto.
    delete s.worldDivisions;
    delete s.heldDivisionIds;
    s.otherDivisionTeams = DIVISION_SEEDS['dv_lu_a'].map((t) => ({ ...t }));
    s.heldDivision = null;
    if (v <= 22) {
      // v23 limpió la basura de punto flotante.
      for (const p of s.players as Record<string, unknown>[]) p.physical = (p.physical as number) + 0.30000000000000004;
    }
    if (v <= 21) for (const p of s.players as Record<string, unknown>[]) delete p.grievance;
    return s;
  }

  for (const v of [20, 21, 22, 23] as const) {
    it(`v${v}: migra a la versión actual con respaldo, y se juega una fecha`, () => {
      store.clear();
      const viejo = saveDeVersion(v);
      store.set(KEY, JSON.stringify(viejo));
      expect(saveStatus()).toBe('ok');
      const s = loadGame()!;
      expect(s.saveVersion).toBe(SAVE_VERSION);
      expect(backupInfo()?.motivo).toBe('migracion');
      expect(s.players.every((p) => Number.isInteger(p.physical))).toBe(true);
      // La queja es opcional; desde v21 la migración la deja en null si no estaba.
      if (v <= 21) expect(s.players.every((p) => p.grievance === null)).toBe(true);
      for (const id of WORLD_DIVISION_IDS) {
        if (id !== s.divisionId) expect(Array.isArray(s.worldDivisions[id])).toBe(true);
      }
      // Y se sigue jugando: una fecha entera por el reducer.
      const despues = jugarFecha(paso(null as unknown as GameState, { type: 'LOAD', state: s }));
      expect(despues.week).toBe(s.week + 1);
      expect(JSON.stringify(despues)).not.toMatch(/NaN|undefined/);
    });
  }
});

describe('v24 → v25: el tipo de la noticia viaja como dato (P1-12, dic 2026)', () => {
  it('las noticias guardadas pierden el emoji del principio y lo guardan en `tipo`', () => {
    expect(migrarNoticia({ week: 2, text: '📰 Batacazo de la fecha: A bajó a B.', tone: 'neutral' })).toEqual({
      week: 2,
      text: 'Batacazo de la fecha: A bajó a B.',
      tone: 'neutral',
      tipo: 'liga',
    });
    expect(migrarNoticia({ week: 3, text: '💬 La previa, en los grupos: X tiró "y".', tone: 'neutral' }).tipo).toBe('grupos');
    expect(migrarNoticia({ week: 4, text: '📅 Hay recital: el sábado no viene nadie.', tone: 'neutral' })).toMatchObject({ text: 'Hay recital: el sábado no viene nadie.', tipo: 'barrio' });
    // Las de la apuesta no tenían ícono: pierden el emoji y quedan sin tipo.
    const apuesta = migrarNoticia({ week: 5, text: '🍖 La apuesta se cobra: C paga el asado.', tone: 'good' });
    expect(apuesta).toEqual({ week: 5, text: 'La apuesta se cobra: C paga el asado.', tone: 'good' });
    // Las del club (sin emoji) quedan igual.
    const club = { week: 1, text: 'Se sumó Juan Pérez (Base) al plantel.', tone: 'good' as const };
    expect(migrarNoticia(club)).toBe(club);
  });

  it('un save v24 con noticias de antes carga en la versión actual y sin emojis adelante', () => {
    let s = partidaNueva(31);
    for (let i = 0; i < 3 && s.phase === 'planning'; i++) s = jugarFecha(s);
    const viejo = JSON.parse(JSON.stringify(s)) as GameState;
    viejo.saveVersion = 24;
    viejo.news = [
      { week: 3, text: '📰 Paliza en la fecha: A aplastó 90-60 a B.', tone: 'neutral' },
      { week: 2, text: '💬 Nico (Unión) le escribió a Silva: "vamos".', tone: 'neutral' },
      ...viejo.news.map((n) => ({ week: n.week, text: n.text, tone: n.tone })),
    ];
    const r = readSave(JSON.stringify(viejo));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    expect(r.migratedFrom).toBe(24);
    expect(r.state.news[0]).toMatchObject({ text: 'Paliza en la fecha: A aplastó 90-60 a B.', tipo: 'liga' });
    expect(r.state.news[1]).toMatchObject({ tipo: 'grupos' });
    expect(r.state.news.some((n) => /^\p{Extended_Pictographic}/u.test(n.text))).toBe(false);
  });
});

describe('v25 → v26: las notas del partido con su tipo como dato (P1-12, dic 2026)', () => {
  it('las notas, las consecuencias y los momentos clave guardados pierden el emoji y ganan su tipo', () => {
    let s = partidaNueva(32);
    s = jugarFecha(s);
    const viejo = JSON.parse(JSON.stringify(s)) as GameState & { live: unknown };
    viejo.saveVersion = 25;
    viejo.lastMatch = {
      ...viejo.lastMatch!,
      effects: ['🚑 Viera salió lesionado: 2 semanas de baja.', '🟥 Silva se fue expulsado (cinco faltas).', 'El grupo salió fortalecido.'],
      highlights: ['3er cuarto: 🚑 Viera sintió un tirón. Entra Lemos en su lugar.', 'La previa: 🔥 Nos ganaron las dos veces.', '1er cuarto: Diez arriba.'],
    };
    viejo.live = {
      quarters: [{ notes: ['📋 Pizarra: salimos a presionar.', '⏱ Minuto pedido: el equipo se junta.'], tramos: [{ notes: ['🛡 Unión pasa a marcar hombre.'] }] }],
      pendingSubNotes: ['🕘 Llegó Tato para el segundo tiempo: ya está para entrar.'],
      previa: ['Dirige Cacho Ferreira: casero.'],
    };
    const r = readSave(JSON.stringify(viejo));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    expect(r.state.lastMatch!.effects).toEqual([
      { texto: 'Viera salió lesionado: 2 semanas de baja.', tipo: 'lesion' },
      { texto: 'Silva se fue expulsado (cinco faltas).', tipo: 'roja' },
      'El grupo salió fortalecido.',
    ]);
    expect(r.state.lastMatch!.highlights).toEqual([
      { texto: '3er cuarto: Viera sintió un tirón. Entra Lemos en su lugar.', tipo: 'lesion' },
      { texto: 'La previa: Nos ganaron las dos veces.', tipo: 'rivalidad' },
      '1er cuarto: Diez arriba.',
    ]);
    const live = r.state.live as unknown as { quarters: { notes: unknown[]; tramos: { notes: unknown[] }[] }[]; pendingSubNotes: unknown[]; previa: unknown[] };
    expect(live.quarters[0].notes).toEqual([{ texto: 'Pizarra: salimos a presionar.', tipo: 'pizarra' }, 'Minuto pedido: el equipo se junta.']);
    expect(live.quarters[0].tramos[0].notes).toEqual([{ texto: 'Unión pasa a marcar hombre.', tipo: 'defensa' }]);
    expect(live.pendingSubNotes).toEqual([{ texto: 'Llegó Tato para el segundo tiempo: ya está para entrar.', tipo: 'llegada' }]);
    expect(live.previa).toEqual(['Dirige Cacho Ferreira: casero.']);
  });
});

describe('v26 → v27: las salidas sin marca de los saves viejos (revisión del 20/12)', () => {
  it('el que no siguió en la pretemporada no cuenta como ido con la temporada en juego', () => {
    let s = partidaNueva(33);
    for (let i = 0; i < 3 && s.phase === 'planning'; i++) s = jugarFecha(s);
    const viejo = JSON.parse(JSON.stringify(s)) as GameState;
    viejo.saveVersion = 26;
    const N = viejo.seasonNumber;
    const [a, b, c, d] = viejo.players.filter((p) => !p.leftClub);
    for (const p of [a, b, c, d]) {
      p.leftClub = true;
      delete p.salida;
    }
    // A: jugó la temporada pasada y no siguió en esta pretemporada.
    a.matchLog = a.matchLog.map((m) => ({ ...m, season: N - 1 }));
    a.timeline = [];
    // B: se fue hace dos temporadas.
    b.matchLog = b.matchLog.map((m) => ({ ...m, season: N - 2 }));
    b.timeline = [];
    // C: abandonó en la fecha 2 (lo dice la crónica), sin partidos esta temporada.
    c.matchLog = [];
    c.timeline = [];
    viejo.news.unshift({ week: 2, text: `${c.name} abandonó el club. "Esto ya no es para mí", dejó dicho.`, tone: 'bad' });
    // D: jugó esta temporada y no hay noticia: se fue con la temporada en juego.
    const r = readSave(JSON.stringify(viejo));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    const por = (id: string) => r.state.players.find((p) => p.id === id)!.salida;
    expect(por(a.id)).toEqual({ season: N, week: 0, como: 'no_siguio' });
    expect(por(b.id)).toEqual({ season: N - 1, week: 0, como: 'no_siguio' });
    expect(por(c.id)).toEqual({ season: N, week: 2, como: 'se_fue' });
    expect(por(d.id)?.como).toBe('se_fue');
    expect(por(d.id)?.season).toBe(N);
    const sal = salidasDeLaTemporada(r.state);
    expect(sal.noSiguieron.map((p) => p.id)).toEqual([a.id]);
    expect(sal.seFueron.map((p) => p.id).sort()).toEqual([c.id, d.id].sort());
  });
});

describe('un save v24 de verdad, armado con el código de la v24 (checklist §9)', () => {
  /**
   * `tests/saves/v24-partido.json` no es la partida de hoy con la versión
   * cambiada: lo escribió el código del commit que publicó la v24 (89b9cd7,
   * agosto de 2026), en el descanso del partido de la fecha 4. Cómo se armó,
   * en `tests/saves/armar-v24.cjs`.
   */
  const crudo = readFileSync(join(__dirname, 'saves', 'v24-partido.json'), 'utf8');

  it('es de la v24 y quedó en pleno partido', () => {
    const viejo = JSON.parse(crudo) as Record<string, unknown> & { live: { quarters: unknown[]; finished: boolean } };
    expect(viejo.saveVersion).toBe(24);
    expect(viejo.phase).toBe('match');
    expect(viejo.live.quarters).toHaveLength(2);
    expect(viejo.live.finished).toBe(false);
  });

  it('"Continuar" lo carga en la versión actual, con respaldo, y vuelve a guardarse igual', () => {
    store.clear();
    store.set(KEY, crudo);
    expect(saveStatus()).toBe('ok');
    const s = loadGame()!;
    expect(s.saveVersion).toBe(SAVE_VERSION);
    expect(backupInfo()?.motivo).toBe('migracion');
    expect(s.phase).toBe('match');
    expect(s.live?.quarters).toHaveLength(2);
    // Lo que se guarda después ya no migra.
    const r = readSave(JSON.stringify(s));
    expect(r.ok && r.migratedFrom).toBe(null);
    // Las noticias y las notas del partido perdieron el emoji del principio (v25 y v26).
    const conEmoji = (t: unknown) => /^\p{Extended_Pictographic}/u.test(typeof t === 'string' ? t : ((t as { texto?: string })?.texto ?? ''));
    expect(s.news.some((n) => conEmoji(n.text))).toBe(false);
    expect(s.live!.quarters.flatMap((q) => q.notes).some(conEmoji)).toBe(false);
    for (const id of WORLD_DIVISION_IDS) {
      if (id !== s.divisionId) expect(Array.isArray(s.worldDivisions[id])).toBe(true);
    }
  });

  it('se termina el partido a medio jugar y se juega la fecha siguiente entera', () => {
    store.clear();
    store.set(KEY, crudo);
    let s = paso(null as unknown as GameState, { type: 'LOAD', state: loadGame()! });
    const fecha = s.week;
    s = jugarPartidoEntero(s);
    expect(s.live?.finished).toBe(true);
    s = paso(s, { type: 'FINISH_MATCH' });
    expect(s.phase).toBe('matchResult');
    expect(s.lastMatch?.week).toBe(fecha);
    s = paso(s, { type: 'NEXT_WEEK' });
    expect(s.week).toBe(fecha + 1);
    s = jugarFecha(s);
    expect(s.week).toBe(fecha + 2);
    expect(s.history.length).toBe(fecha + 1);
    const json = JSON.stringify(s);
    expect(json).not.toMatch(/NaN|undefined/);
    expect(saveGame(s)).toBe('ok');
    expect(loadGame()?.week).toBe(fecha + 2);
  });
});
