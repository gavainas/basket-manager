// Lo que comparten las etapas de la semana (sep 2026, punto 3 del roadmap:
// `WeekView.tsx` partido en sus etapas). Acá viven los pasos de arriba, la tira
// de días y los helpers chicos que usan dos o más etapas; cada etapa vive en
// su archivo (LaSemana, Convocatoria, Quinteto, Informe) y el partido en vivo
// en `PartidoVivo.tsx`. `WeekView.tsx` sólo elige cuál mostrar.

import { useEffect, useRef } from 'react';
import type { GameState, Player, Position, WeekDay } from '../../game/types';
import type { GameAction } from '../../state/gameReducer';
import { weekTimeline } from '../../game/weekTimeline';
import { userGameDay } from '../../game/moments';
import { userFixtureOfWeek } from '../../game/world';
import { apellido } from '../../game/nombres';
import { Icon, type IconName } from '../Icon';
import { Busto } from '../Busto';
import { POS_CORTA } from '../helpers';
import './semana.css';

export const POSITION_ORDER: Position[] = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];
/** El puesto en dos letras: el de todo el juego (helpers.ts). */
export const POS_ABBR = POS_CORTA;

export interface Props {
  state: GameState;
  dispatch: (action: GameAction) => void;
}

/**
 * Ícono de cada acción del club. Vive acá y no en `game/actions.ts` porque cómo
 * se dibuja una acción es presentación, y la lógica del juego no depende de
 * React (ver CLAUDE.md). Antes eran emoji hardcodeados en el archivo de lógica,
 * que además es justo lo que `Icon.tsx` pide no hacer.
 */
const ACTION_ICON: Record<string, IconName> = {
  training: 'gimnasio',
  asado: 'asado',
  raffle: 'rifa',
  sponsor: 'comercio',
  talk: 'chat',
  mediate: 'vestuario',
  collect: 'plata',
  scholarship: 'beca',
  jerseys: 'camiseta',
  rest: 'descanso',
  recruit: 'lupa',
};

/** Si aparece una acción nueva sin ícono, cae en uno neutro en vez de romper. */
export function actionIcon(id: string): IconName {
  return ACTION_ICON[id] ?? 'inscripcion';
}

/** El apellido, sin apodo (nombres.ts): "Da Silva" entero. */
export const shortName = apellido;

export function absentIds(state: GameState): Set<string> {
  return new Set(state.callUp.filter((c) => c.status === 'ausente').map((c) => c.playerId));
}

/**
 * Los cinco pasos de la semana (UI V1): un recorrido, no cinco botones. Un
 * número en un círculo por etapa, unidos por una línea fina; la etapa en curso
 * se lee en blanco con la barra naranja de la pestaña activa (la misma de la
 * barra de arriba), las hechas llevan la tilde y las que vienen quedan tenues.
 * Es sólo orientación: no se clickea, el camino lo marca el CTA de cada etapa.
 */
export function Steps({ phase }: { phase: GameState['phase'] }) {
  const steps = [
    { key: 'planning', label: 'La semana' },
    { key: 'callUp', label: 'Convocatoria' },
    { key: 'lineup', label: 'Quinteto' },
    { key: 'match', label: 'Partido' },
    { key: 'matchResult', label: 'Informe' },
  ];
  const order = steps.map((s) => s.key);
  const current = order.indexOf(phase);
  // En el celular la tira se desliza de costado (semana.css): que arranque
  // mostrando el paso en curso, no "La semana" con el Informe fuera de vista.
  const tira = useRef<HTMLOListElement | null>(null);
  useEffect(() => {
    const ol = tira.current;
    const activo = ol?.querySelector<HTMLElement>('.sem-paso.active');
    if (!ol || !activo || ol.scrollWidth <= ol.clientWidth) return;
    ol.scrollLeft = activo.offsetLeft - (ol.clientWidth - activo.offsetWidth) / 2;
  }, [current]);
  return (
    <ol className="sem-pasos" aria-label="La semana, paso a paso" ref={tira}>
      {steps.map((s, i) => (
        <li
          key={s.key}
          className={`sem-paso ${i === current ? 'active' : i < current ? 'done' : ''}`}
          aria-current={i === current ? 'step' : undefined}
        >
          <i aria-hidden="true">{i < current ? '✓' : i + 1}</i>
          <span>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * La cara de una persona en un círculo (UI V1): el mismo busto del Tablero,
 * recortado a la altura de la cara. Para renglones de planilla, la pizarra y
 * el banco: donde la fila de pie no entra pero la persona tiene que seguir
 * siendo una persona. El borde toma el color del estado si lo hay.
 */
export function Cara({ p, size = 44, cls, gris }: { p: Pick<Player, 'id' | 'personality'>; size?: number; cls?: 'good' | 'warn' | 'bad' | ''; gris?: boolean }) {
  return (
    <span className={`sem-cara${cls ? ` ${cls}` : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <Busto seed={p.id} personality={p.personality} gris={gris} />
    </span>
  );
}

// ---------- El calendario de la semana ----------

const WEEK_DAYS: WeekDay[] = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DAY_ABBR: Record<WeekDay, string> = {
  lunes: 'LUN',
  martes: 'MAR',
  miércoles: 'MIÉ',
  jueves: 'JUE',
  viernes: 'VIE',
  sábado: 'SÁB',
  domingo: 'DOM',
};

/** "14/9" desde la fecha ISO del fixture. */
function shortDate(iso: string | undefined): string | null {
  if (!iso) return null;
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
}

/**
 * La semana como tira de días, contada hacia el partido: se planifica a 3
 * días, la lista se larga a 2, y el día de la fecha se arma el quinteto y se
 * juega. Los momentos del mundo y el asado caen en su día: verlos venir es
 * poder planificar.
 *
 * UI V1: un almanaque apoyado sobre la escena, no siete cajas. Cada día es una
 * columna con su nombre y una línea arriba; hoy lleva la marca de tiza, el día
 * del partido la línea gruesa y la pelota.
 */
export function SemanaStrip({ state }: { state: GameState }) {
  const gameDay = userGameDay(state);
  const fx = userFixtureOfWeek(state.world, state.week);
  const rival = state.rivals.find((r) => r.id === state.schedule[state.week - 1]);
  const gi = WEEK_DAYS.indexOf(gameDay);
  // Offset de cada fase respecto del partido (0 = día de la fecha).
  const { todayOffset, callUpOffset, callUpLabel, asadoOffset, asadoLabel } = weekTimeline(state);
  // La tira muestra 7 días terminando uno después del partido: una cuenta regresiva.
  const offsets = [-5, -4, -3, -2, -1, 0, 1];
  const momentOffset = state.weekMoment
    ? ((WEEK_DAYS.indexOf(state.weekMoment.day) - gi + 7 + 5) % 7) - 5
    : null;
  const date = shortDate(fx?.date);

  return (
    <div className="sem-almanaque" role="list" aria-label="Los días hasta el partido">
      {offsets.map((off) => {
        const day = WEEK_DAYS[(gi + off + 14) % 7];
        const isToday = off === todayOffset;
        const isMatch = off === 0;
        const past = off < todayOffset;
        const marks: { icon: IconName; text: string }[] = [];
        if (isMatch && rival) marks.push({ icon: 'pelota', text: `vs ${rival.name}${fx?.time ? ` · ${fx.time}` : ''}` });
        if (momentOffset === off && state.weekMoment) marks.push({ icon: 'destacado', text: state.weekMoment.title });
        if (asadoOffset === off) marks.push({ icon: 'asado' as IconName, text: asadoLabel });
        if (off === callUpOffset) marks.push({ icon: 'plantel', text: callUpLabel });
        return (
          <div key={off} role="listitem" className={`sem-dia${isToday ? ' hoy' : ''}${isMatch ? ' partido' : ''}${past ? ' pasado' : ''}`}>
            <div className="sem-dia-nombre">
              {DAY_ABBR[day]}
              {isMatch && date ? <span> {date}</span> : null}
              {isToday && <b className="sem-dia-hoy">Hoy</b>}
            </div>
            {marks.map((m, i) => (
              <div key={i} className="sem-dia-marca" title={m.text}>
                <Icon name={m.icon} size={13} /> <span>{m.text}</span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
