import { BALANCE } from './balance';
import { movidasDelGrupo } from './humanState';
import { affinity, FRIEND_THRESHOLD, RIVALRY_THRESHOLD } from './relations';
import { logClubEvent, logPlayerEvent, semanaDeLaHistoria } from './timeline';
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

type DatosDeCarino = Pick<HistoricoDelClub, 'temp' | 'racha' | 'asados' | 'movidas' | 'peleado'>;

/** Lo que puso fuera de la cancha: los asados a los que fue y las movidas del grupo. */
export function loSocial(h: Pick<HistoricoDelClub, 'asados' | 'movidas'>): number {
  return h.asados + (h.movidas ?? 0);
}

/**
 * El más querido del barrio (dic 2026, Gabi: "no debería tener nada que ver
 * con títulos o estadísticas deportivas"). El barrio quiere al que está: los
 * años con la camiseta, los años sin irse, los asados y las movidas del grupo.
 * El que se fue peleado pierde unos poquitos puntos, nunca el lugar ganado
 * ("si un histórico se pelea con otro histórico no debería perder la calidad
 * de histórico").
 */
export function carinoDelBarrio(h: DatosDeCarino): number {
  return h.temp * 3 + (h.racha ?? 0) * 2 + loSocial(h) * 2 - (h.peleado ? 2 : 0);
}

/**
 * La escalera del estatus en el club (dic 2026). Sólo años y vida de grupo;
 * irse peleado no baja el escalón. Los umbrales son una primera propuesta, a
 * ajustar jugando: sin nadie que organice, un jugador junta uno o dos asados
 * y movidas por temporada.
 */
export type EstatusDelClub = 'referente' | 'favorito' | 'idolo' | 'leyenda';

export const ESCALERA: { id: EstatusDelClub; label: string; corto: string; pide: string; cumple: (h: DatosDeCarino) => boolean }[] = [
  { id: 'leyenda', label: 'Leyenda', corto: 'Leyenda', pide: '8 temporadas en el club y 10 asados o movidas del grupo', cumple: (h) => h.temp >= 8 && loSocial(h) >= 10 },
  { id: 'idolo', label: 'Ídolo', corto: 'Ídolo', pide: '6 temporadas, 5 seguidas, y 7 asados o movidas', cumple: (h) => h.temp >= 6 && (h.racha ?? 0) >= 5 && loSocial(h) >= 7 },
  { id: 'favorito', label: 'Favorito del barrio', corto: 'Favorito', pide: '4 temporadas y 4 asados o movidas', cumple: (h) => h.temp >= 4 && loSocial(h) >= 4 },
  { id: 'referente', label: 'Referente', corto: 'Referente', pide: '3 temporadas en el club', cumple: (h) => h.temp >= 3 },
];

export function estatusDelClub(h: DatosDeCarino): (typeof ESCALERA)[number] | undefined {
  return ESCALERA.find((e) => e.cumple(h));
}

const RANGO: Record<EstatusDelClub, number> = { referente: 1, favorito: 2, idolo: 3, leyenda: 4 };

const asadosYMovidas = (n: number) => (n === 1 ? 'un asado o movida del grupo' : `${n} asados y movidas del grupo`);

/** Lo que se dice cuando alguien sube de escalón: el renglón de su historia y, desde Favorito, la noticia. */
function anuncioDeEscalon(p: Player, e: EstatusDelClub, h: HistoricoDelClub): { ficha: string; noticia?: string } {
  const social = loSocial(h);
  switch (e) {
    case 'referente':
      return { ficha: `Ya es Referente del club: ${h.temp} temporadas con la camiseta.` };
    case 'favorito':
      return {
        ficha: `Ya es Favorito del barrio: ${h.temp} temporadas y ${asadosYMovidas(social)}.`,
        noticia: `${p.name} ya es Favorito del barrio: ${h.temp} temporadas y ${asadosYMovidas(social)}. En la cantina lo saludan por el nombre.`,
      };
    case 'idolo':
      return {
        ficha: `Ya es Ídolo del club: ${h.temp} temporadas, ${h.racha ?? h.temp} seguidas, y ${asadosYMovidas(social)}.`,
        noticia: `${p.name} ya es Ídolo del club: ${h.temp} temporadas, ${h.racha ?? h.temp} seguidas, y siempre está en los asados. Los pibes del barrio le piden la camiseta.`,
      };
    case 'leyenda':
      return {
        ficha: `Ya es Leyenda del club: ${h.temp} temporadas y ${asadosYMovidas(social)}.`,
        noticia: `${p.name} ya es Leyenda del club: ${h.temp} temporadas con la camiseta y ${asadosYMovidas(social)}. Su foto va a la pared de la cantina.`,
      };
  }
}

/**
 * El que sube de escalón se anuncia (dic 2026): la escalera se veía en la
 * ficha y en Historia, pero llegar a Leyenda pasaba sin que nadie lo dijera.
 * Se mira al arrancar la temporada (las temporadas cuentan al empezar) y al
 * cerrar cada semana (los asados y las movidas). Sin efecto en el juego: la
 * voz del escalón ya pesaba (`vozDelGrupo`). Modifica `s` (un estado nuevo).
 */
export function anunciarEscalones(s: GameState): GameState {
  const actuales: Record<string, EstatusDelClub> = {};
  const filas = new Map<string, HistoricoDelClub>();
  for (const p of s.players) {
    if (p.leftClub) continue;
    const h = filaHistorica(p, s.seasonNumber);
    const e = estatusDelClub(h);
    if (!e) continue;
    actuales[p.id] = e.id;
    filas.set(p.id, h);
  }
  const antes = s.escalonesAnunciados;
  // Un guardado de antes (o la primera semana): se arma callado.
  if (antes) {
    for (const p of s.players) {
      const e = actuales[p.id];
      if (!e || p.leftClub || RANGO[e] <= (antes[p.id] ? RANGO[antes[p.id]] : 0)) continue;
      const { ficha, noticia } = anuncioDeEscalon(p, e, filas.get(p.id)!);
      logPlayerEvent(p, s.seasonNumber, semanaDeLaHistoria(s), 'hito', ficha);
      if (noticia) s.news.unshift({ week: s.week, text: noticia, tone: 'good' });
      if (e === 'idolo' || e === 'leyenda') logClubEvent(s, 'hito', noticia ?? ficha);
    }
  }
  s.escalonesAnunciados = { ...(antes ?? {}), ...actuales };
  return s;
}

/** El escalón de un jugador del plantel hoy. */
export function escalonDe(p: Player, seasonNumber: number): (typeof ESCALERA)[number] | undefined {
  return estatusDelClub(filaHistorica(p, seasonNumber));
}

/**
 * La voz del grupo (dic 2026): el que tiene más años en el club ordena al
 * equipo. Cuenta la voz del escalón más alto entre los convocados (no la suma:
 * con los años, medio plantel es Referente) y dice quién es, para el informe.
 */
export function vozDelGrupo(convocados: readonly Player[], seasonNumber: number): { suma: number; quien?: Player; escalon?: (typeof ESCALERA)[number] } {
  const Q = BALANCE.quimica;
  let quien: Player | undefined;
  let escalon: (typeof ESCALERA)[number] | undefined;
  for (const p of convocados) {
    const e = escalonDe(p, seasonNumber);
    if (e && (!escalon || Q.voz[e.id] > Q.voz[escalon.id])) {
      escalon = e;
      quien = p;
    }
  }
  return { suma: escalon ? Q.voz[escalon.id] : 0, quien, escalon };
}

/**
 * Los pares del quinteto (dic 2026): los amigos que se buscan en la cancha y
 * los que no se pasan la pelota. Con tope para cada lado.
 */
export function paresDelQuinteto(
  quinteto: readonly Player[],
  bonus?: Record<string, number>
): {
  amigos: number;
  rivales: number;
  suma: number;
  peor?: [Player, Player];
  /** Los pares con nombre, para decirlo en el Quinteto: los más amigos y los que peor se llevan primero. */
  paresAmigos: [Player, Player][];
  paresRivales: [Player, Player][];
} {
  const Q = BALANCE.quimica;
  const amigosAf: { par: [Player, Player]; af: number }[] = [];
  const rivalesAf: { par: [Player, Player]; af: number }[] = [];
  for (let i = 0; i < quinteto.length; i++) {
    for (let j = i + 1; j < quinteto.length; j++) {
      const af = affinity(quinteto[i], quinteto[j], bonus);
      if (af >= FRIEND_THRESHOLD) amigosAf.push({ par: [quinteto[i], quinteto[j]], af });
      if (af <= RIVALRY_THRESHOLD) rivalesAf.push({ par: [quinteto[i], quinteto[j]], af });
    }
  }
  // Orden estable: a igual afinidad queda el primer par encontrado (como antes con `peor`).
  amigosAf.sort((a, b) => b.af - a.af);
  rivalesAf.sort((a, b) => a.af - b.af);
  const amigos = amigosAf.length;
  const rivales = rivalesAf.length;
  const suma = Math.min(Q.topeAmigos, amigos * Q.parAmigos) + Math.max(-Q.topeRivales, rivales * Q.parRivales);
  return { amigos, rivales, suma, peor: rivalesAf[0]?.par, paresAmigos: amigosAf.map((x) => x.par), paresRivales: rivalesAf.map((x) => x.par) };
}

/**
 * El factor del grupo sobre la fuerza (dic 2026): 1 + los pares de los cinco
 * en cancha + la voz de los convocados. Un quinteto de amigos con una Leyenda
 * ataca ≈6,5% mejor (y en el partido en vivo defiende con la mitad de eso);
 * uno partido, hasta 4% peor.
 */
export function factorDelGrupo(enCancha: readonly Player[], vozSuma: number, bonus?: Record<string, number>): number {
  return 1 + paresDelQuinteto(enCancha, bonus).suma + vozSuma;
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
    // Se fue caliente o por no bancarse a un compañero: unos puntos menos de cariño.
    ...(p.leftClub && p.salida && (p.salida.enojado || p.salida.motivo === 'companero') ? { peleado: true } : {}),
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

/** El nombre para ordenar: sin las comillas del apodo (con ellas, "Chino" iba antes que Acosta). */
const paraOrdenar = (nombre: string) => nombre.replace(/["“”]/g, '');

/**
 * Los cinco primeros de un rubro (sin los que tienen cero). Con empate en el
 * corte no entran los empatados con el primero que queda afuera (ene 2027):
 * en la primera temporada los doce llevan "1 temp." y la planilla mostraba
 * cinco al azar del alfabeto, con el Chino de "más querido del barrio" sin
 * ningún motivo. Si el empate es de todos, no queda nadie y la planilla lo
 * dice (`hayEmpateEnElCorte`).
 */
export function topHistorico(lista: Historico[], valor: (h: Historico) => number, cuantos = 5): Historico[] {
  const orden = lista
    .filter((h) => valor(h) > 0)
    .sort((a, b) => valor(b) - valor(a) || b.temp - a.temp || paraOrdenar(a.name).localeCompare(paraOrdenar(b.name)));
  if (orden.length <= cuantos) return orden;
  const corte = valor(orden[cuantos]);
  return orden.slice(0, cuantos).filter((h) => valor(h) > corte);
}

/** Hay quien sumó en el rubro, pero empatados de tal modo que no entra nadie en el top. */
export function hayEmpateEnElCorte(lista: Historico[], valor: (h: Historico) => number, cuantos = 5): boolean {
  return lista.some((h) => valor(h) > 0) && topHistorico(lista, valor, cuantos).length === 0;
}
