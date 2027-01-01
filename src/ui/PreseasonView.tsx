import { BALANCE } from '../game/balance';
import { marketReference } from '../game/conduct';
import { alquilerDeCancha, gastosFijosDeLaFecha, weeklyFee } from '../game/economy';
import { CAUSE_SHORT } from '../game/mood';
import { comision, sinComision } from '../game/comision';
import { cortoEnPlantel, listaY, pesos } from '../game/nombres';
import {
  CONTINUITY_LABELS,
  COUNTER_OFFERS,
  DEMAND_LABELS,
  paseDelClub,
  promesaDe,
  broncaQueCruza,
  confirmedPlayers,
  inscriptionOffer,
  isMarketFigure,
  plazaBound,
  projectedWeeklyFees,
  type LeagueOption,
} from '../game/preseason';
import { getPreseasonEvent } from '../game/preseasonEvents';
import { DIVISIONS } from '../data/worldData';
import { ORIGIN_SITUATIONS, originSentence } from '../data/market';
import type { DemandType, GameState, KnowledgeLevel, MarketPlayer, Player, Position } from '../game/types';
import type { GameAction } from '../state/gameReducer';
import { formatMoney, POS_CORTA, starsFor } from './helpers';
import { Avatar } from './Avatar';
import { FilaDePie, type PersonaDePie } from './Busto';
import { Crest } from './Crest';
import { Icon, type IconName } from './Icon';
import { OpenProfileContext, PlayerLink } from './PlayerLink';
import { RivalLink } from './RivalLink';
import { USER_CLUB_ID } from '../game/world';
import { dayLabel, horariosQueLePisan } from '../game/world';
import { ConfirmDialog, type ConfirmRequest } from './ConfirmDialog';
import { OpcionesModal } from './OpcionesModal';
import { TrayectoriaSeccion } from './Trayectoria';
import { trayectoriaCompleta } from '../game/trayectoria';
import { useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useEspacio, useTeclasModal, useTeclasOpciones, useTeclasSecciones } from './teclas';
import './pretemporada.css';

/**
 * Los diálogos de la pretemporada se montan en el body, fuera del marco: la
 * barra de arriba y la de abajo tienen z-index propio y el contenido anima su
 * opacidad (queda en su propio contexto de apilado). Montados adentro, el velo
 * del diálogo quedaba debajo del chrome y la barra se veía encendida encima.
 * Así el velo cubre toda la ventana, como en la temporada (App.tsx).
 */
const enElCuerpo = (n: ReactNode) => createPortal(n, document.body);

interface Props {
  state: GameState;
  dispatch: (action: GameAction) => void;
}

const KNOWLEDGE_LABELS: Record<KnowledgeLevel, { label: string; cls: string }> = {
  muy_conocido: { label: 'Muy conocido', cls: 'good' },
  conocido: { label: 'Conocido', cls: 'good' },
  referencias: { label: 'Referencias', cls: 'warn' },
  poco_conocido: { label: 'Poco conocido', cls: 'warn' },
  desconocido: { label: 'Desconocido', cls: 'bad' },
};

/** Nivel estimado que se muestra, según cuánto lo conocés. */
function estimateLabel(value: number, knowledge: KnowledgeLevel): string {
  switch (knowledge) {
    case 'muy_conocido':
    case 'conocido':
      return `≈${value}`;
    case 'referencias':
      return `${Math.max(20, value - 7)}–${Math.min(95, value + 7)}`;
    case 'poco_conocido':
      return starsFor(value);
    case 'desconocido':
      return '?';
  }
}

/**
 * Lo que pide es la cuota misma (beca o media cuota) y no coincide con lo que
 * "pagaría": ahí la cuota de su ficha no cuenta. Si se le da, paga lo que pidió;
 * si viene igual sin dárselo, paga la entera (PS_NEGOTIATE 'reject').
 */
function pideLaCuota(mp: MarketPlayer): boolean {
  // (Dic 2026: el que exige beca total ya no "no piensa pagar cuota": sin la
  // beca, paga. Antes la fila decía "no piensa pagar cuota · exige beca".)
  return mp.demand === 'beca' || mp.demand === 'beca_parcial';
}

/**
 * El pase y quién lo paga (dic 2026, decidido por delegación de Gabi): lo paga él, salvo que
 * pida que lo pague el club. Antes de contactarlo no se sabe si lo va a pedir.
 */
function paseTexto(mp: MarketPlayer, corto: boolean): string {
  if (mp.signingCost <= 0) return corto ? 'pase libre' : 'Libre';
  const monto = `$${mp.signingCost}`;
  if (!mp.contacted) return corto ? `pase ${monto}` : `${monto} (lo paga él, salvo que pida que lo pague el club)`;
  if (mp.demand === 'fichaje_pagado') return corto ? `pase ${monto}` : `${monto}, y pide que lo pague el club`;
  return corto ? `pase ${monto}: lo paga él` : `${monto}: lo paga él`;
}

/**
 * La cuota que pagaría. Con `demandaSabida` y un pedido de cuota, dice qué
 * paga si viene sin lo que pide: antes la libreta decía "Pagaría cuota
 * completa ($30/sem)" y dos renglones abajo "Lo que pide a cambio: pagar media
 * cuota" (dic 2026).
 */
function feeAttitudeLabel(mp: MarketPlayer, demandaSabida = false): string {
  if (demandaSabida && pideLaCuota(mp)) return `Si viene sin lo que pide, paga la cuota entera ($${BALANCE.economy.feeWeekly}/sem)`;
  switch (mp.feeAttitude) {
    case 'completa':
      return `Pagaría cuota completa ($${BALANCE.economy.feeWeekly}/sem)`;
    case 'parcial':
      return `Pagaría media cuota ($${Math.round(BALANCE.economy.feeWeekly / 2)}/sem)`;
    case 'beca':
      return 'No piensa pagar cuota';
  }
}

/**
 * La cuota del jugador — solo cuando no es la corriente. Que aporte la cuota
 * completa es lo que hacen casi todos: doce chips iguales diciendo lo mismo
 * tapaban a los dos que sí tienen una beca. Devuelve `null` para el caso normal.
 */
function playerFeeLabel(p: Player): { label: string; cls: string } | null {
  const fee = weeklyFee(p);
  if (p.feeStatus === 'beca_total') return { label: 'Becado · $0/sem', cls: 'accent' };
  if (p.feeStatus === 'beca_parcial') return { label: `Media beca · $${fee}/sem`, cls: 'accent' };
  return null;
}

// ---------- Liga, día de partido y agendas ----------

/** La divisional donde va a jugar el equipo esta temporada (día y horarios de partido). */
function userDivision(state: GameState) {
  return DIVISIONS.find((d) => d.id === state.divisionId) ?? DIVISIONS[1];
}

/**
 * La divisional contra la que se cruzan las agendas. Con la inscripción
 * abierta y sin liga elegida no hay "nuestro día": el veredicto se apaga
 * hasta que firmes (los saves de antes de la oferta siguen como siempre).
 */
function verdictDivision(state: GameState) {
  const p = state.preseason;
  if (p && p.chosenDivisionId !== undefined) {
    return p.chosenDivisionId ? (DIVISIONS.find((d) => d.id === p.chosenDivisionId) ?? null) : null;
  }
  return userDivision(state);
}

/** ¿Ya conocés su agenda real? Se revela al contactarlo (o si es de la casa). */
function agendaKnown(mp: MarketPlayer): boolean {
  return mp.contacted || mp.knowledge === 'muy_conocido';
}

/**
 * Cruce de la agenda del fichable con nuestro día y horarios de partido: el
 * dato que decide un fichaje. Si no puede nuestro día, te clavás; si llega
 * tarde a una franja, te la jugás; si puede todo, adelante.
 */
function agendaFit(state: GameState, mp: MarketPlayer): { cls: string; text: string } | null {
  if (!agendaKnown(mp) || !mp.agenda) return null;
  const d = verdictDivision(state);
  if (!d) return null;
  if (mp.agenda.blockedDays.includes(d.gameDay)) {
    return { cls: 'bad', text: `✕ No puede los ${dayLabel(d.gameDay)} — justo nuestro día de partido` };
  }
  const missed = horariosQueLePisan(mp.agenda.onlyTimes, d.gameDay, d.gameTimes);
  if (missed.length > 0) {
    return { cls: 'warn', text: `Por el trabajo, a los partidos de ${listaY(missed)} llegaría para el 2do tiempo` };
  }
  return { cls: 'good', text: `Puede los ${dayLabel(d.gameDay)}, nuestro día de partido` };
}

/**
 * Las notas de agenda sin lo que el cruce con nuestro día ya dijo (dic 2026):
 * el renglón del mercado decía "A los partidos de 20:00 llegaría para el 2do
 * tiempo" y al lado "Por el trabajo solo llega a los partidos de 22:00".
 */
function notasSinRepetir(mp: MarketPlayer, fit: { cls: string } | null): string[] {
  const notas = mp.agenda?.notes ?? [];
  if (!fit || fit.cls === 'good') return notas;
  return notas.filter((n) => !(fit.cls === 'warn' ? /solo llega a los partidos de/ : /no puede: compromiso fijo/).test(n));
}

/** Nombre del club de origen: clickeable cuando es un rival real de la liga. */
function prevTeamNode(state: GameState, name: string) {
  const rival = state.rivals.find((r) => name === r.name || name.includes(r.name));
  return rival ? (
    <RivalLink id={rival.id}>
      <strong>{name}</strong>
    </RivalLink>
  ) : (
    <strong>{name}</strong>
  );
}

/** El origen completo: "Viene de <club>." o la situación de vida contada como tal. */
function originNode(state: GameState, previousTeam: string) {
  const situation = ORIGIN_SITUATIONS[previousTeam];
  if (situation) return <>{situation}</>;
  return <>Viene de {prevTeamNode(state, previousTeam)}.</>;
}

// ---------- Los riesgos de cerrar así ----------

/** Un riesgo de cerrar así: el chip que se lee de un saque y la explicación al pasar el mouse. */
export interface ClosingRisk {
  short: string;
  long: string;
}

/**
 * Lo que hoy está mal para inscribirse. Cada riesgo tiene una versión corta
 * (cabe en un chip de la cabecera) y una larga (el porqué, como tooltip). Las
 * cifras de fondo —confirmados, caja, cuotas— ya viven en la barra de recursos,
 * así que acá sólo va lo que está mal, no el estado entero.
 */
export function closingRisks(state: GameState): ClosingRisk[] {
  const ps = state.preseason!;
  const confirmed = confirmedPlayers(state);
  const min = BALANCE.preseason.minPlayers;
  const fees = projectedWeeklyFees(state);
  const costs = gastosFijosDeLaFecha(state);
  const offer = inscriptionOffer(state);
  const chosenOpt =
    ps.chosenDivisionId === undefined
      ? offer.find((o) => o.isCurrent)!
      : (offer.find((o) => o.divisionId === ps.chosenDivisionId) ?? null);
  // Sin liga elegida, al cerrar la comisión te anota en la de siempre, con
  // recargo: el aviso de la caja habla de esa (antes usaba la ficha genérica y
  // decía "la comisión tendría que pasar la gorra" de una liga que fía).
  const efectiva = chosenOpt ?? offer.find((o) => o.isCurrent) ?? null;
  const recargo = chosenOpt === null && efectiva && efectiva.fee > 0 ? BALANCE.preseason.lateInscriptionFee : 0;
  const fee = efectiva ? efectiva.fee + recargo : BALANCE.economy.inscriptionFee;
  const conRecargo = recargo > 0 ? ' con recargo' : '';

  const risks: ClosingRisk[] = [];
  const carrera = state.mode === 'carrera' && !!ps.libreta;
  const c = comision(state);
  // Con el aviso del cierre de la temporada encima, cerrar en rojo es el
  // segundo rojo seguido: no hay aporte, no hay inscripción (P0-03).
  const avisada = (state.semanasEnRojo ?? 0) > 0;
  if (state.club.money < 0)
    risks.push(
      avisada
        ? {
            short: `Caja en rojo (${formatMoney(state.club.money)}): no hay inscripción`,
            long: `La caja está en rojo (${pesos(state.club.money)}) y la temporada ya había cerrado en rojo. Si cerrás así, es el segundo rojo seguido: nadie tapa el agujero y el club no se inscribe. Cada semana más de pretemporada cuesta $${BALANCE.preseason.weeklyUpkeep}.`,
          }
        : {
            short: `Caja en rojo (${formatMoney(state.club.money)})`,
            long: `La caja está en rojo (${pesos(state.club.money)}). Si cerrás así, ${c.la} ${c.v('va', 'van')} a tener que tapar el agujero, y eso cuesta prestigio.`,
          }
    );
  if (confirmed.length < min) {
    const faltan = min - confirmed.length;
    // Con siete de ocho, "Faltan 1 jugadores" era lo más común de leer.
    const faltanTxt = faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`;
    const faltanJug = faltan === 1 ? 'Falta 1 jugador' : `Faltan ${faltan} jugadores`;
    risks.push({
      short: carrera
        ? `${faltan === min ? `Faltan los ${min}` : `${faltanTxt} de los ${min}`}: sin eso no hay temporada`
        : `${faltanTxt} para el mínimo de ${min}`,
      long: carrera
        ? `${faltanJug} para los ${min} que pide la liga. Acá no hay jugadores de emergencia: si cerrás así, no hay temporada.`
        : `${faltanJug} para el mínimo de ${min}: si no llegás, habrá que aceptar jugadores de emergencia.`,
    });
  }
  if (fee > 0 && state.club.money < fee)
    risks.push(
      efectiva?.trusts
        ? {
            short: `La inscripción ($${fee}${conRecargo}) va fiada`,
            // En la T1 de la Carrera el club es nuevo: no "te conocen"; fía el
            // delegado que te conoce de jugador, como dice la ficha de la liga.
            long:
              carrera && efectiva.isCurrent
                ? `La caja no cubre la inscripción ($${fee}${conRecargo}): en la ${efectiva.leagueName} el delegado te conoce de jugador y te la va a fiar a cuenta de tu cara, pero arrancás la temporada con deuda y cuotas semanales.`
                : `La caja no cubre la inscripción ($${fee}${conRecargo}): en ${chosenOpt ? 'tu liga' : `la ${efectiva.leagueName}`} te conocen y te la van a fiar, pero arrancás la temporada con deuda y cuotas semanales.`,
          }
        : {
            short: `La caja no cubre la inscripción ($${fee})`,
            long: `La caja no cubre la inscripción ($${fee}): ${c.la} ${c.v('tendría', 'tendrían')} que pasar la gorra, y eso cuesta prestigio.`,
          }
    );
  if (fees < costs && confirmed.length >= min)
    risks.push({
      short: `Las cuotas ($${fees}) no cubren los gastos ($${costs})`,
      long: `Las cuotas proyectadas ($${fees}/sem) no cubren los gastos fijos ($${costs}/sem).`,
    });
  // La caja justa al arrancar (dic 2026). En la temporada el Tablero avisa
  // "si alguno no paga la cuota, queda en rojo", pero el cierre de la lista,
  // que es lo que no tiene vuelta, no decía nada: una Carrera cerraba con $6
  // después de la inscripción y la semana dejando $25 si pagaban todos, un
  // moroso la ponía en rojo en la fecha 1 y la temporada terminaba en la 2.
  // Después de pagar la inscripción (o de entregar todo a cuenta del fiado, o
  // de que tapen el agujero) la caja queda en lo que sobre, nunca menos de 0.
  // La cuota del fiado no entra: el motor la cobra sólo si la caja llega.
  if (fees >= costs && confirmed.length >= min) {
    const alArrancar = Math.max(0, state.club.money - fee);
    const cierre = alArrancar + fees - costs;
    const cuotasDeMargen = Math.floor(cierre / BALANCE.economy.feeWeekly) + 1;
    if (cuotasDeMargen <= 2)
      risks.push({
        short: 'La caja arranca justa',
        long: `Después de la inscripción ${alArrancar > 0 ? `quedan ${pesos(alArrancar)}` : 'la caja queda en cero'} y cada semana deja ${pesos(fees - costs)} si pagan todos: ${
          cuotasDeMargen === 1 ? 'con uno que no pague la cuota' : 'con dos que no paguen la cuota'
        }, la primera fecha cierra en rojo, y dos seguidas en rojo terminan la temporada.`,
      });
  }
  // Los del plantel que todavía no dijeron que sí: al cierre no juegan. Con un
  // evento de la última semana (la figura que pide beca y queda dudando) se
  // perdía a un titular con un click y sin aviso (dic 2026).
  const sinConfirmar = state.players.filter((p) => {
    const st = ps.continuity[p.id];
    return !p.leftClub && st && st !== 'confirmado' && st !== 'retirado';
  });
  if (sinConfirmar.length > 0) {
    const nombres = listaY(sinConfirmar.map((p) => p.name));
    const uno = sinConfirmar.length === 1;
    risks.push({
      short: uno ? `${sinConfirmar[0].name} sin confirmar` : `${sinConfirmar.length} del plantel sin confirmar`,
      long: `${nombres} ${uno ? 'todavía no confirmó' : 'todavía no confirmaron'}: si cerrás la lista así, ${uno ? 'no juega' : 'no juegan'} la temporada.${ps.gestionesLeft > 0 ? ` Te ${ps.gestionesLeft === 1 ? 'queda una gestión' : `quedan ${ps.gestionesLeft} gestiones`} para hablar.` : ''}`,
    });
  }
  if (chosenOpt === null)
    risks.push({
      short: 'Sin liga elegida',
      // Sin recargo si la de siempre es gratis (la Plaza): sólo la mala imagen.
      long: `Todavía no elegiste liga: si cerrás la pretemporada así, ${c.la} te ${c.v('anota', 'anotan')} a último momento en ${sinComision(state) ? 'la del barrio' : 'la de siempre'} (${recargo > 0 ? `recargo $${recargo} y ` : ''}mala imagen).`,
    });
  return risks;
}

/** La liga en la que quedó anotado el club, si ya eligió. */
function chosenLeague(state: GameState): LeagueOption | null {
  const ps = state.preseason!;
  const offer = inscriptionOffer(state);
  if (ps.chosenDivisionId === undefined) return offer.find((o) => o.isCurrent) ?? null;
  return offer.find((o) => o.divisionId === ps.chosenDivisionId) ?? null;
}


// ---------- Chrome: la misma barra de arriba y de abajo que la temporada ----------

type PsTab = 'inscripcion' | 'plantel' | 'mercado';

interface PsNavItem {
  id: PsTab;
  label: string;
  icon: IconName;
  /** Lo que hay que mirar en esa parte, en una marca chica al lado del nombre. */
  badge?: { text: string; cls: string; title: string };
}

/**
 * La pretemporada es el mismo juego que la temporada (UI V1): la misma barra
 * de arriba, con el escudo a la izquierda y las secciones al lado. Acá las
 * secciones son las tres partes de la pretemporada —dónde jugamos, quiénes
 * siguen, a quién traemos— con el mismo punto, el mismo ícono y el mismo
 * subrayado naranja de la sección activa que la barra de la temporada.
 */
function PreseasonTopbar({
  state,
  dispatch,
  items,
  tab,
  onTab,
}: Props & { items: PsNavItem[]; tab: PsTab; onTab: (t: PsTab) => void }) {
  const [confirmReq, setConfirmReq] = useState<ConfirmRequest | null>(null);
  const [opciones, setOpciones] = useState(false);
  const pedirSalir = () =>
    setConfirmReq({
      title: 'Volver al menú',
      message: 'La partida queda guardada automáticamente: retomás cuando quieras.',
      confirmLabel: 'Volver al menú',
      icon: 'salir',
      onConfirm: () => dispatch({ type: 'QUIT_TO_MENU' }),
    });
  const userClub = state.world.clubs.find((c) => c.id === USER_CLUB_ID);
  // Los números eligen la parte de la pretemporada, como las secciones de la
  // temporada (nov 2026, UI_V2_PENDIENTES §3). Escape no hace nada: acá no
  // hay Tablero al que volver.
  useTeclasSecciones({
    onSeccion: (n) => {
      const it = items[n - 1];
      if (it) onTab(it.id);
    },
    onEscape: () => {},
  });

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="marca">
          {/* Antes de la primera temporada el mundo todavía no existe y el
              escudo salía de ahí: se dibuja desde el club, que ya tiene nombre
              y colores (en Carrera los acaba de elegir el jugador). */}
          <Crest
            seed={USER_CLUB_ID}
            name={state.club.name}
            colors={userClub?.colors ?? state.club.colors}
            founded={userClub?.founded ?? 2025}
            size={38}
          />
          <div>
            <div className="club-name">{state.club.name}</div>
            <div className="temporada">Temporada {state.seasonNumber} · pretemporada</div>
          </div>
        </div>

        <nav className="secciones ps-secciones" aria-label="La pretemporada">
          {items.map((it, i) => {
            const on = tab === it.id;
            return (
              <button
                key={it.id}
                className={`seccion${on ? ' on' : ''}`}
                aria-current={on ? 'page' : undefined}
                onClick={() => onTab(it.id)}
                title={`${it.badge?.title ?? it.label} · tecla ${i + 1}`}
              >
                <span className="seccion-punto" />
                <span className="seccion-label">
                  {it.label}
                  {it.badge && <span className={`ps-marca ${it.badge.cls}`}>{it.badge.text}</span>}
                </span>
                <Icon name={it.icon} size={22} />
                <kbd className="seccion-tecla" aria-hidden="true">{i + 1}</kbd>
              </button>
            );
          })}
        </nav>

        <div className="spacer" />
        <button className="salir opciones" title="Opciones: pantalla completa, movimiento y teclado" aria-label="Opciones" onClick={() => setOpciones(true)}>
          <Icon name="ajustes" size={17} />
          <span className="salir-txt">Opciones</span>
        </button>
        <button className="salir" title="Volver al menú" onClick={pedirSalir}>
          <Icon name="salir" size={17} />
          Salir
        </button>
      </div>
      {opciones && enElCuerpo(<OpcionesModal onClose={() => setOpciones(false)} onSalir={pedirSalir} />)}
      {enElCuerpo(<ConfirmDialog req={confirmReq} onClose={() => setConfirmReq(null)} />)}
    </header>
  );
}

/**
 * La barra de abajo, la misma de la temporada: los números que corren semana a
 * semana y, a la derecha, el único botón naranja de la pantalla —pasar de
 * semana o, en la última, cerrar la lista—. Queda fijo: el mercado scrollea y
 * la acción está siempre en el mismo pixel. Confirmados y caja no se repiten
 * acá: son la cabecera de la pantalla.
 */
function PreseasonRecursos({ state, dispatch }: Props) {
  const ps = state.preseason!;
  const confirmed = confirmedPlayers(state);
  const min = BALANCE.preseason.minPlayers;
  const weeksLeft = ps.totalWeeks - ps.week;
  const fees = projectedWeeklyFees(state);
  const costs = gastosFijosDeLaFecha(state);
  const galpon = alquilerDeCancha(state).monto !== BALANCE.economy.courtRentWeekly;
  const isLastWeek = ps.week >= ps.totalWeeks;
  const [confirmReq, setConfirmReq] = useState<ConfirmRequest | null>(null);

  /* Cerrar la lista es irreversible y con un click se llevaba puesto lo que
     la cabecera venía avisando: sin liga elegida (recargo y mala imagen),
     menos del mínimo (en la Carrera, no hay temporada), la caja que no cubre
     la ficha. Con riesgos abiertos, se pregunta con los mismos porqués; sin
     riesgos, cierra directo. */
  const cerrar = () => {
    const risks = closingRisks(state);
    if (risks.length === 0) {
      dispatch({ type: 'PS_CLOSE' });
      return;
    }
    const carrera = state.mode === 'carrera' && !!ps.libreta;
    // La caja en rojo con el aviso encima también deja sin temporada (P0-03).
    const sinTemporada = (carrera && confirmed.length < min) || ((state.semanasEnRojo ?? 0) > 0 && state.club.money < 0);
    setConfirmReq({
      title: sinTemporada ? 'Si cerrás así, no hay temporada' : '¿Cerrar la lista así?',
      // Un riesgo por renglón: con cuatro, el párrafo era una pared de texto.
      ...(risks.length > 1
        ? { items: risks.map((r) => r.long), message: 'Después del cierre no se vuelve atrás.' }
        : { message: `${risks[0].long} Después del cierre no se vuelve atrás.` }),
      confirmLabel: sinTemporada ? 'Cerrar igual' : 'Cerrar e inscribir igual',
      danger: sinTemporada,
      icon: 'alerta',
      onConfirm: () => dispatch({ type: 'PS_CLOSE' }),
    });
  };

  const avanzar = () => (isLastWeek ? cerrar() : dispatch({ type: 'PS_ADVANCE' }));
  /* Espacio pasa de semana (o cierra la lista, con la misma pregunta si hay
     riesgos) sólo con las gestiones gastadas: con alguna sin usar, pasar es
     tirarla, y eso se decide con el mouse (como "La semana" de la temporada,
     donde Espacio tampoco elige por vos). */
  useEspacio(ps.gestionesLeft === 0 ? avanzar : null);

  return (
    <footer className="recursos">
      <div className="recursos-inner">
        <div className="recurso">
          <span className="k">
            <Icon name="agenda" size={14} /> Semana
          </span>
          <div className={`v ${weeksLeft === 0 ? 'bad' : ''}`}>{ps.week}</div>
          <div className="s">de {ps.totalWeeks} · {weeksLeft === 0 ? 'la última' : `quedan ${weeksLeft + 1}`}</div>
        </div>
        <div className="recurso">
          <span className="k">
            <Icon name="chat" size={14} /> Gestiones
          </span>
          <div className={`v ${ps.gestionesLeft > 0 ? '' : 'warn'}`}>
            {ps.gestionesLeft} / {BALANCE.preseason.gestionesPerWeek}
          </div>
          <div className="s">le quedan a esta semana</div>
        </div>
        <div className="recurso">
          <span className="k">
            <Icon name="finanzas" size={14} /> Cuotas
          </span>
          <div className={`v ${fees >= costs ? 'good' : 'warn'}`}>${fees}</div>
          {/* En la T1 de la Carrera la cancha es el galpón del barrio, más
              barato: el número de gastos lo dice (dic 2026). */}
          <div className="s" title={galpon ? `Cancha y árbitros por fecha: la primera temporada se juega en el galpón del barrio ($${alquilerDeCancha(state).monto} en vez de $${BALANCE.economy.courtRentWeekly}).` : undefined}>
            por semana · gastos ${costs}
            {galpon ? ' (galpón)' : ''}
          </div>
        </div>
        <div className="recurso accion">
          {/* Pasar de semana tiene dos costos que no se veían: el
              mantenimiento del club ($40, la caja bajaba sin explicación) y
              las gestiones que quedan sin usar, que no se guardan (dic 2026:
              en la Carrera se podía pasar la semana 1 con las tres gestiones
              y nadie confirmado sin enterarse de lo que se perdía). */}
          <span className={`s${ps.gestionesLeft > 0 ? ' warn' : ''}`}>
            {isLastWeek
              ? ps.gestionesLeft > 0
                ? `${ps.gestionesLeft === 1 ? 'Queda 1 gestión sin usar' : `Quedan ${ps.gestionesLeft} gestiones sin usar`}: al cerrar se pierden. Se cierra la lista y se paga la inscripción`
                : 'Se cierra la lista y se paga la inscripción'
              : ps.gestionesLeft > 0
                ? `${ps.gestionesLeft === 1 ? 'Queda 1 gestión sin usar' : `Quedan ${ps.gestionesLeft} gestiones sin usar`}: no se guardan. Pasar cuesta $${BALANCE.preseason.weeklyUpkeep} de mantenimiento`
                : `Pasar cuesta $${BALANCE.preseason.weeklyUpkeep} de mantenimiento; las gestiones se renuevan`}
          </span>
          <button
            className="avanzar primary v1-cta"
            title={ps.gestionesLeft === 0 ? 'Tecla Espacio' : undefined}
            onClick={avanzar}
          >
            {isLastWeek ? 'Cerrar la lista e inscribir →' : `Pasar a la semana ${ps.week + 1} →`}
          </button>
        </div>
      </div>
      {enElCuerpo(<ConfirmDialog req={confirmReq} onClose={() => setConfirmReq(null)} />)}
    </footer>
  );
}

// ---------- El héroe: dónde jugamos, cuántos somos, cuánta plata hay ----------

/**
 * Lo primero que se lee, sin caja y sobre el bar: la pregunta de la semana y
 * las tres respuestas que deciden si hay temporada. Lo que hoy impediría
 * inscribirse va debajo, escrito como frase (el porqué largo, al pasar el
 * mouse). Reemplaza a la línea de estado con chips de antes.
 */
/**
 * Si la ventana mide a lo sumo `px` de alto (la notebook: 1366×768, 1280×720,
 * 1440×900). Con el cambio de tamaño se vuelve a medir.
 */
function useAltoHasta(px: number): boolean {
  const q = `(max-height: ${px}px)`;
  const [m, setM] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(q);
    if (!mq) return;
    const f = () => setM(mq.matches);
    f();
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [q]);
  return m;
}

/**
 * El héroe entero se lee en la Inscripción. En el Plantel y el Mercado, con
 * la pantalla baja, se encoge a una franja (título chico y las tres respuestas
 * en un renglón) y el diario muestra lo último: a 1366×768 el héroe ocupaba
 * 255 de los 640 px del contenido y el mercado mostraba dos filas antes de
 * scrollear (PLAN_MARCO_FIJO, tanda E: "se colapsa a una línea").
 */
function PsHero({ state, onTab, tab, compacta }: Props & { onTab: (t: PsTab) => void; tab: PsTab; compacta: boolean }) {
  const ps = state.preseason!;
  const opt = chosenLeague(state);
  const hasInscription = ps.chosenDivisionId !== undefined;
  const confirmed = confirmedPlayers(state).length;
  const min = BALANCE.preseason.minPlayers;
  const fee = opt ? opt.fee : BALANCE.economy.inscriptionFee;
  const risks = closingRisks(state);
  const weeksLeft = ps.totalWeeks - ps.week;
  const faltan = min - confirmed;
  const carrera = state.mode === 'carrera' && !!ps.libreta;

  const titulo =
    hasInscription && !opt
      ? '¿Dónde jugamos este año?'
      : faltan > 0
        ? carrera
          ? `Faltan ${faltan} para tener equipo`
          : faltan === 1
            ? 'Falta 1 para el mínimo'
            : `Faltan ${faltan} para el mínimo`
        : weeksLeft === 0
          ? 'Última semana: se cierra la lista'
          : 'El plantel se está armando';

  return (
    <section className={`ps-hero v1-hero${compacta ? ' compacta' : ''}`} aria-label="La pretemporada">
      <div className="v1-eyebrow">
        Pretemporada · <b>Semana {ps.week} de {ps.totalWeeks}</b> ·{' '}
        {weeksLeft === 0 ? 'la última antes del cierre' : `${weeksLeft + 1} semanas para el cierre`}
      </div>
      <h1 className="v1-titulo">{titulo}</h1>

      <div className="ps-datos">
        <div className="ps-dato ps-dato-liga">
          <span className="ps-dato-k">Dónde jugamos</span>
          <span className={`ps-dato-v${opt ? '' : ' warn'}`}>{opt ? opt.leagueName : 'Sin liga'}</span>
          <span className="ps-dato-s">
            {opt
              ? compacta
                ? `${opt.divisionName} · los ${dayLabel(opt.gameDay)}`
                : `${opt.divisionName} · los ${dayLabel(opt.gameDay)} (${opt.gameTimes.join(' / ')})`
              : 'Todavía no elegiste dónde jugar'}
            {hasInscription && tab !== 'inscripcion' && (
              <button className="ps-link" onClick={() => onTab('inscripcion')}>
                {opt ? 'Cambiar' : 'Elegir liga'} →
              </button>
            )}
          </span>
        </div>
        <div className="ps-dato">
          <span className="ps-dato-k">Cuántos somos</span>
          <span className={`ps-dato-v ${faltan > 0 ? 'bad' : 'good'}`}>{confirmed}</span>
          <span className="ps-dato-s">
            {confirmed === 1 ? 'confirmado' : 'confirmados'} ·{' '}
            {faltan > 0 ? (faltan === min ? `hacen falta ${min}` : `${faltan === 1 ? 'falta 1' : `faltan ${faltan}`} para los ${min}`) : `el mínimo es ${min}`}
          </span>
        </div>
        <div className="ps-dato">
          <span className="ps-dato-k">Cuánta plata hay</span>
          <span className={`ps-dato-v${state.club.money < 0 || state.club.money < fee ? ' bad' : ''}`}>
            {formatMoney(state.club.money)}
          </span>
          <span className="ps-dato-s">
            en caja ·{' '}
            {opt ? (fee > 0 ? `la inscripción sale $${fee}` : 'la inscripción es gratis') : 'la inscripción depende de la liga'}
          </span>
        </div>
      </div>

      <p className="v1-frase ps-veredicto">
        {risks.length === 0 ? (
          <>
            <b className="good">Llegamos a inscribirnos</b> con lo que hay hoy.
            {weeksLeft > 0 && <> Quedan semanas para reforzar el plantel.</>}
          </>
        ) : (
          <>
            Si cerramos hoy:{' '}
            {risks.map((r, i) => (
              <span key={r.short}>
                {i > 0 && ' · '}
                <b className="warn" title={r.long}>
                  {r.short}
                </b>
              </span>
            ))}
            .
          </>
        )}
      </p>
    </section>
  );
}

/**
 * La planilla pegada con cinta, como «Esta semana» en el Tablero: lo que fue
 * pasando en la pretemporada, lo último arriba. Es la única con letra a mano.
 */
function PsDiario({ state, compacta }: { state: GameState; compacta: boolean }) {
  const ps = state.preseason!;
  const [todo, setTodo] = useState(false);
  const log = ps.log.slice(0, 10);
  const corte = compacta ? 2 : 4;
  const visibles = todo ? log : log.slice(0, corte);
  return (
    <aside className={`ps-diario v1-planilla${compacta ? ' compacta' : ''}`} aria-label="Lo que pasó en la pretemporada">
      <i className="v1-cinta a" />
      <i className="v1-cinta b" />
      <h3 className="v1-mano">
        Lo que pasó <span>en la pretemporada</span>
      </h3>
      {log.length === 0 ? (
        <p className="ps-diario-vacio">
          Todavía no pasó nada. Cada semana hay {BALANCE.preseason.gestionesPerWeek} gestiones: una charla, una negociación
          o un contacto cuesta una.
        </p>
      ) : (
        <ol className="ps-diario-lista">
          {visibles.map((l, i) => {
            // El motor anota "S2: …" (la semana de la pretemporada). Se leía
            // "1  S2: Los años pesan…": un número de orden (el 1 era lo último)
            // y una sigla. Ahora el número a mano es la semana, y dice que lo es.
            const m = /^S(\d+): (.*)$/s.exec(l);
            // Como en un cuaderno: la semana va una vez, en el primer renglón de
            // los suyos (tres seguidos de la semana 1 decían "sem 1" tres veces).
            const anterior = i > 0 ? /^S(\d+): /.exec(visibles[i - 1])?.[1] : undefined;
            const mismaSemana = !!m && anterior === m[1];
            return (
              <li key={i}>
                {m && !mismaSemana && (
                  <span className="ps-diario-sem" title={`Semana ${m[1]} de la pretemporada`}>
                    <small>sem</small>
                    {m[1]}
                  </span>
                )}
                {m ? m[2] : l}
              </li>
            );
          })}
        </ol>
      )}
      {log.length > corte && (
        <button className="ps-diario-mas" onClick={() => setTodo(!todo)}>
          {todo ? 'Ver menos' : log.length === corte + 1 ? '+ 1 más' : `+ ${log.length - corte} más`}
        </button>
      )}
    </aside>
  );
}

/** El título de una planilla: voz display y una línea punteada abajo. */
function PlanCab({ titulo, derecha, children }: { titulo: ReactNode; derecha?: ReactNode; children?: ReactNode }) {
  return (
    <header className="ps-plan-cab">
      <div className="ps-plan-cab-fila">
        <h2 className="ps-plan-t">{titulo}</h2>
        {derecha && <span className="ps-plan-der">{derecha}</span>}
      </div>
      {children}
    </header>
  );
}

// ---------- Inscripción: la oferta de ligas ----------

/**
 * Las ligas como renglones de una sola planilla, no como cuatro cards: se
 * comparan de arriba abajo —cuánto sale, qué nivel, qué día— y el cruce con la
 * agenda del plantel queda en su propia columna, que es el dato que decide.
 */
function InscriptionSection({ state, dispatch }: Props) {
  const ps = state.preseason!;
  const offer = inscriptionOffer(state);
  const confirmed = confirmedPlayers(state);

  const renderOption = (opt: LeagueOption) => {
    const chosen = ps.chosenDivisionId === opt.divisionId;
    // La agenda del plantel confirmado, cruzada con el día y horarios de ESA liga.
    const blocked = confirmed.filter((p) => p.agenda?.blockedDays.includes(opt.gameDay));
    // El turno sólo pisa en día de semana: la misma regla que la convocatoria.
    const pisa = (p: Player) => (p.agenda ? horariosQueLePisan(p.agenda.onlyTimes, opt.gameDay, opt.gameTimes) : []);
    const late = confirmed.filter((p) => !blocked.includes(p) && pisa(p).length > 0);
    return (
      <div key={opt.divisionId} className={`ps-liga${chosen ? ' elegida' : ''}${opt.locked ? ' cerrada' : ''}`}>
        <div className="ps-liga-quien">
          <div className="ps-liga-nombre">{opt.leagueName}</div>
          <div className="ps-liga-div">
            {opt.divisionName} · los {dayLabel(opt.gameDay)} · {opt.gameTimes.join(' / ')}
          </div>
        </div>
        <div className="ps-liga-que">
          <p className="v1-frase">
            {opt.fee > 0 ? (
              <>
                Inscripción <b>${opt.fee}</b>
              </>
            ) : (
              <b className="good">Inscripción gratis</b>
            )}{' '}
            · {opt.levelLabel.toLowerCase()} · <b>{opt.weeks}</b> fechas ·{' '}
            {opt.promotes ? 'con ascensos y descensos' : 'sin ascensos'}
            {opt.prize && (
              <>
                {' '}
                · premio de <b className="good">${opt.prize.champion}</b> al campeón (${opt.prize.runnerUp} al finalista, $
                {opt.prize.silver} al de la Copa de Plata)
              </>
            )}
            .
          </p>
          <p className="ps-liga-nota">{opt.note}</p>
          {((opt.fee > 0 && !opt.trusts) || (opt.isPlaza && !opt.isCurrent) || opt.isHeld) && (
            <div className="ps-liga-marcas">
              {opt.fee > 0 && !opt.trusts && <span className="v1-est warn">Se paga contado: no fían</span>}
              {/* El golpe es al pasarse a la Plaza: el que ya juega ahí no lo paga de nuevo. */}
              {opt.isPlaza && !opt.isCurrent && (
                <span className="v1-est warn">Prestigio deportivo −{BALANCE.preseason.plazaPrestigeHit}</span>
              )}
              {opt.isHeld && <span className="v1-est good">Te guardan el lugar</span>}
            </div>
          )}
        </div>
        <div className="ps-liga-gente">
          {blocked.length > 0 && (
            <p className="bad">
              No podrían los {dayLabel(opt.gameDay)}: {listaY(blocked.map((p) => p.name))}
            </p>
          )}
          {late.length > 0 && (
            <p className="warn">
              Llegarían tarde a los de{' '}
              {opt.gameTimes.filter((t) => late.some((p) => pisa(p).includes(t))).join(' y ')}:{' '}
              {listaY(late.map((p) => p.name))}
            </p>
          )}
          {blocked.length === 0 && late.length === 0 && (
            <p className={confirmed.length > 0 ? 'good' : 'dim'}>
              {confirmed.length > 0
                ? confirmed.length === 1
                  ? `${confirmed[0].name} puede los ${dayLabel(opt.gameDay)}`
                  : `Los ${confirmed.length} confirmados pueden los ${dayLabel(opt.gameDay)}`
                : `Nadie confirmado todavía: el día se cruza con cada uno que diga que sí`}
            </p>
          )}
          {opt.locked && <p className="warn">{opt.locked}</p>}
        </div>
        <div className="ps-liga-accion">
          <button
            className={`ps-elegir-liga${chosen ? ' on' : ''}`}
            disabled={chosen || !!opt.locked}
            onClick={() => dispatch({ type: 'PS_CHOOSE_LEAGUE', divisionId: opt.divisionId })}
          >
            {opt.locked ? 'No nos aceptan todavía' : chosen ? '✓ Anotados acá' : 'Anotarse acá'}
          </button>
          {chosen && opt.fee > 0 && <span className="ps-liga-pago">se paga al cierre</span>}
        </div>
      </div>
    );
  };

  return (
    <section className="ps-seccion v1-planilla" aria-label="La oferta de ligas">
      <PlanCab titulo="La oferta de ligas" derecha={`${offer.length} ${offer.length === 1 ? 'opción' : 'opciones'}`}>
        <p className="v1-frase">
          Elegir liga es elegir el día de partido: mirá qué día puede tu gente antes de firmar. Se puede cambiar hasta el
          cierre; si no elegís, {comision(state).la} te {comision(state).v('anota', 'anotan')} a último momento en{' '}
          {sinComision(state) ? 'la del barrio' : 'la de siempre'} (
          {(offer.find((o) => o.isCurrent)?.fee ?? 0) > 0 && (
            <>
              recargo <b>${BALANCE.preseason.lateInscriptionFee}</b> y{' '}
            </>
          )}
          mala imagen).
        </p>
      </PlanCab>
      {offer.map(renderOption)}
    </section>
  );
}

// ---------- Plantel: continuidad ----------

const POSITION_ORDER: Position[] = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];

/** En la fila de pie entra el apodo si lo tiene, y si no el apellido (nombres.ts). */

/** El estado de continuidad dicho con las clases del semáforo (sin el acento). */
function contCls(cls: string): 'good' | 'warn' | 'bad' {
  return cls === 'good' ? 'good' : cls === 'bad' ? 'bad' : 'warn';
}

/**
 * Un renglón de los que esperan una respuesta: la cara chica (es una tabla
 * densa), quién es, qué dijo, cómo viene y el botón de lo que se puede hacer.
 */
function PendienteRow({ state, dispatch, p, indice }: Props & { p: Player; indice: number }) {
  const ps = state.preseason!;
  const st = ps.continuity[p.id];
  const cont = CONTINUITY_LABELS[st];
  const feeInfo = playerFeeLabel(p);
  const demand = ps.playerDemands[p.id];
  const needsTalk = st === 'dudando' || st === 'no_respondio' || st === 'quiere_irse';
  const noGestiones = ps.gestionesLeft <= 0;
  const dicho = st === 'pide_condicion' && demand ? `Pide: ${DEMAND_LABELS[demand].toLowerCase()}.` : p.description;

  return (
    <div className="ps-fila ps-fila-plantel" style={{ '--fila': indice } as CSSProperties}>
      <span className="ps-foto">
        <Avatar seed={p.id} age={p.age} appearance={p.appearance} title={p.name} personality={p.personality} size={46} />
      </span>
      <span className="ps-quien">
        <span className="ps-nombre">
          <PlayerLink id={p.id}>{p.name}</PlayerLink>
          <span className="ps-pos">
            {p.position} · {p.age} años · ≈{p.visibleRating}
          </span>
        </span>
        <span className="ps-dicho" title={dicho}>
          {dicho}
        </span>
      </span>
      <span className="ps-estado">
        <span className={`v1-est ${contCls(cont.cls)}`}>{cont.label}</span>
        {feeInfo && <span className="ps-estado-nota">{feeInfo.label}</span>}
      </span>
      <span className="ps-accion">
        {needsTalk && (
          <button
            disabled={noGestiones}
            title={noGestiones ? 'No te quedan gestiones esta semana' : 'Cuesta 1 gestión'}
            onClick={() => dispatch({ type: 'PS_TALK', id: p.id })}
          >
            Hablar<small> · 1 gestión</small>
          </button>
        )}
        {st === 'pide_condicion' && (
          <button
            disabled={noGestiones}
            title={noGestiones ? 'No te quedan gestiones esta semana' : 'Cuesta 1 gestión'}
            onClick={() => dispatch({ type: 'PS_OPEN_NEGOTIATION', id: p.id, isMarket: false })}
          >
            Negociar<small> · 1 gestión</small>
          </button>
        )}
      </span>
    </div>
  );
}

/**
 * El plantel como personas: todos de pie sobre el parquet, ordenados por
 * puesto, con lo que pasa con cada uno escrito debajo (el que duda, el que
 * pide algo, el que se retiró, en gris al final). Abajo, la planilla sólo con
 * los que esperan una respuesta tuya y el botón para dársela.
 */
function RosterSection({ state, dispatch }: Props) {
  const ps = state.preseason!;
  const open = useContext(OpenProfileContext);
  const roster = state.players.filter((p) => !p.leftClub);
  const pending = roster.filter((p) => {
    const st = ps.continuity[p.id];
    return st !== 'confirmado' && st !== 'retirado';
  });
  const confirmed = roster.filter((p) => ps.continuity[p.id] === 'confirmado');
  const retired = roster.filter((p) => ps.continuity[p.id] === 'retirado');

  const personas: PersonaDePie[] = [...roster]
    .sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position))
    .map((p) => {
      const st = ps.continuity[p.id];
      const cont = CONTINUITY_LABELS[st];
      const fee = playerFeeLabel(p);
      return {
        id: p.id,
        nombre: cortoEnPlantel(p.name, roster.map((x) => x.name)),
        personality: p.personality,
        sub: POS_CORTA[p.position],
        estado:
          st === 'confirmado'
            ? fee
              ? { cls: 'good', label: p.feeStatus === 'beca_total' ? 'Becado' : 'Media beca' }
              : null
            : { cls: contCls(cont.cls), label: st === 'pide_condicion' ? 'Pide algo' : cont.label },
        fuera: st === 'retirado',
        title: `${p.name} — ${p.position}, ${p.age} años · ${cont.label}`,
        onClick: () => open(p.id),
      };
    });

  const frase =
    roster.length === 0 ? (
      <>Todavía no hay nadie. El plantel se arma en la libreta: empezá por el que seguro te dice que sí.</>
    ) : (
      <>
        <b className="good">{confirmed.length}</b> {confirmed.length === 1 ? 'confirmado' : 'confirmados'} para la
        temporada
        {pending.length > 0 ? (
          <>
            {' '}
            y <b className="warn">{pending.length}</b> {pending.length === 1 ? 'espera' : 'esperan'} una respuesta tuya
          </>
        ) : (
          <>: no queda nadie por convencer</>
        )}
        {retired.length > 0 && (
          <>
            . {retired.length === 1 ? 'Uno colgó' : `${retired.length} colgaron`} las zapatillas
          </>
        )}
        . Los que no estén confirmados al cierre, no juegan.
      </>
    );

  return (
    <section className="ps-plantel" aria-label="El plantel">
      <div className="ps-sobre">
        <h2 className="ps-plan-t">El plantel · ¿quiénes siguen?</h2>
        <p className="v1-frase">{frase}</p>
      </div>
      {roster.length > 0 && (
        <div className="ps-fila-depie">
          <FilaDePie personas={personas} />
        </div>
      )}

      {pending.length > 0 && (
        <div className="ps-seccion v1-planilla">
          <PlanCab
            titulo="Esperan una respuesta tuya"
            derecha={`${ps.gestionesLeft} de ${BALANCE.preseason.gestionesPerWeek} gestiones esta semana`}
          >
            <p className="v1-frase">Cada charla o negociación consume una gestión.</p>
          </PlanCab>
          {pending.map((p, i) => (
            <PendienteRow key={p.id} state={state} dispatch={dispatch} p={p} indice={i} />
          ))}
        </div>
      )}
    </section>
  );
}

// ---------- Mercado de fichajes ----------

/** Cómo ordenar la vidriera del mercado ('libreta': como está anotada, el íntimo primero). */
type MarketSort = 'nivel' | 'conocido' | 'posicion' | 'libreta';

const KNOWLEDGE_RANK: Record<KnowledgeLevel, number> = {
  muy_conocido: 0,
  conocido: 1,
  referencias: 2,
  poco_conocido: 3,
  desconocido: 4,
};

/**
 * El mercado (o la libreta de la Carrera) como una sola planilla con
 * renglones: la cara, quién es y de dónde viene, el nivel y el físico en
 * columna, lo que se sabe escrito como se diría —«Conocido, pase libre;
 * pagaría la cuota completa»— y la acción a la derecha. Lo excepcional (escucha
 * otras ofertas, la figura que no atiende) va como estado escrito. La ficha
 * completa sigue a un click del nombre o de la cara.
 */
function MarketSection({ state, dispatch }: Props) {
  const ps = state.preseason!;
  const noGestiones = ps.gestionesLeft <= 0;
  const [profileId, setProfileId] = useState<string | null>(null);
  const [posFilter, setPosFilter] = useState<Position | null>(null);
  const [sort, setSort] = useState<MarketSort>(ps.libreta ? 'libreta' : 'nivel');
  const profileMp = ps.market.find((m) => m.id === profileId) ?? null;

  const all = ps.market.filter((m) => m.status === 'disponible');
  const gone = ps.market.filter((m) => m.status !== 'disponible');
  const available = all
    .filter((m) => !posFilter || m.position === posFilter)
    .sort((a, b) => {
      if (sort === 'libreta') return 0;
      if (sort === 'conocido') return KNOWLEDGE_RANK[a.knowledge] - KNOWLEDGE_RANK[b.knowledge];
      if (sort === 'posicion') return POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position);
      // Del que no sabés nada no se puede decir que sea mejor ni peor: va al final.
      const blindA = a.knowledge === 'desconocido' ? 1 : 0;
      const blindB = b.knowledge === 'desconocido' ? 1 : 0;
      return blindA - blindB || b.estTechnique - a.estTechnique;
    });

  const libreta = !!ps.libreta;

  const renderFila = (mp: MarketPlayer, indice: number) => {
    const know = KNOWLEDGE_LABELS[mp.knowledge];
    const active = mp.status === 'disponible';
    const fit = agendaFit(state, mp);
    // La fama es pública: si el club apunta a la plaza, se sabe de antemano
    // que este no va a atender el teléfono.
    const snubs = plazaBound(state) && isMarketFigure(mp);
    // En la libreta, el que lo trajo y por qué vendría valen más que el nivel.
    const contacto = libreta && mp.relacion;
    const abrirFicha = () => setProfileId(mp.id);
    const dicho = contacto ? mp.porQue : `${ORIGIN_SITUATIONS[mp.previousTeam] ?? `Viene de ${mp.previousTeam}.`} ${mp.knowledgeSource}`;
    const feeKnown = mp.contacted || mp.knowledge === 'muy_conocido' || mp.knowledge === 'conocido';

    // Lo que se sabe, en una frase: cuánto lo conocés, el pase, la cuota, lo que exige.
    const partes: { txt: string; cls?: string }[] = [];
    if (!contacto) {
      partes.push({ txt: know.label, cls: know.cls });
      partes.push({ txt: paseTexto(mp, true) });
    }
    // Si lo que exige es la cuota, lo dice "exige …" más abajo: la cuota que
    // pagaría sin eso sólo confundía ("pagaría cuota completa · exige media cuota").
    if (feeKnown && !(mp.contacted && pideLaCuota(mp))) partes.push({ txt: feeAttitudeLabel(mp).replace(/^./, (c) => (partes.length ? c.toLowerCase() : c)) });
    if (mp.contacted) {
      partes.push(
        mp.demand
          ? { txt: `exige ${DEMAND_LABELS[mp.demand].toLowerCase()}`, cls: 'warn' }
          : { txt: 'sin exigencias', cls: 'good' }
      );
    } else if (active) {
      partes.push({ txt: 'lo que exige se sabe al contactarlo', cls: 'faint' });
    }
    if (partes.length > 0) partes[0] = { ...partes[0], txt: partes[0].txt.replace(/^./, (c) => c.toUpperCase()) };

    const sinRepetir = notasSinRepetir(mp, fit);
    const notas = (mp.contacted || mp.knowledge === 'muy_conocido') && sinRepetir.length > 0 ? sinRepetir.join(' ') : null;

    return (
      <div key={mp.id} className={`ps-fila ps-fila-mercado${active ? '' : ' apagada'}`} style={{ '--fila': indice } as CSSProperties}>
        <span className="ps-foto" role="button" tabIndex={-1} title={`Ver ficha de ${mp.name}`} onClick={abrirFicha}>
          <Avatar seed={`${mp.id}:${mp.name}`} age={mp.age} title={mp.name} personality={mp.personality} size={46} />
        </span>

        <span className="ps-quien">
          <span className="ps-nombre">
            <span
              className="plink"
              role="button"
              tabIndex={0}
              title={`Ver ficha de ${mp.name}`}
              onClick={abrirFicha}
              onKeyDown={(e) => {
                if (e.key === 'Enter') abrirFicha();
              }}
            >
              {mp.name}
            </span>
            <span className="ps-pos">
              {mp.position} · {mp.age} · {mp.height} cm
            </span>
          </span>
          {contacto && (
            <span className="ps-relacion-l">
              {mp.relacion}
              {mp.viaDe && mp.viaDe !== 'vos' && <span className="ps-via"> · lo trae {mp.viaDe}</span>}
            </span>
          )}
          <span className="ps-dicho" title={dicho}>
            {contacto ? mp.porQue : <>{originNode(state, mp.previousTeam)} {mp.knowledgeSource}</>}
          </span>
        </span>

        <span className={`ps-cifra${mp.knowledge === 'poco_conocido' ? ' estrellas' : ''}`} title="Nivel estimado, según cuánto lo conocés">
          {estimateLabel(mp.estTechnique, mp.knowledge)}
        </span>
        <span className={`ps-cifra${mp.knowledge === 'poco_conocido' ? ' estrellas' : ''}`} title="Físico estimado, según cuánto lo conocés">
          {estimateLabel(mp.estPhysical, mp.knowledge)}
        </span>

        <span className="ps-sabe">
          {active && (mp.ex || snubs || mp.availability === 'escuchando_ofertas' || (contacto && (mp.dudas ?? 0) > 0)) && (
            <span className="ps-sabe-marcas">
              {mp.ex && <span className="v1-est good">Ex del club</span>}
              {snubs && <span className="v1-est bad">Figura: no atiende a un club de la plaza</span>}
              {mp.availability === 'escuchando_ofertas' && <span className="v1-est warn">Escucha otras ofertas</span>}
              {contacto && (mp.dudas ?? 0) > 0 && <span className="v1-est warn">Preguntó quién más va</span>}
            </span>
          )}
          {partes.length > 0 && (
            <span className="ps-sabe-l">
              {partes.map((pt, i) => (
                <span key={i} className={pt.cls ? `ps-t-${pt.cls}` : undefined}>
                  {i > 0 && ' · '}
                  {pt.txt}
                </span>
              ))}
              .
            </span>
          )}
          {fit && <span className={`ps-sabe-l ps-t-${fit.cls}`}>{fit.text.replace(/^✕ /, '')}.</span>}
          {notas && (
            <span className="ps-sabe-nota">
              <Icon name="agenda" size={13} /> {notas}
            </span>
          )}
        </span>

        <span className="ps-accion">
          {active ? (
            <button
              disabled={noGestiones}
              title={noGestiones ? 'No te quedan gestiones esta semana' : 'Cuesta 1 gestión'}
              onClick={() => dispatch({ type: 'PS_OPEN_NEGOTIATION', id: mp.id, isMarket: true })}
            >
              {contacto
                ? (mp.dudas ?? 0) > 0
                  ? 'Insistirle'
                  : 'Pedirle que venga'
                : snubs
                  ? 'Llamarlo igual'
                  : mp.contacted
                    ? 'Retomar negociación'
                    : mp.ex
                      ? 'Hablar con él'
                      : 'Contactar'}
              <small> · 1 gestión</small>
            </button>
          ) : mp.status === 'fichado' ? (
            <span className="v1-est good">{contacto ? 'Dijo que sí' : 'Fichado'}</span>
          ) : mp.status === 'perdido' ? (
            <span className="v1-est bad">Arregló con otro club</span>
          ) : mp.status === 'descartado' ? (
            <span className="v1-est bad">Lo bajaste de la lista</span>
          ) : (
            <span className="v1-est bad">{contacto ? 'Dijo que no' : mp.ex && mp.charla ? 'No quiere volver' : 'La negociación se cayó'}</span>
          )}
        </span>
      </div>
    );
  };

  const cabecera = (
    <div className="ps-fila ps-fila-mercado ps-fila-cab" aria-hidden="true">
      <span />
      <span>{libreta ? 'Contacto' : 'Jugador'}</span>
      <span className="num">Nivel</span>
      <span className="num">Físico</span>
      <span>{libreta ? 'Qué pide y qué se sabe' : 'Lo que se sabe'}</span>
      <span />
    </div>
  );

  const filtro = (on: boolean, label: ReactNode, onClick: () => void, disabled = false, key?: string) => (
    <button key={key} className={`ps-filtro${on ? ' on' : ''}`} disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <section className="ps-seccion v1-planilla ps-mercado" aria-label={libreta ? 'La libreta' : 'Mercado de fichajes'}>
      <PlanCab
        titulo={libreta ? 'La libreta' : 'Mercado de fichajes'}
        derecha={libreta ? `${all.length} por convencer` : `${all.length} disponibles de ${ps.market.length}`}
      >
        {libreta && (
          <p className="v1-frase">
            No tenés equipo: tenés amigos. Fichar es pedir un favor, y del segundo en adelante te van a preguntar quién
            más va. Cada uno que diga que sí abre su propia agenda. Necesitás <b>{BALANCE.preseason.minPlayers}</b> en{' '}
            <b>{ps.totalWeeks}</b> semanas: con menos, no hay temporada.
          </p>
        )}
        <div className="ps-filtros-v1">
          <span className="ps-filtros-k">Puesto</span>
          {filtro(posFilter === null, 'Todos', () => setPosFilter(null))}
          {POSITION_ORDER.map((pos) => {
            const n = all.filter((m) => m.position === pos).length;
            return filtro(
              posFilter === pos,
              <>
                {pos} <small>{n}</small>
              </>,
              () => setPosFilter(posFilter === pos ? null : pos),
              n === 0,
              pos
            );
          })}
          <span className="ps-filtros-k ps-filtros-orden">Ordenar</span>
          {libreta && filtro(sort === 'libreta', 'Como está en la libreta', () => setSort('libreta'))}
          {filtro(sort === 'nivel', 'Por nivel', () => setSort('nivel'))}
          {!libreta && filtro(sort === 'conocido', 'Por cuánto lo conocés', () => setSort('conocido'))}
          {filtro(sort === 'posicion', 'Por puesto', () => setSort('posicion'))}
        </div>
      </PlanCab>

      {available.length === 0 ? (
        <p className="ps-vacio">
          {libreta ? 'La libreta está vacía: no queda nadie a quien pedirle.' : 'No queda nadie disponible con ese filtro.'}
        </p>
      ) : (
        <>
          {cabecera}
          {available.map(renderFila)}
        </>
      )}

      {gone.length > 0 && (
        <>
          <h3 className="ps-sub">{libreta ? 'Ya contestaron' : 'Ya no disponibles'}</h3>
          {gone.map(renderFila)}
        </>
      )}
      {profileMp && enElCuerpo(<MarketProfile state={state} dispatch={dispatch} mp={profileMp} onClose={() => setProfileId(null)} />)}
    </section>
  );
}

// ---------- Ficha de un fichable (estilo FM: lo que sabés, y "?" en lo que no) ----------

function MarketProfile({
  state,
  dispatch,
  mp,
  onClose,
}: Props & { mp: MarketPlayer; onClose: () => void }) {
  useTeclasModal({ onClose });
  const ps = state.preseason!;
  const noGestiones = ps.gestionesLeft <= 0;
  const know = KNOWLEDGE_LABELS[mp.knowledge];
  // Cuánto se sabe de él: la personalidad y el compromiso solo se conocen de
  // verdad si es de la casa; la cuota se comenta más fácil en la liga.
  const deepKnown = mp.knowledge === 'muy_conocido';
  const feeKnown = mp.contacted || deepKnown || mp.knowledge === 'conocido';
  const fit = agendaFit(state, mp);
  const referencia = marketReference(mp);
  const active = mp.status === 'disponible';
  const wp = mp.worldPlayerId ? state.world.players.find((x) => x.id === mp.worldPlayerId) : undefined;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="profile" onClick={(e) => e.stopPropagation()}>
        <div className="profile-head">
          <div className="avatar profile-avatar">
            <Avatar seed={`${mp.id}:${mp.name}`} age={mp.age} title={mp.name} personality={mp.personality} />
          </div>
          <div className="profile-who">
            <div className="profile-name">{mp.name}</div>
            <div className="profile-chips">
              <span className="chip">{mp.position}</span>
              <span className="chip">{mp.age} años</span>
              <span className="chip">{mp.height} cm</span>
              <span className={`chip ${know.cls}`}>{know.label}</span>
              {mp.availability === 'escuchando_ofertas' && active && (
                <span className="chip warn">Escucha otras ofertas</span>
              )}
              {mp.status === 'fichado' && <span className="chip good">Fichado ✔</span>}
              {mp.status === 'perdido' && <span className="chip bad">Arregló con otro club</span>}
              {mp.ex && <span className="chip good">Ex del club</span>}
              {mp.status === 'rechazo' && <span className="chip bad">{mp.ex && mp.charla ? 'No quiere volver' : 'La negociación se cayó'}</span>}
              {mp.status === 'descartado' && <span className="chip bad">Lo bajaste de la lista</span>}
            </div>
          </div>
          <div className="rating">
            <div className="num">{estimateLabel(mp.estTechnique, mp.knowledge)}</div>
            <div className="approx">nivel</div>
          </div>
          <button className="profile-close" onClick={onClose} title="Cerrar">
            ✕
          </button>
        </div>

        <div className="profile-body">
          <p style={{ margin: '0 0 0.6rem' }}>
            {ps.libreta && mp.relacion ? (
              <>
                <strong>{mp.relacion}.</strong> {mp.porQue}
              </>
            ) : (
              <>
                {originNode(state, mp.previousTeam)} {mp.knowledgeSource}
              </>
            )}
          </p>

          <h4 className="profile-subtitle">Lo que sabés (y lo que no)</h4>
          <div className="data-grid">
            <div className="data-row">
              <span className="data-label">Nivel</span>
              <span className="data-value">{estimateLabel(mp.estTechnique, mp.knowledge)}</span>
            </div>
            <div className="data-row">
              <span className="data-label">Físico</span>
              <span className="data-value">{estimateLabel(mp.estPhysical, mp.knowledge)}</span>
            </div>
            <div className="data-row">
              <span className="data-label">Pase</span>
              <span className="data-value">{paseTexto(mp, false)}</span>
            </div>
            <div className="data-row">
              <span className="data-label">Cuota</span>
              <span className="data-value">{feeKnown ? feeAttitudeLabel(mp, mp.contacted) : '?'}</span>
            </div>
            <div className="data-row">
              <span className="data-label">Exigencias</span>
              <span className="data-value">
                {mp.contacted ? (mp.demand ? DEMAND_LABELS[mp.demand] : 'Sin exigencias') : '? (se sabe al contactarlo)'}
              </span>
            </div>
            <div className="data-row">
              <span className="data-label">Personalidad</span>
              <span className="data-value">{deepKnown ? mp.personality.replace('_', ' ') : '?'}</span>
            </div>
            {/* Al fichar no ves conducta: ves lo que dice quien lo trajo, y
                cada uno tiene su interés (T2). */}
            <div className="data-row">
              <span className="data-label">Referencias</span>
              <span className="data-value">
                <span className="ps-ref-quien">{referencia.who}:</span> {referencia.quote}
              </span>
            </div>
            <div className="data-row">
              <span className="data-label">Cartel en la liga</span>
              <span className="data-value">{deepKnown || mp.knowledge === 'conocido' ? starsFor(mp.sportRep) : '?'}</span>
            </div>
          </div>

          <h4 className="profile-subtitle">Agenda</h4>
          {agendaKnown(mp) && mp.agenda ? (
            <>
              {mp.agenda.notes.length > 0 ? (
                <ul className="reason-list">
                  {mp.agenda.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  Sin restricciones que te haya avisado.
                </p>
              )}
              {fit && (
                <p style={{ margin: '0.5rem 0 0' }}>
                  <span className={`chip ${fit.cls}`}>{fit.text}</span>
                </p>
              )}
            </>
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              ? — La agenda real la cuenta él mismo: se conoce al contactarlo.
            </p>
          )}

          {/* De dónde viene y qué ganó (dic 2026): la del mundo es la que el
              club conoce; la del ex, con su paso por acá marcado. */}
          {wp && wp.trayectoria && wp.trayectoria.length > 0 && (mp.ex || deepKnown || mp.knowledge === 'conocido') && (
            <TrayectoriaSeccion tramos={trayectoriaCompleta(wp, state.seasonNumber).reverse()} enPerfil />
          )}
          {mp.charla && (
            <p style={{ margin: '0.6rem 0 0' }}>
              <strong>La charla:</strong> {mp.charla.texto}
            </p>
          )}

          {active && plazaBound(state) && isMarketFigure(mp) && (
            <p className="muted" style={{ margin: '0.6rem 0 0', color: 'var(--bad)' }}>
              Figura de la liga: mientras el club juegue en la plaza, no te va a atender.
            </p>
          )}
          {active && (
            <button
              className="primary"
              style={{ width: '100%', marginTop: '0.9rem' }}
              disabled={noGestiones}
              onClick={() => {
                onClose();
                dispatch({ type: 'PS_OPEN_NEGOTIATION', id: mp.id, isMarket: true });
              }}
            >
              {plazaBound(state) && isMarketFigure(mp)
                ? 'Llamarlo igual'
                : mp.contacted
                  ? 'Retomar negociación'
                  : mp.ex
                    ? 'Hablar con él'
                    : 'Contactar'}{' '}
              (1 gestión)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Modales ----------

/** La contraoferta dicha como favor: le pedís que venga con menos de lo que pide. */
const CONTRA_FAVOR: Partial<Record<DemandType, string>> = {
  beca: 'Pedirle que venga con media cuota, no gratis',
  titularidad: 'Pedirle que venga con lugar en la rotación, sin prometerle la titularidad',
};

function NegotiationModal({ state, dispatch }: Props) {
  const ps = state.preseason!;
  const neg = ps.negotiation;
  // Los números eligen el renglón, como en los eventos (nov 2026). Los
  // renglones dependen de la charla (contraoferta, agenda, "vení igual"), así
  // que se cuentan en pantalla; el número de cada uno lo pone el CSS.
  useTeclasOpciones(9, neg ? (i) => document.querySelectorAll<HTMLButtonElement>('.modal.negociacion .options > button')[i]?.click() : null);
  if (!neg) return null;

  if (neg.isMarket) {
    const mp = ps.market.find((m) => m.id === neg.targetId);
    if (!mp) return null;
    const counter = mp.demand ? COUNTER_OFFERS[mp.demand] : undefined;
    const canCounter = counter && !ps.counterUsed[mp.id];
    const fit = agendaFit(state, mp);
    const contacto = !!ps.libreta && !!mp.relacion;
    return (
      <div className="modal-backdrop">
        <div className="modal negociacion">
          <h2>{contacto ? `Pedirle a ${mp.name} que venga a jugar` : mp.ex ? `La vuelta de ${mp.name}` : `Negociación con ${mp.name}`}</h2>
          {mp.charla && <p className="event-text neg-charla">{mp.charla.texto}</p>}
          <p className="event-text">
            {contacto && (
              <>
                <strong>El favor es ese: que se sume al club esta temporada.</strong> No hay pase ni contrato: le pedís, y él decide.
                <br />
              </>
            )}
            {mp.position} · {mp.age} años · {mp.height} cm.{' '}
            {contacto ? `${mp.relacion}.` : originSentence(mp.previousTeam)}
            <br />
            {contacto ? mp.porQue : mp.knowledgeSource}
            <br />
            {feeAttitudeLabel(mp, true)}.{' '}
            {/* Al contacto de la libreta ya se le dijo arriba "No hay pase ni
                contrato": repetir "Un favor no tiene pase" sobraba (dic 2026). */}
            {contacto
              ? null
              : mp.signingCost <= 0
                ? 'El pase es libre.'
                : mp.demand === 'fichaje_pagado'
                  ? `El pase cuesta $${mp.signingCost}, y quiere que lo pague el club.`
                  : `El pase ($${mp.signingCost}) lo paga él: al club no le cuesta nada.`}
            <br />
            {notasSinRepetir(mp, fit).length > 0 && (
              <>
                {notasSinRepetir(mp, fit).join(' ')}
                <br />
              </>
            )}
            {fit && (
              <>
                <span className={`chip ${fit.cls}`}>{fit.text}</span>
                <br />
              </>
            )}
            {mp.demand ? (
              <strong>
                {contacto ? 'Lo que pide a cambio' : 'Su condición para venir'}: {promesaDe(mp.demand).toLowerCase()}.
              </strong>
            ) : (
              <strong>{contacto ? 'No pide nada a cambio.' : 'No pone condiciones: quiere venir.'}</strong>
            )}
          </p>
          <div className="options">
            <button onClick={() => dispatch({ type: 'PS_NEGOTIATE', decision: 'accept' })}>
              {contacto
                ? mp.demand
                  ? 'Pedirle que venga, dándole lo que pide'
                  : 'Pedirle que venga'
                : mp.demand
                  ? `Aceptar su condición y ficharlo${paseDelClub(mp) > 0 ? ` ($${paseDelClub(mp)})` : ''}`
                  : 'Ficharlo'}
              {contacto ? (
                <span className="opt-hint">
                  Puede decir que sí… o preguntar quién más va.
                  {mp.demand ? ' Si viene, lo que pide queda como promesa del club.' : ''}
                </span>
              ) : (
                mp.demand && <span className="opt-hint">Queda registrado como promesa del club</span>
              )}
            </button>
            {canCounter && (
              <button onClick={() => dispatch({ type: 'PS_NEGOTIATE', decision: 'counter' })}>
                {contacto
                  ? (CONTRA_FAVOR[mp.demand!] ?? counter.label)
                  : counter.result === 'medio_pase' && mp.signingCost > 0
                    ? `${counter.label} ($${Math.round(mp.signingCost / 2)} el club)`
                    : counter.label}
                <span className="opt-hint">
                  {contacto ? 'Menos de lo que pide. Puede aceptar o plantarse (una sola vez).' : 'Puede aceptar o plantarse (una sola vez)'}
                </span>
              </button>
            )}
            {mp.agenda &&
              (mp.agenda.blockedDays.length > 0 || mp.agenda.onlyTimes.length > 0 || mp.agenda.distanceKm > 50) &&
              !ps.priorityUsed?.[mp.id] && (
                <button onClick={() => dispatch({ type: 'PS_NEGOTIATE', decision: 'priority' })}>
                  {contacto ? 'Pedirle que acomode su agenda por el club' : 'Pedirle que priorice al club'}
                  <span className="opt-hint">Puede comprometerse a acomodar sus días y horarios… o ser honesto (una sola vez)</span>
                </button>
              )}
            {mp.demand && (
              <button onClick={() => dispatch({ type: 'PS_NEGOTIATE', decision: 'reject' })}>
                {contacto ? 'Pedirle que venga igual, sin darle nada' : '"Vení igual, sin condiciones"'}
                <span className="opt-hint">
                  Arriesgado: puede ofenderse y bajarse
                  {mp.demand === 'fichaje_pagado' && mp.signingCost > 0 ? '. Si viene, el pase lo paga él' : ''}
                </span>
              </button>
            )}
            <button onClick={() => dispatch({ type: 'PS_NEGOTIATE', decision: 'later' })}>
              {contacto ? 'Todavía no pedirle nada' : 'Dejar la negociación pendiente'}
              {/* La gestión ya se gastó al abrir la charla (es lo que compra
                  saber qué pide): que no parezca que cerrar el modal la devuelve. */}
              <span className="opt-hint">
                {contacto
                  ? `Ya sabés ${mp.demand ? 'lo que pide' : 'que no pide nada'}. Volver a llamarlo cuesta otra gestión.`
                  : `Ya sabés ${mp.demand ? 'su condición' : 'que quiere venir'}. Retomar la negociación cuesta otra gestión.`}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const player = state.players.find((p) => p.id === neg.targetId);
  const demand = ps.playerDemands[neg.targetId];
  if (!player || !demand) return null;
  const hasGrudge = !!player.grudge && player.grudge.season >= state.seasonNumber - 1;
  // La bronca que cruzó el verano (memoria entre temporadas): la condición no
  // es un capricho, es la cuenta del año pasado.
  const bronca = broncaQueCruza(player, state.seasonNumber);
  const counter = COUNTER_OFFERS[demand];
  const canCounter = counter && counter.result !== 'medio_pase' && !ps.counterUsed[player.id];
  // Lo que cuesta decir que sí a un pedido de plata, en la cuota de cada semana.
  const cuotaAhora = weeklyFee(player.feeStatus === 'pendiente' ? { ...player, feeStatus: 'pagada' } : player);
  const cuotaMenos =
    demand === 'beca' || demand === 'beca_parcial'
      ? cuotaAhora - weeklyFee({ ...player, feeStatus: demand === 'beca' ? 'beca_total' : 'beca_parcial' })
      : 0;
  return (
    <div className="modal-backdrop">
      <div className="modal negociacion">
        <h2><PlayerLink id={player.id}>{player.name}</PlayerLink> pide una condición</h2>
        <p className="event-text">
          {player.name} ({player.position}, {player.age} años) quiere seguir en el club, pero pide:{' '}
          <strong>{promesaDe(demand).toLowerCase()}</strong>.
          {hasGrudge && (
            <>
              {' '}
              <span className="txt-ico"><Icon name="rayo" size={13} /></span> Y esta vez lo quiere en serio: <strong>el año pasado le prometiste y no cumpliste</strong>. "Palabra va, palabra viene, yo ya puse la mía", te dice.
            </>
          )}
          {!hasGrudge && bronca && (
            <>
              {' '}
              <span className="txt-ico"><Icon name="rayo" size={13} /></span> Se fue de vacaciones masticando bronca por <strong>{CAUSE_SHORT[bronca.cause]}</strong> y volvió con la cuenta hecha: "Este año, así no".
            </>
          )}
        </p>
        <div className="options">
          <button onClick={() => dispatch({ type: 'PS_NEGOTIATE', decision: 'accept' })}>
            Aceptar y prometérselo
            <span className="opt-hint">
              {hasGrudge ? 'Confirma y salda la deuda… mientras cumplas' : 'Confirma, y la promesa queda registrada'}
              {cuotaMenos > 0 && ` · la caja cobra $${cuotaMenos} menos por semana`}
            </span>
          </button>
          {canCounter && (
            <button onClick={() => dispatch({ type: 'PS_NEGOTIATE', decision: 'counter' })}>
              {counter.result === 'beca_parcial' && player.feeStatus === 'beca_parcial' ? 'Que siga con su media beca' : counter.label}
              <span className="opt-hint">{hasGrudge ? 'Con la deuda del año pasado, ni la va a escuchar' : 'Puede aceptar o mantenerse firme (una sola vez)'}</span>
            </button>
          )}
          <button onClick={() => dispatch({ type: 'PS_NEGOTIATE', decision: 'reject' })}>
            Negarse: "Acá somos todos iguales"
            <span className="opt-hint">{hasGrudge ? 'A un acreedor no le gusta escuchar eso: portazo casi seguro' : 'Puede aceptar quedarse igual… o querer irse'}</span>
          </button>
          <button onClick={() => dispatch({ type: 'PS_NEGOTIATE', decision: 'later' })}>
            Dejar la negociación pendiente
            <span className="opt-hint">No gasta la gestión: lo que pide ya lo sabías</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Lo que pasa en la pretemporada se cuenta igual que en la temporada (nov
 * 2026): la planilla con cinta, el rótulo de cuándo pasó y el título a mano,
 * con las opciones en renglones que se eligen también con el número. Antes
 * era la caja gris de los diálogos del sistema.
 */
function PreseasonModals({ state, dispatch }: Props) {
  const ps = state.preseason!;
  const evento = !ps.negotiation && !ps.actionOutcome ? ps.pendingEvent : null;
  const def = evento ? getPreseasonEvent(evento.defId) : null;
  const opciones = def && evento ? def.options(state, evento.targetIds) : [];
  useTeclasOpciones(opciones.length, evento ? (i) => dispatch({ type: 'PS_RESOLVE_EVENT', optionIndex: i }) : null);

  if (ps.negotiation) return <NegotiationModal state={state} dispatch={dispatch} />;

  const rotulo = (
    <>
      Pasó en la pretemporada · <b>Semana {ps.week}</b>
    </>
  );

  const desenlace = (texto: string, onContinuar: () => void) => (
    <div className="modal-backdrop">
      <div className="modal evento desenlace v1-planilla" role="dialog" aria-modal="true" aria-label="Desenlace">
        <i className="v1-cinta a" />
        <div className="v1-eyebrow evento-eyebrow">
          <Icon name="chat" size={16} />
          Cómo terminó
        </div>
        <h2 className="evento-titulo">Desenlace</h2>
        <div className="evento-cuerpo">
          <p className="event-text">{texto}</p>
        </div>
        <div className="options">
          {/* Con el foco puesto, Enter o Espacio siguen, como en la temporada. */}
          <button className="primary" autoFocus onClick={onContinuar}>
            Continuar →
          </button>
        </div>
      </div>
    </div>
  );

  if (ps.actionOutcome) return desenlace(ps.actionOutcome, () => dispatch({ type: 'PS_DISMISS_OUTCOME' }));

  if (evento && def) {
    return (
      <div className="modal-backdrop">
        <div className="modal evento v1-planilla" role="dialog" aria-modal="true" aria-label={def.title}>
          <i className="v1-cinta a" />
          <i className="v1-cinta b" />
          <div className="v1-eyebrow evento-eyebrow">
            <Icon name="destacado" size={16} />
            {rotulo}
          </div>
          <h2 className="evento-titulo">{def.title}</h2>
          <div className="evento-cuerpo">
            <p className="event-text">{def.text(state, evento.targetIds)}</p>
          </div>
          <div className="options">
            {opciones.map((opt, i) => (
              <button key={i} onClick={() => dispatch({ type: 'PS_RESOLVE_EVENT', optionIndex: i })} aria-keyshortcuts={String(i + 1)}>
                <kbd className="opt-tecla" aria-hidden="true">{i + 1}</kbd>
                {opt.label}
                {opt.hint && <span className="opt-hint">{opt.hint}</span>}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (ps.eventOutcome) return desenlace(ps.eventOutcome, () => dispatch({ type: 'PS_DISMISS_EVENT_OUTCOME' }));

  return null;
}

// ---------- Vista principal ----------

/**
 * La pretemporada (UI V1). Pasa en el bar (ESCENA.bar en App.tsx), con el
 * mismo marco que la temporada: la barra de arriba con las tres partes de la
 * pretemporada como secciones y la barra de abajo con el botón de seguir.
 *
 * Adentro, el idioma del Tablero: arriba y sin caja, la pregunta de la semana
 * y sus tres respuestas —dónde jugamos, cuántos somos, cuánta plata hay—; a la
 * derecha, la planilla con cinta de lo que fue pasando; abajo, a todo el
 * ancho, la parte elegida: la oferta de ligas, el plantel de pie o el mercado.
 */
export function PreseasonView({ state, dispatch }: Props) {
  const ps = state.preseason!;
  // Saves de antes de la oferta de ligas: siguen inscriptos en la de siempre y
  // no tienen pestaña de inscripción.
  const hasInscription = ps.chosenDivisionId !== undefined;
  // La Carrera arranca sin nadie: lo primero es la libreta (lo dice el registro,
  // "Empezá por el que seguro te dice que sí"), y la liga se elige después,
  // cuando se sabe qué día puede la gente. Antes abría en la inscripción con
  // cero confirmados.
  const arrancaDeCero = !!ps.libreta && state.players.every((p) => p.leftClub);
  const [tab, setTab] = useState<PsTab>(
    arrancaDeCero ? 'mercado' : hasInscription && ps.chosenDivisionId === null ? 'inscripcion' : 'plantel'
  );

  const roster = state.players.filter((p) => !p.leftClub);
  const pending = roster.filter((p) => {
    const st = ps.continuity[p.id];
    return st !== 'confirmado' && st !== 'retirado';
  }).length;
  const disponibles = ps.market.filter((m) => m.status === 'disponible').length;
  const libreta = !!ps.libreta;
  const faltanParaElMinimo = BALANCE.preseason.minPlayers - confirmedPlayers(state).length;
  const bajita = useAltoHasta(900);
  const compacta = bajita && tab !== 'inscripcion';

  const items: PsNavItem[] = [
    ...(hasInscription
      ? [
          {
            id: 'inscripcion' as PsTab,
            label: 'Inscripción',
            icon: 'inscripcion' as IconName,
            badge:
              ps.chosenDivisionId === null
                ? { text: '!', cls: 'warn', title: 'Todavía no elegiste liga' }
                : { text: '✓', cls: 'good', title: 'Ya elegiste dónde jugar' },
          },
        ]
      : []),
    {
      id: 'plantel',
      label: 'Plantel',
      icon: 'plantel',
      // El ✓ es "está todo": en la Carrera, con 0 confirmados y nadie que
      // espere respuesta, el Plantel salía tildado al lado de "faltan 8".
      badge:
        pending > 0
          ? { text: String(pending), cls: 'warn', title: `${pending} ${pending === 1 ? 'espera' : 'esperan'} una respuesta tuya` }
          : faltanParaElMinimo > 0
            ? { text: '!', cls: 'warn', title: `${faltanParaElMinimo === 1 ? 'Falta 1' : `Faltan ${faltanParaElMinimo}`} para los ${BALANCE.preseason.minPlayers}` }
            : { text: '✓', cls: 'good', title: 'Nadie espera una respuesta' },
    },
    {
      id: 'mercado',
      label: libreta ? 'La libreta' : 'Mercado',
      icon: libreta ? 'agenda' : 'lupa',
      badge: { text: String(disponibles), cls: '', title: `${disponibles} ${libreta ? 'por convencer' : 'disponibles'}` },
    },
  ];

  return (
    <>
      <div className="marco pretemporada">
        <PreseasonTopbar state={state} dispatch={dispatch} items={items} tab={tab} onTab={setTab} />

        <div className="app-shell">
          <div className="vista ps-pantalla">
            <PsHero state={state} dispatch={dispatch} tab={tab} onTab={setTab} compacta={compacta} />
            <PsDiario state={state} compacta={compacta} />
            <div className="ps-cuerpo" key={tab}>
              {tab === 'inscripcion' && hasInscription && <InscriptionSection state={state} dispatch={dispatch} />}
              {tab === 'plantel' && <RosterSection state={state} dispatch={dispatch} />}
              {tab === 'mercado' && <MarketSection state={state} dispatch={dispatch} />}
            </div>
          </div>
        </div>

        <PreseasonRecursos state={state} dispatch={dispatch} />
      </div>

      {/* Fuera del marco, como en App.tsx: los modales no son parte del layout. */}
      <PreseasonModals state={state} dispatch={dispatch} />
    </>
  );
}
