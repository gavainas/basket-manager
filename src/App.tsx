import { useEffect, useReducer, useState } from 'react';
import { gameReducer, type GameAction } from './state/gameReducer';
import { Portada } from './ui/Portada';
import { backupSave, loadGame, saveGame, saveStatus } from './persistence/storage';
import { MatchClockContext, visibleScore, type Reloj } from './ui/matchPresentation';
import { Hub } from './ui/Hub';
import { ClubView } from './ui/ClubView';
import { RosterView } from './ui/RosterView';
import { FinancesView } from './ui/FinancesView';
import { LeagueView } from './ui/LeagueView';
import { WeekView } from './ui/WeekView';
import { EventModal } from './ui/EventModal';
import { OpenProfileContext } from './ui/PlayerLink';
import { PlayerProfile } from './ui/PlayerProfile';
import { OpenRivalContext } from './ui/RivalLink';
import { RivalProfile } from './ui/RivalProfile';
import { OpenWorldPlayerContext } from './ui/WorldPlayerLink';
import { WorldPlayerProfile } from './ui/WorldPlayerProfile';
import { OpenLeagueContext } from './ui/LeagueLink';
import { LeagueProfile } from './ui/LeagueProfile';
import { ClubLink, OpenClubContext } from './ui/ClubLink';
import { ClubProfile } from './ui/ClubProfile';
import { USER_CLUB_ID } from './game/world';
import { EscudoPropio } from './ui/Crest';
import { activePlayers, clubRecord } from './game/match';
import { cuotaAlDia } from './game/economy';
import { NavigateTabContext, type AppFocus, type AppTab } from './ui/nav';
import { HistoryView } from './ui/HistoryView';
import { Diferida, precargarPantallas, PreseasonEndScreen, PreseasonView, SeasonEndScreen } from './ui/diferidas';
import { formatMoney, weekLabel } from './ui/helpers';
import { ConfirmDialog, type ConfirmRequest } from './ui/ConfirmDialog';
import { OpcionesModal } from './ui/OpcionesModal';
import { useTeclasSecciones } from './ui/teclas';
import { Icon, type IconName } from './ui/Icon';
import { Crest } from './ui/Crest';
import { CamisetaDelClub } from './ui/Busto';
import vestuarioBg from './assets/vestuario-bg.webp';
import { fondoArte, urlArte } from './arte/manifiesto';
import type { GameState } from './game/types';

type Tab = AppTab;

/* Cada pantalla lleva su color de área (ver design/SISTEMA_VISUAL.md): sirve
   para saber dónde estás sin leer. Liga, Agenda y Rankings comparten el azul de
   Partidos porque son la misma área — el color responde "¿qué parte del juego
   es esta?", no "¿qué botón toqué?".
   `sec` nombra la clase de área: la usan el cabezal de la pantalla y las bandas
   de sus cards. Un solo lugar donde se decide. */
const VIEWS: Record<Tab, { label: string; sec: string; icon: IconName }> = {
  resumen: { label: 'Inicio', sec: 'sec-tablero', icon: 'tablero' },
  plantilla: { label: 'Plantilla', sec: 'sec-plantel', icon: 'plantel' },
  finanzas: { label: 'Finanzas', sec: 'sec-finanzas', icon: 'finanzas' },
  liga: { label: 'Liga', sec: 'sec-partidos', icon: 'liga' },
  agenda: { label: 'Calendario', sec: 'sec-partidos', icon: 'agenda' },
  rankings: { label: 'Rankings', sec: 'sec-partidos', icon: 'rankings' },
  historia: { label: 'Historia', sec: 'sec-tablero', icon: 'historia' },
  club: { label: 'El club', sec: 'sec-tablero', icon: 'inscripcion' },
  semana: { label: 'La semana', sec: 'sec-partidos', icon: 'semana' },
};

/**
 * La barra de secciones (tanda B del marco fijo).
 *
 * En agosto las pestañas se sacaron y la navegación pasó a ser el Tablero: de
 * cualquier pantalla se volvía con Inicio. Funcionaba, pero costaba dos clicks
 * llegar a cualquier lado. La maqueta que aprobó Gabi tiene las dos cosas a la
 * vez —el Tablero es UNA de las secciones—, así que se recupera el acceso
 * directo sin perder el menú, que sigue siendo el que se enciende con los
 * avisos de `watch.ts`.
 *
 * Siete secciones, no nueve: Calendario y Rankings no son áreas propias, son
 * preguntas de la Liga (en la tanda E pasan a ser pestañas de adentro). Hasta
 * entonces siguen siendo pantallas y la barra ilumina Liga cuando estás en
 * ellas — el color dice "en qué parte del juego estás", no "qué botón tocaste".
 */
const SECCIONES: { tab: Tab; label: string; icon: IconName; incluye?: Tab[] }[] = [
  { tab: 'resumen', label: 'Tablero', icon: 'tablero' },
  { tab: 'semana', label: 'Partidos', icon: 'semana' },
  { tab: 'liga', label: 'Liga', icon: 'liga', incluye: ['agenda', 'rankings'] },
  { tab: 'plantilla', label: 'Plantel', icon: 'plantel' },
  { tab: 'finanzas', label: 'Finanzas', icon: 'finanzas' },
  { tab: 'club', label: 'El club', icon: 'inscripcion' },
  { tab: 'historia', label: 'Historia', icon: 'historia' },
];

/**
 * Portada del menú principal: `public/portada.webp`, versionada en el repo.
 *
 * Se arma con `BASE_URL` y no con un path absoluto porque el proyecto usa base
 * relativa (`'./'` en vite.config.ts): `/portada.webp` apuntaría a la raíz del
 * dominio en vez de `/basket-manager/`.
 *
 * Si el archivo faltara, el panel queda en grafito y el menú sigue usable.
 * Es arte provisional: se reemplaza pisando el archivo (ver public/LEEME.md).
 */
const PORTADA = urlArte('portada');

/**
 * La escena de cada pantalla (UI V1, sep 2026 — ver design/ART_BIBLE.md y el
 * Tablero aprobado en design/propuestas/tablero-rediseno/).
 *
 * Antes toda la app apoyaba sobre la misma cancha tapada al 75 %: el mundo era
 * papel tapiz. En la V1 cada pantalla pasa en un lugar del club y ese lugar se
 * ve: el gimnasio en el Tablero y la previa, el vestuario en el plantel, la
 * comisión en las cuentas, el bar en el mercado. `abierta` deja la escena casi
 * limpia (velo sólo donde va texto); `velada` la baja un poco para las
 * pantallas de datos. Es arte provisional: los fondos propios de cada pantalla
 * están registrados como pendientes de V2 en design/arte/ASSET_REGISTRY.md.
 */
interface Escena {
  /** El `background-image` (con su fallback, si el manifiesto lo declara). */
  img: string;
  modo: 'abierta' | 'velada';
  espejo?: boolean;
}
// Las imágenes salen del manifiesto de arte (src/arte/manifiesto.ts): cambiar
// una escena es cambiar una línea allá. `vestuario` entra por import.
const ESCENA = {
  gimnasio: { img: fondoArte('fondo-gimnasio'), modo: 'abierta', espejo: true },
  gimnasioVelado: { img: fondoArte('fondo-gimnasio'), modo: 'velada', espejo: true },
  vestuario: { img: `url(${vestuarioBg})`, modo: 'velada' },
  cancha: { img: fondoArte('fondo-gimnasio-vacio'), modo: 'velada' },
  partido: { img: fondoArte('fondo-hinchada'), modo: 'velada' },
  victoria: { img: fondoArte('fondo-tribuna-festejo'), modo: 'velada' },
  derrota: { img: fondoArte('cab-derrota'), modo: 'velada' },
  comision: { img: fondoArte('cab-comision'), modo: 'velada' },
  oficina: { img: fondoArte('fondo-oficina'), modo: 'velada' },
  fachada: { img: fondoArte('fondo-fachada'), modo: 'velada' },
  arbitros: { img: fondoArte('fondo-arbitro'), modo: 'velada' },
  bar: { img: fondoArte('cab-bar'), modo: 'velada' },
} satisfies Record<string, Escena>;

function Fondo({ escena }: { escena: Escena }) {
  return (
    <div className={`fondo-app ${escena.modo}${escena.espejo ? ' espejo' : ''}`}>
      <div className="fondo-img" style={{ backgroundImage: escena.img }} />
    </div>
  );
}

/**
 * Llevar el contenido al principio.
 *
 * Con el marco fijo (tanda A) el que scrollea ya no es la ventana sino el área
 * de contenido, así que `window.scrollTo` dejó de hacer nada. Se llama a los dos
 * porque las pantallas de cierre (fin de temporada, fin de pretemporada) todavía
 * viven en el flujo del documento.
 */
function scrollContenidoArriba() {
  document.querySelector('.app-shell')?.scrollTo({ top: 0 });
  window.scrollTo({ top: 0 });
}

/** Qué lugar del club se ve detrás de cada pantalla. */
function escenaDe(state: GameState, tab: Tab): Escena {
  if (state.phase === 'preseason' || state.phase === 'preseasonEnd') return ESCENA.bar;
  if (state.phase === 'seasonEnd' || state.phase === 'gameOver') return ESCENA.comision;
  switch (tab) {
    case 'resumen':
      return ESCENA.gimnasio;
    case 'semana':
      if (state.phase === 'callUp') return ESCENA.vestuario;
      if (state.phase === 'lineup') return ESCENA.cancha;
      if (state.phase === 'match') return ESCENA.partido;
      if (state.phase === 'matchResult') {
        const m = state.lastMatch;
        return m && m.scoreFor < m.scoreAgainst ? ESCENA.derrota : ESCENA.victoria;
      }
      return ESCENA.gimnasioVelado;
    case 'plantilla':
      return ESCENA.vestuario;
    case 'finanzas':
    case 'historia':
      return ESCENA.oficina;
    case 'club':
      return ESCENA.fachada;
    case 'liga':
    case 'agenda':
    case 'rankings':
      return ESCENA.arbitros;
    default:
      return ESCENA.gimnasioVelado;
  }
}

/* Las pantallas de validación (`/#retratos`, `/#escudos`) vivían acá como dos
   `return` condicionales antes de la mitad de los hooks. Se mudaron a
   `main.tsx`, que las carga sólo si se piden (ver el comentario de allá). */
export default function App() {
  const [state, dispatchJuego] = useReducer(gameReducer, null);
  /* La portada se monta de nuevo al salir de la partida; `QUIT_TO_MENU` con
     `nueva` (el "Empezar de cero" de los cierres, P0-01) la abre directo en
     Nueva partida en vez del menú central. */
  const [portadaEnNueva, setPortadaEnNueva] = useState(false);
  const dispatch = (action: GameAction) => {
    if (action.type === 'QUIT_TO_MENU') setPortadaEnNueva(!!action.nueva);
    dispatchJuego(action);
  };
  const [reloj, setReloj] = useState<Reloj | null>(null);
  useEffect(() => { if (!state?.live) setReloj(null); }, [state?.live]);
  const [tab, setTab] = useState<Tab>('resumen');
  /* Ancla pedida por el tile del inicio: la vista la marca con `data-focus` y
     el efecto de abajo la trae al centro apenas se monta. */
  const [focus, setFocus] = useState<AppFocus | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmReq, setConfirmReq] = useState<ConfirmRequest | null>(null);
  // Las Opciones (P0-22): desde la barra de la temporada y desde la portada.
  const [opcionesAbiertas, setOpcionesAbiertas] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [rivalProfileId, setRivalProfileId] = useState<string | null>(null);
  const [worldPlayerId, setWorldPlayerId] = useState<string | null>(null);
  const [leagueProfileId, setLeagueProfileId] = useState<string | null>(null);
  const [clubProfileId, setClubProfileId] = useState<string | null>(null);

  // Guardado automático. Si para guardar hubo que soltar el respaldo (storage
  // lleno), se avisa una vez: ya no hay a qué volver desde "Gestionar partida".
  const [respaldoSoltado, setRespaldoSoltado] = useState(false);

  // Las pantallas diferidas (pretemporada, cierres, partido, fundación) se
  // piden apenas hay algo en pantalla, para que ninguna transición espere.
  useEffect(() => {
    const t = window.setTimeout(precargarPantallas, 300);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!state) return;
    const r = saveGame(state);
    setSaveFailed(r === 'fallo' || r === 'falloSinRespaldo');
    if (r === 'sinRespaldo' || r === 'falloSinRespaldo') setRespaldoSoltado(true);
  }, [state]);

  // Al cambiar de fase, llevar al usuario a la pantalla correcta.
  const phase = state?.phase;
  useEffect(() => {
    if (phase === 'callUp' || phase === 'lineup' || phase === 'match' || phase === 'matchResult') setTab('semana');
    if (phase === 'planning') setTab('resumen');
    // Cada cambio de fase arranca desde arriba.
    scrollContenidoArriba();
  }, [phase]);

  // Al entrar desde un tile del inicio, ir directo a lo que el tile prometía.
  useEffect(() => {
    if (!focus) {
      scrollContenidoArriba();
      return;
    }
    const el = document.querySelector(`[data-focus="${focus}"]`);
    // `scrollIntoView` busca solo el scroller que corresponda: con el marco fijo
    // ese pasó a ser `.app-shell`, y no hay que decírselo.
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else scrollContenidoArriba();
  }, [tab, focus]);

  /** Navegación de toda la app: pantalla y, si el tile lo pidió, su ancla. */
  const navigate = (t: Tab, f?: AppFocus) => {
    setTab(t);
    setFocus(f ?? null);
  };

  /* Las teclas 1 a 7 son las siete secciones de la barra, en su orden, y
     Escape vuelve al Tablero. Sólo en la temporada: la pretemporada y los
     cierres no tienen la barra. El hook va antes de los `return` de abajo
     porque es un hook. */
  const enTemporada =
    !!state && state.phase !== 'preseason' && state.phase !== 'preseasonEnd' && state.phase !== 'seasonEnd' && state.phase !== 'gameOver';
  useTeclasSecciones({
    onSeccion: (n) => {
      const s = SECCIONES[n - 1];
      if (enTemporada && s) navigate(s.tab);
    },
    onEscape: () => {
      if (enTemporada && tab !== 'resumen') navigate('resumen');
    },
  });

  if (!state) {
    const startNew = (action: GameAction) => {
      // También avisa si el guardado es de una versión ilegible: pisa igual,
      // pero antes queda en el respaldo (se recupera desde "Gestionar partida").
      const status = saveStatus();
      if (status !== 'none') {
        setConfirmReq({
          title: 'Hay una partida guardada',
          message:
            status === 'future'
              ? 'La partida guardada es de una versión más nueva: recargá la página para seguirla. Si empezás de nuevo acá, queda sólo en el respaldo.'
              : 'Si empezás de nuevo, la partida guardada se sobrescribe. Queda en el respaldo, y se recupera desde «Gestionar partida».',
          confirmLabel: 'Empezar de nuevo',
          danger: true,
          icon: 'alerta',
          onConfirm: () => {
            if (backupSave('nueva')) {
              dispatch(action);
              return;
            }
            // Dic 2026: si el respaldo no entraba, se empezaba igual y la
            // partida guardada se perdía, después de prometer que quedaba.
            setConfirmReq({
              title: 'No se pudo hacer el respaldo',
              message:
                'El navegador no dejó guardar el respaldo (¿sin espacio o en modo privado?). Si empezás igual, la partida guardada se pierde sin vuelta. Para conservarla, bajala antes a un archivo desde «Gestionar partida».',
              confirmLabel: 'Empezar igual',
              danger: true,
              icon: 'alerta',
              onConfirm: () => dispatch(action),
            });
          },
        });
        return;
      }
      dispatch(action);
    };
    return (
      <>
        <Portada
          portada={PORTADA}
          pasoInicial={portadaEnNueva ? 'nueva' : 'inicio'}
          ask={setConfirmReq}
          onNew={(difficulty) => startNew({ type: 'NEW_GAME', difficulty })}
          onNewPreseason={(difficulty) => startNew({ type: 'NEW_GAME_PRESEASON', difficulty })}
          onNewCareer={(difficulty, clubName, colors, crest) => startNew({ type: 'NEW_GAME_CAREER', difficulty, clubName, colors, crest })}
          onContinue={() => {
            const saved = loadGame();
            if (saved) dispatch({ type: 'LOAD', state: saved });
          }}
        />
        <button
          className="portada-opciones"
          title="Opciones: pantalla completa, movimiento y teclado"
          onClick={() => setOpcionesAbiertas(true)}
        >
          <Icon name="ajustes" size={18} />
          Opciones
        </button>
        {opcionesAbiertas && <OpcionesModal onClose={() => setOpcionesAbiertas(false)} />}
        <ConfirmDialog req={confirmReq} onClose={() => setConfirmReq(null)} />
      </>
    );
  }

  // Todas las pantallas comparten los providers de fichas: cualquier nombre
  // (jugador, rival, liga) es clickeable también en pretemporada y cierres.
  // El escudo elegido al fundar (P1-07) llega a todos los `<Crest>` del club.
  const withProviders = (screen: React.ReactNode) => (
    <EscudoPropio.Provider value={state.club.crest}>
    <MatchClockContext.Provider value={{ reloj, setReloj }}>
    <OpenProfileContext.Provider value={setProfileId}>
    <OpenRivalContext.Provider value={setRivalProfileId}>
    <OpenWorldPlayerContext.Provider value={setWorldPlayerId}>
    <OpenLeagueContext.Provider value={setLeagueProfileId}>
    <OpenClubContext.Provider value={setClubProfileId}>
    <NavigateTabContext.Provider value={navigate}>
    <CamisetaDelClub.Provider value={(state.club.colors ?? state.world.clubs.find((c) => c.id === USER_CLUB_ID)?.colors)?.[0]}>
      <Fondo escena={escenaDe(state, tab)} />
      {screen}
      {profileId && <PlayerProfile state={state} playerId={profileId} onClose={() => setProfileId(null)} dispatch={dispatch} />}
      {rivalProfileId && (
        <RivalProfile state={state} rivalId={rivalProfileId} onClose={() => setRivalProfileId(null)} />
      )}
      {worldPlayerId && (
        <WorldPlayerProfile state={state} playerId={worldPlayerId} onClose={() => setWorldPlayerId(null)} />
      )}
      {leagueProfileId && (
        <LeagueProfile state={state} leagueId={leagueProfileId} onClose={() => setLeagueProfileId(null)} />
      )}
      {clubProfileId && (
        <ClubProfile state={state} clubId={clubProfileId} onClose={() => setClubProfileId(null)} />
      )}
    </CamisetaDelClub.Provider>
    </NavigateTabContext.Provider>
    </OpenClubContext.Provider>
    </OpenLeagueContext.Provider>
    </OpenWorldPlayerContext.Provider>
    </OpenRivalContext.Provider>
    </OpenProfileContext.Provider>
    </MatchClockContext.Provider>
    </EscudoPropio.Provider>
  );

  if (state.phase === 'preseason') {
    return withProviders(
      <Diferida>
        <PreseasonView state={state} dispatch={dispatch} />
      </Diferida>
    );
  }

  // El cierre de pretemporada, y también su fracaso: en el modo Carrera, no
  // juntar ocho termina la partida antes de la primera fecha.
  if (state.phase === 'preseasonEnd' || (state.phase === 'gameOver' && state.preseason?.summary)) {
    return withProviders(
      <Diferida>
        <PreseasonEndScreen state={state} dispatch={dispatch} />
      </Diferida>
    );
  }

  if (state.phase === 'seasonEnd' || state.phase === 'gameOver') {
    return withProviders(
      <Diferida>
        <SeasonEndScreen state={state} dispatch={dispatch} />
      </Diferida>
    );
  }

  /* El récord cuenta el partido de hoy apenas termina: la tabla se entera
     recién con el informe, y mientras tanto la barra decía 0-0 con el partido
     ganado. Y con el partido terminado ya no se "dirige cuarto a cuarto". */
  const record = clubRecord(reloj && state.live ? { ...state, live: { ...state.live, finished: false } } : state);
  const score = state.live ? visibleScore(state, state.live, reloj) : null;
  const matchOver = state.phase === 'match' && !!state.live?.finished && !reloj;
  const phaseHint =
    state.phase === 'planning'
      ? 'Elegí las decisiones de la semana'
      : state.phase === 'callUp'
        ? 'Mirá quién confirmó para el partido'
        : state.phase === 'lineup'
          ? 'Armá el quinteto titular'
          : state.phase === 'match'
            ? matchOver
              ? 'Terminó el partido: mirá el informe'
              : 'Dirigí el partido cuarto a cuarto'
            : 'Mirá el resultado del partido';
  /* El botón de la barra lleva a la etapa en curso: con el partido en juego
     decía "Ir a la semana" mientras el Tablero decía "Volver al partido". */
  const irA =
    state.phase === 'callUp'
      ? 'Ir a la convocatoria'
      : state.phase === 'lineup'
        ? 'Ir al quinteto'
        : state.phase === 'match'
          ? matchOver
            ? 'Ver el informe'
            : 'Volver al partido'
          : state.phase === 'matchResult'
            ? 'Ver el informe'
            : 'Ir a la semana';
  const recordSub = record.today
    ? `${record.today.finished ? 'hoy' : 'en juego'} ${score?.f ?? record.today.scoreFor}-${score?.a ?? record.today.scoreAgainst}`
    : 'en la liga';

  const userClub = state.world.clubs.find((c) => c.id === USER_CLUB_ID);
  /* El plantel son los que están, no los que estuvieron. La barra contaba sobre
     `state.players`, que incluye a los que se fueron del club: por eso decía
     "12 / 13 jugadores" mientras El club decía "8 activos" y la Plantilla
     listaba 8 renglones. Un solo denominador en todo el juego. */
  const enElPlantel = activePlayers(state.players);
  const alDia = enElPlantel.filter(cuotaAlDia).length;
  const semanaLabel =
    state.week <= state.seasonLength
      ? `${Math.min(state.week, state.seasonLength)}`
      : weekLabel(state.week, state.seasonLength);

  const pedirSalir = () =>
    setConfirmReq(
      saveFailed
        ? {
            title: 'El guardado está fallando',
            message:
              'El guardado automático no está funcionando (storage bloqueado o lleno). Si salís al menú, esta partida se pierde.',
            confirmLabel: 'Salir igual',
            danger: true,
            icon: 'alerta',
            onConfirm: () => dispatch({ type: 'QUIT_TO_MENU' }),
          }
        : {
            title: 'Volver al menú',
            message: 'La partida queda guardada automáticamente: retomás cuando quieras.',
            confirmLabel: 'Volver al menú',
            icon: 'salir',
            onConfirm: () => dispatch({ type: 'QUIT_TO_MENU' }),
          }
    );

  return withProviders(
    <>
      {/* El marco fijo (design/PLAN_MARCO_FIJO.md): tres filas de alto de
          ventana —barra superior, contenido, barra de recursos—. Las dos barras
          dejaron de ser `sticky`/`fixed` y ya no le tapan el pie a nadie. */}
      <div className="marco">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="marca">
            {userClub && (
              <Crest
                seed={userClub.id}
                name={userClub.name}
                colors={userClub.colors}
                founded={userClub.founded}
                size={38}
              />
            )}
            <div>
              <div className="club-name">
                <ClubLink id={USER_CLUB_ID}>{state.club.name}</ClubLink>
              </div>
              <div className="temporada">
                Temporada {state.seasonNumber}
                {userClub ? ` · fundado en ${userClub.founded}` : ''}
              </div>
            </div>
          </div>

          <nav className="secciones">
            {SECCIONES.map((s, i) => {
              const activa = tab === s.tab || (s.incluye?.includes(tab) ?? false);
              return (
                <button
                  key={s.tab}
                  className={`seccion ${VIEWS[s.tab].sec}${activa ? ' on' : ''}`}
                  onClick={() => navigate(s.tab)}
                  aria-current={activa ? 'page' : undefined}
                  title={`${s.label} · tecla ${i + 1}${s.tab === 'resumen' ? ' (o Esc desde cualquier pantalla)' : ''}`}
                >
                  <span className="seccion-punto" />
                  <span className="seccion-label">{s.label}</span>
                  <Icon name={s.icon} size={22} />
                  {/* La tecla, chiquita en la esquina: se ve que existe sin competir con el nombre. */}
                  <kbd className="seccion-tecla" aria-hidden="true">{i + 1}</kbd>
                </button>
              );
            })}
          </nav>

          <div className="spacer" />
          {saveFailed && (
            <span
              className="chip bad"
              title={
                respaldoSoltado
                  ? 'El navegador se quedó sin lugar: se descartó el respaldo de «Gestionar partida» para hacer espacio y aun así no se pudo guardar. Bajá la partida a un archivo desde el menú.'
                  : undefined
              }
            >
              ⚠ No se pudo guardar{respaldoSoltado ? ' (y sin respaldo)' : ''}
            </span>
          )}
          {respaldoSoltado && !saveFailed && (
            <button
              className="chip warn"
              title="El navegador se quedó sin lugar: para guardar la partida se descartó el respaldo de «Gestionar partida». Si querés una copia, bajala a un archivo desde el menú. (Click para cerrar el aviso.)"
              onClick={() => setRespaldoSoltado(false)}
            >
              ⚠ Sin respaldo: no había lugar
            </button>
          )}
          <button className="salir opciones" title="Opciones: pantalla completa, movimiento y teclado" aria-label="Opciones" onClick={() => setOpcionesAbiertas(true)}>
            <Icon name="ajustes" size={17} />
            <span className="salir-txt">Opciones</span>
          </button>
          <button className="salir" title="Volver al menú" onClick={pedirSalir}>
            <Icon name="salir" size={17} />
            Salir
          </button>
        </div>
      </header>

      {/* La clase de área envuelve a la vista: de ahí toman su color las bandas
          de todas sus cards, sin tocar los archivos de las vistas. */}
      {/* A conserva la caja y el récord en la barra común, también en el tablero. */}
      <div className="app-shell">
        {tab === 'resumen' && (
          <div className="vista sec-tablero">
            <Hub state={state} />
          </div>
        )}
        {tab === 'club' && (
          <div className="vista sec-tablero">
            <ClubView state={state} />
          </div>
        )}
        {tab === 'plantilla' && (
          <div className="vista sec-plantel">
            <RosterView state={state} dispatch={dispatch} focus={focus} />
          </div>
        )}
        {tab === 'finanzas' && (
          <div className="vista sec-finanzas">
            <FinancesView state={state} />
          </div>
        )}
        {tab === 'liga' && (
          <div className="vista sec-partidos">
            <LeagueView state={state} dispatch={dispatch} />
          </div>
        )}
        {(tab === 'agenda' || tab === 'rankings') && (
          /* Calendario y Rankings son pestañas de la Liga (UI V1); la clave
             remonta la vista para que entrar por un aviso abra la pestaña. */
          <div className="vista sec-partidos" key={tab}>
            <LeagueView state={state} dispatch={dispatch} inicial={tab === 'agenda' ? 'calendario' : 'rankings'} />
          </div>
        )}
        {tab === 'historia' && (
          <div className="vista sec-tablero">
            <HistoryView state={state} />
          </div>
        )}
        {tab === 'semana' && (
          /* La Semana cambia de pantalla sin cambiar de sección (lista →
             quinteto → partido → informe): la clave remonta la vista y el
             fundido de 120 ms corre también entre etapas. */
          <div className="vista sec-partidos" key={state.phase}>
            <WeekView state={state} dispatch={dispatch} />
          </div>
        )}
      </div>

      {/* Los números que mirás siempre, siempre en el mismo lugar. */}
      <footer className="recursos">
        <div className="recursos-inner">
          <div className="recurso">
            <span className="k">
              <Icon name="agenda" size={14} /> Semana
            </span>
            <div className="v">{semanaLabel}</div>
            {/* En los playoffs la fecha ya no es "de 9": son las semifinales o las finales. */}
            <div className="s">{state.week <= state.seasonLength ? `de ${state.seasonLength}` : 'playoffs'}</div>
          </div>
          <div className="recurso">
            <span className="k">
              <Icon name="caja" size={14} /> Caja del club
            </span>
            <div className={`v ${state.club.money < 0 ? 'bad' : ''}`}>{formatMoney(state.club.money)}</div>
            <div className="s">disponible</div>
          </div>
          <div className="recurso">
            <span className="k">
              <Icon name="plantel" size={14} /> Cuotas al día
            </span>
            <div className={`v ${alDia < enElPlantel.length ? 'warn' : 'good'}`}>
              {alDia} / {enElPlantel.length}
            </div>
            <div className="s">en el plantel</div>
          </div>
          <div className="recurso">
            <span className="k">
              <Icon name="liga" size={14} /> Récord
            </span>
            <div className="v">
              {record.wins}-{record.losses}
            </div>
            <div className="s">{recordSub}</div>
          </div>
          <div className="recurso accion">
            <span className="s">{phaseHint}</span>
            {/* Ya estando en la semana, el botón primario es el de la vista: dos
                naranjas compitiendo rompen la regla de uno por pantalla. */}
            {tab !== 'semana' && tab !== 'resumen' && <button
              className="avanzar primary"
              onClick={() => navigate('semana')}
            >
              {irA} →
            </button>}
          </div>
        </div>
      </footer>
      </div>

      {/* Los modales viven FUERA del marco: el marco tiene `overflow: hidden` y
          aunque `position: fixed` se le escapa igual, dejarlos afuera evita que
          mañana un `transform` en el marco los convierta en recortables. */}
      <EventModal state={state} dispatch={dispatch} />
      {opcionesAbiertas && <OpcionesModal onClose={() => setOpcionesAbiertas(false)} onSalir={pedirSalir} />}
      <ConfirmDialog req={confirmReq} onClose={() => setConfirmReq(null)} />
    </>
  );
}
