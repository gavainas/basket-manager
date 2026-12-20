import type { GameState } from './types';

/**
 * Quién le pide cuentas al manager. En la primera temporada de la Carrera el
 * club recién se funda: no hay comisión ni sede, hay los que pusieron plata
 * para arrancar (decidido con T3, sep 2026: "los encargos de la primera
 * temporada son de fundación"). Dic 2026: sólo lo decía la noticia del
 * arranque; el aviso de la caja en rojo, la quiebra, las visitas, los
 * encargos y el cierre seguían hablando de "la comisión" de un club que no
 * tenía una.
 */
export function sinComision(s: Pick<GameState, 'mode' | 'seasonNumber'>): boolean {
  return s.mode === 'carrera' && s.seasonNumber === 1;
}

export interface Comision {
  /** "la comisión" / "los que pusieron plata" */
  la: string;
  /** "La comisión" / "Los que pusieron plata" */
  La: string;
  /** "de la comisión" / "de los que pusieron plata" */
  de: string;
  /** Elige la forma del verbo: singular para la comisión, plural para ellos. */
  v: (singular: string, plural: string) => string;
}

const COMISION: Comision = {
  la: 'la comisión',
  La: 'La comisión',
  de: 'de la comisión',
  v: (singular) => singular,
};

const FUNDADORES: Comision = {
  la: 'los que pusieron plata',
  La: 'Los que pusieron plata',
  de: 'de los que pusieron plata',
  v: (_singular, plural) => plural,
};

export function comision(s: Pick<GameState, 'mode' | 'seasonNumber'>): Comision {
  return sinComision(s) ? FUNDADORES : COMISION;
}

/** "objetivos de la comisión" / "encargos de los que pusieron plata" */
export function encargos(s: Pick<GameState, 'mode' | 'seasonNumber'>): string {
  return sinComision(s) ? 'encargos de los que pusieron plata' : 'objetivos de la comisión';
}
