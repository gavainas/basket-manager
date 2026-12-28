// Etapa 2 · Convocatoria: el resultado de las decisiones, la crónica del asado
// y la lista con sus bajas y gestiones. Termina en "Armar el quinteto".
//
// UI V1 (sep 2026): la convocatoria es literalmente quién viene, así que la
// pantalla se arma con personas. Arriba a la izquierda, sin caja y sobre el
// vestuario, cuántos vienen (la cifra grande) y lo que dejó la semana escrito
// como frase; a la derecha, la planilla pegada con cinta con las bajas y lo
// que se puede hacer con cada una. Abajo, el plantel de pie sobre el parquet:
// los que vienen adelante, los que no, en gris después del corte.

import { zoomDe } from '../zoom';
import { useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { apellidoEnPlantel, conjuncionY, cortoEnPlantel, listaY } from '../../game/nombres';
import type { CallUpEntry, GameState, Player } from '../../game/types';
import { ABSENCE_ACTIONS, reasonById } from '../../game/absences';
import { BALANCE } from '../../game/balance';
import { multaConSeisDeLaFecha, presentesEnLaPlanilla } from '../../game/match';
import { getAction, lesionDeEntrenamiento } from '../../game/actions';
import { invitadosDe } from '../../game/asado';
import { Icon, TextoConIcono, type IconName } from '../Icon';
import { OpenProfileContext, PlayerLink } from '../PlayerLink';
import { RivalLink } from '../RivalLink';
import { FilaDePie, type PersonaDePie } from '../Busto';
import { POS_CORTA, weekLabel } from '../helpers';
import { useEspacio } from '../teclas';
import { POSITION_ORDER, SemanaStrip, type Props } from './comun';
import { Cara } from '../Busto';

const ASADO_TIER_INFO: Record<string, { icon: IconName; title: string; cls: string }> = {
  fieston: { icon: 'asado', title: 'Asadazo', cls: 'good' },
  bueno: { icon: 'asado', title: 'Buen asado', cls: 'good' },
  flojo: { icon: 'animo', title: 'Asado flojo', cls: 'warn' },
  papelon: { icon: 'alerta', title: 'Papelón', cls: 'bad' },
};

/**
 * Crónica del asado: quiénes estuvieron en la mesa y qué dejó la noche.
 * `enLista`: va colgada del renglón "Organizar asado" de lo que dejaron tus
 * decisiones, que ya dice cuántos fueron y cómo salió; sin título propio.
 */
function AsadoCronica({ state, enLista = false }: { state: GameState; enLista?: boolean }) {
  const [verPorQue, setVerPorQue] = useState(false);
  const report = state.lastAsado;
  if (!report || report.week !== state.week) return null;
  const info = ASADO_TIER_INFO[report.tier];
  const byId = (id: string) => state.players.find((p) => p.id === id);
  const attended = report.attended.map(byId).filter((p): p is Player => !!p);
  // Los invitados, no el plantel de hoy: el recluta de la misma semana no estaba en la lista.
  const total = invitadosDe(report);
  const faltaron = report.missed.map((m) => ({ m, p: byId(m.playerId) })).filter((x): x is { m: (typeof report.missed)[number]; p: Player } => !!x.p);
  // Con mesa llena las caras van solas (el nombre, al pasar el mouse): lo que
  // cuenta es quién faltó, y con los nombres la crónica ocupaba dos renglones
  // de caras más uno o dos por cada ausente, todo debajo de la fila de pie en
  // la notebook (dic 2026). Con poca gente, cada cara con su nombre.
  const conNombre = attended.length <= 5;
  // Con dos del mismo apellido, la inicial (dic 2026: "No fueron Ferreira,
  // Romero, Ledesma y Morales" con Iván y Maxi Romero en el plantel).
  const plantel = state.players.filter((p) => !p.leftClub).map((p) => p.name);
  const corto = (p: Player) => apellidoEnPlantel(p.name, plantel);
  return (
    <section className={enLista ? 'sem-cronica-asado en-lista' : 'sem-cronica sem-cronica-asado'} aria-label="El asado">
      {!enLista && (
        <div className="v1-eyebrow">
          <Icon name={info.icon} size={13} /> <b className={info.cls}>{info.title}</b> · {attended.length} de {total} en la mesa
          {report.rained && ' · con lluvia'}
        </div>
      )}
      {attended.length > 0 && (
        <div className={`sem-caras-fila${conNombre ? '' : ' solo-caras'}`}>
          {attended.map((p) => (
            <span key={p.id} className="sem-cara-nom" title={p.name}>
              <Cara clase="sem-cara" persona={p} size={conNombre ? 30 : 28} />
              {conNombre && <PlayerLink id={p.id}>{corto(p)}</PlayerLink>}
            </span>
          ))}
        </div>
      )}
      {faltaron.length > 0 && (
        <p className="v1-frase">
          {faltaron.length === 1 ? 'No fue ' : 'No fueron '}
          {faltaron.map(({ p }, i) => (
            <span key={p.id}>
              {i > 0 && (i === faltaron.length - 1 ? ` ${conjuncionY(corto(p))} ` : ', ')}
              <PlayerLink id={p.id}>{corto(p)}</PlayerLink>
            </span>
          ))}
          .{' '}
          <button className="sem-por-que" aria-expanded={verPorQue} onClick={() => setVerPorQue((v) => !v)}>
            {verPorQue ? 'Ocultar' : 'Por qué'} {verPorQue ? '▴' : '▾'}
          </button>
        </p>
      )}
      {verPorQue &&
        faltaron.map(({ m, p }) => (
          <p key={m.playerId} className="v1-frase sem-por-que-txt">
            <PlayerLink id={p.id}>{p.name}</PlayerLink>: {m.reason}
          </p>
        ))}
      {report.highlights.map((h, i) => (
        <p key={i} className="v1-frase sem-cita">
          <TextoConIcono text={h} />
        </p>
      ))}
    </section>
  );
}

/** Lo que dice la planilla sobre cada uno que pide atención: el estado, escrito. */
function estadoEntrada(e: CallUpEntry): { cls: 'good' | 'warn' | 'bad'; label: string } {
  if (e.status === 'lesionado') return { cls: 'bad', label: 'Se lesionó afuera' };
  if (e.exhausted && e.status === 'confirmado') return { cls: 'warn', label: e.playingExhausted ? 'Juega fundido' : 'Viene fundido' };
  if (e.lateArrival) return { cls: 'warn', label: 'Llega al 2° tiempo' };
  if (e.status === 'confirmado') return { cls: 'good', label: 'Al final viene' };
  return { cls: 'bad', label: 'No viene' };
}

/** Donde empieza lo que tapa: las cabezas del plantel de pie, no el degradé de arriba. */
function bordeQueTapa(base: HTMLElement): number {
  return (base.querySelector('.fila-depie') ?? base).getBoundingClientRect().top;
}

/**
 * Las bajas con algo para decidir que quedan tapadas por el pie (dic 2026).
 * A 1280×720, con dos bajas, el plantel de pie (que viaja pegado al pie) tapaba
 * los botones de la segunda: "Aceptar que no viene" no se veía, y "Armar el
 * quinteto" sí, así que la baja se podía pasar sin enterarse de que había algo
 * para hacer. Cuentan las que tienen algo para intentar (la gripe de cama sólo
 * se acepta, como en "por resolver"). Devuelve los nombres de las que tienen sus botones debajo del
 * plantel de pie, para que el pie lo diga y lleve hasta ellas.
 */
function usePendientesTapadas(panel: RefObject<HTMLElement>, pie: RefObject<HTMLElement>) {
  const [tapadas, setTapadas] = useState<string[]>([]);
  const medir = () => {
    const p = panel.current;
    const base = pie.current;
    if (!p || !base) return;
    // En el celular el pie no es fijo (ver styles.css): nada queda tapado.
    if (getComputedStyle(base).position !== 'sticky') {
      setTapadas((t) => (t.length ? [] : t));
      return;
    }
    const borde = bordeQueTapa(base);
    const nombres = [...p.querySelectorAll<HTMLElement>('[data-pendiente]')]
      .filter((el) => (el.querySelector('.sem-botones') ?? el).getBoundingClientRect().bottom > borde)
      .map((el) => el.dataset.pendiente!);
    setTapadas((t) => (t.join('|') === nombres.join('|') ? t : nombres));
  };
  useLayoutEffect(medir);
  useEffect(() => {
    // El scroll es el de `.app-shell` y no burbujea: se escucha en captura.
    window.addEventListener('resize', medir);
    window.addEventListener('scroll', medir, true);
    return () => {
      window.removeEventListener('resize', medir);
      window.removeEventListener('scroll', medir, true);
    };
    // medir sólo lee refs y el DOM: alcanza con la primera.
  }, []);
  const mostrar = () => {
    const destino = [...(panel.current?.querySelectorAll<HTMLElement>('[data-pendiente]') ?? [])].find(
      (x) => x.dataset.pendiente === tapadas[0]
    );
    const base = pie.current;
    const scroller = destino?.closest<HTMLElement>('.app-shell');
    if (!destino || !base || !scroller) return;
    // scrollIntoView no sabe del pie fijo (centra detrás de él): se baja a mano
    // lo justo para que los botones queden arriba del plantel de pie.
    const botones = destino.querySelector('.sem-botones') ?? destino;
    const falta = botones.getBoundingClientRect().bottom - (bordeQueTapa(base) - 16);
    // Sin pasarle el foco a un botón: con Espacio, el segundo toque
    // elegiría esa gestión sin querer.
    scroller.scrollBy({ top: falta / zoomDe(scroller), behavior: 'smooth' });
  };
  return { tapadas, mostrar };
}

export function CallUpPanel({ state, dispatch }: Props) {
  const open = useContext(OpenProfileContext);
  /* Espacio sigue el camino de la semana donde no hay nada que decidir: pasar
     de la convocatoria al quinteto, del quinteto al partido y del informe a la
     semana siguiente. En "La semana" NO, a propósito: ahí Espacio elegiría por
     vos entre largar la lista temprano o sobre la hora, que es la decisión. */
  const bajasRef = useRef<HTMLElement>(null);
  const pieRef = useRef<HTMLDivElement>(null);
  const { tapadas, mostrar } = usePendientesTapadas(bajasRef, pieRef);
  // Con una baja por decidir tapada, el pie no dice "Espacio también sigue":
  // Espacio la muestra primero (como el aviso), y con todo a la vista, sigue.
  useEspacio(() => (tapadas.length > 0 ? mostrar() : dispatch({ type: 'PROCEED_TO_LINEUP' })));
  const rival = state.rivals.find((r) => r.id === state.schedule[state.week - 1])!;
  const entries = state.callUp;
  // En la planilla va todo lo que pide atención o tiene historia que contar:
  // bajas, llegadas tarde, fundidos y los que diste vuelta con una gestión.
  const outs = entries.filter((e) => e.status !== 'confirmado' || e.lateArrival || e.resolved || e.exhausted);
  const stillInjured = state.players.filter(
    (p) => !p.leftClub && p.status === 'lesionado' && !entries.some((e) => e.playerId === p.id)
  );
  const suspended = state.players.filter((p) => !p.leftClub && (p.suspendedWeeks ?? 0) > 0);
  const availableCount = entries.filter((e) => e.status === 'confirmado').length;
  const bajas = entries.filter((e) => e.status !== 'confirmado').length + stillInjured.length + suspended.length;
  // El mismo denominador que la barra de recursos, El club y la Plantilla: los
  // que están en el club. Así "vinieron todos" dice cuántos son "todos".
  const enElPlantel = state.players.filter((p) => !p.leftClub).length;
  const tarde = state.callUpTiming === 'tarde';
  const nadaQueVer = outs.length === 0 && stillInjured.length === 0 && suspended.length === 0;
  // El renglón del asado elegido en La semana lleva colgada su crónica.
  const asadoEnLog = state.lastAsado?.week === state.week ? state.actionsLog.findIndex((l) => l.startsWith(`${getAction('asado').name}:`)) : -1;
  /* Las bajas que todavía se pueden gestionar son las mismas bajas, no "cosas" aparte:
     antes decía "2 bajas y 2 cosas para resolver" con dos renglones en la planilla. Las
     otras cosas (el fundido que vino igual) sí se suman. */
  const bajasPorResolver = outs.filter(
    // Sólo las que tienen algo para intentar: la gripe de cama no se "resuelve", se acepta.
    (e) =>
      e.status === 'ausente' &&
      !e.resolved &&
      !tarde &&
      !!e.reasonId &&
      (reasonById(e.reasonId)?.actions.length ?? 0) > 0 &&
      !(e.exhausted && !e.resolved)
  ).length;
  const otrasPorResolver = outs.filter((e) => e.exhausted && !e.resolved).length;

  const nombresDelPlantel = state.players.filter((x) => !x.leftClub).map((x) => x.name);
  // El plantel de pie: por puesto, los que no vienen al final y en gris.
  const personas: PersonaDePie[] = state.players
    .filter((p) => !p.leftClub)
    .sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position))
    .map((p) => {
      const e = entries.find((x) => x.playerId === p.id);
      let estado: PersonaDePie['estado'] = null;
      let fuera = false;
      if ((p.suspendedWeeks ?? 0) > 0) {
        estado = { cls: 'bad', label: 'Suspendido' };
        fuera = true;
      } else if (!e) {
        if (p.status === 'lesionado') {
          estado = { cls: 'bad', label: p.injuryReason === 'laboral' ? 'Laburo' : `Lesión · ${p.injuryWeeks} sem` };
          fuera = true;
        }
      } else if (e.status === 'lesionado') {
        // El que se lesionó esta semana (el picado, el laburo) lleva sus
        // semanas como los que ya venían lesionados (dic 2026: decía
        // "Lesionado" al lado de "Lesión · 1 sem").
        estado = { cls: 'bad', label: p.injuryWeeks > 0 ? `Lesión · ${p.injuryWeeks} sem` : 'Lesionado' };
        fuera = true;
      } else if (e.status !== 'confirmado') {
        estado = { cls: 'bad', label: 'No viene' };
        fuera = true;
      } else if (e.exhausted) {
        estado = { cls: 'warn', label: 'Fundido' };
      } else if (e.lateArrival) {
        estado = { cls: 'warn', label: '2° tiempo' };
      } else if (e.resolved) {
        estado = { cls: 'good', label: 'Al final viene' };
      }
      return {
        id: p.id,
        nombre: cortoEnPlantel(p.name, nombresDelPlantel),
        personality: p.personality,
        sub: POS_CORTA[p.position],
        estado,
        fuera,
        title: `${p.name}${estado ? ` — ${estado.label}` : ' — Confirmado'}`,
        onClick: () => open(p.id),
      };
    });

  return (
    /* Una semana brava con seis ausencias y sus gestiones crece hacia abajo y
       la scrollea la ventana, no el panel; el pie con la acción queda fijo. */
    <div className="sem-convoca sem-flujo">
      <div className="sem-convoca-arriba">
        <section className="sem-convoca-hero v1-hero" aria-label="Quién viene">
          <div className="v1-eyebrow">
            <b>{weekLabel(state.week, state.seasonLength).replace('Semana', 'Fecha')}</b> · vs{' '}
            <RivalLink id={rival.id}>{rival.name}</RivalLink> · {tarde ? 'lista sobre la hora' : 'lista 2 días antes'}
          </div>
          <div className="sem-convoca-cifra">
            <div className={`v1-cifra${availableCount < 5 ? ' bad' : ''}`}>
              {availableCount} {availableCount === 1 ? 'VIENE' : 'VIENEN'}
              <small>de los {enElPlantel} del plantel</small>
            </div>
            <p className="v1-frase">
              {nadaQueVer ? (
                <>
                  <b className="good">Vinieron todos.</b> Semana tranquila: el grupo está entero para el partido.
                </>
              ) : (
                <>
                  <b className={bajas > 0 ? 'bad' : 'good'}>
                    {bajas === 0 ? 'Ninguna baja' : bajas === 1 ? '1 baja' : `${bajas} bajas`}
                  </b>
                  {bajasPorResolver > 0 && (
                    <>
                      ,{' '}
                      <b className="warn">
                        {bajasPorResolver === bajas
                          ? bajas === 1
                            ? 'por resolver'
                            : bajas === 2
                              ? 'las dos por resolver'
                              : `las ${bajas} por resolver`
                          : `${bajasPorResolver} por resolver`}
                      </b>
                    </>
                  )}
                  {otrasPorResolver > 0 && (
                    <>
                      {' '}
                      y <b className="warn">{otrasPorResolver === 1 ? '1 cosa' : `${otrasPorResolver} cosas`}</b>{' '}
                      {bajasPorResolver > 0 ? 'más ' : ''}para resolver
                    </>
                  )}
                  .{' '}
                  {tarde
                    ? 'La pasaste sobre la hora: lo que ves es definitivo, pero no queda margen para gestionar nada.'
                    : 'La largaste con dos días de margen: se puede gestionar, pero el día del partido alguno más se puede caer.'}
                </>
              )}{' '}
              <span title="Dificultad de faltas elegida al crear la partida">
                Faltas y lesiones: nivel {BALANCE.absenceDifficulty[state.absenceDifficulty ?? 'medio'].label.toLowerCase()}.
              </span>
            </p>
          </div>
          {availableCount < 5 && (
            <p className="v1-frase sem-alerta">
              <b className="bad">Sólo {availableCount} disponibles: no llega a 5.</b> Si se juega así, se pierde por forfeit.
            </p>
          )}
          {/* La multa que votó la asamblea de delegados (dic 2026). Cuenta lo
              mismo que el partido —los que figuran en la planilla, también los
              que llegan tarde—, no sólo los confirmados de esta lista. */}
          {multaConSeisDeLaFecha(state) > 0 && (
            <p className="v1-frase sem-alerta">
              <b className="bad">Planilla con {presentesEnLaPlanilla(state) === 6 ? 'seis' : 'cinco'}:</b> la liga cobra la multa que votó la asamblea (${multaConSeisDeLaFecha(state)}).
            </p>
          )}
          {/* Lo que dejaron tus decisiones va antes que la tira de días (dic
              2026): con la fila de pie pegada al pie, a 1280x720 y 1366x768 la
              crónica caía debajo de los jugadores y la respuesta a lo que
              elegiste en La semana no se leía sin bajar la página. */}
          {state.actionsLog.length > 0 && (
            <section className="sem-cronica" aria-label="Lo que dejó la semana">
              <div className="v1-eyebrow">Lo que dejaron tus decisiones</div>
              <ul>
                {state.actionsLog.map((log, i) => (
                  <li key={i}>
                    {log}
                    {i === asadoEnLog && <AsadoCronica state={state} enLista />}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {asadoEnLog < 0 && <AsadoCronica state={state} />}
          <SemanaStrip state={state} />
        </section>

        <aside className="sem-bajas v1-planilla" aria-label="Las bajas" ref={bajasRef}>
          <i className="v1-cinta a" />
          <i className="v1-cinta b" />
          <h3 className="v1-mano">
            {nadaQueVer ? 'Pasando lista' : 'Las bajas'}{' '}
            <span>{nadaQueVer ? 'no falta nadie' : tarde ? 'sin margen para gestionar' : 'y qué hacer con cada una'}</span>
          </h3>
          {nadaQueVer ? (
            <p className="sem-tranquila">
              Vinieron los {enElPlantel} del plantel. Nadie con excusas, nadie fundido: se arma con todos.
            </p>
          ) : (
            <div className="sem-renglones">
              {outs.map((e) => {
                const reason = e.reasonId ? reasonById(e.reasonId) : undefined;
                const canAct = e.status === 'ausente' && reason && !e.resolved && !tarde;
                const pl = state.players.find((p) => p.id === e.playerId);
                const est = estadoEntrada(e);
                return (
                  <div
                    key={e.playerId}
                    className={`sem-baja ${est.cls}`}
                    data-pendiente={(canAct && reason.actions.length > 0) || (e.exhausted && !e.resolved) ? cortoEnPlantel(e.playerName, nombresDelPlantel) : undefined}
                  >
                    {pl ? <Cara clase="sem-cara" persona={pl} size={48} estado={est.cls} /> : <span />}
                    <div className="sem-baja-txt">
                      <div className="sem-baja-nom">
                        <PlayerLink id={e.playerId}>{e.playerName}</PlayerLink>
                        <span className={`v1-est ${est.cls}`}>{est.label}</span>
                      </div>
                      {e.note && <p className="sem-baja-nota">{e.note}</p>}
                      {e.resolution && <p className="sem-baja-res">→ {e.resolution}</p>}
                      {e.exhausted && !e.resolved && (
                        <div className="sem-botones">
                          <button
                            className="small"
                            title="No juega esta semana: recupera físico y lo valora"
                            onClick={() => dispatch({ type: 'CALLUP_EXHAUSTED', playerId: e.playerId, decision: 'descansar' })}
                          >
                            Darle la semana
                          </button>
                          <button
                            className="small"
                            title="Juega igual: rinde menos y el cuerpo puede decir basta"
                            onClick={() => dispatch({ type: 'CALLUP_EXHAUSTED', playerId: e.playerId, decision: 'jugar' })}
                          >
                            Lo necesito igual
                          </button>
                        </div>
                      )}
                      {canAct && (
                        <div className="sem-botones">
                          {[...reason.actions, 'aceptar' as const].map((actionId) => {
                            const def = ABSENCE_ACTIONS[actionId];
                            const noMoney = def.cost > 0 && state.club.money < def.cost;
                            return (
                              <button
                                key={actionId}
                                className="small"
                                disabled={noMoney}
                                title={def.hint + (def.cost > 0 ? ` (cuesta $${def.cost})` : '')}
                                onClick={() => dispatch({ type: 'CALLUP_ACTION', playerId: e.playerId, actionId })}
                              >
                                {def.label}
                                {def.cost > 0 ? ` ($${def.cost})` : ''}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {stillInjured.map((p) => (
                <div key={p.id} className="sem-baja apagada">
                  <Cara clase="sem-cara" persona={p} size={48} gris />
                  <div className="sem-baja-txt">
                    <div className="sem-baja-nom">
                      <PlayerLink id={p.id}>{p.name}</PlayerLink>
                      <span className="v1-est bad">{p.injuryReason === 'laboral' ? 'Laburo' : 'Lesionado'}</span>
                    </div>
                    <p className="sem-baja-nota">
                      {/* "Sigue" sólo si viene de antes: el que se resintió en el
                          entrenamiento de esta semana recién se rompió (dic 2026). */}
                      {p.injuryReason === 'laboral'
                        ? 'Sigue a full con el laburo'
                        : lesionDeEntrenamiento(state, p)
                          ? 'Se resintió en el entrenamiento de esta semana'
                          : 'Sigue lesionado'}
                      : le queda
                      {p.injuryWeeks > 1 ? 'n' : ''} {p.injuryWeeks} semana{p.injuryWeeks > 1 ? 's' : ''}.
                    </p>
                  </div>
                </div>
              ))}
              {suspended.map((p) => (
                <div key={p.id} className="sem-baja apagada">
                  <Cara clase="sem-cara" persona={p} size={48} gris />
                  <div className="sem-baja-txt">
                    <div className="sem-baja-nom">
                      <PlayerLink id={p.id}>{p.name}</PlayerLink>
                      <span className="v1-est bad">
                        <i className="tarjeta-roja" /> Suspendido
                      </span>
                    </div>
                    <p className="sem-baja-nota">
                      Cumple la fecha de suspensión por acumulación de técnicas. Mira desde la tribuna.
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* La fila viaja pegada al pie: aunque arriba haya cinco bajas y no
          entre todo, quién viene (con su "2° tiempo") se ve siempre. */}
      <div className="sem-convoca-base pie-fijo" ref={pieRef} style={{ '--n': personas.length } as CSSProperties}>
      <section className="sem-convoca-fila" aria-label="El plantel, de pie">
        <FilaDePie personas={personas} />
      </section>

      <div className="sem-pie">
        <p className="v1-frase">
          <b>{availableCount}</b> {availableCount === 1 ? 'confirmado' : 'confirmados'} para el partido.{' '}
          {tapadas.length > 0 ? (
            <button className="sem-falta" onClick={mostrar} title="Bajar hasta la baja que espera una decisión">
              ↓ Falta decidir qué hacer con {listaY(tapadas)}
            </button>
          ) : (
            <>
              <span className="sem-tecla">Espacio</span> también sigue.
            </>
          )}
        </p>
        <button className="primary v1-cta" onClick={() => dispatch({ type: 'PROCEED_TO_LINEUP' })}>
          Armar el quinteto →
        </button>
      </div>
      </div>
    </div>
  );
}
