import type { CupTier, GameState } from '../game/types';
import type { GameAction } from '../state/gameReducer';
import { computeSeasonEvaluation, figuraDeLaTemporada } from '../game/evaluation';
import { userSeasonFate } from '../game/pyramid';
import { objectiveStatus } from '../game/objectives';
import { comision } from '../game/comision';
import { secondTeamPosition } from '../game/secondTeam';
import { userLeagueId } from '../game/world';
import { DIVISIONS, leagueEntryOf } from '../data/worldData';
import { BALANCE } from '../game/balance';
import { cajaNeta, fiadoPendiente } from '../game/economy';
import { RivalLink } from './RivalLink';
import { PlayerLink } from './PlayerLink';
import { Busto } from './Busto';
import { decimal, formatMoney } from './helpers';
import { useEspacio } from './teclas';
import './cierre.css';

interface Props {
  state: GameState;
  dispatch: (action: GameAction) => void;
}

/** Un equipo de los playoffs: el nuestro en negrita, los rivales con su ficha. */
function Equipo({ state, id }: { state: GameState; id: string }) {
  if (id === 'club') return <b className="cierre-nuestro">{state.club.name}</b>;
  const rival = state.rivals.find((r) => r.id === id);
  return rival ? <RivalLink id={id}>{rival.name}</RivalLink> : <span>{id}</span>;
}

const CUP_NAME: Record<CupTier, string> = { oro: 'Copa de Oro', plata: 'Copa de Plata' };

/**
 * El cierre de la temporada (UI V1): un momento, no un informe de cards. Pasa
 * en la comisión. Arriba y sin caja, el resultado grande —el título que da la
 * evaluación, si subimos o bajamos, el puesto, el récord y la caja—; abajo, lo
 * que quedó (los momentos memorables, contados) y los playoffs como renglones.
 * A la derecha, la planilla con cinta de la comisión: la nota de cada
 * dimensión y lo que había pedido. El único naranja es el de seguir, en el pie.
 */
export function SeasonEndScreen({ state, dispatch }: Props) {
  const ev = computeSeasonEvaluation(state);
  // Sube, baja o se queda: con las copas jugadas ya está decidido.
  // Con la partida terminada (el club se retiró) no hay temporada siguiente a la que
  // bajar: el sello "Descendemos a la Divisional C" salía debajo de "Fracaso financiero".
  const fate = ev.isGameOver ? null : userSeasonFate(state);
  const canContinue = !ev.isGameOver;
  // Espacio sigue con el club, como el botón naranja (P1-14). Con la partida
  // terminada no hace nada: empezar de cero se elige con el mouse.
  useEspacio(canContinue ? () => dispatch({ type: 'NEW_SEASON' }) : null);
  // La ficha de la liga en la que está el club, no la de $300 fija (dic 2026:
  // a un club de la Plaza, gratis, le avisaba que no llegaba a $300).
  const ficha = leagueEntryOf(userLeagueId(state))?.fee ?? BALANCE.economy.inscriptionFee;
  // La caja de verdad (dic 2026): el verano cobra primero lo que quede del
  // fiado de la inscripción, así que se mira lo que hay menos eso.
  const debeFicha = fiadoPendiente(state);
  const caja = cajaNeta(state);
  const shortOnMoney = ficha > 0 && caja < ficha;
  /* "Empezar de cero" despachaba `NEW_GAME` sin más: creaba Atlético El Parque
     en partida directa y dificultad media aunque se viniera de una Carrera en
     Difícil (P0-01). Ahora lleva a Nueva partida, donde se elige modo y
     dificultad. La partida guardada no se toca hasta elegir: la portada pide
     confirmación antes de pisarla, y desde ahí se puede volver con Continuar. */
  const empezarDeCero = () => dispatch({ type: 'QUIT_TO_MENU', nueva: true });

  const P = state.playoffs;
  // La figura del año (UI_V2_PENDIENTES §3): el que más veces fue figura del partido.
  const figura = figuraDeLaTemporada(state);
  const figuraP = figura ? state.players.find((p) => p.id === figura.playerId) : undefined;
  // Con la temporada cortada (el club se retiró en la fecha 2) no hubo "año": la figura es de lo que se jugó.
  const figuraTitulo = ev.isGameOver ? 'La figura de lo que se jugó' : 'La figura del año';
  const campeon = P?.champions.oro === 'club' || P?.champions.plata === 'club';
  // El segundo equipo (nov 2026): se pagó la ficha y los viernes, y el cierre
  // no lo nombraba aunque hubiera hecho podio. Una línea con cómo terminó.
  const st = state.secondTeam;
  const segundo = st
    ? (() => {
        const pos = secondTeamPosition(st);
        const nombreLiga = state.world.leagues.find((l) => l.id === st.leagueId)?.name;
        const liga = nombreLiga ? (/^Liga /.test(nombreLiga) ? `la ${nombreLiga}` : nombreLiga) : 'su liga';
        const como = st.finished
          ? `terminó ${pos}° de ${st.table.length} en ${liga}`
          : `iba ${pos}° de ${st.table.length} en ${liga} cuando se cerró la temporada`;
        const extra = st.finished && pos === 1 ? ': ¡campeón!' : st.finished && pos <= 3 ? ': podio, sumó prestigio' : '';
        return { texto: `${st.name} ${como}${extra}.`, bueno: st.finished && pos <= 3 };
      })()
    : null;

  return (
    <div className={`cierre cierre-temporada${ev.isGameOver ? ' perdida' : ''}`}>
      <div className="cierre-scroll">
        <div className="cierre-grid">
          <section className="cierre-hero v1-hero" aria-label="Cómo terminó la temporada">
            <div className="v1-eyebrow">
              {ev.isGameOver ? 'Se terminó' : 'Terminó la temporada'} · <b>Temporada {state.seasonNumber}</b> ·{' '}
              {state.club.name}
            </div>
            <h1 className={`cierre-titulo${ev.isGameOver ? ' bad' : campeon ? ' campeon' : ''}`}>{ev.outcomeTitle}</h1>
            <p className="cierre-bajada">{ev.outcomeText}</p>

            {fate && (
              <p className={`cierre-destino ${fate.kind === 'ascenso' ? 'good' : 'bad'}`}>
                {fate.kind === 'ascenso'
                  ? `¡Ascendemos a la ${fate.division.name}!`
                  : `Descendemos a la ${fate.division.name}.`}
              </p>
            )}

            {segundo && <p className={`cierre-segundo${segundo.bueno ? ' good' : ''}`}>{segundo.texto}</p>}

            <div className="cierre-cifras">
              <div className="v1-cifra">
                {ev.position}°
                <small>
                  de {state.standings.length} {ev.isGameOver ? 'cuando se retiró' : 'en la tabla'}
                </small>
              </div>
              <div className="v1-cifra">
                {ev.record}
                <small>récord</small>
              </div>
              <div className={`v1-cifra${state.club.money < 0 ? ' bad' : ''}`}>
                {formatMoney(state.club.money)}
                <small>en caja</small>
              </div>
            </div>
            {debeFicha > 0 &&
              (ev.isGameOver ? (
                // Con la partida terminada no hay verano que cobre el fiado (ene
                // 2027: la quiebra decía "el fiado se cobra en el verano").
                <p className="cierre-segundo bad">
                  Y quedan {formatMoney(debeFicha)} de la ficha sin pagar
                  {state.inscriptionDebt?.leagueName ? ` con la ${state.inscriptionDebt.leagueName}` : ''}: el club se va debiendo.
                </p>
              ) : (
                <p className={`cierre-segundo${caja < 0 ? ' bad' : ''}`}>
                  {formatMoney(state.club.money)} en caja, {formatMoney(caja)} después de saldar la ficha
                  {state.inscriptionDebt?.leagueName ? ` con la ${state.inscriptionDebt.leagueName}` : ''}: el fiado se cobra en el verano.
                </p>
              ))}
          </section>

          <aside className="cierre-planilla v1-planilla" aria-label={`La nota ${comision(state).de}`}>
            <i className="v1-cinta a" />
            <i className="v1-cinta b" />
            <h2 className="v1-mano">
              La nota <span>{comision(state).de}</span>
            </h2>
            <div className="cierre-notas">
              {ev.dimensions.map((d) => {
                // El color sale de la nota escrita (dic 2026: con umbrales propios,
                // una "Buena" de 60 salía amarilla y una "Regular" de 38, roja).
                const cls = d.grade === 'Excelente' || d.grade === 'Buena' ? 'good' : d.grade === 'Regular' ? 'warn' : 'bad';
                return (
                  <div className="cierre-nota" key={d.key}>
                    <div className="cierre-nota-txt">
                      <b>{d.label}</b>
                      <span>{d.detail}</span>
                    </div>
                    <div className={`cierre-nota-grado ${cls}`}>{d.grade}</div>
                    <div className="cierre-nota-barra" aria-hidden="true">
                      <i className={cls} style={{ width: `${d.score}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            {state.objectives.length > 0 && (
              <>
                <h3 className="cierre-sub">Lo que había pedido</h3>
                <ul className="cierre-renglones cierre-objetivos">
                  {state.objectives.map((obj) => {
                    const met = objectiveStatus(state, obj, true) === 'cumplido';
                    return (
                      <li key={obj.id} className={met ? 'good' : 'bad'}>
                        <span>{obj.label}</span>
                        <span className={`v1-est ${met ? 'good' : 'bad'}`}>{met ? 'Cumplido' : 'No cumplido'}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </aside>

          <section className="cierre-abajo" aria-label="Lo que dejó la temporada">
            {(figura || state.memorableMoments.length > 0) && (
              <div className={`cierre-abajo-fila${figura ? ' con-figura' : ''}`}>
                {figura && (
                  <div className="cierre-figura" aria-label={figuraTitulo}>
                    <div className="cierre-figura-persona">
                      <Busto seed={figura.playerId} personality={figuraP?.personality} gris={!!figuraP?.leftClub} />
                      <span className="cierre-figura-piso" />
                    </div>
                    <div className="cierre-figura-txt">
                      <h2 className="cierre-gente-t">{figuraTitulo}</h2>
                      <div className="cierre-figura-nombre">
                        {figuraP ? <PlayerLink id={figura.playerId}>{figura.name}</PlayerLink> : figura.name}
                      </div>
                      <div className="cierre-figura-sub">
                        {figura.mvps === 0
                          ? (ev.isGameOver ? 'La mejor nota' : 'La mejor nota del año')
                          : figura.mvps === 1
                            ? 'Una vez figura del partido'
                            : `${figura.mvps} veces figura del partido`}
                        {' · '}
                        {figura.partidos === 1 ? '1 partido' : `${figura.partidos} partidos`}
                        {figuraP?.leftClub ? ' · ya no está en el club' : ''}
                      </div>
                      <div className="cierre-figura-numeros">
                        <span><b>{decimal(figura.pts)}</b> pts</span>
                        <span><b>{decimal(figura.reb)}</b> reb</span>
                        <span><b>{decimal(figura.ast)}</b> ast</span>
                        <small>por partido</small>
                      </div>
                    </div>
                  </div>
                )}
                {state.memorableMoments.length > 0 && (
                  <div className="cierre-momentos">
                    <h2 className="cierre-gente-t">Lo que queda</h2>
                    <ul>
                      {state.memorableMoments.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {P && (
              <div className="cierre-copas v1-planilla">
                <h2 className="cierre-copas-t">
                  {/* La Plaza y el Comercio tienen una sola divisional ("Única"). */}
                  {DIVISIONS.filter((d) => d.leagueId === userLeagueId(state)).length > 1 ? 'Los playoffs de la divisional' : 'Los playoffs de la liga'}
                </h2>
                <div className="cierre-copas-grid">
                  {(['oro', 'plata'] as CupTier[]).map((cup) => {
                    const ties = P.ties.filter((t) => t.cup === cup);
                    const champ = P.champions[cup];
                    return (
                      <div key={cup} className={`cierre-copa${P.userCup === cup ? ' nuestra' : ''}`}>
                        <div className="cierre-copa-cab">
                          <span className="cierre-copa-n">{CUP_NAME[cup]}</span>
                          {champ && (
                            <span className="cierre-copa-camp">
                              Campeón: <Equipo state={state} id={champ} />
                            </span>
                          )}
                        </div>
                        {ties.map((t) => (
                          <div key={t.id} className={`cierre-cruce${t.isUserMatch ? ' nuestro' : ''}`}>
                            <span className="cierre-cruce-r">{t.round === 'semifinal' ? 'Semifinal' : 'Final'}</span>
                            <span className="cierre-cruce-p">
                              <Equipo state={state} id={t.homeId} />{' '}
                              {t.scoreHome !== undefined ? (
                                <b className="cierre-cruce-s">
                                  {t.scoreHome}-{t.scoreAway}
                                </b>
                              ) : (
                                'vs'
                              )}{' '}
                              <Equipo state={state} id={t.awayId} />
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      <footer className="cierre-pie">
        <div className="cierre-pie-in">
          <p className={`cierre-pie-frase${canContinue && shortOnMoney ? ' warn' : ''}`}>
            {canContinue
              ? shortOnMoney
                ? // Donde te conocen, la ficha se fía (dic 2026: decía sólo "habrá que recaudar").
                  `Ojo: la caja no llega a la inscripción ($${ficha} en la liga de siempre). Donde te conocen te la fían, pero se arranca con deuda: conviene recaudar en la pretemporada.`
                : `Lo que sigue: la pretemporada de la temporada ${state.seasonNumber + 1}.`
              : 'La partida terminó. Se puede empezar otro club de cero.'}
          </p>
          <div className="cierre-pie-otros">
            {canContinue && (
              <button className="cierre-ghost" onClick={empezarDeCero}>
                Empezar de cero
              </button>
            )}
            <button className="cierre-ghost" onClick={() => dispatch({ type: 'QUIT_TO_MENU' })}>
              Volver al menú
            </button>
          </div>
          {canContinue ? (
            <button className="primary v1-cta" title="Tecla Espacio" onClick={() => dispatch({ type: 'NEW_SEASON' })}>
              Seguir con el club: pretemporada de la T{state.seasonNumber + 1} →
            </button>
          ) : (
            <button className="primary v1-cta" onClick={empezarDeCero}>
              Empezar de cero
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
