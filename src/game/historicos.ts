import { movidasDelGrupo } from './humanState';
import type { GameState, HistoricoDelClub, Player } from './types';

/** La racha más larga de temporadas seguidas dentro de un conjunto (2, 3, 4, 7, 8 → 3). */
export function rachaMasLarga(temporadas: Iterable<number>): number {
  const orden = [...new Set(temporadas)].sort((a, b) => a - b);
  let mejor = 0;
  let actual = 0;
  for (let i = 0; i < orden.length; i++) {
    actual = i > 0 && orden[i] === orden[i - 1] + 1 ? actual + 1 : 1;
    mejor = Math.max(mejor, actual);
  }
  return mejor;
}

/**
 * El más querido del barrio (dic 2026). No hay un número de "cariño" en el
 * juego; lo que el barrio ve es al que está siempre: los años con la camiseta,
 * los asados, las movidas del grupo, las noches de figura y las vueltas
 * olímpicas. Un puntaje con esas cosas, y la ficha dice de qué salió.
 */
export function carinoDelBarrio(h: Pick<HistoricoDelClub, 'temp' | 'asados' | 'movidas' | 'mvp' | 'titulos'>): number {
  return h.temp * 4 + h.asados * 2 + (h.movidas ?? 0) * 2 + h.mvp + h.titulos * 5;
}

/*
 * Los históricos del club (dic 2026, pedido de Gabi): "jugadores con más
 * partidos jugados, con más puntos… con más asados". Los rankings de la Liga
 * miran sólo al plantel de hoy; acá entra todo el que jugó en el club.
 *
 * El plantel suelta a los que se fueron al empezar cada verano (`startPreseason`),
 * así que antes de eso se guarda la fila de cada uno en `state.historicos`. Los
 * que siguen se cuentan en vivo desde su ficha: la planilla (`matchLog`), la
 * conducta (los asados) y la trayectoria (los títulos con el club). El que se
 * fue y vuelve es la misma persona (mismo id): su fila se pisa con la de hoy,
 * que ya trae lo de antes.
 */

/** La fila de un jugador del plantel (o que se acaba de ir), con todo lo que hizo en el club. */
export function filaHistorica(p: Player, seasonNumber: number): HistoricoDelClub {
  const temporadas = new Set<number>(p.matchLog.map((m) => m.season));
  // Las temporadas en el plantel aunque no haya jugado (lesionado todo el año).
  // El que no siguió en la pretemporada (se retiró, no confirmó) no llegó a
  // jugar esa temporada: su última es la anterior.
  const salida = p.leftClub ? p.salida : undefined;
  const hasta = !salida
    ? seasonNumber
    : salida.week === 0 && !p.matchLog.some((m) => m.season === salida.season)
      ? Math.max(p.joinedSeason, salida.season - 1)
      : salida.season;
  for (let t = p.joinedSeason; t <= hasta; t++) temporadas.add(t);
  let pts = 0;
  let reb = 0;
  let ast = 0;
  let min = 0;
  let mvp = 0;
  for (const m of p.matchLog) {
    pts += m.points;
    reb += m.rebounds ?? 0;
    ast += m.assists ?? 0;
    min += m.minutes;
    if (m.mvp) mvp += 1;
  }
  const titulos = (p.trayectoria ?? []).filter((t) => t.tuClub).reduce((n, t) => n + (t.titulos?.length ?? 0), 0);
  return {
    racha: rachaMasLarga(temporadas),
    movidas: movidasDelGrupo(p),
    name: p.name,
    personality: p.personality,
    desde: Math.min(p.joinedSeason, ...temporadas),
    hasta: Math.max(hasta, ...temporadas),
    temp: temporadas.size,
    pj: p.matchLog.length,
    pts,
    reb,
    ast,
    min,
    mvp,
    asados: p.record?.asadosFue ?? 0,
    titulos,
    ...(p.leftClub && p.salida ? { salida: p.salida.como } : {}),
  };
}

/**
 * Guarda la fila de todos los del plantel, los que siguen y los que se fueron
 * (antes de que el verano los suelte). Devuelve el registro nuevo.
 */
export function guardarHistoricos(s: Pick<GameState, 'players' | 'historicos' | 'seasonNumber'>): Record<string, HistoricoDelClub> {
  const reg: Record<string, HistoricoDelClub> = { ...(s.historicos ?? {}) };
  for (const p of s.players) {
    // El que pasó por el club sin jugar ni una fecha (no confirmó en la
    // pretemporada, la prueba que no quedó) no es un histórico.
    if (p.matchLog.length === 0 && p.leftClub) continue;
    const hoy = filaHistorica(p, s.seasonNumber);
    const antes = reg[p.id];
    // El que volvió trae su planilla de antes; si algo se perdió en el
    // camino, el registro no retrocede: cada número se queda con el mayor.
    reg[p.id] = antes
      ? {
          ...hoy,
          desde: Math.min(hoy.desde, antes.desde),
          hasta: Math.max(hoy.hasta, antes.hasta),
          temp: Math.max(hoy.temp, antes.temp),
          racha: Math.max(hoy.racha ?? 0, antes.racha ?? 0),
          movidas: Math.max(hoy.movidas ?? 0, antes.movidas ?? 0),
          pj: Math.max(hoy.pj, antes.pj),
          pts: Math.max(hoy.pts, antes.pts),
          reb: Math.max(hoy.reb, antes.reb),
          ast: Math.max(hoy.ast, antes.ast),
          min: Math.max(hoy.min, antes.min),
          mvp: Math.max(hoy.mvp, antes.mvp),
          asados: Math.max(hoy.asados, antes.asados),
          titulos: Math.max(hoy.titulos, antes.titulos),
        }
      : hoy;
  }
  return reg;
}

export interface Historico extends HistoricoDelClub {
  id: string;
  /** Sigue en el plantel. */
  sigue: boolean;
}

/** Todos los que jugaron en el club: el registro guardado más el plantel de hoy, en vivo. */
export function historicosDelClub(s: Pick<GameState, 'players' | 'historicos' | 'seasonNumber'>): Historico[] {
  const reg = guardarHistoricos(s);
  const enElPlantel = new Set(s.players.filter((p) => !p.leftClub).map((p) => p.id));
  return Object.entries(reg).map(([id, h]) => ({ ...h, id, sigue: enElPlantel.has(id) }));
}

/** Los cinco primeros de un rubro (sin los que tienen cero). */
export function topHistorico(lista: Historico[], valor: (h: Historico) => number, cuantos = 5): Historico[] {
  return lista
    .filter((h) => valor(h) > 0)
    .sort((a, b) => valor(b) - valor(a) || b.temp - a.temp || a.name.localeCompare(b.name))
    .slice(0, cuantos);
}
