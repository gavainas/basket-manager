// El partido en vivo (UI V1, sep 2026 — design/UI_V1_GUIA.md y la lámina 05,
// cuadro 19 «Partido en vivo», de design/arte/referencias/). Nació junto al
// Tablero aprobado, así que habla su idioma:
//
// - el MARCADOR es el héroe, sin caja: los dos escudos y los tantos en voz
//   display sobre la tribuna (escena cab-partido), el cuarto y el reloj en el
//   medio, los parciales en una línea y las rachas escritas como frase;
// - la CANCHA en el centro con las caras de los diez, y abajo el relato (el
//   único panel que scrollea por dentro: crece jugada a jugada);
// - un equipo a cada lado, cada uno en UNA planilla: el nuestro con cómo se
//   cambia (quién decide, el plan, las unidades, la referencia) y el rival con
//   cómo defiende y sus piernas;
// - el PIE es la consola del DT: la pizarra (defensa y ataque) siempre a mano
//   a la izquierda, y a la derecha el minuto y el único naranja (jugar,
//   pausar o ir al informe), como en las otras etapas de la semana. El cambio
//   preparado aparece ahí arriba, en una tira.
//
// Lo que la referencia promete y el motor todavía no tiene (presión en tres
// niveles, ritmo, marca especial, energía individual del rival, relato jugada
// a jugada) no está: no se dibujan controles que no hacen nada. La referencia
// del ataque sí se elige (SET_STAR), y el quinteto rival es real: son las
// personas del mundo que vinieron hoy, con sus puntos repartidos cuarto a
// cuarto (rivalBoxScore, de lectura).

import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BALANCE } from '../game/balance';
import {
  canEnterCourt,
  isSelectable,
  courtFreshness,
  cuartosDe,
  MINUTOS_POR_PARTIDO,
  cincoDelDT,
  fuerzaEnCancha,
  planDelProximoCuarto,
  rindeEnCancha,
  rindeRival,
  posicionesSinCubrir,
  PRESET_LABELS,
  RIVAL_DEFENSE_LABELS,
  rivalBoxScore,
  rivalDefenseDe,
  rivalDefensePorEstilo,
  rivalLineup,
} from '../game/match';
import { arranqueDelCuarto, jugadasDelCuarto, largoDelCuarto, largoDelTramo, type Jugada } from '../game/relato';
import { escenaDeCancha, type Punto } from '../game/coreografia';
import { clubByLegacyId, teamByLegacyRival, userTeam } from '../game/world';
import { apellido, apellidoEnEquipo, cortoEnPlantel, listaY } from '../game/nombres';
import type { AttackTactic, DefenseTactic, GameState, LineupPreset, Nota, Player, Position, WorldPlayer } from '../game/types';
import { claveNota, textoNota, tipoNota } from '../game/notas';
import { nombraAlJuez } from '../game/narrative';
import type { GameAction } from '../state/gameReducer';
import { MatchClockContext, visibleScore, visibleVitals } from './matchPresentation';
import { zoomDe } from './zoom';
import { Cara } from './Busto';
import { Crest } from './Crest';
import { Icon, TextoConIcono } from './Icon';
import { PlayerLink } from './PlayerLink';
import { RivalLink } from './RivalLink';
import { WorldPlayerLink } from './WorldPlayerLink';
import { POS_CORTA, rivalDifficulty, rivalStyleInfo, weekLabel } from './helpers';
import { useEscape, useEspacio, useTeclasOpciones } from './teclas';
import { menosMovimiento } from './opciones';
import './partido.css';

interface Props {
  state: GameState;
  dispatch: (action: GameAction) => void;
}

const POSITION_ORDER: Position[] = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];
const POS_ABBR = POS_CORTA;
const Q_LABELS = ['1er', '2do', '3er', '4to'];

/** "Suplementario", "2° suplementario"…: el período i (desde 4) del partido. */
function nombreSuplementario(i: number): string {
  return i <= 4 ? 'Suplementario' : `${i - 3}° suplementario`;
}

const shortName = apellido;

/** Cómo se dice, en el descanso, lo que el plan va a hacer en el cuarto que viene. */
const PLAN_FRASE: Record<LineupPreset, string> = {
  frescos: `mete la unidad "${PRESET_LABELS.frescos}"`,
  titulares: 'vuelve a los titulares',
  cerradores: 'manda a los cerradores',
  segunda: `mete la "${PRESET_LABELS.segunda}"`,
};

/** El apellido en la cancha, con la inicial si otro del plantel se apellida igual ("M. Techera"). */
function apellidoEnPlantel(p: Player, plantel: Player[]): string {
  const a = apellido(p.name);
  if (!plantel.some((q) => q.id !== p.id && !q.leftClub && apellido(q.name) === a)) return a;
  const inicial = p.name.replace(/"[^"]*"/g, '').trim().charAt(0);
  return inicial ? `${inicial}. ${a}` : a;
}

/* Los cinco puestos sobre media cancha horizontal (en % de la mitad): el base
   atrás, los perimetrales en el medio, los grandes cerca del aro. La otra mitad
   se espeja. */
const HALF_SLOTS: { x: number; y: number }[] = [
  { x: 58, y: 50 }, // Base
  { x: 46, y: 13 }, // Escolta
  { x: 46, y: 87 }, // Alero
  { x: 11, y: 34 }, // Ala-Pívot
  { x: 11, y: 66 }, // Pívot
];
/* Las fichas (la cara y el apellido) miden 84 × 60 px; la cancha, unos
   700 × 200 en la notebook. Con estas cotas no se tocan entre sí. */

/**
 * Dónde va la ficha de un jugador (centro, en % de la cancha), sin que se
 * salga: la ficha mide 84 × 60 px y la cancha recorta lo que desborda
 * (`overflow: hidden`), así que los grandes pegados al aro perdían la primera
 * letra ("ernández") y los de las puntas, media etiqueta abajo en la
 * notebook. Con `clamp()` el centro nunca queda a menos de media ficha del
 * borde; en una cancha ancha no cambia nada.
 *
 * Las cotas son variables de CSS (`--ficha-mx`, `--ficha-my`): con una
 * incidencia la cancha baja a 100 px y las fichas quedan sin nombre (sólo la
 * cara), así que el margen de la ficha entera empujaba al escolta contra el
 * ala-pívot y se pisaban las caras (dic 2026; ver partido.css).
 */
/** Negro o blanco, el que se lea sobre ese color de camiseta ("#rrggbb"). */
function tintaSobre(color: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color.trim());
  if (!m) return '#f3f0e8';
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16) / 255);
  const lineal = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luz = 0.2126 * lineal(r) + 0.7152 * lineal(g) + 0.0722 * lineal(b);
  return luz > 0.4 ? '#14181c' : '#f3f0e8';
}

function posicionFicha(xPct: number, yPct: number): React.CSSProperties {
  return {
    left: `clamp(var(--ficha-mx, 36px), ${xPct}%, calc(100% - var(--ficha-mx, 36px)))`,
    top: `clamp(var(--ficha-my, 24px), ${yPct}%, calc(100% - var(--ficha-my, 24px)))`,
  };
}

/** Media cancha por puesto: el orden de la pizarra, completado con los que sobren. */
function bySlots<T extends { position: Position }>(five: T[]): (T | null)[] {
  const slots: (T | null)[] = [null, null, null, null, null];
  const rest = [...five];
  POSITION_ORDER.forEach((pos, i) => {
    const idx = rest.findIndex((p) => p.position === pos);
    if (idx >= 0) {
      slots[i] = rest[idx];
      rest.splice(idx, 1);
    }
  });
  for (let i = 0; i < 5 && rest.length > 0; i++) if (!slots[i]) slots[i] = rest.shift()!;
  return slots;
}

function CanchaLineas() {
  return (
    <svg className="cancha-lineas" viewBox="0 0 600 340" preserveAspectRatio="none">
      <rect x="3" y="3" width="594" height="334" rx="8" />
      <line x1="300" y1="3" x2="300" y2="337" />
      <circle cx="300" cy="170" r="42" />
      <rect x="3" y="105" width="110" height="130" />
      <rect x="487" y="105" width="110" height="130" />
      <circle cx="113" cy="170" r="36" />
      <circle cx="487" cy="170" r="36" />
      <path d="M 3 40 L 60 40 A 150 150 0 0 1 60 300 L 3 300" />
      <path d="M 597 40 L 540 40 A 150 150 0 0 0 540 300 L 597 300" />
      <line x1="3" y1="148" x2="30" y2="148" />
      <line x1="3" y1="192" x2="30" y2="192" />
      <line x1="597" y1="148" x2="570" y2="148" />
      <line x1="597" y1="192" x2="570" y2="192" />
    </svg>
  );
}

/** Notas de cambios para el filtro "Cambios": entradas, salidas, el plan, el DT, la lesión, la pizarra, el que llegó. */
function esDeCambios(n: Nota): boolean {
  const tipo = tipoNota(n);
  return tipo === 'llegada' || tipo === 'lesion' || tipo === 'pizarra' || /cambio|entra |plan de cambios|unidad|cerradores|titulares|movió el banco|descansa/i.test(textoNota(n));
}

/** Qué hacer contra cada defensa del rival: la pista corta, al lado de la defensa que le viste. */
const PISTA_DEFENSA_RIVAL: Record<DefenseTactic, string> = {
  presion: 'Mové la pelota, con piernas: sin piernas te la rompen.',
  hombre: 'Esperan entre dos a la referencia. Correr los rompe.',
  zona: 'La referencia con la mano caliente la castiga. Correr no sirve.',
};

/** Quien pidió menos movimiento (en las Opciones o en el sistema) no ve correr el reloj: el cuarto aparece jugado. */
const reducedMotion = menosMovimiento;

/** Segundos reales que tarda un cuarto de diez minutos en el reloj en vivo. */
/** Lo mínimo del relato: la cabecera y dos jugadas. */
const RELATO_MIN_PX = 120;
const SEGUNDOS_POR_CUARTO = 15;
const TICK_MS = 100;

/**
 * El reloj en vivo (sep 2026). El motor simula el cuarto por tramos de dos
 * minutos y la pantalla los CUENTA en tiempo: el reloj corre diez minutos en
 * unos quince segundos, las canastas van cayendo a medida que pasa el minuto,
 * el marcador sube con cada una y la cancha marca quién anotó. Cuando el
 * reloj llega al final del último tramo jugado, pide el siguiente: por eso
 * los cambios, la táctica y el minuto pedido entran en la próxima pelota
 * muerta, no en el próximo cuarto. Se puede pausar, saltar al final del
 * cuarto, o simular el partido entero.
 */
export function PartidoVivo({ state, dispatch }: Props) {
  const [saleSel, setSaleSel] = useState<string | null>(null);
  const [entraSel, setEntraSel] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<'todo' | 'puntos' | 'cambios'>('todo');
  const [verSuplentesRival, setVerSuplentesRival] = useState(false);
  const { reloj, setReloj } = useContext(MatchClockContext);
  const [simulando, setSimulando] = useState(false);
  const relatoRef = useRef<HTMLDivElement | null>(null);
  const tramoPedidoRef = useRef<string>('');

  const live = state.live;
  /** El primer partido de la partida: la previa explica cómo se juega. */
  const primerPartido = state.history.length === 0 && state.pastSeasons.length === 0;
  const cuartos = live ? cuartosDe(live) : [];
  const cuartosJugados = cuartos.length;
  const relojCuarto = live && reloj ? cuartos[reloj.q] : undefined;
  const relojFin = live && reloj ? arranqueDelCuarto(live, reloj.q) + largoDelCuarto(relojCuarto?.overtime) : 0;
  // Hasta dónde puede correr el reloj: el final del último tramo que el motor
  // ya jugó (o la chicharra, si el cuarto está cerrado).
  const enCursoDelReloj = live && reloj && live.enCurso && reloj.q === live.quarters.length ? live.enCurso : null;
  const relojTope = enCursoDelReloj
    ? arranqueDelCuarto(live!, reloj!.q) + largoDelTramo(enCursoDelReloj) * (enCursoDelReloj.tramos?.length ?? 0)
    : relojFin;

  // El reloj avanza mientras no esté en pausa, hasta donde el motor llegó; al
  // llegar a la chicharra, si el motor ya jugó otro cuarto (el suplementario),
  // lo cuenta también.
  useEffect(() => {
    if (!reloj || reloj.pausa || !live) return;
    const paso = (largoDelCuarto(relojCuarto?.overtime) / SEGUNDOS_POR_CUARTO) * (TICK_MS / 1000);
    const id = window.setInterval(() => {
      setReloj((r) => {
        if (!r || r.pausa) return r;
        const t = Math.min(r.t + paso, relojTope);
        if (t < relojFin) return t === r.t ? r : { ...r, t };
        return cuartosJugados > r.q + 1 ? { q: r.q + 1, t: relojFin, pausa: false } : null;
      });
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [reloj, live, relojCuarto, relojFin, relojTope, cuartosJugados]);

  // La pelota muerta: cuando el reloj alcanza el final del último tramo
  // jugado, pide el siguiente al motor (una sola vez por tramo).
  useEffect(() => {
    if (!reloj || reloj.pausa || !live || !enCursoDelReloj || live.pendingIncident) return;
    if (reloj.t < relojTope - 1e-6) return;
    const clave = `${reloj.q}:${enCursoDelReloj.tramos?.length ?? 0}`;
    if (tramoPedidoRef.current === clave) return;
    tramoPedidoRef.current = clave;
    dispatch({ type: 'PLAY_TRAMO' });
  }, [reloj, live, enCursoDelReloj, relojTope, dispatch]);

  // Simular el partido: un cuarto tras otro, sin reloj, hasta el final o hasta
  // una incidencia que tenés que resolver vos.
  useEffect(() => {
    if (!simulando || !live) return;
    if (live.finished || live.pendingIncident) {
      setSimulando(false);
      return;
    }
    const id = window.setTimeout(() => dispatch({ type: 'PLAY_QUARTER' }), 60);
    return () => window.clearTimeout(id);
  }, [simulando, live, dispatch]);

  // La incidencia aparece entera: a 1366x768 la tercera opción quedaba debajo
  // de la consola del DT, y a 1280x720 sólo se veía la primera. Si no entra,
  // la página baja lo justo (el `scroll-margin-bottom` del CSS deja lugar
  // para el pie fijo). Una vez por incidencia, no en cada render.
  const incidenciaRef = useRef<HTMLDivElement | null>(null);
  // Los que entraron a la cancha hace un momento (ver `recienEntro`, más abajo).
  // Va acá arriba porque después del `if (!live)` no puede haber hooks.
  const entradasRef = useRef<{ antes: Set<string> | null; hasta: Map<string, number> }>({ antes: null, hasta: new Map() });
  const incidenciaTxt = live?.pendingIncident && !reloj ? live.pendingIncident.text : null;
  useEffect(() => {
    if (incidenciaTxt) incidenciaRef.current?.scrollIntoView({ block: 'nearest' });
  }, [incidenciaTxt]);

  // El relato termina donde empieza la consola del DT (dic 2026). En la
  // notebook la planilla de nuestro equipo es más alta que la pantalla y el
  // relato se estiraba con ella hasta quedar debajo del pie fijo: a 1280x720
  // el marcador iba 7-6 y lo último que se leía era el 4-3. Se mide contra
  // donde está el pie ahora: con la página arriba el relato es corto y la
  // última jugada queda a la vista; si el jugador baja a los mandos, crece
  // con la página (hasta el largo de la fila, nunca debajo del pie).
  const ajustarRelato = () => {
    const el = relatoRef.current;
    if (!el) return;
    const pie = el.closest('.partido-pantalla')?.querySelector('.vivo-pie');
    const cuerpo = el.querySelector<HTMLElement>('.vivo-relato-cuerpo');
    if (!pie || window.matchMedia('(max-width: 900px)').matches) {
      el.style.maxHeight = '';
      el.style.minHeight = '';
      if (cuerpo) cuerpo.style.paddingBottom = '';
      return;
    }
    const libre = Math.floor((pie.getBoundingClientRect().top - 10 - el.getBoundingClientRect().top) / zoomDe(el));
    // Con la página arriba, el relato llega hasta la consola aunque las
    // planillas de los costados terminen antes (dic 2026: desde que los mandos
    // entran en la notebook, a 1536x864 quedaba un hueco de 60 px). Se mide
    // con la página arriba para no crecer con cada scroll.
    const scroll = el.closest('.app-shell')?.scrollTop ?? 0;
    // El mínimo del CSS (230 px) le gana a un tope: acá manda el lugar que hay.
    // (Los 6 px de más son el margen de abajo de la página: sin ellos sobraban
    // 3 o 4 px de scroll en una pantalla que entra entera.)
    el.style.minHeight = `${Math.max(RELATO_MIN_PX, libre - scroll - 6)}px`;
    el.style.maxHeight = `${Math.max(RELATO_MIN_PX, libre)}px`;
    // Si el mínimo lo mete debajo del pie (a 1280x720 con la barra de cambio
    // abierta), lo último del relato no tenía cómo subir por encima del pie:
    // se le da ese margen al final para que el scroll lo deje a la vista.
    // (Con `libre` ≥ el mínimo, el tope deja el relato 10 px arriba del pie;
    // por debajo, mide exactamente el mínimo y lo tapado es la diferencia.)
    if (cuerpo) {
      const tapado = RELATO_MIN_PX - libre - 6;
      cuerpo.style.paddingBottom = tapado > 0 ? `${tapado}px` : '';
    }
  };
  useLayoutEffect(ajustarRelato);
  useEffect(() => {
    // El scroll de la página (el de `.app-shell`) no burbujea: se escucha en captura.
    window.addEventListener('resize', ajustarRelato);
    window.addEventListener('scroll', ajustarRelato, true);
    return () => {
      window.removeEventListener('resize', ajustarRelato);
      window.removeEventListener('scroll', ajustarRelato, true);
    };
    // ajustarRelato sólo lee refs y el DOM: alcanza con la primera.
  }, []);

  // Lo último que pasó queda arriba, a la vista, como en un resumen de
  // radio (dic 2026, Gabi: "que siempre te aparezcan las últimas jugadas y no
  // tengas que scrollear"). El relato va de lo más nuevo a lo más viejo, así
  // que alcanza con volver el panel arriba cada vez que cambia lo de arriba:
  // una jugada nueva, lo decidido en la pelota muerta, el cuarto que se cierra
  // o la partida que se retoma. Si el jugador bajó a leer algo viejo y no
  // pasó nada nuevo, el panel queda donde lo dejó. Sólo se mueve el panel,
  // nunca la página.
  const cimaRelatoRef = useRef('');
  useEffect(() => {
    const panel = relatoRef.current?.querySelector<HTMLElement>('.vivo-relato-cuerpo');
    if (!panel) return;
    const cima = [panel.querySelector('.vivo-q-cab'), panel.querySelector('.vivo-pendientes'), panel.querySelector('.vivo-rj')]
      .map((el) => el?.textContent ?? '')
      .join('|');
    if (cima === cimaRelatoRef.current) return;
    cimaRelatoRef.current = cima;
    panel.scrollTop = 0;
  });

  const jugarCuarto = () => {
    if (!live) return;
    if (reducedMotion()) {
      dispatch({ type: 'PLAY_QUARTER' });
      return;
    }
    // Arranca el cuarto (o lo sigue desde la pelota muerta en la que quedó) y
    // pone el reloj ahí: el motor va a jugar el próximo tramo.
    const q = live.quarters.length;
    const jugados = live.enCurso?.tramos?.length ?? 0;
    const t = arranqueDelCuarto(live, q) + (live.enCurso ? largoDelTramo(live.enCurso) * jugados : 0);
    tramoPedidoRef.current = `${q}:${jugados}`;
    dispatch({ type: 'PLAY_TRAMO' });
    setReloj({ q, t, pausa: false });
  };
  const saltar = () => {
    dispatch({ type: 'PLAY_QUARTER' });
    setReloj(null);
  };
  const pausar = () => setReloj((r) => (r ? { ...r, pausa: !r.pausa } : r));
  const pedirMinuto = () => dispatch({ type: 'PEDIR_MINUTO' });

  /* La barra espaciadora hace lo que hace el botón principal del pie: jugar el
     cuarto, pausar el reloj o ir al informe. Con una incidencia sin resolver o
     mientras simula no hace nada, igual que el botón apagado. */
  useEspacio(
    !live
      ? null
      : reloj
        ? pausar
        : live.finished
          ? () => dispatch({ type: 'FINISH_MATCH' })
          : live.pendingIncident || simulando
            ? null
            : jugarCuarto
  );

  if (!live) return null;

  const minutosQueQuedan = MINUTOS_POR_PARTIDO - (live.minutosPedidos ?? 0);
  const rival = state.rivals.find((r) => r.id === live.rivalId)!;
  const style = rivalStyleInfo(rival.style);
  const world = state.world;
  const nuestroClub = world.clubs.find((c) => c.isUser);
  const rivalClub = clubByLegacyId(world, rival.id);
  const nuestroEquipo = userTeam(world);
  const rivalEquipo = teamByLegacyRival(world, rival.id);
  const barrioDe = (venueId?: string) => world.venues.find((v) => v.id === venueId)?.neighborhood ?? '';
  const nuestrosColores = state.club.colors ?? nuestroClub?.colors ?? ['#2d5c8a', '#e8e4dc'];
  const rivalColores = rivalClub?.colors ?? ['#9d3b3b', '#e8e4dc'];

  // Los cuartos que se ven: los jugados y el que está en curso.
  const played = cuartos;
  const hasOT = played.some((q) => q.overtime);

  // Con el reloj corriendo, la pantalla muestra el partido HASTA ese minuto:
  // las canastas que ya cayeron, el marcador que va, los puntos que cada uno
  // lleva. Lo que el motor ya sabe del resto del cuarto todavía no se ve.
  const jugadasDe = (i: number): Jugada[] => {
    const todas = jugadasDelCuarto(state, live, i);
    if (!reloj || i < reloj.q) return todas;
    if (i > reloj.q) return [];
    return todas.filter((j) => j.t <= reloj.t);
  };
  const ocultas: Jugada[] = reloj ? played.flatMap((_q, i) => i < reloj.q ? [] : jugadasDelCuarto(state, live, i).filter((j) => j.t > reloj.t)) : [];
  const ptsOcultos = (id: string) => ocultas.filter((j) => j.quienId === id).reduce((t, j) => t + j.pts, 0);
  const visibles = reloj ? jugadasDe(reloj.q) : [];
  const ultimaVisible = visibles.length > 0 ? visibles[visibles.length - 1] : null;
  const antesDelReloj = reloj ? played.slice(0, reloj.q).reduce((t, q) => ({ f: t.f + q.for, a: t.a + q.against }), { f: 0, a: 0 }) : null;
  const mostrado = visibleScore(state, live, reloj);
  const totalFor = mostrado.f;
  const totalAgainst = mostrado.a;
  const diff = totalFor - totalAgainst;
  const parcialDe = (i: number, lado: 'for' | 'against'): number | string => {
    const q = played.filter((x) => !x.overtime)[i];
    if (!q) return '–';
    if (reloj && i > reloj.q) return '–';
    if (reloj && i === reloj.q) return lado === 'for' ? totalFor - antesDelReloj!.f : totalAgainst - antesDelReloj!.a;
    return q[lado];
  };
  // Los cuartos cerrados de verdad: sin el que corre en el reloj ni el que quedó en una pelota muerta.
  const cuartosCerrados = live.quarters.length;
  const regularPlayed = live.quarters.filter((q) => !q.overtime).length;
  const enDescanso = !reloj && !live.enCurso;
  const lastQ = cuartosCerrados > 0 ? live.quarters[cuartosCerrados - 1] : null;
  const lastDiff = lastQ ? lastQ.for - lastQ.against : 0;
  const hotStreak = enDescanso && !live.finished && lastQ !== null && lastDiff >= 6;
  const coldStreak = enDescanso && !live.finished && lastQ !== null && lastDiff <= -6;
  const comebackMode = enDescanso && !live.finished && played.length > 0 && diff <= -BALANCE.liveMatch.comebackDeficit;
  const holdMode = enDescanso && !live.finished && played.length > 0 && diff >= BALANCE.liveMatch.comebackDeficit;
  const injuryNote = enDescanso ? (lastQ?.notes.find((n) => tipoNota(n) === 'lesion') ?? null) : null;

  const segundosReloj = reloj ? Math.floor(Math.min(relojFin, reloj.t) * 60 + 1e-6) : 0;
  const tiempoReloj = `${Math.floor(segundosReloj / 60)}:${String(segundosReloj % 60).padStart(2, '0')}`;
  const nombreCuarto = (i: number) => (played[i]?.overtime || i >= 4 ? nombreSuplementario(i) : `${Q_LABELS[Math.min(i, 3)]} cuarto`);
  const minutoEnCurso = live.enCurso ? arranqueDelCuarto(live, cuartosCerrados) + largoDelTramo(live.enCurso) * (live.enCurso.tramos?.length ?? 0) : 0;
  const momento = reloj
    ? `${nombreCuarto(reloj.q)} · ${tiempoReloj}${reloj.pausa ? ' · pausado' : ''}`
    : live.enCurso
      ? `${nombreCuarto(cuartosCerrados)} · ${minutoEnCurso}' · pelota muerta`
      : live.finished
        ? 'Final'
        : played.length === 0
          ? 'Antes del salto'
          : regularPlayed === 2 && !hasOT
            ? 'Entretiempo'
            : hasOT
              ? `Fin del ${nombreSuplementario(cuartosCerrados - 1).toLowerCase()}`
              : `Fin del ${Q_LABELS[Math.min(regularPlayed, 4) - 1]} cuarto`;

  const byId = (id: string) => state.players.find((p) => p.id === id)!;
  const apellidoNuestro = (p: Player) => apellidoEnPlantel(p, state.players);
  const vitals = visibleVitals(live, reloj);
  const onCourt = vitals.onCourt.map(byId);
  const bench = live.squad.filter((id) => !vitals.onCourt.includes(id)).map(byId);
  const refQueEntra = !vitals.onCourt.includes(live.starId) && live.onCourt.includes(live.starId) ? byId(live.starId) : null;
  const freshOf = (id: string) => Math.round(vitals.playerFresh[id] ?? 70);
  const minsOf = (id: string) => Math.floor((vitals.minutes[id] ?? 0) + 1e-6);
  const ptsOf = (id: string) => (live.stats[id]?.pts ?? 0) - ptsOcultos(id);
  const legsCls = (v: number) => (v >= 65 ? 'good' : v >= 40 ? 'warn' : 'bad');
  // Las dos fuerzas en la escala con que se juega (dic 2026): lo que rinden
  // ahora, con piernas y ánimo. El "nivel" del rival y el ≈ de los nuestros
  // iban en escalas distintas (≈55 contra ≈75 en un partido parejo).
  const fuerzas = fuerzaEnCancha(state, { ...live, onCourt: vitals.onCourt, playerFresh: vitals.playerFresh, rivalFreshness: vitals.rivalFreshness }, rival);

  const rivalCinco = rivalLineup(state, live);
  // En la cancha, el rival que se apellida como uno de los nuestros lleva la inicial.
  const nuestrosApellidos = state.players.filter((p) => !p.leftClub).map((p) => apellido(p.name));
  // La defensa del rival que VISTE: con el reloj corriendo, la del último
  // tramo que terminó (el cambio se anuncia al final del tramo, no antes).
  const defensaVista: DefenseTactic = (() => {
    if (!reloj) return rivalDefenseDe(live, rival);
    let vista: DefenseTactic | undefined;
    cuartos.forEach((q, i) => {
      if (i > reloj.q) return;
      const base = arranqueDelCuarto(live, i);
      const len = largoDelTramo(q);
      (q.tramos ?? []).forEach((t, k) => {
        if (i < reloj.q || base + (k + 1) * len <= reloj.t + 1e-6) vista = t.rivalDefense ?? vista;
      });
    });
    return vista ?? rivalDefensePorEstilo(rival.style);
  })();
  const rivalPtsTotal = rivalBoxScore(state, live);
  const rivalPts: Record<string, number> = {};
  for (const [id, n] of Object.entries(rivalPtsTotal)) rivalPts[id] = n - ptsOcultos(id);
  // Quién acaba de entrar en un cambio (nuestro o del rival): su ficha aparece
  // con un aro verde un momento, en vez de estar de golpe en el lugar del que
  // salió (Art Bible §15, "sustituciones"; dic 2026). Se compara con los cinco
  // del render anterior; al abrir la pantalla nadie "entra". El plazo va en
  // tiempo real para que un render más (el reloj corre) no corte la animación.
  const ahora = Date.now();
  const enCancha = new Set([...vitals.onCourt, ...rivalCinco.court.map((p) => p.id)]);
  const entradas = entradasRef.current;
  if (entradas.antes) for (const id of enCancha) if (!entradas.antes.has(id)) entradas.hasta.set(id, ahora + 1200);
  entradas.antes = enCancha;
  const recienEntro = (id: string) => (entradas.hasta.get(id) ?? 0) > ahora;
  // Quién acaba de anotar: la ficha late un momento en la cancha. El triple
  // late más fuerte (Art Bible §15, "triple o jugada importante"; dic 2026).
  const acabaDeAnotar = reloj && ultimaVisible && reloj.t - ultimaVisible.t < 0.9 ? ultimaVisible.quienId : null;
  const fueTriple = acabaDeAnotar !== null && ultimaVisible?.pts === 3;
  const anotoCls = (id: string) => (acabaDeAnotar === id ? (fueTriple ? ' anoto triple' : ' anoto') : '');
  // Tensión de reloj (Art Bible §15): los dos últimos minutos del 4° cuarto o de
  // un suplementario con el partido a seis o menos, el reloj se pone en rojo.
  const tension = !!reloj && reloj.q >= 3 && relojFin - reloj.t <= 2 && Math.abs(diff) <= 6;

  // Lo que va a hacer el plan "Rota solo" al arrancar el próximo cuarto (dic
  // 2026): en el descanso la cancha muestra a los que terminaron el cuarto, y
  // el cambio de cinco recién se leía en el relato del cuarto siguiente. Ahora
  // el descanso dice quiénes entran y quiénes salen, y que un cambio tuyo lo frena.
  const planProx = enDescanso && !live.finished ? planDelProximoCuarto(state, live) : null;
  const planCinco = planProx && !planProx.frenado && planProx.five.length === 5 ? planProx.five : null;
  // Con el DT al mando, lo mismo: lo que va a hacer su piloto en el descanso.
  const dtCinco = enDescanso && live.quarters.length <= 3 ? cincoDelDT(state, live) : null;
  const quienDT = state.coach ? shortName(state.coach.name) : 'el DT';
  const cincoProx = planCinco ?? dtCinco;
  const entranPlan = cincoProx ? cincoProx.filter((id) => !live.onCourt.includes(id)) : [];
  const salenPlan = cincoProx ? live.onCourt.filter((id) => !cincoProx.includes(id)) : [];
  // El período que viene, para el anuncio del descanso: "el 2° cuarto" o "el suplementario".
  const qProx = live.quarters.length;
  const cuartoPlan = !(planProx || dtCinco) ? '' : qProx >= 4 ? 'supl.' : `${qProx + 1}°`;
  const elPeriodo = qProx >= 5 ? `el ${qProx - 3}° suplementario` : qProx === 4 ? 'el suplementario' : `el ${qProx + 1}° cuarto`;
  // Con el nombre corto de la fila ("Chino", no "Rodríguez"): la frase y la marca dicen lo mismo.
  const plantelNombres = state.players.filter((x) => !x.leftClub).map((x) => x.name);
  const cortoNuestro = (id: string) => cortoEnPlantel(byId(id).name, plantelNombres);
  // Los cinco que van a jugar el próximo cuarto: los del plan, o los que están.
  const losQueJuegan = entranPlan.length > 0 ? cincoProx!.map(byId) : onCourt;

  // El aviso de cansancio: alguien que va a jugar fundido y un recambio con piernas.
  const cansado = losQueJuegan.find((p) => freshOf(p.id) < 45);
  const recambio = cansado
    ? live.squad
        .filter((id) => !losQueJuegan.some((p) => p.id === id))
        .map(byId)
        .find((p) => isSelectable(p) && canEnterCourt(live, p.id) && freshOf(p.id) > freshOf(cansado.id) + 12)
    : undefined;
  // El puesto sin cubrir (dic 2026): el motor lo cobra en cada tramo y el
  // relato lo dice después ("falta un base natural y se nota"); antes del
  // cuarto, con el cambio recién hecho, la pantalla no decía nada.
  // Sólo cuando estos cinco son los que salen: con el DT o con "Rota solo" la
  // unidad del próximo cuarto la elige el plan (y el plan no deja huecos si
  // tiene con qué), salvo en el salto inicial.
  const salenEstos = !live.autoRotation && ((live.plan ?? 'manual') === 'manual' || live.quarters.length === 0);
  const sinPuesto = salenEstos ? posicionesSinCubrir(onCourt) : [];
  const tapaHueco = bench.find((p) => sinPuesto.includes(p.position) && isSelectable(p) && canEnterCourt(live, p.id));
  // Los que reservaste vos (cuatro faltas "para el final", el de la técnica, el
  // del roce): el plan y el DT no los ponen. En el último descanso, si siguen en
  // el banco, se recuerda (dic 2026: "Sacarlo y guardarlo para el final" y nadie
  // lo volvía a poner; terminaba quejándose en el vestuario).
  const guardados =
    enDescanso && !live.finished && live.quarters.length >= 3
      ? (live.heldOut ?? [])
          .filter((id) => !live.onCourt.includes(id) && live.squad.includes(id) && canEnterCourt(live, id))
          .map(byId)
          .filter((p) => isSelectable(p))
      : [];
  const sinPuestoTxt =
    sinPuesto.length <= 1
      ? (sinPuesto[0] ?? '').toLowerCase()
      : `${sinPuesto.slice(0, -1).map((x) => x.toLowerCase()).join(', ')} ni ${sinPuesto[sinPuesto.length - 1].toLowerCase()}`;

  // El cambio preparado: tocás el ⇄ de uno en cancha (sale) y el de uno del
  // banco (entra); se confirma en un solo lugar. El arrastre sigue valiendo.
  const preparado = saleSel && entraSel;
  const confirmar = () => {
    if (!saleSel || !entraSel) return;
    dispatch({ type: 'SUBSTITUTE', outId: saleSel, inId: entraSel });
    setSaleSel(null);
    setEntraSel(null);
  };
  const cancelar = () => {
    setSaleSel(null);
    setEntraSel(null);
  };
  const cambioEnCurso = (saleSel || entraSel) && !live.finished;
  // El motor cierra el partido entero al empezar el último tramo del 4° cuarto
  // (o del suplementario): `live.finished` ya es true mientras el reloj todavía
  // cuenta esos minutos. Lo que se VE como final espera al reloj: con 38:00 y
  // 60-57 en pantalla, el pie ya decía "Final: 60-57" (el final fue 64-60),
  // "Terminó el partido" y "Saltar el suplementario" sin suplementario (dic 2026).
  const finVisto = live.finished && !reloj;
  // El hueco que abre el cambio, antes de confirmarlo (dic 2026): sacar al único
  // pívot por un alero se enteraba recién después, en la línea de abajo de la
  // cancha. Cuenta si este quinteto es el que juega: el del cuarto en curso
  // (pelota muerta) o el que sale al próximo sin plan que lo rehaga.
  const huecoNuevo =
    preparado && (salenEstos || !!live.enCurso)
      ? posicionesSinCubrir(onCourt.map((p) => (p.id === saleSel ? byId(entraSel) : p))).filter(
          (pos) => !posicionesSinCubrir(onCourt).includes(pos)
        )
      : [];
  // Escape deshace el cambio a medio armar; sin cambio armado, el marco lo usa para volver al Tablero.
  useEscape(() => {
    if (!cambioEnCurso) return false;
    cancelar();
    return true;
  });
  // La incidencia se contesta con el número del renglón, como el evento de la semana.
  useTeclasOpciones(
    live.pendingIncident?.options.length ?? 0,
    live.pendingIncident && !reloj ? (i) => dispatch({ type: 'INCIDENT_CHOICE', index: i }) : null
  );
  /* El cambio preparado vive en el pie, que es lo único que nunca se mueve
     (design/PLAN_MARCO_FIJO.md): con el scroll único, a 1366×768 un panel de
     cambio debajo del banco caía detrás del pie y tocar ⇄ dos veces no
     mostraba ningún botón. La tira "Sale → Entra" aparece arriba de los
     mandos, con Confirmar y Cancelar. */
  const nombreCorto = (id: string) => `${POS_ABBR[byId(id).position]} · ${apellidoNuestro(byId(id))}`;
  const cambioEnPie = cambioEnCurso ? (
    <div className="vivo-cambio" role="group" aria-label="Cambio preparado">
      <span className="vivo-cambio-t"><Icon name="cambio" size={14} /> Cambio</span>
      <span className={`vivo-cambio-caja sale${saleSel ? '' : ' vacia'}`}>
        <small>Sale</small>
        <span>{saleSel ? nombreCorto(saleSel) : 'tocá ⇄ en uno de la cancha'}</span>
      </span>
      <span className="vivo-cambio-flecha">→</span>
      <span className={`vivo-cambio-caja entra${entraSel ? '' : ' vacia'}`}>
        <small>Entra</small>
        <span>{entraSel ? nombreCorto(entraSel) : 'tocá ⇄ en uno del banco'}</span>
      </span>
      <button className="vivo-confirmar" disabled={!preparado} onClick={confirmar} title="Confirmar el cambio">
        Confirmar
      </button>
      <button className="ghost" onClick={cancelar}>Cancelar</button>
      {huecoNuevo.length > 0 && (
        <span className="vivo-cambio-aviso">
          Queda sin {huecoNuevo.map((x) => x.toLowerCase()).join(' ni ')} de oficio
        </span>
      )}
    </div>
  ) : null;
  const onDropFila = (lado: 'court' | 'bench', target: Player) => (e: React.DragEvent) => {
    e.preventDefault();
    if (live.finished) return;
    const dragged = e.dataTransfer.getData('text/plain');
    if (!dragged || dragged === target.id) return;
    const draggedOnCourt = live.onCourt.includes(dragged);
    if (draggedOnCourt === (lado === 'court')) return;
    // Al que no puede entrar (afuera por hoy, o todavía no llegó) no se lo suelta en cancha.
    if (!canEnterCourt(live, draggedOnCourt ? target.id : dragged)) return;
    setSaleSel(draggedOnCourt ? dragged : target.id);
    setEntraSel(draggedOnCourt ? target.id : dragged);
  };

  const filaNuestra = (p: Player, lado: 'court' | 'bench') => {
    const fresh = freshOf(p.id);
    const sel = lado === 'court' ? saleSel === p.id : entraSel === p.id;
    const esRef = live.starId === p.id && lado === 'court';
    // Expulsado, con cinco faltas o sacado resentido: no vuelve a entrar hoy.
    // El que se lesionó en el partido también: el motor no lo deja volver
    // (isSelectable), pero el ⇄ se veía activo y no hacía nada (dic 2026).
    const lesionado = lado === 'bench' && !isSelectable(p);
    const fuera = lado === 'bench' && ((live.fueraDelPartido ?? []).includes(p.id) || lesionado);
    // El que avisó que llega para el segundo tiempo todavía no está en el
    // gimnasio: el motor no lo deja entrar hasta el 3er cuarto, y el banco lo
    // tiene que decir (antes el ⇄ se podía tocar y el cambio no pasaba nunca).
    const noLlego = lado === 'bench' && !fuera && !canEnterCourt(live, p.id);
    const bloqueado = fuera || noLlego;
    const reservado = lado === 'bench' && !fuera && !!live.heldOut?.includes(p.id);
    // Lo que el plan va a hacer con él al arrancar el próximo cuarto.
    const planMarca = lado === 'court' ? salenPlan.includes(p.id) && 'sale' : entranPlan.includes(p.id) && 'entra';
    // Lo que se le vio (D-03): una lectura con error, desde el 2° cuarto.
    const lectura = !fuera ? live.lectura?.[p.id] : undefined;
    const conMarca = esRef || fuera || noLlego || reservado || !!planMarca || !!lectura;
    const nombresPlantel = state.players.filter((x) => !x.leftClub).map((x) => x.name);
    return (
      <div
        key={p.id}
        className={`vivo-j${sel ? (lado === 'court' ? ' sale' : ' entra') : ''}${fuera ? ' fuera' : ''}${noLlego ? ' no-llego' : ''}`}
        draggable={!live.finished && !bloqueado}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', p.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDropFila(lado, p)}
        title={
          lesionado
            ? `${p.name} · se lesionó: no vuelve a entrar`
            : fuera
            ? `${p.name} · afuera por hoy: no vuelve a entrar`
            : noLlego
              ? `${p.name} · llega para el segundo tiempo: entra desde el 3er cuarto`
              : `${p.name} · ${p.position} · piernas ${fresh} · ${minsOf(p.id)}' jugados`
        }
      >
        <span className="vivo-j-pos">{POS_ABBR[p.position]}</span>
        <span className="vivo-j-nom">
          {/* Con una marca al lado (la estrella, "reservado", "afuera", "llega
              al 3°") el nombre completo no entra en la notebook y quedaba en
              '"Tato" Fernán…' o 'Gonzal…': ahí va el corto, el de la fila de
              pie (partido.css); en pantalla ancha, el completo.
              El completo sigue en el título de la fila. */}
          <PlayerLink id={p.id}>
            {conMarca ? (
              <>
                <span className="vivo-nom-largo">{p.name}</span>
                <span className="vivo-nom-corto">{cortoEnPlantel(p.name, nombresPlantel)}</span>
              </>
            ) : (
              p.name
            )}
          </PlayerLink>
          {esRef && <span className="vivo-j-ref" title="La referencia del ataque"><Icon name="estrella" size={11} /></span>}
          {/* El que salió por tu decisión y puede volver (el que guardaste con
              cuatro faltas, el que sacaste hasta que se enfríe) lleva
              "reservado". El que no vuelve hoy (resentido, expulsado, cinco
              faltas) ya va tachado y con su título: decirle también
              "reservado · vuelve cuando lo pongas vos" era contradecir la
              incidencia que acababa de prometer "se queda afuera lo que resta". */}
          {lado === 'bench' && !fuera && live.heldOut?.includes(p.id) && (
            <small className="vivo-j-nota" title="Reservado por tu decisión. Vuelve cuando lo pongas vos.">
              reservado
            </small>
          )}
          {fuera && <small className="vivo-j-nota">{lesionado ? 'lesionado' : 'afuera'}</small>}
          {noLlego && <small className="vivo-j-nota">llega al 3°</small>}
          {/* Con la marca del plan, la palabra va sólo en pantalla ancha (31/12):
              en el descanso, cuando se deciden los cambios, la marca la tapaba
              siempre con "Rota solo". En la notebook no entra: queda el color
              de los puntos (partido.css, .con-plan). */}
          {lectura && (
            <small
              className={`vivo-j-nota dia-${lectura}${planMarca ? ' con-plan' : ''}`}
              title={
                lectura === 'enchufado'
                  ? 'Lo que se le vio hasta ahora: viene enchufado. Es una impresión, no un dato.'
                  : 'Lo que se le vio hasta ahora: no le entra. Puede ser un mal día o mala suerte.'
              }
            >
              {lectura === 'enchufado' ? 'enchufado' : 'no le entra'}
            </small>
          )}
          {planMarca && (
            <small
              className={`vivo-j-nota plan-${planMarca}`}
              title={
                planCinco
                  ? `El plan lo ${planMarca === 'sale' ? 'saca' : 'mete'} para ${elPeriodo}. Un cambio tuyo en este descanso frena el plan.`
                  : `${quienDT.charAt(0).toUpperCase()}${quienDT.slice(1)} lo ${planMarca === 'sale' ? 'saca' : 'mete'} para ${elPeriodo}.`
              }
            >
              {planMarca} al {cuartoPlan}
            </small>
          )}
        </span>
        {/* Los puntos llevan la lectura también: con la marca del plan ("sale
            al 2°") no queda lugar para la palabra. */}
        <span
          className={`vivo-j-pts${lectura ? ` dia-${lectura}` : ''}`}
          title={lectura === 'enchufado' ? 'Viene enchufado (una impresión, no un dato)' : lectura === 'apagado' ? 'No le entra (puede ser un mal día o mala suerte)' : undefined}
        >
          {ptsOf(p.id)}
        </span>
        <span className="vivo-j-piernas" title={`Piernas ${fresh} · rinde ≈${Math.round(rindeEnCancha(p, fresh))} (la misma escala que el rival)`}>
          <span className="mini-medidor"><i className={legsCls(fresh)} style={{ width: `${fresh}%` }} /></span>
          <b className={legsCls(fresh)}>{fresh}</b>
        </span>
        <button
          className={`vivo-j-swap${sel ? ' on' : ''}`}
          disabled={live.finished || bloqueado}
          title={lesionado ? 'Lesionado' : fuera ? 'Afuera por hoy' : noLlego ? 'Llega para el segundo tiempo' : lado === 'court' ? 'Sale' : 'Entra'}
          aria-label={lado === 'court' ? `Sacar a ${p.name}` : `Meter a ${p.name}`}
          onClick={() => (lado === 'court' ? setSaleSel(sel ? null : p.id) : setEntraSel(sel ? null : p.id))}
        >
          <Icon name="cambio" size={13} />
        </button>
      </div>
    );
  };

  const filaRival = (p: WorldPlayer, enCancha: boolean) => (
    <div key={p.id} className={`vivo-j rival${enCancha ? '' : ' banco'}`}>
      <span className="vivo-j-pos">{POS_ABBR[p.position]}</span>
      {/* A 1280 el panel del rival cortaba los nombres largos ("Richard Perdo…",
          "Cristian Herná…"): el apellido entero manda, y el nombre va en inicial
          cuando no entra (dic 2026). El nombre completo queda en el title. */}
      <span className="vivo-j-nom" title={`${p.firstName} ${p.lastName}`}>
        <WorldPlayerLink id={p.id}>
          {`${p.firstName} ${p.lastName}`.length > 14 ? `${p.firstName[0]}. ${p.lastName}` : `${p.firstName} ${p.lastName}`}
        </WorldPlayerLink>
      </span>
      <span className="vivo-j-pts">{enCancha ? (rivalPts[p.id] ?? 0) : '–'}</span>
      <span className="vivo-j-nivel" title={`Rinde ahora, con las piernas de su equipo (nivel ≈${p.level}). Misma escala que la fuerza nuestra.`}>
        ≈{Math.round(rindeRival(p.level, vitals.rivalFreshness))}
      </span>
    </div>
  );

  // La pizarra nuestra del tramo que está jugando el reloj (el cambio de
  // táctica entra en la pelota muerta, no cuando se toca el botón).
  const pizarraEnJuego = (): { defense: DefenseTactic; attack: AttackTactic } => {
    const q = reloj ? cuartos[reloj.q] : undefined;
    const tramos = q?.tramos ?? [];
    if (!reloj || !q || tramos.length === 0) return { defense: live.defense, attack: live.attack };
    const k = Math.floor((reloj.t - arranqueDelCuarto(live, reloj.q)) / largoDelTramo(q));
    const t = tramos[Math.max(0, Math.min(tramos.length - 1, k))];
    return { defense: t.defense ?? live.defense, attack: t.attack ?? live.attack };
  };
  const nuestrosSlots = bySlots(onCourt);
  const rivalSlots = bySlots(rivalCinco.court);
  // La cancha en movimiento (dic 2026): con el reloj corriendo, cada uno va
  // donde lo pone la jugada (ver `game/coreografia.ts`). Sin reloj (en el
  // descanso, antes de salir, "menos movimiento"), la media cancha de siempre.
  const escena =
    reloj && !reducedMotion()
      ? escenaDeCancha({
          t: reloj.t,
          inicioCuarto: arranqueDelCuarto(live, reloj.q),
          jugadas: jugadasDelCuarto(state, live, reloj.q),
          nuestros: nuestrosSlots.flatMap((p) => (p ? [p.id] : [])),
          rivales: rivalSlots.flatMap((p) => (p ? [p.id] : [])),
          defensaNuestra: pizarraEnJuego().defense,
          defensaRival: defensaVista,
          ataqueNuestro: pizarraEnJuego().attack,
          referencia: live.starId,
        })
      : null;
  // El que va a tirar se marca (con el aro naranja si es de tres) y el que da
  // el pase de la asistencia, con un aro más fino.
  // Los que defienden van un poco atrás de los que atacan mientras se juega la
  // posesión (con su apellido, sobre el color de su camiseta).
  const defiende = (id: string, nuestro: boolean): boolean =>
    !!escena?.atacan && (escena.momento === 'ataque' || escena.momento === 'pase' || escena.momento === 'tiro' || escena.momento === 'libre' || escena.momento === 'canasta') && (escena.atacan === 'nosotros') !== nuestro && id !== escena.tirador;
  const accionCls = (id: string): string => {
    if (!escena) return '';
    if (escena.tirador === id && (escena.momento === 'tiro' || escena.momento === 'libre')) return escena.puntos === 3 ? ' tira de-tres' : ' tira';
    if (escena.pasador === id && (escena.momento === 'pase' || escena.momento === 'tiro')) return ' pasa';
    return '';
  };
  const lugarDe = (id: string, quieto: Punto): React.CSSProperties => {
    // Quieta (antes del salto, en el descanso), la media cancha sube un poco:
    // abajo va el zócalo con la ayuda, que ahí es larga (quién entra y por qué).
    const p = escena?.pos[id] ?? { x: quieto.x, y: 6 + quieto.y * 0.8 };
    return posicionFicha(p.x, p.y);
  };
  const dificultad = rivalDifficulty(rival, live.fuerzaAlSalto ?? fuerzas);
  // El cuarto que se está jugando (o el que quedó en una pelota muerta), para marcarlo en los parciales.
  const cuartoActual = reloj ? reloj.q : live.enCurso ? cuartosCerrados : -1;
  const parcial = (i: number) => {
    const f = parcialDe(i, 'for');
    const a = parcialDe(i, 'against');
    return f === '–' && a === '–' ? '–' : `${f}-${a}`;
  };
  /* Si el rival viste nuestro mismo color (uno de cada diez clubes), su anillo
     y su punto en el relato pasan al segundo color, con filo oscuro porque
     es el claro: con los dos iguales no se sabía quién había anotado. */
  const mismoColor = rivalColores[0].toLowerCase() === nuestrosColores[0].toLowerCase();
  const camisetaRival = mismoColor ? rivalColores[1] : rivalColores[0];
  const colores = {
    '--nuestro': nuestrosColores[0],
    '--rival': camisetaRival,
    // La letra del apellido sobre el color de cada camiseta (dic 2026).
    '--nuestro-tinta': tintaSobre(nuestrosColores[0]),
    '--rival-tinta': tintaSobre(camisetaRival),
    ...(mismoColor ? { '--rival-filo': 'rgba(10, 18, 26, 0.85)' } : {}),
  } as React.CSSProperties;
  const hayDrama = hotStreak || coldStreak || comebackMode || holdMode || !!injuryNote;

  // La letra chica del partido, dicha una vez, debajo de la cancha.
  const leyenda = finVisto ? (
    <>Terminó el partido. <b>Espacio</b> abre el informe.</>
  ) : reloj ? (
    <>
      {live.finished
        ? 'Los últimos minutos: ya no queda pelota muerta para cambios.'
        : live.minutoPedido
        ? 'Pediste minuto: corre en la próxima pelota muerta.'
        : reloj.pausa
          ? 'Reloj parado: armá el cambio y seguí cuando quieras.'
          : 'En vivo: los cambios y la táctica entran en la próxima pelota muerta.'}{' '}
      <b>Espacio</b> {reloj.pausa ? 'sigue' : 'pausa'}.
    </>
  ) : live.pendingIncident ? (
    <>
      Resolvé la incidencia antes de seguir jugando:{' '}
      {live.pendingIncident.options.length === 1 ? (
        <><b>1</b> también elige.</>
      ) : (
        <><b>{live.pendingIncident.options.slice(1).map((_o, i) => i + 1).join(', ')} o {live.pendingIncident.options.length}</b> también eligen.</>
      )}
    </>
  ) : (
    <>
      {cansado && (
        <>
          <b className="warn">{shortName(cansado.name)} está cansado</b> ({freshOf(cansado.id)} de piernas).{' '}
          {recambio ? <>Tenés recambio en el banco: <b>{shortName(recambio.name)}</b> ({freshOf(recambio.id)}). </> : 'No queda nadie con más piernas en el banco. '}
        </>
      )}
      {sinPuesto.length > 0 && (
        <>
          <b className="warn">Sin {sinPuestoTxt} de oficio en cancha</b>: se paga en el juego.{' '}
          {tapaHueco && <>En el banco está <b>{shortName(tapaHueco.name)}</b>. </>}
        </>
      )}
      {guardados.length > 0 && (
        <>
          <b className="warn">
            {listaY(guardados.map((p) => cortoNuestro(p.id)))} {guardados.length > 1 ? 'siguen reservados' : 'sigue reservado'}
          </b>
          : nadie más {guardados.length > 1 ? 'los' : 'lo'} pone; para el cierre, {guardados.length > 1 ? 'metelos' : 'metelo'} vos con el ⇄.{' '}
        </>
      )}
      {planProx?.frenado ? (
        <>
          <b>Plan en pausa:</b> hiciste cambios en este descanso, así que {elPeriodo} lo juegan estos cinco
          {planProx.qIndex < 3 ? ' y en el siguiente vuelve a rotar' : ''}.{' '}
        </>
      ) : dtCinco && entranPlan.length > 0 ? (
        <>
          <b>Para {elPeriodo}</b>, {quienDT} hace cambios: entra{entranPlan.length > 1 ? 'n' : ''}{' '}
          <b>{listaY(entranPlan.map(cortoNuestro))}</b> por {listaY(salenPlan.map(cortoNuestro))}. Para decidir vos, tocá <b>Vos</b>.{' '}
        </>
      ) : entranPlan.length > 0 ? (
        <>
          <b>Para {elPeriodo}</b>, el plan {PLAN_FRASE[planProx!.preset]}:{' '}
          entra{entranPlan.length > 1 ? 'n' : ''} <b>{listaY(entranPlan.map(cortoNuestro))}</b>
          {entranPlan.length < 5 && <> por {listaY(salenPlan.map(cortoNuestro))}</>}. Un cambio tuyo lo frena.{' '}
        </>
      ) : (
        <>Piernas nuestras en cancha: <b>{Math.round(courtFreshness(live))}</b>.{' '}</>
      )}
      {/* Con el anuncio de los cambios, la línea ya ocupa dos renglones: la de
          la táctica (la misma en cada descanso) se omite para no comerle el
          relato a 1366×768. */}
      {live.enCurso
        ? 'La táctica entra en la próxima pelota muerta. '
        : entranPlan.length === 0 && !planProx?.frenado
          ? live.quarters.length === 0
            ? 'La táctica que elijas arranca con el salto; el rival también juega. '
            : live.quarters.length >= 4
              ? 'La táctica se aplica desde el suplementario; el rival también juega. '
              : 'La táctica se aplica desde el próximo cuarto; el rival también juega. '
          : ''}
      <b>Espacio</b> juega.
    </>
  );

  const parcialTxt = (
    <>
      {hotStreak && lastQ && <span>Parcial <b className="good">{lastQ.for}-{lastQ.against}</b>: estamos en racha.</span>}
      {coldStreak && lastQ && <span>Nos metieron un <b className="bad">{lastQ.against}-{lastQ.for}</b>.</span>}
      {comebackMode && <span><b className="warn">{-diff} abajo</b>: a morder cada pelota.</span>}
      {holdMode && <span><b className="warn">Ojo</b>: {rival.name} sale a descontar.</span>}
    </>
  );
  // Debajo de la cancha la lesión no se repite: ya la cuentan el relato y la
  // planilla ("lesionado"), y ahí le comía dos renglones al relato.
  const hayParcial = hotStreak || coldStreak || comebackMode || holdMode;

  return (
    <div className="partido-pantalla vivo">
      {/* ---------- El marcador: el héroe, sin caja ---------- */}
      <header className="vivo-marcador v1-hero" aria-label="Marcador">
        <div className="v1-eyebrow vivo-contexto">
          <b>{weekLabel(state.week, state.seasonLength).replace('Semana', 'Fecha')}</b>
          {' · '}{state.week <= state.seasonLength ? 'Fase regular' : 'Playoffs'}
          {' · '}<b className={`vivo-dif ${dificultad.cls}`}>{dificultad.label}</b>
          {' · '}<span title={`${style.desc} ${style.advice}`}>{style.label}</span>
        </div>
        <div className="vivo-versus">
          <div className="vivo-equipo">
            <Crest seed={nuestroClub?.id ?? 'club'} name={state.club.name} colors={nuestrosColores} founded={nuestroClub?.founded} size={64} />
            <div>
              <div className="vivo-nombre">{state.club.name}</div>
              <div className="vivo-sub">{barrioDe(nuestroEquipo?.venueId) || 'Local'}</div>
            </div>
          </div>
          <div className="vivo-tanto" data-lado="nuestro">
            {/* Con el reloj corriendo, el tanto que cambia late (UI_V2 §3): la
                clave por valor lo vuelve a montar y la animación corre una vez. */}
            <span key={reloj ? totalFor : 'quieto'} className={`${diff < 0 ? 'abajo' : ''}${reloj ? ' late' : ''}`}>{totalFor}</span>
          </div>
          <div className="vivo-reloj">
            {/* El final cae como un sello, en verde o rojo (Art Bible §15, "resultado final"). */}
            <span className={`vivo-momento${tension ? ' tension' : ''}${finVisto ? (diff > 0 ? ' final gano' : diff < 0 ? ' final perdio' : ' final') : ''}`}>
              {reloj && !reloj.pausa && <i className="vivo-punto" aria-hidden="true" />}
              {momento}
            </span>
            <span className="vivo-cuartos" title="Parciales por cuarto (nosotros-ellos)">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={i === cuartoActual ? 'on' : i < cuartosCerrados ? 'jugado' : ''}>
                  <b>Q{i + 1}</b> {parcial(i)}
                </span>
              ))}
              {hasOT && (
                <span className={reloj || live.enCurso?.overtime ? 'on' : 'jugado'}>
                  <b>PR</b>{' '}
                  {reloj
                    ? '–'
                    : `${played.filter((q) => q.overtime).reduce((t, q) => t + q.for, 0)}-${played.filter((q) => q.overtime).reduce((t, q) => t + q.against, 0)}`}
                </span>
              )}
            </span>
          </div>
          <div className="vivo-tanto" data-lado="rival">
            <span key={reloj ? totalAgainst : 'quieto'} className={`${diff > 0 ? 'abajo' : ''}${reloj ? ' late' : ''}`}>{totalAgainst}</span>
          </div>
          <div className="vivo-equipo rival">
            <div>
              <div className="vivo-nombre"><RivalLink id={rival.id}>{rival.name}</RivalLink></div>
              <div className="vivo-sub">{barrioDe(rivalEquipo?.venueId) || 'Visitante'}</div>
            </div>
            <Crest seed={rivalClub?.id ?? rival.id} name={rival.name} colors={rivalColores} founded={rivalClub?.founded} size={64} />
          </div>
        </div>
        {hayDrama && (
          <p className="v1-frase vivo-drama vivo-drama-arriba">
            {parcialTxt}
            {injuryNote && <span className="vivo-drama-lesion"><TextoConIcono text={injuryNote} /></span>}
          </p>
        )}
      </header>

      {/* ---------- La cancha, con un equipo a cada lado ---------- */}
      <div className="vivo-cuerpo">
        <aside className="vivo-lado v1-planilla" aria-label="Nuestro equipo">
          <h3 className="vivo-lado-tit">
            <Crest seed={nuestroClub?.id ?? 'club'} name={state.club.name} colors={nuestrosColores} founded={nuestroClub?.founded} size={24} />
            <span>{state.club.name}</span>
          </h3>
          <div className="vivo-grupo"><span>En cancha</span><span>Pts</span><span>Piernas</span></div>
          {onCourt.map((p) => filaNuestra(p, 'court'))}
          <div className="vivo-grupo banco"><span>Banco</span></div>
          {bench.length > 0 ? bench.map((p) => filaNuestra(p, 'bench')) : <p className="vivo-vacio">No citaste suplentes: no hay cambios posibles.</p>}

          <div className="vivo-mandos v1-renglon">
            <div className="vivo-mando-fila par">
              <span className="vivo-k">Cambios</span>
              <div className="segmented">
                <button className={!live.autoRotation ? 'on' : ''} disabled={live.finished} title="Los cambios son tuyos" onClick={() => dispatch({ type: 'SET_AUTO_ROTATION', on: false })}>
                  Vos
                </button>
                <button className={live.autoRotation ? 'on' : ''} disabled={live.finished} title={state.coach ? `${state.coach.name} hace los cambios entre cuartos` : 'El DT hace los cambios entre cuartos'} onClick={() => dispatch({ type: 'SET_AUTO_ROTATION', on: true })}>
                  {state.coach ? (
                    <>
                      <span className="vivo-dt-largo">DT {shortName(state.coach.name)}</span>
                      <span className="vivo-dt-corto">DT</span>
                    </>
                  ) : (
                    'DT'
                  )}
                </button>
              </div>
            </div>
            {!live.autoRotation && bench.length > 0 && (
              <div className="vivo-mando-fila par">
                <span className="vivo-k">Plan</span>
                <div className="segmented">
                  <button className={(live.plan ?? 'manual') === 'rotar' ? 'on' : ''} disabled={live.finished} title="Frescos en el 2° cuarto, titulares en el 3°, cerradores al final. Un cambio a mano manda por ese cuarto." onClick={() => dispatch({ type: 'SET_MATCH_PLAN', plan: 'rotar' })}>
                    Rota solo
                  </button>
                  <button className={(live.plan ?? 'manual') === 'manual' ? 'on' : ''} disabled={live.finished} title="Los cinco se quedan hasta que vos los muevas" onClick={() => dispatch({ type: 'SET_MATCH_PLAN', plan: 'manual' })}>
                    A mano
                  </button>
                </div>
              </div>
            )}
            {live.autoRotation && (
              <div className="vivo-mando-fila par">
                <span className="vivo-k">Directiva</span>
                <div className="segmented">
                  <button className={(live.directive ?? 'ganar') === 'ganar' ? 'on' : ''} disabled={live.finished} title="Descansa fundidos y mete a los mejores para cerrar" onClick={() => dispatch({ type: 'SET_AUTO_ROTATION', on: true, directive: 'ganar' })}>
                    A ganar
                  </button>
                  <button className={live.directive === 'repartir' ? 'on' : ''} disabled={live.finished} title="Rota el banco: todos suman minutos" onClick={() => dispatch({ type: 'SET_AUTO_ROTATION', on: true, directive: 'repartir' })}>
                    Juegan todos
                  </button>
                </div>
              </div>
            )}
            <div className="vivo-mando-fila">
              <span className="vivo-k">Unidad</span>
              <div className="vivo-unidades">
                {(
                  [
                    ['titulares', 'Titulares', 'Vuelven los cinco del arranque'],
                    ['segunda', '2da', 'Entra el banco: descansan los titulares'],
                    ['frescos', 'Frescos', 'Los cinco con más piernas ahora'],
                    ['cerradores', 'Cerradores', 'Los mejores acá y ahora, para cerrar'],
                  ] as const
                ).map(([id, label, tip]) => (
                  <button
                    key={id}
                    className={planCinco && planProx?.preset === id ? 'del-plan' : undefined}
                    disabled={live.finished}
                    title={planCinco && planProx?.preset === id ? `${tip}. Es la que pone el plan en ${elPeriodo}.` : tip}
                    onClick={() => dispatch({ type: 'APPLY_PRESET', preset: id })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="vivo-mando-fila">
              <span className="vivo-k">Referencia</span>
              <select
                className="vivo-select"
                value={live.starId}
                disabled={live.finished}
                title="A quién se la dan cuando el ataque es a la referencia. Si no elegís, es el mejor de los que están en cancha."
                onChange={(e) => {
                  dispatch({ type: 'SET_STAR', playerId: e.target.value });
                  // Elegida la referencia, el teclado vuelve al partido: con el
                  // foco en el desplegable, Espacio lo abría en vez de jugar o pausar.
                  e.target.blur();
                }}
              >
                {onCourt.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{live.starLocked && p.id === live.starId ? ' (elegido)' : ''}
                  </option>
                ))}
                {/* Con un cambio confirmado que todavía no entró (reloj en pausa,
                    espera la pelota muerta), el motor ya eligió la referencia entre
                    los que van a estar en cancha. Sin esta opción el select caía en
                    la primera de la lista y mostraba como referencia al que sale. */}
                {refQueEntra && (
                  <option value={refQueEntra.id}>{refQueEntra.name} (entra)</option>
                )}
              </select>
            </div>
          </div>
        </aside>

        <section className={`vivo-centro${live.pendingIncident && !reloj ? ' con-incidencia' : ''}`} aria-label="La cancha">
          <div className="vivo-cancha" style={colores}>
            <CanchaLineas />
            <div className="vivo-cancha-escudo">
              <Crest seed={nuestroClub?.id ?? 'club'} name={state.club.name} colors={nuestrosColores} founded={nuestroClub?.founded} size={40} />
            </div>
            {nuestrosSlots.map((p, i) =>
              p ? (
                <div
                  key={p.id}
                  className={`vivo-ficha nuestro${live.starId === p.id ? ' ref' : ''}${freshOf(p.id) < 45 ? ' fundido' : ''}${anotoCls(p.id)}${recienEntro(p.id) ? ' entra' : ''}${accionCls(p.id)}${defiende(p.id, true) ? ' defiende' : ''}`}
                  style={lugarDe(p.id, { x: HALF_SLOTS[i].x / 2, y: HALF_SLOTS[i].y })}
                  title={`${p.name} · ${p.position} · ${ptsOf(p.id)} pts · piernas ${freshOf(p.id)}`}
                >
                  <Cara clase="vivo-ficha-cara" persona={p} />
                  <span className="vivo-ficha-nom">{apellidoNuestro(p)}</span>
                </div>
              ) : null
            )}
            {rivalSlots.map((p, i) =>
              p ? (
                <div
                  key={p.id}
                  className={`vivo-ficha rival${anotoCls(p.id)}${recienEntro(p.id) ? ' entra' : ''}${accionCls(p.id)}${defiende(p.id, false) ? ' defiende' : ''}`}
                  style={lugarDe(p.id, { x: 100 - HALF_SLOTS[i].x / 2, y: HALF_SLOTS[i].y })}
                  title={`${p.firstName} ${p.lastName} · ${p.position} · rinde ≈${Math.round(rindeRival(p.level, vitals.rivalFreshness))}`}
                >
                  <Cara clase="vivo-ficha-cara" persona={p} camiseta={camisetaRival} />
                  <span className="vivo-ficha-nom">{apellidoEnEquipo(p, [...rivalCinco.court, ...rivalCinco.bench], nuestrosApellidos)}</span>
                </div>
              ) : null
            )}
            {escena && (
              <>
                {escena.jueces.map((j, n) => (
                  <span key={`juez${n}`} className={`vivo-juez${escena.pitazo && n === 0 ? ' pita' : ''}`} style={{ left: `${j.x}%`, top: `${j.y}%` }} title="Juez" aria-hidden="true" />
                ))}
                <span
                  className={`vivo-pelota${escena.pelota.enAire ? ' en-aire' : ''}${escena.momento === 'canasta' ? ' adentro' : ''}`}
                  style={{ left: `${escena.pelota.x}%`, top: `${escena.pelota.y}%` }}
                  aria-hidden="true"
                />
                {escena.momento === 'canasta' && escena.puntos === 3 && <span className="vivo-cartel-triple" style={{ left: `${escena.pelota.x < 50 ? 14 : 86}%` }}>¡TRIPLE!</span>}
              </>
            )}
            {/* La ayuda del momento va como zócalo de la cancha (dic 2026,
                "todo en un pantallazo"): abajo, el renglón que ocupaba era
                cancha que faltaba. */}
            <p className="v1-frase vivo-leyenda">{leyenda}</p>
          </div>

          {/* En la notebook el parcial va acá y no en el marcador: allá empujaba
              todo el cuerpo 25 px entre cuarto y cuarto y los mandos del DT
              volvían a quedar detrás de la consola (dic 2026). */}
          {hayParcial && <p className="v1-frase vivo-drama vivo-drama-centro">{parcialTxt}</p>}

          {/* Las tres ramas llevan `key`: sin ella React reusaba el mismo <div>
              del relato para la incidencia, y el alto que `ajustarRelato` le
              pone a mano al relato (max-height) quedaba pegado. A 1280x720 la
              caja medía 148 px, las opciones se salían por abajo y la tercera
              quedaba debajo de la consola del DT (dic 2026). */}
          {live.pendingIncident && !reloj ? (
            <div key="incidencia" className="vivo-incidencia v1-planilla" role="alert" ref={incidenciaRef}>
              <div className="v1-eyebrow vivo-incidencia-k">
                <Icon name="alerta" size={15} /> Incidencia en la cancha
                {/* Si las opciones nombran al juez ("Con Barreto es jugar con
                    fuego"), el panel dice quién es: la previa que lo presentó
                    quedó tres cuartos atrás y se leía como un jugador (dic 2026). */}
                {nombraAlJuez(live) && <> · Dirige {live.refName}</>}
              </div>
              <p className="vivo-incidencia-txt">{live.pendingIncident.text}</p>
              <div className="vivo-opciones">
                {live.pendingIncident.options.map((opt, i) => (
                  <button key={i} onClick={() => dispatch({ type: 'INCIDENT_CHOICE', index: i })} aria-keyshortcuts={String(i + 1)}>
                    <b><kbd className="opt-tecla" aria-hidden="true">{i + 1}</kbd>{opt.label}</b>
                    <span>{opt.hint}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : played.length > 0 ? (
            <div key="relato" className="vivo-relato v1-planilla" style={colores} ref={relatoRef}>
              <div className="vivo-relato-cab">
                <h3 className="v1-mano">El relato</h3>
                <span className="segmented vivo-filtro">
                  {(['todo', 'puntos', 'cambios'] as const).map((f) => (
                    <button key={f} className={filtro === f ? 'on' : ''} onClick={() => setFiltro(f)}>
                      {f === 'todo' ? 'Todo' : f === 'puntos' ? 'Puntos' : 'Cambios'}
                    </button>
                  ))}
                </span>
              </div>
              <div className="vivo-relato-cuerpo">
                {[...played].reverse().map((q, k) => {
                  const i = played.length - 1 - k;
                  // Con el reloj corriendo, los cuartos que todavía no empezaron no existen.
                  if (reloj && i > reloj.q) return null;
                  const enVivo = (reloj !== null && i === reloj.q) || (reloj === null && i === cuartosCerrados && !!live.enCurso);
                  // Las jugadas (minuto, marcador, autor; los cambios y las
                  // notas de cada pelota muerta) y lo que se vio del cuarto
                  // entero (las notas del motor, sin repetir las que ya están
                  // en su minuto). "Puntos" muestra sólo las canastas;
                  // "Cambios", sólo las entradas y salidas; "Todo", todo.
                  const jugadas = jugadasDe(i).filter((j) => (filtro === 'puntos' ? !j.tipo : filtro === 'cambios' ? j.tipo === 'cambio' : true));
                  // Por clave (texto y tipo): después de cargar la partida, la
                  // misma nota del cuarto y del tramo ya no es el mismo objeto.
                  const enTramos = new Set((q.tramos ?? []).flatMap((t) => t.notes ?? []).map(claveNota));
                  const notasDelCuarto = q.notes.filter((n) => !enTramos.has(claveNota(n)));
                  const notas = enVivo || filtro === 'puntos' ? [] : filtro === 'cambios' ? notasDelCuarto.filter(esDeCambios) : notasDelCuarto;
                  if (jugadas.length === 0 && notas.length === 0 && filtro !== 'todo' && !enVivo) return null;
                  const parcialQ = reloj && i === reloj.q ? `${totalFor - antesDelReloj!.f}-${totalAgainst - antesDelReloj!.a}` : `${q.for}-${q.against}`;
                  return (
                    <div key={i} className={`vivo-q${enVivo ? ' en-vivo' : ''}`}>
                      <div className="vivo-q-cab">
                        <b>{q.overtime ? nombreSuplementario(i) : `${Q_LABELS[i]} cuarto`}</b>
                        <span className="vivo-q-parcial">{parcialQ}</span>
                        {enVivo && <span className="vivo-q-vivo">● en juego</span>}
                        <span className="vivo-q-tactica">
                          {q.defense === 'presion' ? 'Presión' : q.defense === 'hombre' ? 'Hombre' : 'Zona'} ·{' '}
                          {q.attack === 'estrella' ? 'A la referencia' : q.attack === 'correr' ? 'Correr' : 'Colectivo'}
                        </span>
                      </div>
                      {/* Lo que decidiste en la pelota muerta (la incidencia,
                          los cambios a mano) se ve enseguida, arriba de la
                          última jugada: antes quedaba guardado hasta el cuarto
                          siguiente y la decisión no tenía respuesta (dic 2026). */}
                      {k === 0 && (!reloj || reloj.pausa) && live.pendingSubNotes.length > 0 && (
                        <div className="vivo-pendientes">
                          <div className="vivo-pend-cab">
                            {live.enCurso ? 'En la pelota muerta' : regularPlayed >= 4 ? 'Para el suplementario' : `Para el ${Q_LABELS[regularPlayed]} cuarto`}
                          </div>
                          <ul className="vivo-notas">
                            {live.pendingSubNotes.map((n, j) => (
                              <li key={j}>
                                <TextoConIcono text={n} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {enVivo && jugadas.length === 0 && <p className="vivo-vacio vivo-espera">Salta la pelota…</p>}
                      {/* La última jugada, arriba (dic 2026, Gabi: "como los
                          resúmenes de PC Fútbol, que siempre te aparece el
                          minuto que están dando y no tenés que scrollear"). */}
                      {jugadas.length > 0 && (
                        <div className="vivo-rj-lista">
                          {[...jugadas].reverse().map((j, m) => (
                            <div key={jugadas.length - 1 - m} className={`vivo-rj ${j.lado}${j.tipo ? ` ${j.tipo}` : ''}${enVivo && m === 0 ? ' nueva' : ''}`}>
                              <span className="vivo-rj-min">{j.minuto}</span>
                              <span className="vivo-rj-marcador">{j.marcador}</span>
                              {j.tipo ? (
                                <span className="vivo-rj-icono">{j.tipo === 'cambio' ? <Icon name="cambio" size={11} /> : '·'}</span>
                              ) : (
                                <span className="vivo-rj-punto" title={j.lado === 'nosotros' ? state.club.name : rival.name} />
                              )}
                              <span className="vivo-rj-texto">
                                <b><TextoConIcono text={j.linea ? { texto: j.texto, tipo: j.linea } : j.texto} /></b>
                                {j.sub && <span>{j.sub}</span>}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      {notas.length > 0 && (
                        <ul className="vivo-notas">
                          {notas.map((n, j) => (
                            <li key={j} className={tipoNota(n) === 'lesion' ? 'lesion' : /racha|prendió el aro/.test(textoNota(n)) ? 'racha' : ''}>
                              <TextoConIcono text={n} />
                            </li>
                          ))}
                        </ul>
                      )}
                      {/* El veredicto es del cuarto cerrado: en vivo, a los 0:28 y 0-0, decía "Cuarto parejo, sin sobresaltos" debajo de "Salta la pelota…". */}
                      {!enVivo && jugadas.length === 0 && notas.length === 0 && <p className="vivo-vacio">Cuarto parejo, sin sobresaltos.</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div key="previa" className="vivo-relato vivo-previa v1-planilla" ref={relatoRef}>
              <div className="vivo-relato-cab">
                <h3 className="v1-mano">La previa</h3>
              </div>
              <div className="vivo-relato-cuerpo">
                {/* Lo de esta noche primero (el juez, la revancha, el que llega
                    tarde): con la instrucción arriba, a 1280×720 quedaba debajo
                    del borde de la caja y había que bajarla para leerla (dic
                    2026). La instrucción entera, sólo en el primer partido. */}
                {live.pendingSubNotes.length > 0 && (
                  <ul className="vivo-notas">
                    {live.pendingSubNotes.map((n, i) => (
                      <li key={i}>
                        <TextoConIcono text={n} />
                      </li>
                    ))}
                  </ul>
                )}
                {primerPartido || live.pendingSubNotes.length === 0 ? (
                  <p className="vivo-previa-txt">
                    Elegí la defensa y el ataque abajo, mirá quién sale y quién queda en el banco, y tocá{' '}
                    <b>Jugar el 1er cuarto</b>. Entre cuarto y cuarto podés cambiar todo.
                  </p>
                ) : (
                  <p className="vivo-previa-txt corto">Entre cuarto y cuarto podés cambiar todo.</p>
                )}
              </div>
            </div>
          )}
        </section>

        <aside className="vivo-lado rival v1-planilla" aria-label={rival.name}>
          <h3 className="vivo-lado-tit">
            <Crest seed={rivalClub?.id ?? rival.id} name={rival.name} colors={rivalColores} founded={rivalClub?.founded} size={24} />
            <span><RivalLink id={rival.id}>{rival.name}</RivalLink></span>
          </h3>
          <p className="v1-frase vivo-defensa" title="Cómo están defendiendo. Cambian durante el partido, sin mirar tu pizarra: te enterás por el relato.">
            Defienden en <b>{RIVAL_DEFENSE_LABELS[defensaVista]}</b>. {PISTA_DEFENSA_RIVAL[defensaVista]}
          </p>
          <div className="vivo-grupo"><span>En cancha</span><span>Pts</span><span>Rinde</span></div>
          {rivalCinco.court.length > 0 ? (
            rivalCinco.court.map((p) => filaRival(p, true))
          ) : (
            <p className="vivo-vacio">Sin plantel conocido para este rival.</p>
          )}
          <div className="vivo-piernas-rival" title="Estado físico del equipo rival">
            <span className="vivo-k">Piernas</span>
            <span className="mini-medidor"><i className={legsCls(vitals.rivalFreshness)} style={{ width: `${vitals.rivalFreshness}%` }} /></span>
            <b className={legsCls(vitals.rivalFreshness)}>{Math.round(vitals.rivalFreshness)}</b>
          </div>
          <p
            className="v1-frase vivo-fuerzas"
            title="Fuerza en cancha: lo que rinden los cinco ahora, con piernas y ánimo (sin el azar del día ni la táctica). La misma escala para los dos."
          >
            En cancha: <b>≈{fuerzas.rival}</b> contra <b>≈{fuerzas.nuestra}</b> nuestro.
          </p>
          {rivalCinco.bench.length > 0 && (
            <>
              <button className="vivo-mas" onClick={() => setVerSuplentesRival((v) => !v)}>
                {verSuplentesRival ? 'Ocultar suplentes ▴' : `Ver suplentes (${rivalCinco.bench.length}) ▾`}
              </button>
              {verSuplentesRival && rivalCinco.bench.map((p) => filaRival(p, false))}
            </>
          )}
        </aside>
      </div>

      {/* ---------- El pie: el botón del partido y la pizarra, siempre a mano ---------- */}
      <div className="partido-pie pie-fijo vivo-pie">
        <div className="vivo-pie-fila">
          {/* El cambio que se está armando ocupa el lugar de la pizarra (dic
              2026, "todo en un pantallazo"): en su propio renglón empujaba la
              pantalla 60 px. Confirmado o cancelado, vuelve la pizarra. */}
          {cambioEnPie ? (
            cambioEnPie
          ) : finVisto ? (
            <p className="v1-frase vivo-final">
              Final: <b className={diff > 0 ? 'good' : diff < 0 ? 'bad' : ''}>{totalFor}-{totalAgainst}</b> contra {rival.name}.
            </p>
          ) : (
            <div className="vivo-pizarra" aria-label="La pizarra" title={reloj || live.enCurso ? 'Entra en la próxima pelota muerta.' : 'Se aplica desde el próximo cuarto.'}>
              <div className="vivo-pz">
                <span className="vivo-k">Defensa</span>
                <div className="segmented">
                  {(
                    [
                      ['zona', 'Zona', 'Ordenada y económica: cuida el físico. Ojo con los tiradores.'],
                      ['hombre', 'Hombre', 'Asfixia al rival, pero quema piernas. Fundidos, quedan pasillos.'],
                      ['presion', 'Presión', 'A toda cancha: el máximo castigo y el máximo desgaste. Sólo con piernas frescas.'],
                    ] as const
                  ).map(([id, label, tip]) => (
                    <button key={id} className={live.defense === id ? 'on' : ''} disabled={live.finished} title={tip} onClick={() => dispatch({ type: 'SET_TACTIC', defense: id })}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="vivo-pz">
                <span className="vivo-k">Ataque</span>
                <div className="segmented">
                  {(
                    [
                      ['equipo', 'Colectivo', 'La mueven todos: menos brillo, más pases. Aprovecha la química del grupo.'],
                      ['estrella', 'A la referencia', 'Todo pasa por la referencia. Si está caliente es fiesta; si no, la esperan entre dos.'],
                      ['correr', 'Correr', 'Ida y vuelta: más puntos para los dos. Gana el que tiene piernas.'],
                    ] as const
                  ).map(([id, label, tip]) => (
                    <button key={id} className={live.attack === id ? 'on' : ''} disabled={live.finished} title={tip} onClick={() => dispatch({ type: 'SET_TACTIC', attack: id })}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="vivo-botones">
            {reloj ? (
              <>
                {/* El botón apagado dice por qué: en el último tramo el cuarto ya
                    está cerrado en el motor (el reloj sólo lo cuenta) y no queda
                    pelota muerta donde meter el minuto; antes se apagaba mudo. */}
                <button
                  disabled={!live.enCurso || !!live.minutoPedido || minutosQueQuedan <= 0}
                  title={
                    minutosQueQuedan <= 0
                      ? 'Ya pediste los dos minutos del partido.'
                      : live.minutoPedido
                        ? 'Minuto pedido: corre en la próxima pelota muerta.'
                        : !live.enCurso
                          ? 'En este cuarto ya no queda pelota muerta: el minuto se pide en el próximo.'
                          : 'Corta el juego en la próxima pelota muerta: el rival ataca peor ese tramo y los cinco respiran. Tenés dos por partido.'
                  }
                  onClick={pedirMinuto}
                >
                  <Icon name="reloj" size={14} /> Pedir minuto{minutosQueQuedan > 0 ? ` · ${minutosQueQuedan}` : ''}
                </button>
                {/* El cuarto que muestra el reloj, no los cerrados en el motor (que
                    ya cuentan el que se está viendo: en el 4° decía "suplementario"). */}
                <button onClick={saltar}>{reloj.q >= 4 ? 'Saltar el suplementario' : 'Saltar el cuarto'} <Icon name="semana" size={14} /></button>
                <button className="primary v1-cta" onClick={pausar}>
                  {reloj.pausa ? '▶ Seguir' : '❚❚ Pausar'}
                </button>
              </>
            ) : !live.finished ? (
              <>
                <button disabled={!!live.pendingIncident || simulando} title="Juega lo que falta de corrido, con tu plan de cambios (o el DT). Se frena sola si hay una incidencia." onClick={() => setSimulando(true)}>
                  {simulando ? 'Simulando…' : <>Simular el partido <Icon name="semana" size={14} /></>}
                </button>
                {/* Con una incidencia sin resolver, el motivo va en el botón
                    mismo, no en letra chica al lado (sep 2026). */}
                <button className="primary v1-cta" disabled={!!live.pendingIncident || simulando} onClick={jugarCuarto}>
                  {live.pendingIncident
                    ? 'Resolvé la incidencia primero'
                    : `▶ ${live.enCurso ? 'Seguir' : 'Jugar'} el ${(cuartosCerrados >= 4 ? nombreSuplementario(cuartosCerrados) : `${Q_LABELS[Math.min(regularPlayed, 3)]} cuarto`).toLowerCase()}`}
                </button>
              </>
            ) : (
              <button className="primary v1-cta" onClick={() => dispatch({ type: 'FINISH_MATCH' })}>
                Ver el informe del partido →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
