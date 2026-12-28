import { ACTIONS, costoDeLaAccion } from './actions';
import { BALANCE, clamp } from './balance';
import { recordFee } from './conduct';
import { multaConSeisDeLaFecha } from './match';
import { condicionTexto, semanaDelSponsor } from './sponsors';
import type { GameState, Player } from './types';
import type { Rng } from './rng';

/** Gastos sorpresa: mantener un club de barrio es una gotera atrás de otra.
 * Sin dos puntos adentro: la noticia les suma ": se fueron $N de la caja". */
const MISHAPS = [
  'Se rompió un tablero y hubo que soldarlo de apuro',
  'Multa de la liga por la planilla mal cerrada',
  'Se quemó un reflector del gimnasio',
  'Desaparecieron las llaves y hubo que cambiar la cerradura del vestuario',
  'Se rompió una canilla de los baños y hubo que llamar al plomero',
  'Hubo que reponer dos pelotas que quedaron lisas',
  'El aro quedó flojo tras una volcada ajena y hubo que ponerle bulones nuevos',
];

export function weeklyFee(p: Player): number {
  switch (p.feeStatus) {
    case 'pagada':
      return BALANCE.economy.feeWeekly;
    case 'beca_parcial':
      return Math.round(BALANCE.economy.feeWeekly * BALANCE.economy.partialScholarshipFactor);
    default:
      return 0;
  }
}

/**
 * ¿Está al día con la cuota? El que no debe: paga entera, tiene media beca o
 * beca total. Es la definición de todo el juego (nov 2026): la barra decía
 * "11 / 12" al día, Finanzas "10 de 12 al día · 1 debe · 1 con beca" y la
 * cuenta de la semana "Cuotas (11 jugadores al día)", tres números para la
 * misma pregunta.
 */
export function cuotaAlDia(p: Player): boolean {
  return p.feeStatus !== 'pendiente';
}

/**
 * La cancha de la semana: lo que sale y cómo se llama en la cuenta. En la
 * primera temporada de la Carrera el club recién fundado juega en el galpón
 * del barrio, más barato que la cancha de la liga (dic 2026, decidido por
 * Gabi); desde la T2, la cancha de todos. Es la única cuenta: la cobra la
 * economía semanal y la muestran Finanzas, la pretemporada y su cierre.
 */
export function alquilerDeCancha(s: Pick<GameState, 'mode' | 'seasonNumber'>): { monto: number; concepto: string } {
  if (s.mode === 'carrera' && s.seasonNumber === 1) {
    return { monto: BALANCE.carrera.canchaPrimeraTemporada, concepto: 'Alquiler de cancha (el galpón del barrio)' };
  }
  return { monto: BALANCE.economy.courtRentWeekly, concepto: 'Alquiler de cancha' };
}

/** Cancha y árbitros: los gastos fijos de cada fecha (sin DT ni segundo equipo). */
export function gastosFijosDeLaFecha(s: Pick<GameState, 'mode' | 'seasonNumber'>): number {
  return alquilerDeCancha(s).monto + BALANCE.economy.refereeWeekly;
}

/** "1 jugador" / "N jugadores": en una Carrera corta se cobra a uno solo. */
const plantelTxt = (n: number) => `${n} jugador${n === 1 ? '' : 'es'}`;

/** Quiénes ponen plata esta semana: "11 jugadores", o "10 jugadores y 1 con media beca". */
function cuotasTxt(active: Player[]): string {
  const entera = active.filter((p) => p.feeStatus === 'pagada').length;
  const media = active.filter((p) => p.feeStatus === 'beca_parcial').length;
  if (media === 0) return plantelTxt(entera);
  if (entera === 0) return `${media} con media beca`;
  return `${plantelTxt(entera)} y ${media} con media beca`;
}

/** Estimación de ingresos/gastos semanales para mostrar en Finanzas. */
export function weeklyEstimate(state: GameState): { income: { concept: string; amount: number }[]; expenses: { concept: string; amount: number }[] } {
  const active = state.players.filter((p) => !p.leftClub);
  const fees = active.reduce((sum, p) => sum + weeklyFee(p), 0);
  const income: { concept: string; amount: number }[] = [
    { concept: `Cuotas (${cuotasTxt(active)})`, amount: fees },
  ];
  // El que se está poniendo al día paga cada semana (dic 2026): la cuota y lo
  // atrasado que toca. Es seguro, como las cuotas: la cuenta lo ve venir.
  for (const p of active) {
    const pone = pagoDelQueSeEstaPoniendoAlDia(p);
    if (pone > 0) income.push({ concept: `${p.name} se está poniendo al día (debe ${p.weeksUnpaid === 1 ? '1 semana' : `${p.weeksUnpaid} semanas`})`, amount: pone });
  }
  if (state.sponsor) {
    income.push({ concept: `${state.sponsor.name} (${state.sponsor.weeksLeft} sem. · pide ${condicionTexto(state.sponsor)})`, amount: state.sponsor.weekly });
  } else if (state.sponsorWeeks > 0) {
    income.push({ concept: `Sponsor (${state.sponsorWeeks} sem. restantes)`, amount: BALANCE.economy.sponsorWeekly });
  }
  const cancha = alquilerDeCancha(state);
  const expenses = [
    { concept: cancha.concepto, amount: -cancha.monto },
    { concept: 'Árbitros y planilla', amount: -BALANCE.economy.refereeWeekly },
  ];
  // El sueldo del DT es un gasto fijo más: sin él, Finanzas decía "+$10" de
  // balance con un DT de $48 por semana, y el radar del tablero avisaba con
  // otra cuenta.
  if (state.coach && state.coach.weeklyWage > 0) {
    expenses.push({ concept: `Sueldo del DT (${state.coach.name})`, amount: -state.coach.weeklyWage });
  }
  // El segundo equipo también es un gasto fijo mientras juega su torneo
  // (secondTeamWeeklyTick lo cobra cada semana, antes que la economía):
  // sin él, Finanzas decía "+$100" con el equipo costando $40, y el radar
  // del tablero calculaba el rojo con la misma cuenta corta.
  if (state.secondTeam && !state.secondTeam.finished) {
    const E = BALANCE.expansion;
    expenses.push({ concept: `Segundo equipo: cancha y árbitros (neto de cantina)`, amount: -(E.weeklyUpkeep - E.canteenIncome) });
  }
  // Lo que ya elegiste en La semana y todavía no se pagó (dic 2026): se cobra
  // al pasar lista, y hasta entonces la cuenta decía que la semana cerraba
  // arriba con el asado de $110 tildado y la caja justa. Después de pasar
  // lista ya está descontado de la caja, así que sólo cuenta en la planificación.
  if (state.phase === 'planning') {
    for (const id of state.actionsChosen) {
      const a = ACTIONS.find((x) => x.id === id);
      const cost = costoDeLaAccion(state, id);
      if (a && cost) expenses.push({ concept: `${a.name} (elegida esta semana)`, amount: -cost });
    }
  }
  // La multa por planilla con seis se cobra al arrancar el partido (match.ts):
  // hasta entonces es un gasto de esta semana que la caja tiene que ver venir
  // (dic 2026: el radar y el aviso de caja justa no la contaban).
  if (state.phase === 'planning' || state.phase === 'callUp' || state.phase === 'lineup') {
    const multa = multaConSeisDeLaFecha(state);
    if (multa > 0) expenses.push({ concept: 'Multa de la liga: planilla con seis o menos (si se juega así)', amount: -multa });
  }
  const debt = state.inscriptionDebt;
  if (debt && debt.remaining > 0) {
    expenses.push({
      concept: `Cuota del fiado de la inscripción (debés $${debt.remaining})`,
      amount: -Math.min(BALANCE.economy.debtInstallment, debt.remaining),
    });
  }
  return { income, expenses };
}

/**
 * Cómo cierra la caja esta semana si pasa lo previsto: lo que hay, más las
 * cuotas y el sponsor, menos los gastos fijos. Es la misma cuenta que el
 * "balance semanal estimado" de Finanzas, sumada a la caja. Las cuotas se
 * cobran antes de pagar la cancha (ver applyWeeklyEconomy), así que es esto,
 * y no "la caja contra los gastos fijos", lo que dice si hay peligro.
 */
export function projectedWeekClose(state: GameState): { close: number; income: number; expenses: number; deuda: number } {
  const est = weeklyEstimate(state);
  const income = est.income.reduce((t, i) => t + i.amount, 0);
  // La cuota del fiado no es un gasto como la cancha: el motor la cobra sólo
  // si la caja llega después de los gastos fijos, y si no la deja impaga (con
  // presión, no con descubierto). Contarla siempre hacía decir al radar
  // "cierra en rojo ($270 contra $316)" en una Carrera que cerraba en $25
  // con el fiado sin pagar: la proyección sigue la misma regla que el cobro.
  const fiado = est.expenses.find((e) => e.concept.startsWith('Cuota del fiado'));
  const fijos = -est.expenses.filter((e) => e !== fiado).reduce((t, e) => t + e.amount, 0);
  // Con la sanción del fiado encima, antes del partido la liga se cobra lo
  // atrasado si la caja llega (match.ts): la proyección lo descontaba sólo
  // como la cuota de $80 y prometía cerrar arriba una semana que cerraba en
  // rojo (dic 2026).
  const debt = state.inscriptionDebt;
  const atrasado =
    debt?.sanctionPending && state.week <= state.seasonLength
      ? Math.min(debt.remaining, BALANCE.economy.debtInstallment * Math.max(1, debt.missedWeeks))
      : 0;
  const sobreLaHora = atrasado > 0 && state.club.money >= atrasado ? atrasado : 0;
  const antesDelFiado = state.club.money - sobreLaHora + income - fijos;
  const cuotaFiado = fiado && antesDelFiado >= -fiado.amount ? -fiado.amount : 0;
  const expenses = fijos + cuotaFiado + sobreLaHora;
  // `deuda`: lo que de esos gastos es devolver el fiado (no se pierde: baja la deuda).
  return { close: antesDelFiado - cuotaFiado, income, expenses, deuda: cuotaFiado + sobreLaHora };
}

/** Lo que falta devolver del fiado de la inscripción ($0 si no hay). */
export function fiadoPendiente(s: Pick<GameState, 'inscriptionDebt'>): number {
  const d = s.inscriptionDebt;
  return d && d.remaining > 0 ? d.remaining : 0;
}

/**
 * La caja de verdad (dic 2026): lo que hay menos lo que falta devolver del
 * fiado. El cierre de la temporada mira esto: el verano se cobra el fiado
 * (startPreseason), así que "$400 en caja" con $160 fiados son $240.
 */
export function cajaNeta(s: Pick<GameState, 'club' | 'inscriptionDebt'>): number {
  return s.club.money - fiadoPendiente(s);
}

/**
 * El renglón del libro cuando un moroso paga solo. Paga como mucho
 * `morosoPagaMaxSemanas` de lo atrasado por semana, y lo que falta lo sigue
 * debiendo (dic 2026, decidido por delegación de Gabi: antes se le perdonaba el resto). Si
 * todavía debe, también pone la cuota de esa semana: el que se está poniendo
 * al día no suma deuda nueva.
 */
export function textoMorosoPaga(nombre: string, pagadas: number, debia: number, yaVenia = false): string {
  if (pagadas >= debia) return `${nombre} se puso al día con la cuota`;
  const quedan = debia - pagadas;
  const cuantas = pagadas === 1 ? 'una' : String(pagadas);
  return `${nombre} ${yaVenia ? 'sigue poniéndose al día' : 'empezó a ponerse al día'}: pagó la cuota de la semana y ${cuantas} de las ${debia} que debía (le ${quedan === 1 ? 'queda una' : `quedan ${quedan}`})`;
}

/** Lo que pone esta semana el que se está poniendo al día (la cuota y lo atrasado que toca). */
export function pagoDelQueSeEstaPoniendoAlDia(p: Player): number {
  if (p.feeStatus !== 'pendiente' || !p.saldandoCuotas || p.weeksUnpaid < 1) return 0;
  return BALANCE.economy.feeWeekly * (Math.min(p.weeksUnpaid, BALANCE.economy.morosoPagaMaxSemanas) + 1);
}

/**
 * Aplica la economía de la semana que termina: cobra cuotas, paga gastos fijos,
 * procesa sponsor y morosidad. Muta el estado recibido (ya clonado).
 */
export function applyWeeklyEconomy(s: GameState, rng: Rng): void {
  const active = s.players.filter((p) => !p.leftClub);
  const E = BALANCE.economy;
  const D = BALANCE.absenceDifficulty[s.absenceDifficulty ?? 'medio'];

  // Algunos jugadores dejan de pagar según compromiso. Y algunos morosos se
  // ponen al día solos (cobraron, les dio vergüenza): desde esa semana pagan
  // la cuota y hasta `morosoPagaMaxSemanas` de lo atrasado por semana, hasta
  // saldarlo. Lo que falta lo siguen debiendo (dic 2026, decidido por delegación de Gabi:
  // antes pagaban una y el resto se les perdonaba).
  for (const p of active) {
    let pagoEstaSemana = false;
    if (p.feeStatus === 'pagada') {
      const skipChance = p.commitment < 45 ? 0.3 : p.commitment < 65 ? 0.12 : 0.03;
      if (rng.chance(skipChance)) {
        p.feeStatus = 'pendiente';
        p.weeksUnpaid = 0;
        delete p.saldandoCuotas;
      }
    } else if (p.feeStatus === 'pendiente' && p.weeksUnpaid >= 1 && (p.saldandoCuotas || rng.chance(E.morosoPagaSolo))) {
      const yaVenia = !!p.saldandoCuotas;
      const debia = p.weeksUnpaid;
      const semanas = Math.min(debia, E.morosoPagaMaxSemanas);
      p.weeksUnpaid = debia - semanas;
      let pone = E.feeWeekly * semanas;
      if (p.weeksUnpaid > 0) {
        // Sigue debiendo: pone también la de esta semana, y la que viene sigue.
        pone += E.feeWeekly;
        pagoEstaSemana = true;
        p.saldandoCuotas = true;
      } else {
        // Al día: la de esta semana entra con las cuotas, como la de todos.
        p.feeStatus = 'pagada';
        delete p.saldandoCuotas;
      }
      s.club.money += pone;
      s.ledger.push({ week: s.week, concept: textoMorosoPaga(p.name, semanas, debia, yaVenia), amount: pone });
    }
    if (p.feeStatus === 'pendiente' && !pagoEstaSemana) p.weeksUnpaid += 1;
    // La ficha de conducta: pagó en fecha o debe (los becados no juegan esto).
    if (p.feeStatus === 'pagada' || pagoEstaSemana) recordFee(p, true);
    else if (p.feeStatus === 'pendiente') recordFee(p, false);
  }

  const payers = active.filter((p) => weeklyFee(p) > 0);
  const feeIncome = payers.reduce((sum, p) => sum + weeklyFee(p), 0);
  if (feeIncome > 0) {
    s.club.money += feeIncome;
    // El mismo texto que la cuenta prevista de Finanzas: decía "Cuotas (9
    // jugadores y 1 con media beca)" arriba y "Cuotas (10 jugadores)" en el libro.
    s.ledger.push({ week: s.week, concept: `Cuotas (${cuotasTxt(payers)})`, amount: feeIncome });
  }

  if (s.sponsor) {
    semanaDelSponsor(s);
  } else if (s.sponsorWeeks > 0) {
    // La pizzería de siempre, de los saves de antes del contrato con condiciones.
    s.club.money += BALANCE.economy.sponsorWeekly;
    s.ledger.push({ week: s.week, concept: 'Aporte del sponsor', amount: BALANCE.economy.sponsorWeekly });
    s.sponsorWeeks -= 1;
    if (s.sponsorWeeks === 0) {
      s.news.unshift({ week: s.week, text: 'Terminó el contrato con el sponsor.', tone: 'neutral' });
    }
  }

  const cancha = alquilerDeCancha(s);
  s.club.money -= cancha.monto;
  s.ledger.push({ week: s.week, concept: cancha.concepto, amount: -cancha.monto });
  s.club.money -= BALANCE.economy.refereeWeekly;
  s.ledger.push({ week: s.week, concept: 'Árbitros y planilla', amount: -BALANCE.economy.refereeWeekly });

  if (s.coach && s.coach.weeklyWage > 0) {
    s.club.money -= s.coach.weeklyWage;
    s.ledger.push({ week: s.week, concept: `Sueldo del DT (${s.coach.name})`, amount: -s.coach.weeklyWage });
  }

  // El fiado de la inscripción: la liga pasa a cobrar su cuota semanal. Si la
  // caja no llega, no hay descubierto — hay presión: prestigio que se va, y a
  // la tercera semana impaga la liga no te habilita la fecha (ver match.ts).
  const debt = s.inscriptionDebt;
  if (debt && debt.remaining > 0) {
    const cuota = Math.min(BALANCE.economy.debtInstallment, debt.remaining);
    if (s.club.money >= cuota) {
      s.club.money -= cuota;
      debt.remaining -= cuota;
      debt.missedWeeks = 0;
      debt.sanctionPending = false;
      s.ledger.push({ week: s.week, concept: `Cuota del fiado de la inscripción (${debt.leagueName})`, amount: -cuota });
      if (debt.remaining <= 0) {
        s.club.socialPrestige = clamp(s.club.socialPrestige + 2);
        s.news.unshift({
          week: s.week,
          text: `El club saldó el fiado de la inscripción con la ${debt.leagueName}. Deuda cero: en la liga lo tomaron nota.`,
          tone: 'good',
        });
      }
    } else {
      debt.missedWeeks += 1;
      s.club.socialPrestige = clamp(s.club.socialPrestige - BALANCE.debt.missPrestigeHit);
      if (debt.missedWeeks >= BALANCE.debt.weeksForSanction && !debt.sanctioned) {
        debt.sanctionPending = true;
        s.news.unshift({
          week: s.week,
          text: `La ${debt.leagueName} se cansó de esperar el fiado: si antes del próximo partido no te ponés al día, no te habilitan la fecha y los puntos se pierden en la mesa.`,
          tone: 'bad',
        });
      } else {
        s.news.unshift({
          week: s.week,
          text:
            debt.missedWeeks === 1
              ? `No hubo caja para la cuota del fiado: el tesorero de la ${debt.leagueName} te cruzó en la cancha y "te lo recordó".`
              : `Van ${debt.missedWeeks} semanas sin pagar el fiado de la inscripción: en la ${debt.leagueName} ya lo comentan en voz alta.`,
          tone: 'bad',
        });
      }
    }
  }

  // Imprevistos: la infraestructura del club también juega su partido. Si no
  // hay caja, se arregla con alambre: no cuesta plata, cuesta organización
  // (y en algún momento se paga de otra manera).
  if (rng.chance(E.mishapChance * D.mishap)) {
    const amount = rng.int(E.mishapMin, E.mishapMax);
    const mishap = rng.pick(MISHAPS);
    if (s.club.money - amount < E.alambreColchon) {
      s.club.organization = clamp(s.club.organization - E.alambreOrganizacion);
      s.news.unshift({ week: s.week, text: `${mishap}. No había caja: se arregló con alambre y buena voluntad. El club se desordena un poco.`, tone: 'neutral' });
    } else {
      s.club.money -= amount;
      s.ledger.push({ week: s.week, concept: mishap, amount: -amount });
      s.news.unshift({ week: s.week, text: `${mishap}: se fueron $${amount} de la caja.`, tone: 'bad' });
    }
  }

  // Los cumplidores se molestan si sienten que bancan a los demás.
  const freeRiders = active.filter((p) => p.feeStatus === 'pendiente' || p.feeStatus === 'beca_total').length;
  if (freeRiders >= 4) {
    const cumplidores = active.filter((p) => p.personality === 'cumplidor' || p.personality === 'competitivo');
    for (const p of cumplidores) p.motivation = clamp(p.motivation - 3);
    if (cumplidores.length > 0 && rng.chance(0.5)) {
      s.news.unshift({
        week: s.week,
        text: 'Los que pagan al día murmuran: sienten que financian a los que no pagan.',
        tone: 'bad',
      });
    }
  }

  s.club.money = Math.round(s.club.money);
}
