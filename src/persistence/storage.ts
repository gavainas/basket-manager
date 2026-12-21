import { SAVE_VERSION } from '../game/week';
import { momentoDeTextoViejo, notaDeTextoViejo } from '../game/notas';
import { appearanceFromSeed } from '../game/appearance';
import { buildCoachMarket } from '../game/coach';
import { suggestRotation } from '../game/match';
import { buildWorld } from '../game/world';
import { Rng, seedFromString as seedFrom } from '../game/rng';
import { FIRST_NAMES, LAST_NAMES } from '../data/names';
import { RIVALS } from '../data/rivals';
import { DIVISION_SEEDS, USER_DIVISION_ID } from '../data/worldData';
import { initialWorldDivisions, reslot } from '../game/pyramid';
import { rollBackground } from '../data/backgrounds';
import type { GameState, NewsItem, Rival, TipoNoticia } from '../game/types';

/**
 * Campos que existieron en saves viejos y ya no viven en GameState. Las
 * migraciones los leen desde acá para poder convertirlos sin ensuciar el tipo.
 */
interface LegacySave {
  /** Hasta v23: la única "otra" divisional del mundo. Hoy: worldDivisions. */
  otherDivisionTeams?: Rival[];
  /** Hasta v23: foto del lugar guardado. Hoy: heldDivisionIds + el mundo vivo. */
  heldDivision?: { divisionId: string; rivals: Rival[] } | null;
}

const KEY = 'basket-manager-save-v1';
/** Un solo casillero de respaldo (ver más abajo). */
const BACKUP_KEY = `${KEY}-backup`;

/**
 * Cómo salió un guardado: bien; bien pero soltando el respaldo para hacer
 * lugar (el jugador tiene que enterarse: ya no puede volver atrás); o no se
 * pudo (storage bloqueado o lleno).
 */
export type SaveOutcome = 'ok' | 'sinRespaldo' | 'fallo' | 'falloSinRespaldo';

export function saveGame(state: GameState): SaveOutcome {
  const texto = JSON.stringify(state);
  try {
    localStorage.setItem(KEY, texto);
    return 'ok';
  } catch {
    // Sin espacio: la partida en curso vale más que el respaldo. Si había uno,
    // se suelta y se prueba otra vez.
  }
  let soltado = false;
  try {
    if (localStorage.getItem(BACKUP_KEY) === null) return 'fallo';
    localStorage.removeItem(BACKUP_KEY);
    soltado = true;
    localStorage.setItem(KEY, texto);
    // Dic 2026: antes se soltaba en silencio, y "Gestionar partida" dejaba de
    // ofrecer el respaldo sin que nadie supiera por qué.
    return 'sinRespaldo';
  } catch {
    // Storage bloqueado o lleno igual: el juego sigue sin guardar. Si el
    // respaldo ya se soltó, también hay que decirlo (revisión del 20/12:
    // devolvía 'fallo' y el aviso de "Sin respaldo" no salía).
    return soltado ? 'falloSinRespaldo' : 'fallo';
  }
}

/** El primer formato que todavía se sabe migrar. Lo anterior es "viejo". */
const MIN_SAVE_VERSION = 2;

/** Por qué un guardado no se puede cargar. */
export type SaveProblem = 'old' | 'future' | 'broken';

export type ReadResult =
  | { ok: true; state: GameState; migratedFrom: number | null }
  | { ok: false; problem: SaveProblem; version: number | null };

/**
 * Lee un guardado en texto (el de localStorage o el de un archivo importado) y
 * lo deja en la versión actual. No toca el storage: es la parte pura de la
 * carga, la misma para "Continuar", para importar y para el fuzz.
 *
 * Distingue tres maneras de no poder: el save es de antes de lo que se sabe
 * migrar (viejo), de una build más nueva que esta (futuro: típicamente una
 * pestaña con la versión cacheada), o no es un guardado del juego (roto).
 */
export function readSave(raw: string): ReadResult {
  let parsed: GameState;
  try {
    parsed = JSON.parse(raw) as GameState;
  } catch {
    return { ok: false, problem: 'broken', version: null };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, problem: 'broken', version: null };
  }
  const version = (parsed as { saveVersion?: unknown }).saveVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    return { ok: false, problem: 'broken', version: null };
  }
  if (version > SAVE_VERSION) return { ok: false, problem: 'future', version };
  if (version < MIN_SAVE_VERSION) return { ok: false, problem: 'old', version };
  if (!Array.isArray(parsed.players) || !parsed.club || typeof parsed.club !== 'object' || typeof parsed.phase !== 'string') {
    return { ok: false, problem: 'broken', version };
  }
  try {
    migrate(parsed);
  } catch {
    return { ok: false, problem: 'broken', version };
  }
  if (parsed.saveVersion !== SAVE_VERSION) return { ok: false, problem: 'broken', version };
  return { ok: true, state: parsed, migratedFrom: version === SAVE_VERSION ? null : version };
}

/** Lleva un save parseado, en el lugar, hasta SAVE_VERSION. Puede tirar. */
function migrate(parsed: GameState): void {
  const legacy = parsed as unknown as LegacySave;
  // Migración liviana: v2 solo carece del palmarés.
  if (parsed.saveVersion === 2) {
    parsed.pastSeasons = parsed.pastSeasons ?? [];
    parsed.saveVersion = 3;
  }
  // v3 → v4: se agregó la rotación elegible.
  if (parsed.saveVersion === 3) {
    parsed.rotation = suggestRotation(parsed.players, parsed.starters);
    parsed.saveVersion = 4;
  }
  // v4 → v5: contadores de entrenamiento por jugador.
  if (parsed.saveVersion === 4) {
    for (const p of parsed.players) {
      p.seasonTrainings = p.seasonTrainings ?? 0;
      p.techniqueGain = p.techniqueGain ?? 0;
    }
    parsed.saveVersion = 5;
  }
  // v5 → v6: promesas y pretemporada.
  if (parsed.saveVersion === 5) {
    parsed.promises = parsed.promises ?? [];
    parsed.preseason = parsed.preseason ?? null;
    parsed.saveVersion = 6;
  }
  // v6 → v7: convocatoria, partido en vivo y estilos de los rivales.
  if (parsed.saveVersion === 6) {
    parsed.callUp = parsed.callUp ?? [];
    parsed.live = null;
    for (const r of parsed.rivals) {
      r.style = r.style ?? RIVALS.find((d) => d.id === r.id)?.style ?? 'equilibrado';
    }
    parsed.saveVersion = 7;
  }
  // v7 → v8: cambios de jugadores en el partido (el formato de live cambió).
  if (parsed.saveVersion === 7) {
    parsed.live = null;
    if (parsed.phase === 'match') parsed.phase = 'lineup';
    parsed.saveVersion = 8;
  }
  // v8 → v9: ficha personal del jugador (datos, historial y timeline).
  if (parsed.saveVersion === 8) {
    for (const p of parsed.players) {
      const rng = new Rng(seedFrom(p.id + p.name));
      const bg = rollBackground(p.position, rng);
      p.height = p.height ?? bg.height;
      p.hand = p.hand ?? bg.hand;
      p.profession = p.profession ?? bg.profession;
      p.previousTeam = p.previousTeam ?? bg.previousTeam;
      p.joinedSeason = p.joinedSeason ?? 1;
      p.matchLog = p.matchLog ?? [];
      p.timeline = p.timeline ?? [
        { season: p.joinedSeason, week: 0, kind: 'llegada', text: 'Llegó al club.' },
      ];
    }
    parsed.saveVersion = 9;
  }
  // v9 → v10: planilla de estadísticas (puntos, rebotes, asistencias).
  if (parsed.saveVersion === 9) {
    for (const p of parsed.players) {
      for (const m of p.matchLog) {
        m.points = m.points ?? 0;
        m.rebounds = m.rebounds ?? 0;
        m.assists = m.assists ?? 0;
      }
    }
    for (const r of parsed.history) r.box = r.box ?? [];
    if (parsed.lastMatch) parsed.lastMatch.box = parsed.lastMatch.box ?? [];
    if (parsed.live) {
      parsed.live.stats = parsed.live.stats ?? Object.fromEntries(
        parsed.live.squad.map((id: string) => [id, { pts: 0, reb: 0, ast: 0 }])
      );
    }
    parsed.saveVersion = 10;
  }
  // v10 → v11: historia del club (sembrada con los momentos memorables).
  if (parsed.saveVersion === 10) {
    parsed.clubTimeline =
      parsed.clubTimeline ??
      parsed.memorableMoments.map((text: string) => ({
        season: parsed.seasonNumber,
        week: 0,
        kind: 'partido',
        text,
      }));
    parsed.saveVersion = 11;
  }
  // v11 → v12: el mundo (ligas, equipos, jugadores rivales, fixture).
  if (parsed.saveVersion === 11) {
    parsed.world = buildWorld(parsed, new Rng(seedFrom(`world_${parsed.seed}`)));
    // El formato del partido en vivo cambió: si había uno a medias, vuelve al quinteto.
    parsed.live = null;
    if (parsed.phase === 'match') parsed.phase = 'lineup';
    parsed.saveVersion = 12;
  }
  // v12 → v13: playoffs (Copa de Oro / Copa de Plata).
  if (parsed.saveVersion === 12) {
    parsed.playoffs = parsed.playoffs ?? null;
    parsed.saveVersion = 13;
  }
  // v13 → v14: ficha institucional del club (fundación y prestigio).
  if (parsed.saveVersion === 13) {
    for (const c of parsed.world.clubs) {
      const rng = new Rng(seedFrom(`club_${c.id}`));
      const rival = parsed.rivals.find((r) => `cl_${r.id}` === c.id);
      c.founded = c.founded ?? (c.isUser ? 2026 - parsed.seasonNumber : 2025 + parsed.seasonNumber - rng.int(4, 45));
      c.sportPrestige =
        c.sportPrestige ??
        (c.isUser
          ? parsed.club.sportPrestige
          : Math.max(15, Math.min(90, Math.round((rival?.strength ?? 50) + rng.int(-8, 8)))));
      c.socialPrestige = c.socialPrestige ?? (c.isUser ? parsed.club.socialPrestige : rng.int(30, 80));
    }
    parsed.saveVersion = 14;
  }
  // v14 → v15: retrato persistente por jugador (congela la cara aunque el
  // generador gane variantes más adelante).
  if (parsed.saveVersion === 14) {
    for (const p of parsed.players) {
      p.appearance = p.appearance ?? appearanceFromSeed(p.id, p.age);
    }
    parsed.saveVersion = 15;
  }
  // v15 → v16: cuerpo técnico (DT y candidatos de la temporada).
  if (parsed.saveVersion === 15) {
    parsed.coach = parsed.coach ?? null;
    parsed.coachMarket = parsed.coachMarket ?? buildCoachMarket(parsed.seasonNumber, parsed.seed);
    for (const t of parsed.world.teams) {
      if (t.legacyRivalId && t.legacyRivalId !== 'club' && !t.coachName) {
        const rng = new Rng(seedFrom(`dt_${t.id}`));
        const rival = parsed.rivals.find((r) => r.id === t.legacyRivalId);
        t.coachName = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
        t.coachType = (rival?.strength ?? 50) >= 68 ? 'pago' : rng.chance(0.25) ? 'jugador' : 'honorario';
      }
    }
    parsed.saveVersion = 16;
  }
  // v16 → v17: amigo a prueba (entrena una semana antes de decidir sumarlo).
  if (parsed.saveVersion === 16) {
    parsed.trialCandidate = parsed.trialCandidate ?? null;
    parsed.saveVersion = 17;
  }
  // v17 → v18: la divisional del club pasa a ser estado (habilita ascensos/descensos).
  if (parsed.saveVersion === 17) {
    parsed.divisionId = parsed.divisionId ?? USER_DIVISION_ID;
    parsed.saveVersion = 18;
  }
  // v18 → v19: se puebla la Divisional A en el mundo (rearmar el mundo para que aparezca).
  if (parsed.saveVersion === 18) {
    parsed.world = buildWorld(parsed, new Rng(seedFrom(`world_${parsed.seed}`)));
    parsed.saveVersion = 19;
  }
  // v19 → v20: la otra divisional pasa a ser estado (persisten los ascensos/descensos).
  if (parsed.saveVersion === 19) {
    legacy.otherDivisionTeams = legacy.otherDivisionTeams ?? DIVISION_SEEDS['dv_lu_a'].map((t) => ({ ...t }));
    parsed.world = buildWorld(parsed, new Rng(seedFrom(`world_${parsed.seed}`)));
    parsed.saveVersion = 20;
  }
  // v20 → v21: las listas del cierre de pretemporada llevan id (nombres clickeables).
  if (parsed.saveVersion === 20) {
    const sum = parsed.preseason?.summary as unknown as Record<string, unknown> | null | undefined;
    if (sum && Array.isArray(sum.rosterNames)) {
      const conv = (arr: unknown) => (Array.isArray(arr) ? arr.map((label) => ({ id: '', label })) : []);
      sum.roster = conv(sum.rosterNames);
      sum.lost = conv(sum.lostNames);
      sum.signed = conv(sum.signedNames);
      sum.emergency = conv(sum.emergencyNames);
    }
    parsed.saveVersion = 21;
  }
  // v21 → v22: estado emocional unificado (la queja activa por jugador).
  // Es opcional: el plantel arranca sin quejas guardadas y las va generando
  // con lo que pase de acá en más.
  if (parsed.saveVersion === 21) {
    for (const p of parsed.players) p.grievance = p.grievance ?? null;
    parsed.saveVersion = 22;
  }
  // v22 → v23: limpiar la basura de punto flotante de los atributos 0-100.
  //
  // `clamp()` no redondeaba, y varias fuentes de cambio son fraccionarias
  // (rng.range, el desgaste por minutos). El error se acumulaba semana a semana
  // y terminaba impreso en la planilla: "77.96101502049714", "90.60000000000001".
  // Arreglado en balance.ts para lo que viene; esto limpia lo ya guardado.
  if (parsed.saveVersion === 22) {
    const ENTEROS = ['physical', 'motivation', 'commitment', 'social', 'technique', 'confidence'] as const;
    for (const p of parsed.players ?? []) {
      for (const k of ENTEROS) {
        if (typeof p[k] === 'number') p[k] = Math.round(p[k]);
      }
    }
    for (const k of ['socialClimate', 'organization', 'sportPrestige', 'socialPrestige'] as const) {
      if (typeof parsed.club?.[k] === 'number') parsed.club[k] = Math.round(parsed.club[k]);
    }
    parsed.saveVersion = 23;
  }
  // v23 → v24: la pirámide. El mundo pasa de dos divisionales a nueve, con
  // ascensos y descensos en toda la Universitaria y dos ligas nuevas.
  //
  // - `otherDivisionTeams` (la única "otra" divisional) pasa a ser una
  //   entrada más de `worldDivisions`, con los slots de esa divisional.
  // - El lugar guardado deja de ser una foto de rivales: ahora es el id de
  //   la divisional, y sus rivales viven en el mundo (siguen sin vos).
  // - Las divisionales que antes no existían entran con su composición
  //   original; el mundo se rearma para que aparezcan con equipos y tabla.
  if (parsed.saveVersion === 23) {
    const userDivisionId: string = parsed.divisionId ?? USER_DIVISION_ID;
    const divisions = initialWorldDivisions(userDivisionId);
    // La otra divisional de la Universitaria que traía el save manda sobre
    // la composición original: ahí están asentados sus ascensos previos.
    const otherId = userDivisionId === 'dv_lu_a' ? 'dv_lu_b' : 'dv_lu_a';
    if (Array.isArray(legacy.otherDivisionTeams) && legacy.otherDivisionTeams.length > 0) {
      divisions[otherId] = reslot(legacy.otherDivisionTeams, otherId, false);
    }
    // El lugar guardado (el club andaba por la plaza): sus rivales vuelven a
    // la divisional que le espera, y de ahí en más se mueven solos.
    const held = legacy.heldDivision;
    parsed.heldDivisionIds = [];
    if (held?.divisionId) {
      if (Array.isArray(held.rivals) && held.rivals.length > 0) {
        divisions[held.divisionId] = reslot(held.rivals, held.divisionId, false);
      }
      parsed.heldDivisionIds = [held.divisionId];
    }
    delete legacy.otherDivisionTeams;
    delete legacy.heldDivision;
    parsed.worldDivisions = divisions;
    parsed.world = buildWorld(parsed, new Rng(seedFrom(`world_${parsed.seed}`)));
    parsed.saveVersion = 24;
  }
  // v24 → v25: el tipo de la noticia viaja como dato (P1-12, dic 2026). Las
  // guardadas traen el emoji adelante (📰 de la liga, 💬 de los grupos, 📅
  // del barrio; 🤝 y 🍖, las de la apuesta, sin ícono): se le saca al texto y
  // queda en `tipo`.
  if (parsed.saveVersion === 24) {
    parsed.news = (parsed.news ?? []).map(migrarNoticia);
    parsed.saveVersion = 25;
  }
  // v25 → v26: las notas del partido con su tipo como dato (P1-12, parte 2).
  // Las del relato, el descanso y la previa del partido en curso, y las
  // consecuencias y los momentos clave del último informe, traían el emoji
  // adelante (🚑 🟥 🕘 📋 🛡 🔥; el ⏱ del minuto, sin ícono): pasan a `{ texto, tipo }`.
  if (parsed.saveVersion === 25) {
    migrarNotas(parsed.live);
    migrarNotas(parsed.lastMatch);
    parsed.saveVersion = 26;
  }
  // v26 → v27: las salidas sin marca (revisión del 20/12). Los guardados de
  // antes del 19/12 no tienen `salida` en los que dejaron el club, y El club e
  // Historia los contaban a todos —también a los que no siguieron en alguna
  // pretemporada, de esta o de otra temporada— como idos con la temporada en
  // juego. Se reconstruye con lo que quedó escrito.
  if (parsed.saveVersion === 26) {
    marcarSalidasViejas(parsed);
    parsed.saveVersion = 27;
  }
  // scheduledEvents (eventos encadenados) es opcional y se accede con ?? []:
  // los saves viejos cargan sin migración.
}

/**
 * Marca cómo se fue cada jugador que dejó el club sin la marca `salida`
 * (saves de antes del 19/12). Con temporada en juego si lo dicen las noticias
 * o la historia del club de esta temporada, o si jugó alguna fecha de esta
 * temporada; si no, no siguió en una pretemporada: la que sigue a la última
 * temporada en la que figura. Exportada para el test.
 */
export function marcarSalidasViejas(s: GameState): void {
  const temporada = s.seasonNumber;
  for (const p of s.players ?? []) {
    if (!p.leftClub || p.salida) continue;
    const nombre = p.name;
    const noticia = (s.news ?? []).find((n) => typeof n.text === 'string' && n.text.startsWith(nombre));
    const prueba = noticia && /^.+ no siguió tras el período de prueba/.test(noticia.text);
    // Las noticias son de la temporada en curso (la crónica arranca de cero en cada una).
    if (prueba && noticia) {
      p.salida = { season: temporada, week: Math.max(1, noticia.week), como: 'prueba' };
      continue;
    }
    if (noticia && /^.+ (dejó|abandonó) el club/.test(noticia.text)) {
      p.salida = { season: temporada, week: Math.max(1, noticia.week), como: 'se_fue' };
      continue;
    }
    // La historia del club guarda la temporada de cada salida, también de las viejas.
    const enLaHistoria = (s.clubTimeline ?? []).filter((e) => e.kind === 'salida' && e.week >= 1 && e.text.includes(nombre)).pop();
    if (enLaHistoria) {
      p.salida = { season: enLaHistoria.season, week: enLaHistoria.week, como: 'se_fue' };
      continue;
    }
    // Jugó o le pasó algo esta temporada con la pelota en juego: se fue en la temporada.
    const semanas = [
      ...(p.matchLog ?? []).filter((m) => m.season === temporada).map((m) => m.week),
      ...(p.timeline ?? []).filter((e) => e.season === temporada && e.week >= 1).map((e) => e.week),
    ];
    if (semanas.length > 0) {
      p.salida = { season: temporada, week: Math.max(...semanas), como: 'se_fue' };
      continue;
    }
    const temporadas = [...(p.matchLog ?? []).map((m) => m.season), ...(p.timeline ?? []).map((e) => e.season)];
    const ultima = temporadas.length ? Math.max(...temporadas) : temporada - 1;
    p.salida = { season: Math.min(temporada, ultima + 1), week: 0, como: 'no_siguio' };
  }
}

const TIPO_POR_EMOJI: Record<string, TipoNoticia | undefined> = { '📰': 'liga', '💬': 'grupos', '📅': 'barrio', '🤝': undefined, '🍖': undefined };

/** Una noticia de antes de v25: sin el emoji del principio y con su tipo. Exportada para el test. */
export function migrarNoticia(n: NewsItem): NewsItem {
  const m = typeof n.text === 'string' ? n.text.match(/^(\p{Extended_Pictographic})\uFE0F?\s*/u) : null;
  if (!m || !(m[1] in TIPO_POR_EMOJI)) return n;
  const tipo = TIPO_POR_EMOJI[m[1]];
  return { ...n, text: n.text.slice(m[0].length), ...(tipo ? { tipo } : {}) };
}

/**
 * Recorre un pedazo del guardado (el partido en curso, el último informe) y
 * pasa las notas de texto con emoji a notas con tipo: las listas `notes`,
 * `pendingSubNotes`, `previa` y `effects`, y los momentos clave (`highlights`,
 * con su "3er cuarto: " adelante).
 */
function migrarNotas(x: unknown): void {
  if (!x || typeof x !== 'object') return;
  if (Array.isArray(x)) {
    for (const y of x) migrarNotas(y);
    return;
  }
  const o = x as Record<string, unknown>;
  for (const [k, v] of Object.entries(o)) {
    if (Array.isArray(v) && ['notes', 'pendingSubNotes', 'previa', 'effects'].includes(k)) {
      o[k] = v.map((n) => (typeof n === 'string' ? notaDeTextoViejo(n) : n));
    } else if (Array.isArray(v) && k === 'highlights') {
      o[k] = v.map((n) => (typeof n === 'string' ? momentoDeTextoViejo(n) : n));
    } else {
      migrarNotas(v);
    }
  }
}

function rawSave(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/**
 * Carga la partida guardada, migrada a la versión actual. Si hubo que
 * migrarla, antes deja el texto original en el respaldo: una migración con un
 * error no puede comerse la partida, porque el guardado automático pisa el
 * original apenas se juega.
 */
export function loadGame(): GameState | null {
  const raw = rawSave();
  if (!raw) return null;
  const r = readSave(raw);
  if (!r.ok) return null;
  if (r.migratedFrom !== null) backupRaw(raw, 'migracion');
  return r.state;
}

export function hasSave(): boolean {
  return loadGame() !== null;
}

export type SaveStatus = 'none' | 'ok' | SaveProblem;

/**
 * Estado del guardado sin exponer el contenido: distingue "no hay partida",
 * "hay una que se puede seguir" y las tres maneras de no poder leerla (viejo,
 * futuro, roto). La portada cuenta cada caso con su salida, y un click en
 * "Nueva partida" no pisa nada sin aviso.
 */
export function saveStatus(): SaveStatus {
  const raw = rawSave();
  if (!raw) return 'none';
  const r = readSave(raw);
  return r.ok === true ? 'ok' : r.problem;
}

// --- Respaldo -------------------------------------------------------------
//
// Un solo casillero, con el guardado entero en texto (tal cual estaba, aunque
// fuera ilegible para esta versión) y por qué se hizo. Se llena antes de todo
// lo que pisa o borra la partida: migrarla, empezar otra, borrarla, importar
// un archivo. Recuperarlo intercambia los dos casilleros, así que también se
// puede deshacer.

export type BackupReason = 'migracion' | 'nueva' | 'borrado' | 'importacion' | 'recuperacion';

interface BackupSlot {
  fecha: string;
  motivo: BackupReason;
  save: string;
}

export interface BackupInfo {
  fecha: string;
  motivo: BackupReason;
  status: 'ok' | SaveProblem;
  /** Lo que se puede contar del guardado si se deja leer. */
  state: GameState | null;
}

function readBackupSlot(): BackupSlot | null {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    if (!raw) return null;
    const slot = JSON.parse(raw) as BackupSlot;
    return slot && typeof slot.save === 'string' ? slot : null;
  } catch {
    return null;
  }
}

function backupRaw(raw: string, motivo: BackupReason): boolean {
  // El mismo texto ya respaldado no se vuelve a escribir (loadGame se llama
  // varias veces con el mismo save viejo antes de que se pise).
  if (readBackupSlot()?.save === raw) return true;
  try {
    const slot: BackupSlot = { fecha: new Date().toISOString(), motivo, save: raw };
    localStorage.setItem(BACKUP_KEY, JSON.stringify(slot));
    return true;
  } catch {
    return false;
  }
}

/** Copia la partida guardada al respaldo antes de pisarla. Sin partida, no hace nada. */
export function backupSave(motivo: BackupReason): boolean {
  const raw = rawSave();
  if (!raw) return true;
  return backupRaw(raw, motivo);
}

export function backupInfo(): BackupInfo | null {
  const slot = readBackupSlot();
  if (!slot) return null;
  const r = readSave(slot.save);
  return {
    fecha: slot.fecha,
    motivo: slot.motivo,
    status: r.ok === true ? 'ok' : r.problem,
    state: r.ok === true ? r.state : null,
  };
}

/**
 * Vuelve al respaldo: la partida respaldada pasa a ser la guardada y la que
 * estaba (si había) queda en el respaldo, para poder volver atrás. Si alguna
 * escritura falla, los dos casilleros quedan como estaban (dic 2026: si fallaba
 * la segunda, la partida de ahora ya estaba pisada y no quedaba en ningún lado).
 */
export function restoreBackup(): boolean {
  const slot = readBackupSlot();
  if (!slot) return false;
  const r = readSave(slot.save);
  if (!r.ok) return false;
  const actual = rawSave();
  const slotRaw = JSON.stringify(slot);
  // Primero la de ahora al respaldo: si no entra, no se tocó nada.
  if (actual) {
    try {
      const nuevo: BackupSlot = { fecha: new Date().toISOString(), motivo: 'recuperacion', save: actual };
      localStorage.setItem(BACKUP_KEY, JSON.stringify(nuevo));
    } catch {
      return false;
    }
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(r.state));
  } catch {
    // No entró la recuperada: el respaldo vuelve a ser el que era, y la de
    // ahora sigue en su casillero (no se llegó a pisar).
    try {
      localStorage.setItem(BACKUP_KEY, slotRaw);
    } catch {
      // Es el mismo estado de los dos casilleros que había al entrar: entra.
    }
    return false;
  }
  if (!actual) {
    try {
      localStorage.removeItem(BACKUP_KEY);
    } catch {
      // ignorar: el respaldo repetido no hace daño
    }
  }
  return true;
}

/**
 * Borra la partida guardada, dejándola antes en el respaldo. Si el respaldo no
 * se puede escribir, no borra nada y devuelve false (dic 2026: borraba igual y
 * la portada decía "Quedó en el respaldo"); `sinRespaldo` borra igual, para
 * cuando el jugador ya lo aceptó.
 */
export function clearSave(opts: { sinRespaldo?: boolean } = {}): boolean {
  if (!backupSave('borrado') && !opts.sinRespaldo) return false;
  try {
    localStorage.removeItem(KEY);
  } catch {
    return false;
  }
  return true;
}

// --- Archivo ----------------------------------------------------------------

/**
 * El texto de la partida guardada tal cual está, para bajarlo a un archivo.
 * Sale aunque esta versión no la pueda leer: así un save "futuro" o "roto"
 * se puede llevar a otra build o mandar para que lo miren.
 */
export function exportSave(): string | null {
  return rawSave();
}

/** Nombre sugerido para el archivo exportado, sin caracteres raros. */
export function exportFileName(state: GameState | null, now = new Date()): string {
  const fecha = now.toISOString().slice(0, 10);
  if (!state) return `basket-manager-${fecha}.json`;
  const club = state.club.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `basket-manager-${club || 'club'}-t${state.seasonNumber}-${fecha}.json`;
}

export type ImportResult = { ok: true; state: GameState } | { ok: false; problem: SaveProblem | 'storage' };

/**
 * Carga un archivo exportado como la partida guardada. Si no se puede leer no
 * toca nada; si se puede, la que había queda en el respaldo.
 */
export function importSave(text: string): ImportResult {
  const r = readSave(text);
  if (r.ok === false) return { ok: false, problem: r.problem };
  if (!backupSave('importacion')) return { ok: false, problem: 'storage' };
  // Sin el atajo de `saveGame` (soltar el respaldo si no hay lugar): acá el
  // respaldo ES la partida que había, y no se puede perder por importar.
  try {
    localStorage.setItem(KEY, JSON.stringify(r.state));
  } catch {
    return { ok: false, problem: 'storage' };
  }
  return { ok: true, state: r.state };
}
