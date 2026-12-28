// Estados humanos: la frase contextual que acompaña a cada número.
// Regla de diseño (design/DESIGN.md): si el motor sabe el "por qué", la UI
// no muestra la cifra sola. Este módulo centraliza esas frases.

import { BALANCE } from './balance';
import { grievanceCause, grievanceNote, isBurning } from './mood';
import { sinComision } from './comision';
import { noEntrena } from './promises';
import { affinity, coachAffinity, FRIEND_THRESHOLD, RIVALRY_THRESHOLD } from './relations';
import type { GameState, Player, PlayerEmotion, TimelineEvent } from './types';

/**
 * Categoría de la nota. La UI la dibuja con un ícono de línea del set propio.
 *
 * Antes cada nota traía su emoji y había diecinueve distintos (😠 🩹 💸 🪑 🥵 🫥
 * 💪 ⚡ 🍻 🧊 👊 …). Dos problemas: los emoji de colores dentro de una interfaz
 * son la firma más obvia de pantalla generada, y a 16px nadie distingue "fundido"
 * de "desmotivado" — diecinueve glifos únicos es ruido, no sistema.
 *
 * Seis categorías más el `tone` que ya existía alcanzan: el ícono dice de qué
 * habla la nota y el color dice si es buena o mala.
 */
export type NoteKind = 'animo' | 'fisico' | 'plata' | 'social' | 'cancha' | 'agenda' | 'alerta';

export interface HumanNote {
  kind: NoteKind;
  text: string;
  tone: 'good' | 'warn' | 'bad' | 'neutral';
  /** Jugador mencionado por nombre en el texto: la UI lo vuelve un link a su ficha. */
  refId?: string;
  refName?: string;
}

/** Expresión del retrato (índice de Appearance.expression) para cada emoción postpartido. */
export const EMOTION_EXPRESSION: Record<PlayerEmotion, number> = {
  euforico: 1,
  orgulloso: 1,
  contento: 1,
  conforme: 0,
  indiferente: 0,
  frustrado: 2,
  molesto_minutos: 2,
  decepcionado: 3,
  lesionado: 3,
};

/**
 * Frases contextuales sobre cómo está un jugador, de la más urgente a la menos.
 * La card muestra la primera; la ficha las muestra todas.
 */
export function playerNotes(state: GameState, p: Player): HumanNote[] {
  const notes: HumanNote[] = [];
  const promises = state.promises.filter((pr) => pr.playerId === p.id && pr.season === state.seasonNumber);

  // La queja activa manda: es la misma que ve el radar y la acción de hablar,
  // con su historia ("van 3 semanas") en vez de una foto suelta.
  const grievance = grievanceNote(p, Math.min(state.week, state.seasonLength));

  if (p.status === 'al_borde') {
    const why = grievanceCause(p);
    const por = why ? ` por ${why}` : '';
    // Lo que dice es lo que hace el motor (week.ts): con la moral por el piso
    // se va seguro; con la moral baja o la bronca al tope, cualquier semana
    // puede pegar el portazo; con ganas de jugar y la bronca caliente sin
    // llegar al tope, amenaza pero no se va (dic 2026: decía "una semana más
    // así y busca otro club" a uno que podía quedarse así toda la temporada).
    const riesgo = riesgoDeIrse(p);
    notes.push(
      riesgo === 'inminente'
        ? { kind: 'alerta', text: `Al borde de irse${por}: una semana más así y busca otro club.`, tone: 'bad' }
        : riesgo === 'probable'
          ? { kind: 'alerta', text: `Al borde de irse${por}: cualquier semana puede pegar el portazo. Hay que hablarle.`, tone: 'bad' }
          : { kind: 'animo', text: `Caliente${por}: amenaza con irse, aunque las ganas de jugar por ahora lo retienen.`, tone: 'warn' }
    );
  } else if (grievance) {
    notes.push({ kind: 'animo', text: grievance, tone: p.grievance!.level >= 2 ? 'bad' : 'warn' });
  } else if (p.status === 'molesto') {
    if (p.weeksBenched >= 2 && p.expectedRole === 'titular') {
      // `weeksBenched` cuenta las fechas sin jugar un minuto, no sin ser
      // titular (dic 2026: el suplente que entraba diez minutos no las sumaba).
      notes.push({
        kind: 'animo',
        text: `Molesto: esperaba ser titular y lleva ${p.weeksBenched} fechas sin entrar.`,
        tone: 'bad',
      });
    } else if (p.weeksBenched >= 2) {
      notes.push({ kind: 'animo', text: `Molesto: lleva ${p.weeksBenched} fechas sin entrar.`, tone: 'bad' });
    } else {
      notes.push({ kind: 'animo', text: 'Viene molesto: en el vestuario se lo nota callado.', tone: 'bad' });
    }
  } else if (p.status === 'lesionado') {
    notes.push({
      kind: 'fisico',
      text:
        p.injuryReason === 'laboral'
          ? `Complicado con el laburo: le queda${p.injuryWeeks > 1 ? 'n' : ''} ${p.injuryWeeks} semana${p.injuryWeeks > 1 ? 's' : ''} sin poder venir.`
          : `Lesionado: le queda${p.injuryWeeks > 1 ? 'n' : ''} ${p.injuryWeeks} semana${p.injuryWeeks > 1 ? 's' : ''} de recuperación.`,
      tone: 'bad',
    });
  }

  // A prueba (dic 2026): el evento decía "en unas semanas vas a tener que
  // decidir si se queda", y después nada en el plantel lo distinguía de los
  // demás. Se dice cuándo llega el veredicto, como cualquier otra cuenta.
  const prueba = (state.scheduledEvents ?? []).find(
    (e) => e.defId === 'prueba_veredicto' && e.playerId === p.id && e.season === state.seasonNumber
  );
  if (prueba) {
    const faltan = prueba.week - state.week;
    notes.push({
      kind: 'agenda',
      text:
        faltan <= 0
          ? 'A prueba: esta semana decidís si se queda.'
          : `A prueba: en ${faltan === 1 ? 'una semana' : `${faltan} semanas`} decidís si se queda.`,
      tone: 'neutral',
    });
  }

  // La plata que le debe al club (el préstamo de la moto): salía del libro de
  // caja y no se volvía a ver hasta el día de la devolución (dic 2026).
  const deuda = (state.scheduledEvents ?? []).find(
    (e) => (e.defId === 'prestamo_saldado' || e.defId === 'prestamo_tarde') && e.playerId === p.id && e.season === state.seasonNumber
  );
  if (deuda) {
    const faltan = deuda.week - state.week;
    const cuando = faltan <= 0 ? 'esta semana' : faltan === 1 ? 'la semana que viene' : `en ${faltan} semanas`;
    notes.push({
      kind: 'plata',
      text:
        deuda.defId === 'prestamo_tarde'
          ? `Pidió más tiempo para los $70 de la moto: dice que los trae ${cuando}.`
          : `Le debe al club los $70 de la moto: el plazo se cumple ${cuando}.`,
      tone: 'neutral',
    });
  }

  const broken = promises.find((pr) => pr.broken);
  if (broken) {
    notes.push({ kind: 'social', text: 'Le rompiste una promesa: de eso no se olvida.', tone: 'bad' });
  } else if (p.grudge && p.grudge.season < state.seasonNumber && p.grudge.season >= state.seasonNumber - 1) {
    // El rencor cruzó de temporada: lo va a poner sobre la mesa cuando negocien.
    notes.push({
      kind: 'social',
      text: `Sigue masticando la promesa rota del año pasado (${p.grudge.label.replace(`${p.name}: `, '').toLowerCase()}).`,
      tone: 'bad',
    });
  } else if (promises.length > 0) {
    // "No entrenar regularmente" no es algo que se le debe: es lo pactado, y
    // se cumple solo (no viene a las prácticas del club; ver `noEntrena`).
    const aCumplir = promises.filter((pr) => pr.type !== 'sin_entrenar');
    if (aCumplir.length > 0) {
      notes.push({
        kind: 'social',
        text: `Le prometiste ${aCumplir[0].label.replace(`${p.name}: `, '').toLowerCase()}: lo tiene anotado.`,
        tone: 'warn',
      });
    }
  }
  if (noEntrena(state, p.id)) {
    notes.push({
      kind: 'animo',
      text: 'No viene a entrenar: lo arreglaron al firmar. Viene a los partidos; de las prácticas del club no suma nada.',
      tone: 'neutral',
    });
  }

  if (p.feeStatus === 'pendiente' && p.saldandoCuotas && p.weeksUnpaid > 0) {
    notes.push({
      kind: 'plata',
      text: `Se está poniendo al día: paga la cuota y una atrasada por semana (le ${p.weeksUnpaid === 1 ? 'queda una' : `quedan ${p.weeksUnpaid}`}).`,
      tone: 'warn',
    });
  } else if (p.feeStatus === 'pendiente') {
    notes.push(
      p.weeksUnpaid >= 3
        ? { kind: 'plata', text: `Debe ${p.weeksUnpaid} semanas de cuota: ${sinComision(state) ? 'entre los que pusieron plata' : 'en la comisión'} ya se comenta.`, tone: 'bad' }
        : { kind: 'plata', text: 'Cuota atrasada: dice que la semana que viene se pone al día.', tone: 'warn' }
    );
  } else if (p.feeStatus === 'beca_total' || p.feeStatus === 'beca_parcial') {
    // La beca dura la temporada (dic 2026): en el verano vuelve a pagar.
    notes.push({
      kind: 'plata',
      text: p.feeStatus === 'beca_total'
        ? 'Juega con beca por esta temporada: el club lo banca para que esté. En el verano vuelve a pagar.'
        : 'Paga media cuota por esta temporada. En el verano vuelve a pagar la entera.',
      tone: 'neutral',
    });
  }

  if (p.agenda && p.agenda.notes.length > 0) {
    notes.push({
      kind: 'agenda',
      text: p.agenda.notes.join(' '),
      tone: p.agenda.blockedDays.length > 0 || p.agenda.onlyTimes.length > 0 ? 'warn' : 'neutral',
    });
  }

  if (p.status === 'disponible' && p.weeksBenched >= 3 && p.expectedRole !== 'suplente') {
    notes.push({ kind: 'cancha', text: `Lleva ${p.weeksBenched} fechas sin entrar; por ahora no dijo nada.`, tone: 'warn' });
  }

  if (p.lastRating !== null && p.lastRating >= 8) {
    notes.push({ kind: 'animo', text: `Viene de un partidazo (${p.lastRating}/10): está en confianza.`, tone: 'good' });
  } else if (p.lastRating !== null && p.lastRating <= 3) {
    notes.push({ kind: 'animo', text: `El último partido fue para el olvido (${p.lastRating}/10).`, tone: 'warn' });
  }

  if (p.physical <= 35 && p.status !== 'lesionado') {
    notes.push({ kind: 'fisico', text: 'Fundido: entre el trabajo y los partidos necesita un respiro.', tone: 'warn' });
  }
  if (p.motivation <= 35 && p.status === 'disponible') {
    notes.push({ kind: 'animo', text: 'Desmotivado: viene a entrenar sin ganas.', tone: 'warn' });
  } else if (p.motivation >= 85 && p.status === 'disponible') {
    notes.push({ kind: 'animo', text: 'A pleno: de los primeros en llegar al entrenamiento.', tone: 'good' });
  }

  // Relaciones al final: son estables semana a semana, así no acaparan el
  // único renglón de la card (la ficha las muestra igual, entre todas).
  const mates = state.players.filter((x) => !x.leftClub && x.id !== p.id);
  let bestMate: Player | undefined, worstMate: Player | undefined;
  let bestVal = -1, worstVal = 101;
  for (const m of mates) {
    const v = affinity(p, m, state.affinityBonus);
    if (v > bestVal) { bestVal = v; bestMate = m; }
    if (v < worstVal) { worstVal = v; worstMate = m; }
  }
  if (worstMate && worstVal <= RIVALRY_THRESHOLD) {
    notes.push({ kind: 'social', text: `No se banca a ${worstMate.name}: mejor no dejarlos marcándose en la práctica.`, tone: 'warn', refId: worstMate.id, refName: worstMate.name });
  }
  if (bestMate && bestVal >= FRIEND_THRESHOLD) {
    notes.push({ kind: 'social', text: `Íntimo de ${bestMate.name}: donde va uno, va el otro.`, tone: 'good', refId: bestMate.id, refName: bestMate.name });
  }
  const coach = coachAffinity(p);
  if (coach <= 30) {
    notes.push({ kind: 'social', text: 'La relación con vos viene fría: contesta con monosílabos.', tone: 'warn' });
  } else if (coach >= 80) {
    notes.push({ kind: 'social', text: 'Con vos tiene buena onda: es de los que te bancan en el grupo.', tone: 'good' });
  }

  return notes;
}

/**
 * Qué tan cerca está de irse el que está al borde, con las mismas cuentas que
 * la semana (week.ts): debajo del umbral de salida se va seguro; con la moral
 * baja o la bronca al tope, puede irse cualquier semana; si no, amenaza pero
 * se queda.
 */
export function riesgoDeIrse(p: Player): 'inminente' | 'probable' | 'latente' {
  if (p.motivation < BALANCE.weekly.leaveThreshold) return 'inminente';
  if (p.motivation < 45 || isBurning(p)) return 'probable';
  return 'latente';
}

/**
 * Las movidas del grupo de la historia del jugador: las juntadas que organizó
 * (pizzas, cantina, birras, la cena show) y los asados en los que estuvo. No
 * cuenta las otras cosas que quedan como "social" en la historia: las peleas,
 * las mediaciones, el préstamo de la moto, los mensajes de los amigos de
 * afuera (dic 2026: "Organizó o encabezó 4 movidas" a uno que se había peleado
 * tres veces).
 */
const MOVIDA_DEL_GRUPO = /^(Organizó |Armó la juntada|Propuso las birras|Le encargaron la cena show|Estuvo en el asadazo)/;
export function esMovidaDelGrupo(e: Pick<TimelineEvent, 'kind' | 'text'>): boolean {
  return e.kind === 'social' && MOVIDA_DEL_GRUPO.test(e.text);
}
export function movidasDelGrupo(p: Player, season?: number): number {
  return p.timeline.filter((e) => (season === undefined || e.season === season) && esMovidaDelGrupo(e)).length;
}

/**
 * Las fechas a las que faltó de verdad. La historia anota "Faltó al partido"
 * cuando avisa, pero una gestión puede darlo vuelta ("Iba a faltar y lo diste
 * vuelta") y esa fecha vino; y también quedan como "ausencia" la charla por
 * faltar seguido, el reto delante de todos, la nota de conducta y la chicana
 * del día que se jugó con lo justo, que no son fechas nuevas. Se cuenta una
 * por fecha.
 */
const NO_ES_FALTA = /^(Después de faltar seguido|Faltó seguido y el manager|Con \d+ faltas sin avisar|Faltó con excusa floja el día)/;
export function ausenciasReales(p: Player, season?: number): number {
  const delTiempo = (e: TimelineEvent) => season === undefined || e.season === season;
  const dadasVuelta = new Set(
    p.timeline.filter((e) => delTiempo(e) && e.text.startsWith('Iba a faltar y lo diste vuelta')).map((e) => `${e.season}:${e.week}`)
  );
  const fechas = new Set(
    p.timeline
      .filter((e) => delTiempo(e) && e.kind === 'ausencia' && !NO_ES_FALTA.test(e.text))
      .map((e) => `${e.season}:${e.week}`)
      .filter((k) => !dadasVuelta.has(k))
  );
  return fechas.size;
}
