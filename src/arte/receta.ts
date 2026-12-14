// El retrato como receta (P0-20 del plan de la V1.0, Etapa 4 punto 5).
//
// Hoy la cara de un jugador es uno de los ocho retratos de arquetipo
// (`p-*.webp`). El brief de la Puerta 3
// (design/arte/BRIEFS/2026-09-08-puerta3-lamina-por-capas.md) lo cambia por
// piezas en el mismo lienzo y el mismo registro —base (forma y tono), expresión,
// pelo, barba y camiseta— que el juego compone según la `appearance` del
// jugador, con la camiseta teñida del color del club.
//
// Este módulo es la parte pura: de la `appearance` a los nombres de las piezas
// del brief, y de las piezas que existen (el catálogo) a las capas que se
// dibujan. Con el catálogo vacío —el de hoy: no hay arte de capas— la receta es
// el retrato de arquetipo de siempre, así que nada cambia hasta que lleguen
// las piezas. Las capas de prueba hechas en código viven en `capasDePrueba.ts`.

import type { Appearance } from '../game/appearance';
import type { IdArte } from './manifiesto';

/** Las piezas del brief que le tocan a una cara. `null`: esa capa no lleva nada. */
export interface Piezas {
  forma: 'ovalada' | 'redonda' | 'cuadrada' | 'alargada';
  tono: 'claro' | 'medio' | 'oscuro';
  expresion: 'neutra' | 'sonrisa' | 'bronca' | 'cansado';
  pelo: 'rapado' | 'corto' | 'tupido' | 'rulos' | 'despeinado' | 'entradas' | 'pelado' | 'canoso';
  barba: 'bigote' | 'candado' | 'completa' | 'desprolija' | 'chivita' | null;
}

const FORMAS: Piezas['forma'][] = ['ovalada', 'redonda', 'cuadrada', 'alargada'];
const TONOS: Piezas['tono'][] = ['claro', 'medio', 'oscuro'];
/** expression: 0 neutro · 1 sonrisa · 2 malhumorado · 3 cansado · 4 confiado (sonrisa). */
const EXPRESIONES: Piezas['expresion'][] = ['neutra', 'sonrisa', 'bronca', 'cansado', 'sonrisa'];
/** Los cinco pelos "con forma" del brief; las entradas, la calvicie y las canas mandan sobre ellos. */
const PELOS: Piezas['pelo'][] = ['rapado', 'corto', 'tupido', 'rulos', 'despeinado'];
/**
 * facialHair: 0 nada · 1 bigote · 2 candado · 3 completa · 4 desprolija ·
 * 5 chivita · 6 patillas (sin pieza: nada) · 7 bigote caído (bigote).
 */
const BARBAS: Piezas['barba'][] = [null, 'bigote', 'candado', 'completa', 'desprolija', 'chivita', null, 'bigote'];

/**
 * De la `appearance` del jugador a las piezas del brief. Determinística (la
 * appearance ya lo es) y sin azar nuevo: la misma persona arma la misma cara
 * en todas las pantallas.
 */
export function piezasDeAppearance(a: Appearance): Piezas {
  let pelo: Piezas['pelo'];
  if (a.baldness >= 3) pelo = 'pelado';
  else if (a.hairColor >= 6) pelo = 'canoso';
  else if (a.baldness >= 1) pelo = 'entradas';
  else pelo = PELOS[a.hair % PELOS.length];
  return {
    forma: FORMAS[a.faceShape % FORMAS.length],
    // Doce tonos de piel en tres bandas, de claro a oscuro.
    tono: TONOS[Math.min(2, Math.floor((a.skinTone % 12) / 4))],
    expresion: EXPRESIONES[a.expression % EXPRESIONES.length],
    pelo,
    barba: BARBAS[a.facialHair % BARBAS.length],
  };
}

/**
 * Una capa del catálogo: la URL de la pieza. Las que se tiñen (la camiseta)
 * reciben el color; las demás lo ignoran.
 */
export type PiezaCatalogo = (tinte?: string) => string;

/** Las piezas que existen, por nombre de archivo sin extensión (`pelo-rulos`, `camiseta-lisa`). */
export type Catalogo = Partial<Record<string, PiezaCatalogo>>;

export interface Capa {
  /** El nombre de la pieza (`camiseta-lisa`) o el id del retrato de arquetipo. */
  pieza: string;
  url: string;
  /** Se tiñe con el color del club: se dibuja en modo `color` sobre lo de abajo. */
  tenida: boolean;
}

export interface RecetaRetrato {
  /**
   * El retrato de arquetipo, debajo de todo (o solo, sin capas). Null cuando
   * hay una base de capas para esa forma y tono: la reemplaza.
   */
  base: IdArte | null;
  /** Lo que va arriba de la base, de abajo hacia arriba. Vacío sin arte de capas. */
  capas: Capa[];
}

/**
 * Lo que se dibuja para una cara. Con el catálogo vacío es sólo el retrato de
 * arquetipo. Si existe la base de su forma y su tono, reemplaza al retrato de
 * arquetipo y encima van la expresión, el pelo y la barba, cada una si su
 * archivo existe (así se puede probar con un lote incompleto, como la prueba
 * de registro del brief: 1 base, 3 pelos y 2 barbas). Sin base de capas, esas
 * piezas no se ponen: no calzan sobre un retrato de arquetipo. La camiseta va
 * arriba de todo, sobre cualquiera de las dos bases, y se tiñe sólo si hay
 * color.
 */
export function recetaRetrato(
  arquetipo: IdArte,
  appearance: Appearance,
  catalogo: Catalogo,
  camiseta?: string,
): RecetaRetrato {
  const capas: Capa[] = [];
  const p = piezasDeAppearance(appearance);
  const poner = (pieza: string, tenida = false, tinte?: string): boolean => {
    const f = catalogo[pieza];
    if (f) capas.push({ pieza, url: f(tinte), tenida });
    return !!f;
  };
  const conBase = poner(`base-${p.forma}-${p.tono}`);
  if (conBase) {
    poner(`expresion-${p.expresion}`);
    poner(`pelo-${p.pelo}`);
    if (p.barba) poner(`barba-${p.barba}`);
  }
  if (camiseta) poner('camiseta-lisa', true, camiseta);
  return { base: conBase ? null : arquetipo, capas };
}

/**
 * El `background-image` (y su modo de mezcla) de un busto con su receta: la
 * capa de más arriba primero y, al final, el fondo del retrato de arquetipo
 * (con su fallback) si la receta lo usa. Sin capas devuelve exactamente lo de
 * siempre, sin modo de mezcla.
 */
export function fondoDeReceta(
  receta: RecetaRetrato,
  fondoBase: string | null,
): { backgroundImage: string; backgroundBlendMode?: string } | null {
  if (receta.capas.length === 0) return fondoBase ? { backgroundImage: fondoBase } : null;
  const arriba = [...receta.capas].reverse();
  const bases = fondoBase ? [fondoBase] : [];
  const capasBase = fondoBase ? fondoBase.split(/,\s*(?=url\()/).length : 0;
  return {
    backgroundImage: [...arriba.map((c) => `url("${c.url}")`), ...bases].join(', '),
    backgroundBlendMode: [...arriba.map((c) => (c.tenida ? 'color' : 'normal')), ...Array<string>(capasBase).fill('normal')].join(', '),
  };
}
