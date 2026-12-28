// Por qué se fue (dic 2026). Pedido de Gabi: "capaz se fue porque no puede
// por horarios, no puede por trabajo o porque no se banca a fulano, y cuando
// querés que vuelva fulano ya no está".
//
// El motivo se lee del estado real en el momento de irse, no se sortea: la
// queja que traía (con el compañero que peor le cae si era del grupo), la
// promesa rota, la oferta de otro club, la agenda contra el día y la hora del
// club. Los que saben por qué se va (los eventos: "se mudó por trabajo", "se
// fue tras la interna") lo pasan a mano. Si no se puede saber, 'otro': no se
// inventa una razón.

import { DIVISIONS } from '../data/worldData';
import { affinity, RIVALRY_THRESHOLD } from './relations';
import { horariosQueLePisan } from './world';
import type { DemandType, GameState, MotivoSalida, Player, SalidaDelClub } from './types';

export interface MotivoLeido {
  motivo: MotivoSalida;
  conQuien?: { id: string; name: string };
  enojado?: boolean;
}

/** El compañero con el que peor se lleva, si de verdad se llevan mal. */
export function peorCompanero(s: Pick<GameState, 'players' | 'affinityBonus'>, p: Player): Player | undefined {
  let peor: Player | undefined;
  let valor = Infinity;
  for (const o of s.players) {
    if (o.id === p.id || o.leftClub) continue;
    const a = affinity(p, o, s.affinityBonus);
    if (a < valor) {
      valor = a;
      peor = o;
    }
  }
  // Una afinidad "tibia" no es "no se lo banca": sólo cuenta la que está
  // abajo (cerca del umbral de la rivalidad, con un margen: el que se fue por
  // el grupo ya venía mal con alguien).
  return peor && valor < RIVALRY_THRESHOLD + 10 ? peor : undefined;
}

/**
 * ¿La agenda le choca con el día o los horarios de la divisional del club? El
 * día bloqueado, o todos los horarios de la divisional pisándole el turno.
 */
export function agendaChocaConElClub(divisionId: string, p: Pick<Player, 'agenda'>): boolean {
  const ag = p.agenda;
  const div = DIVISIONS.find((d) => d.id === divisionId);
  if (!ag || !div) return false;
  if (ag.blockedDays.includes(div.gameDay)) return true;
  const pisan = horariosQueLePisan(ag.onlyTimes, div.gameDay, div.gameTimes);
  return div.gameTimes.length > 0 && pisan.length === div.gameTimes.length;
}

const MOTIVO_DEL_PEDIDO: Partial<Record<DemandType, MotivoSalida>> = {
  titularidad: 'minutos',
  minutos: 'minutos',
  beca: 'plata',
  beca_parcial: 'plata',
  fichaje_pagado: 'plata',
  competitivo: 'proyecto',
  ambiente: 'companero',
};

/**
 * El motivo de la salida, leído del estado. `dado` es el que pasa quien lo
 * sabe (un evento); `pedido`, la condición que no se le cumplió en la
 * pretemporada.
 */
export function leerMotivo(
  s: Pick<GameState, 'players' | 'affinityBonus' | 'divisionId' | 'seasonNumber'>,
  p: Player,
  como: SalidaDelClub['como'],
  dado?: MotivoSalida,
  pedido?: DemandType
): MotivoLeido {
  // Sin campos en undefined: el guardado no los lleva (el fuzz los busca).
  const m = leerMotivoCrudo(s, p, como, dado, pedido);
  const out: MotivoLeido = { motivo: m.motivo };
  if (m.conQuien) out.conQuien = m.conQuien;
  if (m.enojado) out.enojado = true;
  return out;
}

function leerMotivoCrudo(
  s: Pick<GameState, 'players' | 'affinityBonus' | 'divisionId' | 'seasonNumber'>,
  p: Player,
  como: SalidaDelClub['como'],
  dado?: MotivoSalida,
  pedido?: DemandType
): MotivoLeido {
  const g = p.grievance;
  const promesaRota = !!p.grudge && p.grudge.season >= s.seasonNumber - 1;
  const enojado = (g && g.level >= 3 && g.season >= s.seasonNumber - 1) || promesaRota ? true : undefined;
  const conPeor = (): MotivoLeido => {
    const peor = peorCompanero(s, p);
    return peor ? { motivo: 'companero', conQuien: { id: peor.id, name: peor.name }, enojado } : { motivo: 'otro', enojado };
  };

  if (como === 'baja') return { motivo: 'baja', enojado: true };
  if (como === 'retiro') return { motivo: 'retiro' };
  if (como === 'prueba') return { motivo: 'prueba' };
  if (dado === 'companero') return conPeor();
  if (dado) return { motivo: dado, enojado };
  if (p.seFueA) return { motivo: 'oferta', enojado };
  if (promesaRota) return { motivo: 'promesa', enojado };
  if (g && g.season >= s.seasonNumber - 1 && g.level >= 2) {
    if (g.cause === 'trato' || g.cause === 'grupo') return conPeor();
    return { motivo: g.cause, enojado };
  }
  if (pedido && MOTIVO_DEL_PEDIDO[pedido]) {
    if (MOTIVO_DEL_PEDIDO[pedido] === 'companero') return conPeor();
    return { motivo: MOTIVO_DEL_PEDIDO[pedido]!, enojado };
  }
  if (agendaChocaConElClub(s.divisionId, p)) return { motivo: 'horarios', enojado };
  if (p.injuryReason === 'laboral') return { motivo: 'trabajo', enojado };
  // Una queja chica también es una pista, si no hay nada más.
  if (g && g.season >= s.seasonNumber - 1) {
    if (g.cause === 'trato' || g.cause === 'grupo') return conPeor();
    return { motivo: g.cause, enojado };
  }
  return { motivo: 'otro', enojado };
}

/**
 * El motivo en una frase, para la ficha y la previa: "no se bancaba a
 * Fulano", "no le daban los horarios". Sin motivo (saves viejos), nada.
 */
export function motivoEnFrase(m: { motivo?: MotivoSalida; conQuien?: { name: string } }): string | null {
  switch (m.motivo) {
    case 'horarios':
      return 'no le daban los horarios';
    case 'trabajo':
      return 'el laburo no le daba';
    case 'companero':
      return m.conQuien ? `no se bancaba a ${m.conQuien.name}` : 'no estaba cómodo en el grupo';
    case 'minutos':
      return 'quería más minutos';
    case 'promesa':
      return 'le rompieron una promesa';
    case 'plata':
      return 'no arregló lo de la cuota';
    case 'proyecto':
      return 'quería un equipo que pelee arriba';
    case 'baja':
      return 'le dieron la baja';
    case 'oferta':
      return 'le llegó una oferta de otro club';
    case 'retiro':
      return 'colgó las zapatillas';
    case 'prueba':
      return 'vino a prueba y no quedó';
    default:
      return null;
  }
}
