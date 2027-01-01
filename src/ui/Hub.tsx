import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameState, Player, Position } from '../game/types';
import { BALANCE } from '../game/balance';
import { activePlayers } from '../game/match';
import { getAction } from '../game/actions';
import { CAUSE_SHORT } from '../game/mood';
import { comision, sinComision } from '../game/comision';
import { lecturaDelCruce } from '../game/playoffs';
import { clubByLegacyId, USER_CLUB_ID, USER_TEAM_ID, userFixtureOfWeek } from '../game/world';
import { weekTimeline } from '../game/weekTimeline';
import { cortoEnPlantel } from '../game/nombres';
import { sortedStandings } from '../game/standings';
import { Crest } from './Crest';
import { Cara, FilaDePie, type PersonaDePie } from './Busto';
import { OpenProfileContext } from './PlayerLink';
import { RivalLink } from './RivalLink';
import { NavigateTabContext, type AppFocus, type AppTab } from './nav';
import { useEspacio } from './teclas';
import { partirAviso, watchItems, type TileId, type WatchItem } from './watch';
import { formatDateLong, POS_CORTA, fuerzaContra, rivalDifficulty, rivalStyleInfo, weekLabel } from './helpers';
import { MatchClockContext, visibleScore } from './matchPresentation';
import './Hub.css';

// En el navegador mide antes de pintar; en los tests (render en el servidor)
// no hay nada que medir y useLayoutEffect sólo avisaría.
const useMedirAntesDePintar = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Los tres semáforos de la tira: ánimo, cuota y físico. */
function playerSignals(p: Player): { cls: string; label: string }[] {
  const g = p.grievance;
  const animo =
    p.status === 'al_borde' || (g && g.level >= 3)
      ? { cls: 'bad', label: g ? `Bronca por ${CAUSE_SHORT[g.cause]}` : 'Al borde de irse' }
      : p.status === 'molesto' || (g && g.level >= 1) || p.motivation < 45
        ? { cls: 'warn', label: g ? `Masticando bronca por ${CAUSE_SHORT[g.cause]}` : 'Con la moral baja' }
        : { cls: 'good', label: 'De buen ánimo' };

  const cuota =
    p.weeksUnpaid >= 2
      ? { cls: 'bad', label: `Debe ${p.weeksUnpaid} semanas de cuota` }
      : p.feeStatus === 'pendiente'
        ? { cls: 'warn', label: 'Cuota pendiente' }
        : { cls: 'good', label: 'Cuota al día' };

  const fisico =
    p.status === 'lesionado'
      ? p.injuryReason === 'laboral'
        ? { cls: 'bad', label: `Complicado con el laburo (${p.injuryWeeks} ${p.injuryWeeks === 1 ? 'semana' : 'semanas'})` }
        : { cls: 'bad', label: `Lesionado (${p.injuryWeeks} ${p.injuryWeeks === 1 ? 'semana' : 'semanas'})` }
      : (p.suspendedWeeks ?? 0) > 0
        ? { cls: 'bad', label: 'Suspendido' }
        : p.physical <= BALANCE.callUp.exhaustedThreshold
          ? { cls: 'warn', label: 'Viene fundido' }
          : { cls: 'good', label: 'Entero' };

  return [animo, cuota, fisico];
}

/** En la tira entra el apodo si lo tiene, y si no el apellido (nombres.ts). */

/** La próxima fecha organiza el tablero; consultar nunca avanza la simulación. */
export function hubReadiness(state: GameState) {
  const players = activePlayers(state.players);
  const fit = players.filter(p => p.status !== 'lesionado' && !(p.suspendedWeeks && p.suspendedWeeks > 0));
  const called = ['callUp', 'lineup', 'match'].includes(state.phase);
  /* Con la lista pasada, "de baja" son todos los que no van a estar —los que
     no vienen, los lesionados y los suspendidos—, el mismo número que la
     convocatoria llama "bajas". Antes contaba sólo lesionados y suspendidos y
     el tablero decía "6 confirmados · 0 de baja" con seis que no venían. */
  const confirmedIds = called
    ? new Set(state.callUp.filter(p => p.status === 'confirmado').map(p => p.playerId))
    : null;
  const counted = confirmedIds ? fit.filter(p => confirmedIds.has(p.id)) : fit;
  return {
    available: fit.length,
    confirmed: confirmedIds ? confirmedIds.size : null,
    late: called ? state.callUp.filter(p => p.status === 'confirmado' && p.lateArrival).length : 0,
    tired: counted.filter(p => p.physical <= BALANCE.callUp.exhaustedThreshold).length,
    unavailable: players.length - (confirmedIds ? confirmedIds.size : fit.length),
  };
}

/**
 * Lo que el tablero cuenta en la card del último partido cuando todavía no
 * hay ninguno esta temporada. En la temporada 1 es la promesa ("la historia
 * empieza en la cancha"); de la 2 en adelante el club ya tiene pasado, y
 * decirle "después del primer partido vas a ver el resultado" a un campeón
 * recién ascendido era contradecir el palmarés de al lado. Se cuenta la
 * temporada pasada: en qué categoría, cómo terminó y si subió o bajó.
 */
export function temporadaPasada(state: GameState): { titulo: string; sub: string; record: string; detalle: string } | null {
  const ps = state.pastSeasons[state.pastSeasons.length - 1];
  if (!ps) return null;
  const categoria = ps.division ? ps.division.replace(/^.* · /, '') : '';
  const movida = ps.moved ? (ps.moved.kind === 'ascenso' ? ` Subimos a la ${ps.moved.to}.` : ` Bajamos a la ${ps.moved.to}.`) : '';
  return {
    titulo: ps.outcome,
    sub: `Temporada ${ps.season}${categoria ? ` · ${categoria}` : ''}`,
    record: ps.record,
    detalle: `${ps.position}° de la tabla, récord ${ps.record}.${movida}`,
  };
}

const ROUTES: Record<TileId, [AppTab, AppFocus?]> = {
  lista: ['semana'], quinteto: ['semana'], partido: ['semana'],
  tabla: ['liga'], calendario: ['agenda'], rankings: ['rankings'],
  plantilla: ['plantilla'], vestuario: ['plantilla', 'vestuario'],
  cuerpo: ['plantilla', 'cuerpo-tecnico'], cuotas: ['finanzas', 'cuotas'],
  gastos: ['finanzas', 'gastos'], objetivos: ['club', 'objetivos'],
  noticias: ['club', 'noticias'], historia: ['historia'],
};
/** Cómo se llama el lugar al que lleva cada aviso, dicho al final de la frase. */
const DESTINO: Record<TileId, string> = {
  lista: 'La semana', quinteto: 'Quinteto', partido: 'El partido', tabla: 'La liga',
  calendario: 'Calendario', rankings: 'Rankings', plantilla: 'Plantel', vestuario: 'Vestuario',
  cuerpo: 'Cuerpo técnico', cuotas: 'Cuotas', gastos: 'Gastos', objetivos: 'La comisión',
  noticias: 'Noticias', historia: 'Historia',
};
const ACTIONS: Record<string, [string, string]> = {
  planning: ['Preparar el partido', 'Decidí la semana y después confirmá quién viene.'],
  callUp: ['Resolver la convocatoria', 'Revisá las ausencias antes de armar el quinteto.'],
  lineup: ['Armar el quinteto', 'Elegí los cinco, el banco y el plan de juego.'],
  match: ['Volver al partido', 'Los cambios y las decisiones se hacen desde la cancha.'],
  matchResult: ['Ver el informe y seguir', 'Revisá lo que dejó el partido antes de avanzar.'],
};
const POS_ORDER: Position[] = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];

/** Días que faltan para el partido, contados desde el día en que va la semana. */
/**
 * Lo que conviene hacer en una semana sin avisos, mirando lo que la caja deja
 * hacer: "buen momento para entrenar o hacer un asado" salía con $106 en caja y
 * el asado a $110 (dic 2026). Sólo mientras se planifica la semana.
 */
export function sugerenciaTranquila(state: GameState): string {
  if (state.phase !== 'planning') return '';
  const entrenar = getAction('training').available(state).ok;
  const asado = getAction('asado').available(state).ok;
  if (entrenar && asado) return ' Buen momento para entrenar o hacer un asado.';
  if (entrenar) return ' Buen momento para entrenar; para el asado todavía no alcanza la caja.';
  if (asado) return ' Buen momento para hacer un asado.';
  // Con un sponsor activo la acción está bloqueada (dic 2026: lo sugería igual).
  if (getAction('sponsor').available(state).ok) return ' La caja no da para entrenar ni para el asado: buscar sponsor no cuesta nada.';
  if (getAction('collect').available(state).ok) return ' La caja no da para entrenar ni para el asado: pasar la gorra entre los que deben no cuesta nada.';
  return ' La caja no da para entrenar ni para el asado: esta semana, a cuidar cada peso.';
}

function diasParaElPartido(state: GameState): number {
  return Math.max(0, -weekTimeline(state).todayOffset);
}

/** El nombre de la categoría del club: «Liga Universitaria · Divisional B». */
function categoria(state: GameState): string {
  const entry = state.world.entries.find((e) => e.teamId === USER_TEAM_ID && e.status === 'activa');
  const division = state.world.divisions.find((d) => d.id === entry?.divisionId);
  const league = state.world.leagues.find((l) => l.id === entry?.leagueId);
  return [league?.name, division?.name].filter(Boolean).join(' · ');
}

/** Puesto en la tabla y récord de un equipo (la tabla de la liga, no la del mundo). */
/* Antes de la primera fecha no hay puesto: el Tablero decía "1° · 0-0" para
   nosotros y "3° · 0-0" para el rival, un orden que salía del desempate de
   una tabla vacía. Sin partidos jugados, `pos` es null y se muestra sólo 0-0. */
function enLaTabla(state: GameState, teamId: string): { pos: number | null; record: string } | null {
  const arranco = state.standings.some((r) => r.wins + r.losses > 0);
  const sorted = sortedStandings(state);
  const i = sorted.findIndex((r) => r.teamId === teamId);
  if (i < 0) return null;
  return { pos: arranco ? i + 1 : null, record: `${sorted[i].wins}-${sorted[i].losses}` };
}

/**
 * El Tablero (UI V1, aprobado por Gabi el 28/9 — design/propuestas/
 * tablero-rediseno/, v4). Lunes en el club: faltan unos días para el partido,
 * ¿llegamos bien? Tres capas de lectura, en este orden:
 *
 * 1. El partido, sin caja, grande, sobre el gimnasio: los dos escudos, cuántos
 *    días faltan, dónde, la clave del rival y el único botón naranja.
 * 2. «Esta semana»: la planilla pegada con cinta, con hasta tres problemas,
 *    cada uno con la cara de quien lo tiene y a dónde ir a resolverlo.
 * 3. El plantel de pie sobre el parquet, ordenado por puesto, con el problema
 *    escrito debajo del que lo tiene. Los que no están, al final y en gris.
 *
 * Lo demás (el último partido, la tabla, la comisión) es una frase. No hay
 * atajos: repetían la barra de arriba. Tampoco se muestran los grupos del
 * vestuario: se descubren entrando al Vestuario y cambian durante el juego.
 */
export function Hub({ state }: { state: GameState }) {
  const navigate = useContext(NavigateTabContext);
  const open = useContext(OpenProfileContext);
  const { reloj } = useContext(MatchClockContext);
  const [todos, setTodos] = useState(false);
  // "+ 2 avisos más" despliega dentro del panel, que tiene su propio scroll: a
  // 1280x720 los avisos nuevos y "Ver menos" quedaban debajo, sin señal de que
  // habían aparecido (dic 2026). Al desplegar se baja hasta el final; al
  // plegar, vuelve arriba.
  const semanaRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const panel = semanaRef.current;
    if (!panel || panel.scrollHeight <= panel.clientHeight) return;
    panel.scrollTop = todos ? panel.scrollHeight : 0;
  }, [todos]);
  // Espacio hace lo del botón naranja, como en el resto del camino de la semana
  // (dic 2026): del informe al Tablero y del Tablero a la semana sin ir al
  // mouse. Es sólo ir a la semana: lo que se decide ahí sigue pidiendo click.
  useEspacio(() => navigate('semana'));
  const readiness = hubReadiness(state);
  const warnings = watchItems(state);
  // Tres avisos a la vista, o los que entren (ene 2027): a 1280×720, con
  // avisos de tres renglones (la caja justa, el fiado, los parciales), el
  // panel scrolleaba por dentro 8 a 43 px y rompía el marco fijo. Si no
  // entran, el último pasa al "+ N avisos más". Se vuelve a medir cuando
  // cambian los avisos, el alto de la ventana o terminan de cargar las letras.
  const [cabe, setCabe] = useState(3);
  const [medida, setMedida] = useState(0);
  const claveAvisos = warnings.map((w) => w.text).join('|');
  useEffect(() => {
    const otraVez = () => setMedida((m) => m + 1);
    window.addEventListener('resize', otraVez);
    document.fonts?.ready.then(otraVez);
    return () => window.removeEventListener('resize', otraVez);
  }, []);
  useMedirAntesDePintar(() => setCabe(3), [claveAvisos, medida]);
  useMedirAntesDePintar(() => {
    const panel = semanaRef.current;
    if (!panel || todos || cabe <= 1) return;
    if (panel.scrollHeight > panel.clientHeight + 1) setCabe(cabe - 1);
  });
  const upcomingWeek = state.phase === 'matchResult' ? state.week + 1 : state.week;
  const rival = state.rivals.find(r => r.id === state.schedule[upcomingWeek - 1]);
  const rivalClub = rival ? clubByLegacyId(state.world, rival.id) : undefined;
  const userClub = state.world.clubs.find((c) => c.id === USER_CLUB_ID);
  const fixture = userFixtureOfWeek(state.world, upcomingWeek);
  const venue = state.world.venues.find(v => v.id === fixture?.venueId);
  const score = state.phase === 'match' && state.live ? visibleScore(state, state.live, reloj) : null;
  // El resultado del encuentro en curso permanece oculto hasta salir del vivo.
  const previous = state.phase === 'match'
    ? [...state.history].reverse().find(m => m.week < state.week)
    : state.lastMatch;
  const pasada = temporadaPasada(state);
  // Con el pitazo final y el informe sin abrir, el botón decía "Volver al
  // partido" y bajo los nombres seguía el récord de antes (0-0) mientras la
  // barra ya contaba el resultado (1-0) (dic 2026). Mientras el reloj cuenta
  // los últimos minutos el motor ya lo cerró, pero en pantalla no terminó:
  // se espera al reloj, como en el partido.
  const terminado = state.phase === 'match' && !!state.live?.finished && !reloj;
  const action = terminado
    ? ['Ver el informe del partido', 'Terminó el partido: el informe cierra la fecha.']
    : ACTIONS[state.phase] ?? ['Continuar la temporada', 'Seguí con el próximo paso del club.'];
  const nuestro = enLaTabla(state, 'club');
  const suyo = rival ? enLaTabla(state, rival.id) : null;
  const liga = categoria(state);
  const dias = diasParaElPartido(state);
  const jugado = state.phase === 'matchResult' ? state.lastMatch : null;
  const byId = new Map(state.players.map((p) => [p.id, p]));

  // «Esta semana»: los avisos malos y los de alerta primero (ya vienen
  // ordenados), tres a la vista (o los que entren) y el resto a un click.
  const visibles = todos ? warnings : warnings.slice(0, cabe);
  const aviso = (item: WatchItem, i: number) => {
    const [titulo, bajada] = partirAviso(item.text);
    const caras = (item.who ?? []).map((id) => byId.get(id)).filter((p): p is Player => !!p).slice(0, 2);
    return (
      <button key={`${item.tile}-${i}`} className={`tablero-aviso ${item.cls}`} onClick={() => navigate(...ROUTES[item.tile])}>
        <span className="tablero-aviso-nro">{i + 1}</span>
        <span className={`tablero-aviso-cara n${caras.length}`} aria-hidden="true">
          {caras.length === 0 ? <span className="tablero-aviso-ico">{item.kind === 'plata' ? '$' : '!'}</span>
            : caras.map((p) => <Cara key={p.id} clase="tablero-cara" persona={p} />)}
        </span>
        <span className="tablero-aviso-txt">
          <b>{titulo}</b>
          <span>{bajada} <em>{item.tile === 'objetivos' && sinComision(state) ? 'Los encargos' : DESTINO[item.tile]} →</em></span>
        </span>
      </button>
    );
  };

  // El plantel de pie: por puesto, los que no están al final. Con dos que se
  // llamarían igual, la inicial ("J. Ramos", "R. Ramos").
  const nombresDelPlantel = state.players.filter((x) => !x.leftClub).map((x) => x.name);
  const personas: PersonaDePie[] = [...activePlayers(state.players)]
    .sort((a, b) => POS_ORDER.indexOf(a.position) - POS_ORDER.indexOf(b.position))
    .map((p) => {
      const est = estadoDe(p, state);
      return {
        id: p.id,
        nombre: cortoEnPlantel(p.name, nombresDelPlantel),
        personality: p.personality,
        sub: POS_CORTA[p.position],
        estado: est.label ? { cls: est.cls, label: est.label } : null,
        fuera: est.fuera,
        title: `${p.name} — ${playerSignals(p).map((s) => s.label).join(' · ')}`,
        onClick: () => open(p.id),
      };
    });
  const figura = (jugado ?? previous)?.mvpName;
  if (figura) {
    const f = personas.find((p) => byId.get(p.id)?.name === figura);
    if (f && !f.estado && !f.fuera) f.estado = { cls: 'good', label: 'Figura' };
  }

  const cruce = jugado ? lecturaDelCruce(state, state.week, jugado.scoreFor > jugado.scoreAgainst) : null;
  // Antes de jugarlo, el cruce también se nombra con su copa: decía "Finales"
  // a secas, y el informe después "Final · Copa de Plata".
  const etapaProxima = !jugado && upcomingWeek > state.seasonLength ? lecturaDelCruce(state, upcomingWeek, false)?.etapa : undefined;

  const escudo = (club: typeof userClub, size: number) =>
    club ? <Crest seed={club.id} name={club.name} colors={club.colors} founded={club.founded} size={size} /> : null;

  return (
    <div className="tablero pantalla">
      <section className="tablero-hero v1-hero" aria-label="El partido">
        <div className="v1-eyebrow">
          {/* Con el pitazo final y el informe sin abrir, el partido ya no está "en curso" (dic 2026). */}
          {score ? (terminado ? 'El partido de hoy · terminó' : 'Partido en curso') : jugado ? 'El partido de hoy' : 'La próxima fecha'}
          {' · '}<b>{jugado && cruce ? cruce.etapa : etapaProxima ?? weekLabel(jugado ? state.week : upcomingWeek, state.seasonLength).replace('Semana', 'Fecha')}</b>
          {liga && <> · {liga}</>}
        </div>
        {/* La final ganada se dice antes del marcador (nov 2026): el Tablero mostraba "70 – 66" como cualquier fecha. */}
        {jugado && cruce?.veredicto && <h2 className="v1-titulo tablero-campeones">{cruce.linea}</h2>}
        {jugado ? (
          <div className="tablero-versus">
            <div className="tablero-equipo">{escudo(userClub, 84)}<div><div className="tablero-nombre">{state.club.name}</div></div></div>
            <div className={`tablero-marcador ${jugado.scoreFor > jugado.scoreAgainst ? 'good' : 'bad'}`}>{jugado.forfeit ? 'Forfeit' : `${jugado.scoreFor} – ${jugado.scoreAgainst}`}</div>
            <div className="tablero-equipo">{escudo(clubByLegacyId(state.world, jugado.rivalId), 84)}<div><div className="tablero-nombre">{jugado.rivalName}</div></div></div>
          </div>
        ) : rival ? (
          <div className="tablero-versus">
            <div className="tablero-equipo">
              {escudo(userClub, 84)}
              <div>
                <div className="tablero-nombre">{state.club.name}</div>
                {nuestro && !terminado && <div className="tablero-sub">{nuestro.pos !== null && <><b>{nuestro.pos}°</b> · </>}{nuestro.record}</div>}
              </div>
            </div>
            {score ? <div className={`tablero-marcador${terminado ? (score.f > score.a ? ' good' : ' bad') : ''}`}>{score.f} – {score.a}</div> : <div className="tablero-vs">VS</div>}
            <div className="tablero-equipo">
              {escudo(rivalClub, 84)}
              <div>
                <div className="tablero-nombre"><RivalLink id={rival.id}>{rival.name}</RivalLink></div>
                {suyo && !terminado && <div className="tablero-sub">{suyo.pos !== null && <><b>{suyo.pos}°</b> · </>}{suyo.record}</div>}
              </div>
            </div>
          </div>
        ) : (
          <h2 className="v1-titulo">{state.phase === 'matchResult' ? 'Esperando el próximo cruce' : 'Sin partido programado'}</h2>
        )}

        {rival && !jugado && !score && (
          <>
            <div className="tablero-meta">
              <div className="v1-cifra">{dias === 0 ? 'HOY' : dias === 1 ? '1 DÍA' : `${dias} DÍAS`}<small>{dias === 0 ? 'se juega' : 'para el partido'}</small></div>
              <div className="tablero-cuando">
                {fixture ? `${cap(formatDateLong(fixture.date))} · ${fixture.time}` : 'Fecha y horario por confirmar'}
                <span>
                  {venue ? `${venue.name} · ${venue.neighborhood}` : 'Cancha por confirmar'}
                  {' · '}
                  <b>{readiness.confirmed ?? readiness.available}</b> {readiness.confirmed === null ? 'disponibles · sin confirmar' : readiness.confirmed === 1 ? 'confirmado' : 'confirmados'}
                </span>
              </div>
            </div>
            <p className="tablero-clave">
              <b>{rivalDifficulty(rival, fuerzaContra(state, rival)).label}.</b> {rivalStyleInfo(rival.style).label}: {rivalStyleInfo(rival.style).desc.split(':')[0].toLowerCase()}.
            </p>
          </>
        )}
        {jugado && (
          <p className="tablero-clave">
            {jugado.summary}
            {jugado.mvpName && <> Figura: <strong>{jugado.mvpName}</strong>.</>}
          </p>
        )}

        <div className="tablero-cta">
          <button className="primary v1-cta" title="Tecla Espacio" onClick={() => navigate('semana')}>{action[0]} →</button>
        </div>

        <p className="v1-frase tablero-contexto">
          {jugado ? (
            rival ? <>Lo que sigue: <b>{rival.name}</b>{fixture ? `, ${formatDateLong(fixture.date)}` : ''}.</> : <>Cerrá el informe para conocer el siguiente paso de la temporada.</>
          ) : previous ? (
            <>Venimos de {previous.forfeit ? <>perder <b className="bad">por forfeit</b> con</> : <>{previous.scoreFor > previous.scoreAgainst ? 'ganarle' : 'perder'} <b className={previous.scoreFor > previous.scoreAgainst ? 'good' : 'bad'}>{previous.scoreFor}–{previous.scoreAgainst}</b> {previous.scoreFor > previous.scoreAgainst ? 'a' : 'con'}</>} {previous.rivalName}{nuestro?.pos != null && <> · <b>{nuestro.pos}°</b> en la tabla</>}{objetivoFrase(state)}</>
          ) : pasada ? (
            <>La temporada pasada (<span>{pasada.sub}</span>): <b>{pasada.titulo}</b> {pasada.detalle}</>
          ) : (
            <><b>La historia empieza en la cancha</b>: después del primer partido acá vas a ver cómo venimos.{objetivoFrase(state)}</>
          )}
        </p>
      </section>

      <aside className="tablero-semana v1-planilla" aria-label="Esta semana" ref={semanaRef}>
        <i className="v1-cinta a" /><i className="v1-cinta b" />
        <h3 className="v1-mano">Esta semana <span>{state.phase === 'matchResult' ? 'lo que dejó el partido' : terminado ? 'hoy se jugó' : dias === 0 ? 'hoy se juega' : 'antes del partido'}</span></h3>
        {warnings.length === 0 ? (
          /* "Nada urgente", no "nadie con problemas": el radar avisa desde la segunda
             semana de deuda y el Plantel ya marca al que debe una (nov 2026). */
          /* La sugerencia ("buen momento para entrenar o hacer un asado") lleva
             adonde se hace, como los avisos: antes no llevaba a ningún lado. */
          <p className="tablero-tranquila">
            Semana tranquila: nada urgente a la vista.{sugerenciaTranquila(state)}
            {state.phase === 'planning' && (
              <>
                {' '}
                <button className="tablero-tranquila-ir" onClick={() => navigate(...ROUTES.lista)}>
                  {DESTINO.lista} →
                </button>
              </>
            )}
          </p>
        ) : (
          <div className="tablero-avisos">{visibles.map(aviso)}</div>
        )}
        {warnings.length > cabe && (
          <button className="tablero-mas" onClick={() => setTodos(!todos)}>
            {todos ? 'Ver menos' : warnings.length === cabe + 1 ? '+ 1 aviso más' : `+ ${warnings.length - cabe} avisos más`}
          </button>
        )}
      </aside>

      <section className="tablero-plantel" aria-label="El plantel">
        <FilaDePie personas={personas} />
      </section>
    </div>
  );
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** El encargo de la comisión (o de los que pusieron plata) que más importa, dicho como frase. */
function objetivoFrase(state: GameState) {
  const o = state.objectives[0];
  if (!o) return null;
  const c = comision(state);
  return <> · {c.la} {c.v('pide', 'piden')} <b>{o.label.charAt(0).toLowerCase() + o.label.slice(1)}</b></>;
}

/** Lo que se escribe debajo de cada jugador en la fila: una sola cosa, la peor. */
function estadoDe(p: Player, state: GameState): { cls: 'good' | 'warn' | 'bad'; label: string | null; fuera: boolean } {
  if (p.status === 'lesionado') {
    return { cls: 'bad', label: p.injuryReason === 'laboral' ? 'Laburo' : `Lesión · ${p.injuryWeeks} sem`, fuera: true };
  }
  if ((p.suspendedWeeks ?? 0) > 0) return { cls: 'bad', label: 'Suspendido', fuera: true };
  const called = ['callUp', 'lineup', 'match'].includes(state.phase);
  if (called) {
    const c = state.callUp.find((x) => x.playerId === p.id);
    if (c && c.status !== 'confirmado') return { cls: 'bad', label: 'No viene', fuera: true };
  }
  const g = p.grievance;
  if (p.status === 'al_borde' || (g && g.level >= 3)) return { cls: 'bad', label: 'Al borde', fuera: false };
  if (p.physical <= BALANCE.callUp.exhaustedThreshold) return { cls: 'warn', label: 'Fundido', fuera: false };
  if (p.status === 'molesto' || (g && g.level >= 2)) return { cls: 'warn', label: g ? 'Con bronca' : 'Molesto', fuera: false };
  if (p.weeksUnpaid >= 2) return { cls: 'warn', label: 'Debe cuota', fuera: false };
  return { cls: 'good', label: null, fuera: false };
}
