// La trayectoria de cada persona: dónde jugó, cuánto y qué ganó (dic 2026).
//
// Pedido de Gabi: "un jugador tiene que mantener el historial del juego. Si
// jugó 18 temporadas tiene que tener la historia de los datos, dónde jugó, si
// ganó títulos". Antes el jugador del mundo tenía un club y un año de llegada,
// y el nuestro una planilla de partidos que se perdía al irse: el que volvía
// al club llegaba como un desconocido.
//
// Se guarda por tramo (un club, de qué temporada a cuál), no por partido: el
// guardado lleva cientos de personas y diez o veinte temporadas. Del mundo
// simulado no hay planilla: los partidos y puntos de cada temporada se estiman
// del nivel y del lugar en el plantel (determinista), salvo los que jugó
// contra nosotros, que salen de los informes. La pantalla muestra lo estimado
// redondo y con "≈"; lo nuestro, con su número.

import { Rng, seedFromString } from './rng';
import type { Player, TramoTrayectoria, WorldPlayer } from './types';

/** El año de una temporada: la T1 se juega en 2026 (es el año del fixture). */
export function anioDe(season: number): string {
  return String(2025 + season);
}

/** Una punta del tramo: "T3" si es del juego, el año si es de antes de la T1. */
function punta(season: number): string {
  return season >= 1 ? `T${season}` : anioDe(season);
}

/**
 * Las temporadas de un tramo, para la tabla: "T3", "T3–T5", "2021–2024",
 * "2024–T2", y "T4–hoy" si sigue ahí.
 */
export function temporadasDelTramo(t: TramoTrayectoria): string {
  if (t.hasta === undefined) return `${punta(t.desde)}–hoy`;
  if (t.hasta <= t.desde) return punta(t.desde);
  return `${punta(t.desde)}–${punta(t.hasta)}`;
}

/** Cuántas temporadas abarca un tramo cerrado (o hasta `actual`, si sigue). */
export function temporadasEn(t: TramoTrayectoria, actual: number): number {
  return Math.max(0, (t.hasta ?? actual) - t.desde + 1);
}

/** El tramo abierto (el club donde está hoy), si lo hay. */
export function tramoAbierto(tray: readonly TramoTrayectoria[] | undefined): TramoTrayectoria | undefined {
  const t = tray?.[tray.length - 1];
  return t && t.hasta === undefined ? t : undefined;
}

/** Agrega un título al tramo, sin repetirlo. */
export function sumarTitulo(t: TramoTrayectoria, titulo: string): void {
  if (!t.titulos) t.titulos = [];
  if (!t.titulos.includes(titulo)) t.titulos.push(titulo);
}

/** Partidos y puntos con el club desde una temporada (la planilla de cada partido). */
export function numerosEnElClub(p: Pick<Player, 'matchLog'>, desde: number, hasta?: number): { pj: number; pts: number } {
  const log = p.matchLog.filter((m) => m.season >= desde && (hasta === undefined || m.season <= hasta));
  return { pj: log.length, pts: log.reduce((t, m) => t + (m.points ?? 0), 0) };
}

/**
 * El tramo abierto en el club (lo crea si no está: los saves viejos y los
 * jugadores de siempre no lo traen). Ahí se anotan los títulos de la casa.
 */
export function tramoEnElClub(p: Player, clubName: string): TramoTrayectoria {
  const abierto = tramoAbierto(p.trayectoria);
  if (abierto?.tuClub) return abierto;
  // Si quedó abierto uno de otro club (el que vino del mundo), se cierra el
  // verano antes de llegar.
  if (abierto) abierto.hasta = Math.max(abierto.desde, p.joinedSeason - 1);
  const t: TramoTrayectoria = { club: clubName, desde: p.joinedSeason, tuClub: true };
  p.trayectoria = [...(p.trayectoria ?? []), t];
  return t;
}

/**
 * Cierra el tramo en el club cuando se va: la última temporada jugada, y los
 * partidos y puntos de su planilla. Si se fue antes de jugar la primera (no
 * siguió en la pretemporada de la temporada en que llegó), el tramo no existe.
 */
export function cerrarTramoEnElClub(p: Player, clubName: string, hasta: number): TramoTrayectoria | undefined {
  const t = tramoEnElClub(p, clubName);
  const { pj, pts } = numerosEnElClub(p, t.desde);
  if (hasta < t.desde && pj === 0) {
    p.trayectoria = (p.trayectoria ?? []).filter((x) => x !== t);
    return undefined;
  }
  t.hasta = Math.max(t.desde, hasta);
  t.pj = pj;
  t.pts = pts;
  return t;
}

/**
 * La trayectoria de uno del club para mostrar, del tramo más reciente al más
 * viejo: el tramo abierto en el club lleva sus números de hoy (de la
 * planilla). Sin trayectoria guardada (saves viejos), sale de lo que hay: el
 * año que llegó y sus partidos.
 */
export function trayectoriaDeJugador(p: Player, clubName: string): TramoTrayectoria[] {
  const tray = structuredClone(p.trayectoria ?? []);
  const abierto = tramoAbierto(tray);
  if (!p.leftClub && !abierto?.tuClub) {
    if (abierto) abierto.hasta = Math.max(abierto.desde, p.joinedSeason - 1);
    tray.push({ club: clubName, desde: p.joinedSeason, tuClub: true });
  }
  if (p.leftClub && !tray.some((t) => t.tuClub)) {
    // Un save de antes: se fue sin que se cerrara su tramo.
    const ultima = p.salida ? (p.salida.week === 0 ? p.salida.season - 1 : p.salida.season) : p.matchLog[p.matchLog.length - 1]?.season ?? p.joinedSeason;
    tray.push({ club: clubName, desde: p.joinedSeason, hasta: Math.max(p.joinedSeason, ultima), tuClub: true });
  }
  for (const t of tray) {
    if (!t.tuClub || (t.hasta !== undefined && t.pj !== undefined)) continue;
    const n = numerosEnElClub(p, t.desde, t.hasta);
    t.pj = n.pj;
    t.pts = n.pts;
  }
  return tray.reverse();
}

// ---------- El mundo: la prehistoria y las temporadas simuladas ----------

/**
 * Puntos por partido de alguien del mundo según su nivel y su lugar en el
 * plantel (0 = el mejor). La escala es la de los partidos nuestros: un
 * equipo mete 60-75, la figura rival ronda los 15-20 y el banco casi nada.
 */
function puntosPorPartido(level: number, rank: number): number {
  const base = rank === 0 ? 15 : rank <= 2 ? 11 : rank <= 4 ? 8 : rank <= 7 ? 4 : 1.5;
  return Math.max(0.5, Math.min(28, base + (level - 60) * (rank <= 4 ? 0.22 : 0.08)));
}

/**
 * Una temporada estimada del mundo: cuántos partidos jugó de los que pudo
 * (`chance` es lo que suele estar) y cuántos puntos. Determinista por semilla.
 */
export function estimarTemporada(level: number, rank: number, posibles: number, chance: number, semilla: string): { pj: number; pts: number } {
  const rng = new Rng(seedFromString(semilla));
  const pj = Math.max(0, Math.min(posibles, Math.round(posibles * Math.max(0.2, Math.min(1, chance)) + rng.range(-0.6, 0.6))));
  const pts = Math.round(pj * puntosPorPartido(level, rank) * rng.range(0.85, 1.15));
  return { pj, pts };
}

/** Suma una temporada (estimada, si el tramo no es en tu club) a un tramo. */
export function sumarTemporada(t: TramoTrayectoria, pj: number, pts: number): void {
  t.pj = (t.pj ?? 0) + pj;
  t.pts = (t.pts ?? 0) + pts;
}

/** Suma lo que hizo contra nosotros (de los informes) a un tramo. */
export function sumarContraNosotros(t: TramoTrayectoria, pj: number, pts: number): void {
  if (pj <= 0) return;
  const [a, b] = t.vs ?? [0, 0];
  t.vs = [a + pj, b + pts];
}

/**
 * La carrera de alguien del mundo antes de que el juego lo conozca: arrancó
 * entre los 18 y los 20, pasó por uno a cuatro clubes de este mismo mundo, y
 * a veces ganó algo. Sale de su id y su nombre (no del azar de la temporada),
 * así que es la misma cada vez que se arma. Los partidos de cada tramo son
 * estimados: de esos años no hay planilla.
 *
 * `season` es la temporada en curso: el tramo abierto (su club de hoy)
 * arranca en su llegada si el juego la vio (`joinedSeason` mayor a 1) o en
 * algún verano de antes si es del mundo que nació con la partida.
 */
export function prehistoria(p: WorldPlayer, clubes: readonly string[], season: number): TramoTrayectoria[] {
  const rng = new Rng(seedFromString(`tray_${p.id}_${p.firstName}_${p.lastName}_${p.age}_${season}`));
  const edadInicio = Math.min(p.age, rng.int(18, 20));
  const inicio = season - (p.age - edadInicio);
  const llegoDeVerdad = p.joinedSeason !== undefined && p.joinedSeason > 1 && p.joinedSeason <= season;
  const desdeActual = p.clubName
    ? llegoDeVerdad
      ? p.joinedSeason!
      : season - rng.int(0, Math.max(0, Math.min(6, season - inicio)))
    : season;
  const nivelA = (s: number) => {
    const edad = p.age - (season - s);
    return Math.max(28, p.level - (edad < 25 ? (25 - edad) * 1.5 : 0));
  };
  const rankPara = (lvl: number) => (lvl >= 68 ? 0 : lvl >= 60 ? 2 : lvl >= 50 ? 4 : 6);
  const temporadasEstimadas = (t: TramoTrayectoria, desde: number, hasta: number) => {
    for (let s = desde; s <= hasta; s++) {
      const lvl = nivelA(s);
      const e = estimarTemporada(lvl, rankPara(lvl), rng.int(6, 9), 0.85, `tray_${p.id}_${s}`);
      sumarTemporada(t, e.pj, e.pts);
    }
  };

  const out: TramoTrayectoria[] = [];
  const largo = desdeActual - inicio;
  const otros = clubes.filter((c) => c !== p.clubName);
  if (largo > 0 && otros.length > 0) {
    const n = Math.max(1, Math.min(4, largo, Math.ceil(largo / 3) + rng.int(-1, 1)));
    // Los cortes entre tramos, ordenados y sin repetirse.
    const cortes = new Set<number>();
    while (cortes.size < n - 1) cortes.add(inicio + rng.int(1, largo - 1));
    const bordes = [inicio, ...[...cortes].sort((a, b) => a - b), desdeActual];
    let anterior = '';
    for (let i = 0; i < n; i++) {
      const desde = bordes[i];
      const hasta = bordes[i + 1] - 1;
      const posibles = otros.filter((c) => c !== anterior);
      const club = rng.pick(posibles.length > 0 ? posibles : otros);
      anterior = club;
      const t: TramoTrayectoria = { club, desde, hasta };
      temporadasEstimadas(t, desde, hasta);
      // Un título de vez en cuando: más chance cuanto más largo el tramo.
      if (rng.chance(Math.min(0.3, 0.07 * (hasta - desde + 1)))) sumarTitulo(t, `Campeón de la divisional ${anioDe(rng.int(desde, hasta))}`);
      out.push(t);
    }
  }
  if (p.clubName) {
    const t: TramoTrayectoria = { club: p.clubName, desde: desdeActual };
    if (desdeActual < season) temporadasEstimadas(t, desdeActual, season - 1);
    out.push(t);
  }
  return out;
}

/**
 * Al fichar a uno del mundo, su trayectoria viene con él: el tramo del club
 * de donde viene se cierra el verano anterior. El que había llegado a ese
 * club recién este verano no llegó a jugar ahí: ese tramo no cuenta.
 */
export function trayectoriaAlFichar(tray: readonly TramoTrayectoria[] | undefined, season: number): TramoTrayectoria[] {
  const out = structuredClone([...(tray ?? [])]);
  const abierto = tramoAbierto(out);
  if (abierto) {
    if (abierto.desde >= season && !abierto.pj) out.pop();
    else abierto.hasta = Math.max(abierto.desde, season - 1);
  }
  return out;
}

/** Un tramo nuevo, abierto, en un club del mundo. */
export function abrirTramo(tray: TramoTrayectoria[], club: string, desde: number): void {
  const abierto = tramoAbierto(tray);
  if (abierto) abierto.hasta = Math.max(abierto.desde, desde - 1);
  tray.push({ club, desde });
}

/** Cierra el tramo abierto (se retiró o quedó libre). */
export function cerrarTramo(tray: TramoTrayectoria[] | undefined, hasta: number): void {
  const abierto = tramoAbierto(tray);
  if (abierto) abierto.hasta = Math.max(abierto.desde, hasta);
}

/** Cuántas temporadas jugó en tu club, sumando todos sus pasos. */
export function temporadasEnTuClub(tray: readonly TramoTrayectoria[] | undefined, actual: number): number {
  return (tray ?? []).filter((t) => t.tuClub).reduce((n, t) => n + temporadasEn(t, actual), 0);
}

/** Los títulos que ganó con tu club. */
export function titulosEnTuClub(tray: readonly TramoTrayectoria[] | undefined): string[] {
  return (tray ?? []).filter((t) => t.tuClub).flatMap((t) => t.titulos ?? []);
}
