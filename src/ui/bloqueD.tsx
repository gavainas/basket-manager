import type { ReactNode } from 'react';
import type { GameState, NewsItem, TipoNoticia } from '../game/types';
import { clubByLegacyId } from '../game/world';
import { Crest } from './Crest';
import { Icon, type IconName } from './Icon';
import './bloque-d.css';

/*
 * Piezas comunes del bloque «club y competición» de la UI V1 (Liga,
 * Calendario, Rankings, Finanzas, El club, Historia). Lo que se repite entre
 * esas pantallas y no está en `v1.css`: la planilla con su título de renglón,
 * la cara redonda de las listas y el escudo chico por id de equipo.
 */

/**
 * Una planilla del bloque: el único panel de cada zona. `titulo` va en voz
 * display con la línea punteada abajo; `mano` lo escribe a mano y le pega la
 * cinta (una sola por pantalla: la protagonista).
 */
export function Planilla({
  titulo,
  nota,
  mano = false,
  className = '',
  focus,
  children,
}: {
  titulo: ReactNode;
  nota?: ReactNode;
  mano?: boolean;
  className?: string;
  focus?: string;
  children: ReactNode;
}) {
  return (
    <section className={`bd-plan v1-planilla${mano ? ' bd-plan-mano' : ''} ${className}`} data-focus={focus}>
      {mano && (
        <>
          <i className="v1-cinta a" />
          <i className="v1-cinta b" />
        </>
      )}
      {mano ? (
        <h3 className="v1-mano bd-mano">
          {titulo}
          {nota && <span>{nota}</span>}
        </h3>
      ) : (
        <h3 className="bd-tit">
          <span>{titulo}</span>
          {nota && <small>{nota}</small>}
        </h3>
      )}
      {children}
    </section>
  );
}

/** El escudo de un equipo de la liga por su id clásico ('club' es el nuestro). */
export function EscudoLegacy({ state, id, size = 20 }: { state: GameState; id: string; size?: number }) {
  const club = clubByLegacyId(state.world, id);
  if (!club) return <span className="bd-escudo-vacio" style={{ width: size, height: size }} />;
  return <Crest seed={club.id} name={club.name} colors={club.colors} founded={club.founded} size={size} />;
}

/** El escudo de un equipo del mundo (fixtures del calendario). */
export function EscudoEquipo({ state, teamId, size = 20 }: { state: GameState; teamId: string; size?: number }) {
  const team = state.world.teams.find((t) => t.id === teamId);
  const club = state.world.clubs.find((c) => c.id === team?.clubId);
  if (!club) return <span className="bd-escudo-vacio" style={{ width: size, height: size }} />;
  return <Crest seed={club.id} name={club.name} colors={club.colors} founded={club.founded} size={size} />;
}

/** «1 semana», «3 semanas»: sin «1 semanas» en ningún lado. */
export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

/*
 * Un renglón de la crónica (El club, Historia): el tipo de la noticia (de la
 * liga, de los grupos, del momento del barrio) se dibuja como el ícono de
 * línea del juego, con el color del tono. Sin tipo (las del club), el punto.
 * Desde dic 2026 (P1-12) el tipo viaja como dato: el texto ya no trae emoji.
 */
const ICONO_NOTICIA: Record<TipoNoticia, { icon: IconName; title: string }> = {
  liga: { icon: 'liga', title: 'En la liga' },
  grupos: { icon: 'chat', title: 'En los grupos' },
  barrio: { icon: 'agenda', title: 'En el barrio' },
};

export function RenglonNoticia({ n, semana }: { n: NewsItem; semana: string }) {
  const de = n.tipo ? ICONO_NOTICIA[n.tipo] : null;
  return (
    <li className={`v1-renglon ${n.tone}`}>
      <span className="ec-sem">{semana}</span>
      {de ? (
        <span className="ec-icono" title={de.title}>
          <Icon name={de.icon} size={14} />
        </span>
      ) : (
        <span className="ec-punto" aria-hidden="true" />
      )}
      <span>{n.text}</span>
    </li>
  );
}
