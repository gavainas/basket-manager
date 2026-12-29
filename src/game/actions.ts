import { addPairBonus, asadoSummary, invitadosDe, resolveAsado } from './asado';
import { BALANCE, clamp } from './balance';
import { coachBoostsTraining } from './coach';
import { createRecruit } from '../data/recruits';
import { pickByFragility } from './injuries';
import { bumpGrievance, sootheGrievance, upsetPlayers } from './mood';
import { apodoOApellido, listaY, nombresEnUso } from './nombres';
import { affinity, pairKey, RIVALRY_THRESHOLD } from './relations';
import { plantelCompleto } from './plantel';
import { noEntrena } from './promises';
import { worstPair } from './socialMap';
import { condicionTexto, fraseDe, ofrecerSponsor } from './sponsors';
import { logClubEvent, logPlayerEvent } from './timeline';
import type { GameState, GrievanceCause, Player } from './types';
import type { Rng } from './rng';

export interface ActionAvailability {
  ok: boolean;
  reason?: string;
  /** Por qué no, con nombres, cuando el motivo corto se puede leer como contradicción (va debajo, en el renglón de "a quién"). */
  detalle?: string;
}

export interface ActionDef {
  id: string;
  name: string;
  description: string;
  costLabel: string;
  /**
   * Lo que sale de la caja al hacerla (dic 2026), para que La semana descuente
   * lo ya elegido: dos acciones que por separado entraban y juntas no, la
   * segunda terminaba en "ya no se pudo realizar" recién al pasar lista.
   */
  cost?: number;
  oncePerSeason?: boolean;
  available: (state: GameState) => ActionAvailability;
  /**
   * A quién le toca, si la acción elige a alguien sola (nov 2026): la beca,
   * la charla, la mesa y la gorra deciden el destinatario con una regla fija,
   * y el manager la elegía sin saber a quién iba a becar o con quién se iba a
   * sentar. Es la misma regla que usa `apply`.
   */
  objetivo?: (state: GameState) => string | undefined;
  /** Muta el estado (ya clonado) y devuelve el texto del resultado. */
  apply: (state: GameState, rng: Rng) => string;
}

const A = BALANCE.actions;

/** Lo que anota la ficha del que se resiente en el entrenamiento extra (la UI lo busca por este texto). */
export const ENTRENAMIENTO_LESION = 'Se resintió en el entrenamiento: una semana afuera.';

/** Si el jugador se resintió en el entrenamiento de esta misma semana. */
export function lesionDeEntrenamiento(state: Pick<GameState, 'seasonNumber' | 'week'>, p: Player): boolean {
  return p.timeline.some(
    (e) => e.kind === 'lesion' && e.season === state.seasonNumber && e.week === state.week && e.text === ENTRENAMIENTO_LESION
  );
}

/** A quién beca "Becar a un jugador importante": la figura, con el mercenario y el que debe un poco adelante. */
function aBecar(s: GameState): Player | undefined {
  const candidates = actives(s).filter((p) => p.feeStatus !== 'beca_total');
  const prio = (p: Player) => p.technique + (p.personality === 'mercenario' ? 15 : 0) + (p.feeStatus === 'pendiente' ? 8 : 0);
  return [...candidates].sort((a, b) => prio(b) - prio(a))[0];
}

/** Cómo se nombra el tema en la charla del manager. */
/**
 * Lo que queda pendiente después de una charla que bajó la espuma sin cerrar el
 * tema (dic 2026: "por el tema de la cuota… te va a mirar la pizarra en el
 * próximo partido" mezclaba la plata con los minutos).
 */
const CAUSE_PENDIENTE: Record<GrievanceCause, string> = {
  minutos: 'te va a mirar la pizarra en el próximo partido',
  promesa: 'va a estar atento a que se cumpla',
  plata: 'lo de la cuota no quedó cerrado',
  trato: 'todavía le queda algo atragantado',
  grupo: 'va a mirar cómo lo tratan los demás esta semana',
  proyecto: 'va a mirar cómo le va al equipo',
};

const CAUSE_TALK: Record<GrievanceCause, string> = {
  minutos: 'los minutos',
  promesa: 'la promesa que le quedaste debiendo',
  plata: 'el tema de la cuota',
  trato: 'cómo se manejó lo suyo',
  grupo: 'cómo se siente en el grupo',
  proyecto: 'el nivel de la liga en la que estamos jugando',
};

function actives(s: GameState): Player[] {
  return s.players.filter((p) => !p.leftClub);
}

function needMoney(s: GameState, cost: number): ActionAvailability {
  return s.club.money >= cost ? { ok: true } : { ok: false, reason: `Necesitás $${cost}` };
}

function spend(s: GameState, concept: string, amount: number): void {
  s.club.money -= amount;
  s.ledger.push({ week: s.week, concept, amount: -amount });
}

function earn(s: GameState, concept: string, amount: number): void {
  s.club.money += amount;
  s.ledger.push({ week: s.week, concept, amount });
}

export const ACTIONS: ActionDef[] = [
  {
    id: 'training',
    name: 'Organizar entrenamiento',
    description: 'Un entrenamiento extra en la semana. Mejora el físico y el orden, con leve riesgo de lesión.',
    costLabel: `Cuesta $${A.training.cost}`,
    cost: A.training.cost,
    // Entrenar y descansar se excluyen (dic 2026): "semana liviana sin
    // entrenamientos" se podía elegir junto al entrenamiento y sumaba los dos.
    available: (s) =>
      s.actionsChosen.includes('rest') ? { ok: false, reason: 'Elegiste descansar: es semana liviana' } : needMoney(s, A.training.cost),
    apply: (s, rng) => {
      spend(s, 'Alquiler para entrenamiento', A.training.cost);
      s.club.organization = clamp(s.club.organization + 3);
      const T = A.training;
      const improved: Player[] = [];
      const skipped: string[] = [];
      const attendees: Player[] = [];
      const arreglados: string[] = [];
      for (const p of actives(s)) {
        if (p.status === 'lesionado') continue;
        // El que arregló no entrenar no viene, y no es un faltazo: es lo pactado.
        if (noEntrena(s, p.id)) {
          arreglados.push(p.name);
          continue;
        }
        // Asistencia: los informales y los de poco compromiso faltan seguido.
        const skipChance =
          p.personality === 'talentoso_informal'
            ? T.skipChanceInformal
            : p.commitment < T.lowCommitmentThreshold
              ? T.skipChanceLowCommitment
              : 0;
        if (skipChance > 0 && rng.chance(skipChance)) {
          skipped.push(p.name);
          continue;
        }
        attendees.push(p);
        p.seasonTrainings += 1;
        p.physical = clamp(p.physical + T.physical);
        p.motivation = clamp(p.motivation + (p.personality === 'competitivo' ? 3 : 1));
        // Progresión real: jóvenes comprometidos crecen; en su plenitud, solo los muy dedicados.
        // Un DT que enseña multiplica el progreso del entrenamiento.
        const coachBonus = coachBoostsTraining(s.coach) ? 1.5 : 1;
        const canGrow =
          (p.age <= 25 && p.commitment >= 50 && rng.chance(T.youngImproveChance * coachBonus)) ||
          (p.age >= 26 && p.age <= 30 && p.commitment >= 70 && rng.chance(T.primeImproveChance * coachBonus));
        if (canGrow && p.technique < 90) {
          p.technique += 1;
          p.techniqueGain += 1;
          improved.push(p);
          // La mejora se ve: queda en su ficha (P0-17). La técnica no tiene
          // número en la UI, así que se cuenta con palabras.
          logPlayerEvent(p, s.seasonNumber, s.week, 'hito', 'Mejoró la técnica en el entrenamiento.');
          // Cada 2 puntos ganados, el salto se nota también en la valoración visible.
          if (p.techniqueGain % 2 === 0) {
            p.visibleRating += 1;
            s.news.unshift({
              week: s.week,
              text: `${p.name} está dando un salto: se lo ve mejor que a principio de temporada.`,
              tone: 'good',
            });
          }
        }
      }
      const absent =
        (skipped.length === 0 ? '' : skipped.length === 1 ? ` Faltó ${skipped[0]}.` : ` Faltaron ${listaY(skipped)}.`) +
        (arreglados.length === 0
          ? ''
          : ` ${listaY(arreglados)} no ${arreglados.length === 1 ? 'vino' : 'vinieron'}, como ${arreglados.length === 1 ? 'arregló' : 'arreglaron'} al firmar.`);
      // Quién mejoró, con nombre: antes era "algún joven mostró progresos" y
      // el entrenamiento no tenía respuesta a la vista.
      const mejoras =
        improved.length === 0
          ? ''
          : improved.length === 1
            ? ` ${improved[0].name} se vio mejor con la pelota: mejoró su técnica.`
            : ` ${listaY(improved.map((p) => p.name))} se vieron mejor con la pelota: mejoraron su técnica.`;
      if (attendees.length > 0 && rng.chance(A.training.injuryChance)) {
        // El que se resiente no es al azar: los cuerpos frágiles pagan primero.
        const injured = pickByFragility(attendees, rng);
        injured.status = 'lesionado';
        injured.injuryWeeks = 1;
        // Queda en la ficha, como la lesión del partido (dic 2026: no quedaba en
        // ningún lado del jugador, y la Convocatoria y el Tablero decían que
        // "sigue" lesionado uno que se había roto esa misma semana).
        logPlayerEvent(injured, s.seasonNumber, s.week, 'lesion', ENTRENAMIENTO_LESION);
        s.news.unshift({ week: s.week, text: `${injured.name} se resintió en el entrenamiento. Una semana afuera.`, tone: 'bad' });
        return `Buen entrenamiento, pero ${injured.name} terminó tocado (1 semana afuera).${mejoras}${absent}`;
      }
      return improved.length > 0
        ? `Entrenamiento intenso: el plantel mejoró el físico.${mejoras}${absent}`
        : `Entrenamiento intenso: el plantel mejoró su estado físico y el club se ve más ordenado.${absent}`;
    },
  },
  {
    id: 'asado',
    name: 'Organizar asado',
    description:
      'Convocás al plantel a un asado: cada uno confirma según su momento. Si va la mayoría, el grupo sale otro; si van cuatro, es un papelón.',
    costLabel: `Cuesta $${A.asado.cost}, vaya quien vaya`,
    cost: A.asado.cost,
    // Con una apuesta ganada en el bolsillo, este asado lo paga el rival.
    available: (s) => (s.asadoBetPrize ? { ok: true } : needMoney(s, A.asado.cost)),
    apply: (s, rng) => {
      const prize = s.asadoBetPrize;
      if (prize) {
        s.asadoBetPrize = null;
        const report = resolveAsado(s, rng);
        return `Lo pagó ${prize.rivalName}: la apuesta es la apuesta. ${asadoSummary(report, invitadosDe(report))}`;
      }
      spend(s, 'Asado del plantel', A.asado.cost);
      const report = resolveAsado(s, rng);
      return asadoSummary(report, invitadosDe(report));
    },
  },
  {
    id: 'raffle',
    name: 'Hacer una rifa',
    description: 'Organizar una rifa en el barrio. Recauda según el prestigio social del club; si le vendés otra enseguida, el barrio se cansa.',
    costLabel: `Cuesta $${A.raffle.cost} (recauda según prestigio)`,
    cost: A.raffle.cost,
    available: (s) => needMoney(s, A.raffle.cost),
    apply: (s, rng) => {
      spend(s, 'Premios y papelería de la rifa', A.raffle.cost);
      let income = rng.int(A.raffle.incomeMin, A.raffle.incomeMax);
      income = Math.round(income * (0.7 + (s.club.socialPrestige / 100) * 0.6));
      // La rifa con historia: el barrio compró la anterior hace poco.
      const cansado = s.ultimaRifa !== undefined && s.week - s.ultimaRifa < A.raffle.fatigaSemanas;
      if (cansado) income = Math.round(income * A.raffle.fatigaFactor);
      s.ultimaRifa = s.week;
      if (s.club.organization < 40 && rng.chance(0.4)) {
        income = Math.round(income / 2);
        earn(s, 'Rifa (mal organizada)', income);
        s.club.socialPrestige = clamp(s.club.socialPrestige - 2);
        return `La rifa fue un caos: números repetidos y quejas. Se recaudaron solo $${income}.`;
      }
      earn(s, 'Recaudación de la rifa', income);
      if (cansado) {
        return `La rifa recaudó $${income}. "¿Otra vez?", te dijeron en la panadería: el barrio compró la anterior hace nada.`;
      }
      s.club.socialPrestige = clamp(s.club.socialPrestige + 1);
      // Lo que dejó, contra lo que costó armarla (dic 2026: "El barrio
      // respondió" salía igual con $44 recaudados que con $165).
      if (income < A.raffle.cost) {
        return `La rifa recaudó $${income}: no cubrió ni los $${A.raffle.cost} que costó armarla. En el barrio compraron pocos.`;
      }
      if (income < A.raffle.cost * 2) {
        return `La rifa recaudó $${income}: después de los $${A.raffle.cost} de números y premios, quedó poco. El barrio compró, pero sin ganas.`;
      }
      return `La rifa recaudó $${income}. El barrio respondió.`;
    },
  },
  {
    id: 'sponsor',
    name: 'Buscar sponsor',
    description: 'Golpear puertas de comercios de la zona. El que acepte pone plata por semana y pide algo a cambio: cumplilo y renueva.',
    costLabel: 'Gratis (éxito según prestigio)',
    available: (s) =>
      s.sponsor || s.sponsorWeeks > 0 ? { ok: false, reason: 'Ya tenés un sponsor activo' } : { ok: true },
    apply: (s, rng) => {
      const D = BALANCE.absenceDifficulty[s.absenceDifficulty ?? 'medio'];
      const chance = A.sponsorSearch.baseChance + (s.club.sportPrestige + s.club.socialPrestige) * A.sponsorSearch.prestigeFactor + D.sponsorChance;
      if (rng.chance(chance)) {
        const c = ofrecerSponsor(s, rng);
        s.sponsor = c;
        s.sponsorWeeks = c.weeksLeft;
        s.news.unshift({ week: s.week, text: `${c.name} auspicia al club: $${c.weekly} por semana durante ${c.weeksTotal}. Pide ${condicionTexto(c)}.`, tone: 'good' });
        return `¡Conseguimos sponsor! ${c.name} pone $${c.weekly} por semana durante ${c.weeksTotal} semanas. ${fraseDe(c.id)} Pide ${condicionTexto(c)}: si cumplís, renueva y sube el aporte.`;
      }
      return 'Recorrimos varios comercios pero nadie se animó a poner plata. Quizás con más prestigio…';
    },
  },
  {
    id: 'talk',
    name: 'Hablar con un jugador molesto',
    description: 'Sentarse a charlar con el jugador más caliente del plantel para bajar la espuma.',
    costLabel: 'Gratis (puede salir mal)',
    // Mira la misma lista que el informe del partido y el radar: si alguien
    // quedó caliente el sábado, el lunes está acá.
    available: (s) => {
      if (upsetPlayers(s).length > 0) return { ok: true };
      // La bronca de nivel 1 es una anotación, no un molesto (auditoría §10),
      // pero el informe de la noche dice "masticando bronca por sus minutos" y
      // acá se leía "No hay jugadores molestos" (dic 2026). Se dice quiénes y
      // cuándo la charla pasa a tener sentido.
      const tibios = actives(s).filter((p) => (p.grievance?.level ?? 0) === 1);
      if (tibios.length === 0) return { ok: false, reason: 'No hay jugadores molestos' };
      const nombres = tibios.slice(0, 2).map((p) => p.name);
      const quienes = tibios.length > 2 ? `${nombres.join(', ')} y ${tibios.length - 2 === 1 ? 'otro' : `otros ${tibios.length - 2}`}` : listaY(nombres);
      const varios = tibios.length > 1;
      return {
        ok: false,
        reason: 'Nadie caliente todavía',
        detalle: `${quienes} ${varios ? 'mastican' : 'mastica'} bronca, todavía tibia: si lo que le${varios ? 's' : ''} molesta se repite, se calienta${varios ? 'n' : ''} y ahí la charla sirve.`,
      };
    },
    objetivo: (s) => {
      const target = upsetPlayers(s)[0];
      if (!target) return undefined;
      return target.grievance ? `Con ${target.name}, por ${CAUSE_TALK[target.grievance.cause]}` : `Con ${target.name}`;
    },
    apply: (s, rng) => {
      const target = upsetPlayers(s)[0];
      const g = target.grievance;
      // Con la bronca vieja y encima ya hablada, la charla sola no alcanza.
      const failChance = A.talk.failChance + (g ? (g.level - 1) * 0.08 + (g.attended ?? 0) * 0.1 : 0);
      if (rng.chance(Math.min(0.7, failChance))) {
        target.motivation = clamp(target.motivation - 5);
        if (g) bumpGrievance(s, target, g.cause, { note: `Otra charla que no cambió nada. Ya no cree en las palabras.` });
        return g && (g.attended ?? 0) > 0
          ? `${target.name} te escuchó con media sonrisa: "Esto ya me lo dijiste". Las palabras se le gastaron.`
          : `La charla con ${target.name} terminó mal: sintió que eran excusas y quedó peor.`;
      }
      target.motivation = clamp(target.motivation + A.talk.motivationBoost);
      // La charla baja la espuma, no cura: el lesionado con bronca sigue en la
      // enfermería (dic 2026: salía 'disponible' con semanas de lesión encima).
      if (target.status === 'molesto' || target.status === 'al_borde') target.status = 'disponible';
      target.weeksUpset = 0;
      if (g) {
        sootheGrievance(s, target, 'charla');
        return target.grievance
          ? `Larga charla con ${target.name} por ${CAUSE_TALK[g.cause]}. Bajó la espuma, pero ${CAUSE_PENDIENTE[g.cause]}.`
          : `Larga charla con ${target.name} por ${CAUSE_TALK[g.cause]}. Quedaron a mano.`;
      }
      return `Larga charla con ${target.name}. Se fue más tranquilo y con ganas de volver a jugar.`;
    },
  },
  {
    id: 'mediate',
    name: 'Sentar a los dos que no se bancan',
    description:
      // "Si sale bien" (dic 2026): la mediación los saca del roce con margen, y
      // desde el 29/12 el roce resta en el quinteto (`paresDelQuinteto`).
      'Juntar en una mesa a la pareja con roce del vestuario antes de que estalle. Sale mejor con el club organizado. Si sale bien, juntos en el quinteto dejan de restar; si sale mal, alguno se levanta peor.',
    costLabel: 'Gratis (puede salir mal)',
    // La misma pareja que el vestuario marca con "no se bancan", la que avisa el
    // radar y sobre la que cae "Se fueron a las manos" (sep 2026, decidido por
    // Gabi): hasta ahora el manager sólo podía esperar a que estallara.
    available: (s) => (worstPair(s) ? { ok: true } : { ok: false, reason: 'No hay dos que no se banquen' }),
    objetivo: (s) => {
      const par = worstPair(s);
      return par ? `${listaY([par[0].name, par[1].name])}` : undefined;
    },
    apply: (s, rng) => {
      const M = A.mediate;
      const [a, b] = worstPair(s)!;
      const week = Math.min(s.week, s.seasonLength);
      // La chance de la mediación de la discusión del vestuario.
      if (rng.chance(M.baseChance + s.club.organization / 200)) {
        // Lo vivido entre los dos sube hasta que el roce deje de serlo: lo
        // que haga falta para pasar el umbral con margen, y nunca menos que
        // el empujón mínimo.
        const key = pairKey(a.id, b.id);
        const actual = s.affinityBonus?.[key] ?? 0;
        const sinNada = affinity(a, b, { ...(s.affinityBonus ?? {}), [key]: 0 });
        const necesario = RIVALRY_THRESHOLD + M.margenSobreRoce - sinNada;
        addPairBonus(s, a.id, b.id, Math.max(M.minBonus, necesario - actual), M.capBonus);
        for (const p of [a, b]) {
          p.social = clamp(p.social + 2);
          if (p.grievance?.cause === 'grupo') sootheGrievance(s, p, 'hechos');
          logPlayerEvent(p, s.seasonNumber, week, 'social', `Se sentó con ${p === a ? b.name : a.name}, con el manager en el medio: se dijeron lo que tenían que decirse.`);
        }
        s.club.socialClimate = clamp(s.club.socialClimate + M.climateGain);
        const cerrado = affinity(a, b, s.affinityBonus) > RIVALRY_THRESHOLD;
        s.news.unshift({
          week,
          text: cerrado
            ? `${listaY([a.name, b.name])} se sentaron a hablar con vos en el medio y terminaron pidiendo dos birras. El vestuario lo notó.`
            : `${listaY([a.name, b.name])} se sentaron a hablar con vos en el medio. No son amigos, pero ya no se miran de reojo.`,
          tone: 'good',
        });
        return cerrado
          ? `Los sentaste a ${listaY([a.name, b.name])} en la cantina. Se dijeron lo que tenían que decirse, se dieron la mano y pidieron dos birras: el roce dejó de serlo.`
          : `Los sentaste a ${listaY([a.name, b.name])} en la cantina. Se dijeron lo que tenían que decirse y se dieron la mano; amigos no van a ser, pero el vestuario respira.`;
      }
      addPairBonus(s, a.id, b.id, M.failPairHit);
      s.club.socialClimate = clamp(s.club.socialClimate + M.climateHit);
      const peor = rng.pick([a, b]);
      const otro = peor === a ? b : a;
      peor.motivation = clamp(peor.motivation - 5);
      bumpGrievance(s, peor, 'grupo', { note: `Lo sentaste con ${otro.name} y se levantó de la mesa: "con ese no tengo nada que hablar".` });
      if (peor.status === 'disponible' && peor.motivation < BALANCE.weekly.lowMotivationThreshold) {
        peor.status = 'molesto';
        peor.weeksUpset = 0;
      }
      s.news.unshift({
        week,
        text: `La mesa entre ${listaY([a.name, b.name])} duró cinco minutos: ${peor.name} se levantó y se fue. En el grupo no se habló de otra cosa.`,
        tone: 'bad',
      });
      return `${listaY([a.name, b.name])} se sentaron de mala gana y ${peor.name} se levantó a los cinco minutos: "con ese no tengo nada que hablar". Quedaron peor que antes, y el grupo lo vio.`;
    },
  },
  {
    id: 'collect',
    name: 'Cobrar cuotas atrasadas',
    description: 'Pasar la gorra entre los deudores. Recupera plata pero puede caer mal.',
    costLabel: 'Gratis (puede molestar)',
    available: (s) =>
      actives(s).some((p) => p.feeStatus === 'pendiente')
        ? { ok: true }
        : { ok: false, reason: 'No hay cuotas pendientes' },
    objetivo: (s) => {
      const deben = actives(s).filter((p) => p.feeStatus === 'pendiente').map((p) => p.name);
      if (deben.length === 0) return undefined;
      return deben.length <= 3 ? `Deben: ${listaY(deben)}` : `Deben ${deben.length}: ${deben.slice(0, 2).join(', ')} y ${deben.length - 2} más`;
    },
    apply: (s, rng) => {
      const debtors = actives(s).filter((p) => p.feeStatus === 'pendiente');
      let collected = 0;
      let paidCount = 0;
      const aCuenta: string[] = [];
      const pagaron = new Set<string>();
      const conBronca: string[] = [];
      for (const p of debtors) {
        const payChance = 0.15 + (p.commitment / 100) * 0.75;
        if (rng.chance(payChance)) {
          // Pone hasta tres semanas de una vez; si debía más, lo que falta
          // sigue anotado (dic 2026: se le borraba la deuda entera).
          const pone = Math.min(Math.max(p.weeksUnpaid, 1), 3);
          collected += BALANCE.economy.feeWeekly * pone;
          paidCount += 1;
          pagaron.add(p.id);
          const resto = Math.max(0, p.weeksUnpaid - pone);
          p.weeksUnpaid = resto;
          if (resto > 0) aCuenta.push(`${p.name} puso ${pone} semanas y todavía debe ${resto === 1 ? 'una' : resto}${resto === 1 ? '' : ' semanas'}`);
          else p.feeStatus = 'pagada';
        }
        const hit = p.personality === 'mercenario' || p.personality === 'talentoso_informal' ? A.collectFees.motivationHit - 2 : A.collectFees.motivationHit;
        p.motivation = clamp(p.motivation + hit);
        if (p.motivation < BALANCE.weekly.lowMotivationThreshold && p.status === 'disponible') {
          p.status = 'molesto';
          p.weeksUpset = 0;
        }
        // Al que le pasaste la gorra y no pudo pagar le queda el mal trago:
        // apretarlo todas las semanas es una forma de romper una relación.
        if (!pagaron.has(p.id) && rng.chance(0.3)) {
          bumpGrievance(s, p, 'trato');
          conBronca.push(p.name);
        }
      }
      if (collected > 0) earn(s, `Cuotas atrasadas (${paidCount} jugador${paidCount === 1 ? '' : 'es'})`, collected);
      // Los que no pusieron, con nombre; y la bronca sólo para el que la
      // agarró (dic 2026: "Uno sigue debiendo y quedó masticando bronca" no
      // decía quién, y la bronca sale tres de cada diez veces).
      const noPusieron = debtors.filter((p) => !pagaron.has(p.id)).map((p) => p.name);
      const bronca =
        conBronca.length === 0
          ? ''
          : conBronca.length === noPusieron.length
            ? `, y ${conBronca.length === 1 ? 'quedó' : 'quedaron'} con bronca por el apriete`
            : `; ${listaY(conBronca)} ${conBronca.length === 1 ? 'quedó' : 'quedaron'} con bronca por el apriete`;
      return paidCount > 0
        ? `Se recuperaron $${collected} de ${paidCount} deudor${paidCount > 1 ? 'es' : ''}.${aCuenta.length ? ` ${aCuenta.join('; ')}.` : ''}${
            noPusieron.length > 0 ? ` ${listaY(noPusieron)} no ${noPusieron.length === 1 ? 'puso' : 'pusieron'} nada${bronca}.` : ''
          }`
        : debtors.length === 1
          ? `${debtors[0].name} no pagó: puras excusas, y encima quedó molesto por el apriete.`
          : 'Nadie pagó. Puras excusas, y encima algunos quedaron molestos por el apriete.';
    },
  },
  {
    id: 'scholarship',
    name: 'Becar a un jugador importante',
    description: 'Eximir de la cuota a la figura del equipo, por esta temporada, para retenerlo. Los cumplidores, que pagan siempre, pueden molestarse.',
    costLabel: 'Resigna su cuota semanal',
    available: (s) =>
      actives(s).some((p) => p.feeStatus !== 'beca_total')
        ? { ok: true }
        : { ok: false, reason: 'Todos ya tienen beca' },
    objetivo: (s) => {
      const star = aBecar(s);
      // El que ya tiene media beca pasa a la total: dicho, para que no parezca
      // que se le ofrece algo que ya tiene (dic 2026).
      // Y si debe cuotas, que se le perdonan (el motor las borra): becar al que
      // debía tres semanas no decía nada de la deuda (dic 2026).
      if (!star) return undefined;
      const debe = star.weeksUnpaid ?? 0;
      return `Sería para ${star.name}${star.feeStatus === 'beca_parcial' ? ': de media beca a beca total' : ''}${
        debe > 0 ? ` (debe ${debe === 1 ? 'una semana: se le perdona' : `${debe} semanas: se le perdonan`})` : ''
      }`;
    },
    apply: (s, rng) => {
      const star = aBecar(s)!;
      const teniaMedia = star.feeStatus === 'beca_parcial';
      const debia = star.weeksUnpaid ?? 0;
      star.feeStatus = 'beca_total';
      star.weeksUnpaid = 0;
      star.motivation = clamp(star.motivation + A.scholarship.motivationBoost);
      if (star.grievance?.cause === 'plata') sootheGrievance(s, star, 'hechos');
      if (star.status === 'molesto') {
        star.status = 'disponible';
        star.weeksUpset = 0;
      }
      s.club.socialClimate = clamp(s.club.socialClimate + A.scholarship.climateHit);
      const cumplidores = actives(s).filter((p) => p.personality === 'cumplidor' && p.id !== star.id);
      for (const p of cumplidores) {
        p.motivation = clamp(p.motivation - 4);
        // El que paga religiosamente y ve que otro no, se lo guarda.
        if (p.feeStatus === 'pagada' && rng.chance(0.4)) bumpGrievance(s, p, 'plata');
      }
      if (cumplidores.length > 0 && rng.chance(0.5)) {
        s.news.unshift({ week: s.week, text: `Murmullos en el grupo: "¿Así que ${apodoOApellido(star.name)} no paga y yo sí?"`, tone: 'bad' });
      }
      const perdon = debia > 0 ? ` y se le perdona${debia === 1 ? ' la semana que debía' : `n las ${debia} semanas que debía`}` : '';
      return `${star.name} ${teniaMedia ? 'pasa de media beca a beca total' : 'queda becado'}: no paga cuota por esta temporada${perdon ? `${perdon},` : ''} y está mucho más motivado. Algunos cumplidores fruncieron el ceño.`;
    },
  },
  {
    id: 'jerseys',
    name: 'Comprar camisetas nuevas',
    description: 'Juego de camisetas nuevo. Gran salto de imagen y organización. Una vez por temporada.',
    costLabel: `Cuesta $${A.jerseys.cost} (única vez)`,
    cost: A.jerseys.cost,
    oncePerSeason: true,
    available: (s) => {
      if (s.actionsUsed.includes('jerseys')) return { ok: false, reason: 'Ya se compraron esta temporada' };
      return needMoney(s, A.jerseys.cost);
    },
    apply: (s) => {
      spend(s, 'Juego de camisetas nuevas', A.jerseys.cost);
      s.club.socialPrestige = clamp(s.club.socialPrestige + A.jerseys.socialPrestige);
      s.club.organization = clamp(s.club.organization + A.jerseys.organization);
      for (const p of actives(s)) p.motivation = clamp(p.motivation + A.jerseys.motivation);
      s.news.unshift({ week: s.week, text: 'Estrenamos camisetas: el equipo parece otro.', tone: 'good' });
      return 'Camisetas nuevas para todos. El plantel se sacó fotos como si fuera la NBA.';
    },
  },
  {
    id: 'rest',
    name: 'Descansar al equipo',
    description: 'Semana liviana sin entrenamientos. Recupera físico, aunque a los competitivos no les gusta.',
    costLabel: 'Gratis',
    available: (s) =>
      s.actionsChosen.includes('training') ? { ok: false, reason: 'Ya hay entrenamiento esta semana' } : { ok: true },
    apply: (s) => {
      for (const p of actives(s)) {
        p.physical = clamp(p.physical + A.rest.physical);
        p.motivation = clamp(p.motivation + (p.personality === 'competitivo' ? -3 : A.rest.motivation));
      }
      return 'Semana de descanso: las piernas se recuperaron. Algún competitivo refunfuñó por la falta de ritmo.';
    },
  },
  {
    id: 'recruit',
    name: 'Reclutar un jugador',
    description: 'Correr la voz para sumar un jugador nuevo al plantel. No hay garantías de calidad.',
    costLabel: `Cuesta $${A.recruit.cost}`,
    cost: A.recruit.cost,
    available: (s) => {
      const lleno = plantelCompleto(s);
      if (lleno) return { ok: false, reason: lleno };
      return needMoney(s, A.recruit.cost);
    },
    apply: (s, rng) => {
      spend(s, 'Gestiones para reclutar', A.recruit.cost);
      if (rng.chance(A.recruit.failChance)) {
        return 'Preguntamos por todos lados, pero esta semana no apareció nadie con ganas de sumarse.';
      }
      const recruit = createRecruit(rng, {
        season: s.seasonNumber,
        taken: nombresEnUso(s),
        llegada: { week: Math.min(s.week, s.seasonLength), text: 'Llegó a mitad de temporada: lo consiguieron las gestiones del club.' },
      });
      s.players.push(recruit);
      logClubEvent(s, 'llegada', `Se sumó ${recruit.name} (${recruit.position}) al plantel a mitad de temporada.`);
      s.news.unshift({ week: s.week, text: `Se sumó ${recruit.name} (${recruit.position}) al plantel.`, tone: 'good' });
      return `Se sumó ${recruit.name}, ${recruit.position.toLowerCase()} de ${recruit.age} años. Habrá que ver cómo rinde.`;
    },
  },
];

export function getAction(id: string): ActionDef {
  const def = ACTIONS.find((a) => a.id === id);
  if (!def) throw new Error(`Acción desconocida: ${id}`);
  return def;
}

/**
 * Lo que le cuesta al club esta acción esta semana. El asado ganado en una
 * apuesta lo paga el rival (dic 2026: la cuenta de lo elegido lo sumaba igual
 * a $110, así que con la caja corta quedaba bloqueado un asado gratis y
 * Finanzas lo mostraba como gasto).
 */
export function costoDeLaAccion(s: GameState, id: string): number {
  if (id === 'asado' && s.asadoBetPrize) return 0;
  return ACTIONS.find((a) => a.id === id)?.cost ?? 0;
}

/** Lo que ya comprometen en caja las acciones elegidas esta semana. */
export function cajaComprometida(s: GameState): number {
  return s.actionsChosen.reduce((t, id) => t + costoDeLaAccion(s, id), 0);
}

/** Si la acción, sumada a las ya elegidas, entra en la caja (las gratis siempre entran). */
export function entraEnLaCaja(s: GameState, id: string): boolean {
  const cost = costoDeLaAccion(s, id);
  return cost === 0 || s.club.money - cajaComprometida(s) >= cost;
}
