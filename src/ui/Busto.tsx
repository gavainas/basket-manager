import type { ReactNode } from 'react';
import type { Appearance } from '../game/appearance';
import type { Personality } from '../game/types';
import { Avatar, RETRATO, varianteFor } from './Avatar';
import { fondoArte } from '../arte/manifiesto';

/**
 * El jugador de pie (UI V1, Tablero aprobado): el retrato ilustrado recortado
 * como busto, sin marco, apoyado sobre la línea del parquet. Es la escala M de
 * la Art Bible (§9): cabeza y torso, no la foto carnet de la lista.
 *
 * Usa el mismo archivo por arquetipo que `Avatar` y la misma variante estable
 * (espejo) por persona, así la cara es la misma en la tira, la ficha y el
 * partido. Sin personalidad no hay retrato ilustrado: cae al hueco neutro.
 */
export function Busto({ seed, personality, gris = false }: { seed: string; personality?: Personality; gris?: boolean }) {
  const fondo = personality ? fondoArte(RETRATO[personality]) : null;
  return (
    <span
      className={`busto${varianteFor(seed) === 1 ? ' espejo' : ''}${gris ? ' gris' : ''}`}
      style={fondo ? { backgroundImage: fondo } : undefined}
      aria-hidden="true"
    />
  );
}

/** Quién tiene la cara: lo mínimo para el retrato y, sin él, para la cara dibujada. */
export interface PersonaConCara {
  id: string;
  personality?: Personality;
  age?: number;
  appearance?: Appearance;
  name?: string;
}

/**
 * La cara redonda (P0-19): el busto recortado en un círculo, para donde la
 * fila de pie no entra pero la persona tiene que seguir siendo una persona.
 * Es la única: antes había seis (`Cara` en la semana y en el bloque D,
 * `Carita` en las fichas, `CaraPlantel`, `CaraDt` y tres `<span>` sueltos en
 * el Tablero, el informe y el partido), y cuando lleguen los retratos nuevos
 * (P0-20) cambian acá. Cada pantalla conserva su clase (`clase`) para el
 * tamaño, el borde y el recorte; `estado` le pinta el borde ('good', 'warn',
 * 'bad'). Sin retrato ilustrado (no tiene personalidad) y con `respaldo`, va
 * la cara dibujada de ese tamaño; `claseRespaldo` la viste distinto si hace
 * falta (la medalla del DT de afuera).
 */
export function Cara({
  persona,
  clase,
  size,
  estado,
  gris = false,
  respaldo,
  claseRespaldo,
}: {
  persona: PersonaConCara;
  clase: string;
  size?: number;
  estado?: 'good' | 'warn' | 'bad' | '';
  gris?: boolean;
  respaldo?: number;
  claseRespaldo?: string;
}) {
  const dibujada = !persona.personality && respaldo !== undefined;
  const cls = dibujada && claseRespaldo ? claseRespaldo : clase;
  return (
    <span
      className={`${cls}${estado ? ` ${estado}` : ''}`}
      style={size !== undefined ? { width: size, height: size } : undefined}
      aria-hidden="true"
    >
      {dibujada ? (
        <Avatar seed={persona.id} size={respaldo} age={persona.age} appearance={persona.appearance} title={persona.name} />
      ) : (
        <Busto seed={persona.id} personality={persona.personality} gris={gris} />
      )}
    </span>
  );
}

export interface PersonaDePie {
  id: string;
  nombre: string;
  personality?: Personality;
  /** Puesto u otra línea corta debajo del nombre. */
  sub?: string;
  /** El estado que importa, escrito: «Al borde», «Fundido». Sólo si hay algo. */
  estado?: { cls: 'good' | 'warn' | 'bad'; label: string } | null;
  /** Fuera de la línea: no está disponible (en gris, después del corte). */
  fuera?: boolean;
  title?: string;
  onClick?: () => void;
}

/**
 * La fila de personas sobre el parquet. Los disponibles se reparten a todo el
 * ancho; los que no están van al final, después de una línea fina y en gris.
 * `extra` se dibuja a la izquierda del corte (por ejemplo, un contador).
 */
export function FilaDePie({ personas, compacta = false, extra }: { personas: PersonaDePie[]; compacta?: boolean; extra?: ReactNode }) {
  const dentro = personas.filter((p) => !p.fuera);
  const fuera = personas.filter((p) => p.fuera);
  const una = (p: PersonaDePie) => (
    <button key={p.id} className={`depie${p.fuera ? ' fuera' : ''}`} onClick={p.onClick} title={p.title ?? p.nombre}>
      <Busto seed={p.id} personality={p.personality} gris={p.fuera} />
      <span className="depie-sombra" aria-hidden="true" />
      <span className="depie-lab">
        <span className="depie-nom">{p.nombre}</span>
        {p.sub && <span className="depie-sub">{p.sub}</span>}
        {p.estado && <span className={`depie-est ${p.estado.cls}`}>{p.estado.label}</span>}
      </span>
    </button>
  );
  return (
    <div className={`fila-depie${compacta ? ' compacta' : ''}`}>
      <div className="fila-depie-linea" aria-hidden="true" />
      <div className="fila-depie-gente">
        {dentro.map(una)}
        {extra}
        {fuera.length > 0 && <span className="fila-depie-corte" aria-hidden="true" />}
        {fuera.map(una)}
      </div>
    </div>
  );
}
