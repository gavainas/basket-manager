import type { GameState } from '../game/types';
import { BALANCE } from '../game/balance';
import { lesionDeEntrenamiento } from '../game/actions';
import { CUANDO_QUIERE, conductLabel, recordOf } from '../game/conduct';
import { projectedWeekClose } from '../game/economy';
import { refereeOfWeek } from '../game/leagueLife';
import { cruceDelClub } from '../game/playoffs';
import { activePlayers, isSelectable } from '../game/match';
import type { NoteKind } from '../game/humanState';
import { aggrieved, grievanceWarning } from '../game/mood';
import { momentById } from '../game/moments';
import { listaY, pesos } from '../game/nombres';
import { objectiveProgress, objectiveStatus } from '../game/objectives';
import { comision, encargos } from '../game/comision';
import { buildSocialMap } from '../game/socialMap';
import { SECOND_TEAM_ID, secondTeamPosition } from '../game/secondTeam';

/**
 * Qué mirar hoy, repartido por tile del inicio.
 *
 * Antes esto era una lista en el tablero: el aviso vivía lejos de la pantalla
 * que lo resuelve y había que leerlo entero para saber a dónde ir. Ahora cada
 * urgencia se cuelga del tile que la arregla — el menú de inicio se enciende
 * solo y entrar al menú *es* leer el aviso.
 */
export type TileId =
  | 'lista'
  | 'quinteto'
  | 'partido'
  | 'tabla'
  | 'calendario'
  | 'rankings'
  | 'plantilla'
  | 'vestuario'
  | 'cuerpo'
  | 'cuotas'
  | 'gastos'
  | 'objetivos'
  | 'noticias'
  | 'historia';

export interface WatchItem {
  /* Misma clasificación que las notas humanas: el ícono dice de qué habla y
     `cls` si es bueno o malo. Ver NoteKind en game/humanState.ts. */
  kind: NoteKind;
  cls: 'bad' | 'warn' | 'good';
  text: string;
  tile: TileId;
  /** De quién habla el aviso, si es de alguien: el Tablero muestra su cara. */
  who?: string[];
}

/**
 * Un aviso del radar partido en título y bajada: lo que pasa, en negrita, y el
 * porqué o el qué hacer abajo. Los textos de acá son una sola frase con dos
 * puntos o un punto en el medio; se corta ahí. Si no hay corte, va entero (y
 * en negrita: por eso cada texto largo tiene que tener su corte antes del
 * carácter 90, ver `tests/hub.test.ts`).
 */
export function partirAviso(text: string): [string, string] {
  const dos = text.indexOf(': ');
  // Cortada en los dos puntos, la bajada arranca renglón propio: va con mayúscula
  // ("Pasar la gorra cuesta caro después.", no "pasar la gorra…").
  if (dos > 12 && dos < 90) {
    const resto = text.slice(dos + 2);
    return [text.slice(0, dos), resto.charAt(0).toUpperCase() + resto.slice(1)];
  }
  const punto = text.indexOf('. ');
  if (punto > 12 && punto < 90) return [text.slice(0, punto), text.slice(punto + 2)];
  return [text, ''];
}

/** Lo urgente de la semana: lo que un manager miraría primero, sin recortar. */
export function watchItems(state: GameState): WatchItem[] {
  const items: WatchItem[] = [];
  const active = activePlayers(state.players);

  for (const p of active.filter((x) => x.status === 'al_borde')) {
    items.push({
      kind: 'alerta',
      cls: 'bad',
      text: `${p.name} está al borde de dejar el club: una charla o minutos pueden salvarlo.`,
      tile: 'lista',
      who: [p.id],
    });
  }
  // El que se fue en el cierre de la semana pasada (dic 2026): la noticia
  // quedaba sólo en El club y en la Historia, y el Tablero de la semana
  // siguiente no decía nada de un jugador menos (en una partida se fue el
  // becado de la pretemporada y lo único que cambiaba era el número del
  // plantel). Una semana, como la noticia fresca.
  const recienIdos = state.players.filter(
    (p) => p.leftClub && p.salida?.como === 'se_fue' && p.salida.season === state.seasonNumber && p.salida.week >= 1 && p.salida.week === state.week - 1
  );
  if (recienIdos.length > 0) {
    const uno = recienIdos.length === 1;
    items.push({
      kind: 'alerta',
      cls: 'bad',
      text: `${listaY(recienIdos.map((p) => p.name))} ${uno ? 'dejó' : 'dejaron'} el club: ${uno ? 'se fue' : 'se fueron'} con la temporada en juego. Quedan ${active.length} en el plantel.`,
      tile: 'plantilla',
      who: recienIdos.map((p) => p.id),
    });
  }
  // La caja: lo que importa no es si hoy cubre los gastos fijos, sino cómo
  // cierra la semana. Las cuotas entran antes de pagar la cancha
  // (economy.ts): con $200 en caja, $255 de cuotas y $245 de gastos no hay
  // peligro, y el aviso anterior ("la caja no cubre la semana") encendía el
  // tablero en rojo seis semanas seguidas con el balance en positivo. Ahora
  // avisa en rojo si la semana cierra en rojo (eso es el game over), y en
  // amarillo si cierra tan justa que un imprevisto la deja en rojo.
  // El aviso lleva a La semana, que es donde se arregla (la rifa, el sponsor,
  // pasar la gorra), no a Finanzas, que sólo muestra la cuenta. En una Carrera
  // recién inscripta ($8 en caja, cuotas $240 contra gastos $245) la caja
  // cierra en rojo en la fecha 2 si no hacés nada: el aviso tiene que decir
  // qué hacer. Y desde que la quiebra es en dos pasos (sep 2026), el radar
  // distingue el primer rojo (la comisión te cita) del segundo (el club se
  // retira): con el aviso ya dado, la semana en curso es la última.
  const caja = projectedWeekClose(state);
  const avisada = (state.semanasEnRojo ?? 0) > 0;
  // Cuántas cuotas que no entren la dejan en rojo (dic 2026): decía "si
  // alguno no paga la cuota, queda en rojo" con $89 de margen, y una cuota
  // son $30. El umbral del aviso sigue siendo el del imprevisto.
  const fee = BALANCE.economy.feeWeekly;
  const cuotasDeMargen = Math.floor(Math.max(0, caja.close) / fee) + 1;
  const siNoPagan = cuotasDeMargen === 1 ? 'si alguno no paga la cuota' : `si ${cuotasDeMargen} no pagan la cuota`;
  // Las acciones (la rifa, el sponsor, la gorra, sentar a los dos) se eligen
  // en la planificación: pasada la lista, el consejo de hacerlas "esta semana"
  // ya no se puede seguir (dic 2026).
  const planificando = state.phase === 'planning';
  if (avisada && caja.close < 0) {
    items.push({
      kind: 'plata',
      cls: 'bad',
      text: `${comision(state).La} ya ${comision(state).v('avisó', 'avisaron')}: la semana pasada cerró en rojo y así ésta cierra en rojo otra vez (${pesos(state.club.money)} en caja, $${caja.income} de ingresos contra $${caja.expenses} de gastos). Con dos seguidas el club se retira de la liga${planificando ? ': esta semana va una rifa, un sponsor o pasar la gorra, sí o sí' : ''}.`,
      tile: 'lista',
    });
  } else if (avisada) {
    items.push({
      kind: 'plata',
      cls: caja.close < BALANCE.economy.mishapMax ? 'bad' : 'warn',
      text: `La semana pasada cerró en rojo y ${comision(state).la} ${comision(state).v('avisó', 'avisaron')}: así ésta cierra con ${pesos(caja.close)}${
        caja.close < BALANCE.economy.mishapMax ? `, y ${siNoPagan} queda otra vez en rojo. Con dos seguidas el club se retira de la liga` : ' y el aviso queda en el olvido'
      }.${planificando ? ' Una rifa o un sponsor la despejan.' : ''}`,
      tile: 'lista',
    });
  } else if (caja.close < 0) {
    items.push({
      kind: 'plata',
      cls: 'bad',
      // El título corto antes de los dos puntos: con el paréntesis adelante, el
      // Tablero no encontraba dónde partirlo y el aviso entero iba en negrita
      // (cinco renglones que dejaban cortado al tercer aviso, dic 2026).
      text: `La semana cierra en rojo y ${comision(state).la} te ${comision(state).v('cita', 'citan')}: ${pesos(state.club.money)} en caja, $${caja.income} de ingresos contra $${caja.expenses} de gastos. Con dos semanas seguidas en rojo el club se retira de la liga.${planificando ? ' Esta semana va una rifa, un sponsor o pasar la gorra.' : ''}`,
      tile: 'lista',
    });
  } else if (caja.close < BALANCE.economy.mishapMax) {
    items.push({
      kind: 'plata',
      cls: 'warn',
      text: `La caja cierra la semana justa (${pesos(caja.close)} después de cuotas y gastos): ${siNoPagan}, queda en rojo.${planificando ? ' Una rifa o un sponsor la despejan.' : ''}`,
      tile: 'lista',
    });
  }
  // El fiado de la inscripción: la liga no se olvida, y el radar tampoco.
  const debt = state.inscriptionDebt;
  if (debt && debt.remaining > 0) {
    const overdue = Math.min(debt.remaining, BALANCE.economy.debtInstallment * Math.max(1, debt.missedWeeks));
    if (debt.sanctionPending && state.week <= state.seasonLength) {
      items.push({
        kind: 'plata',
        cls: 'bad',
        text: `La ${debt.leagueName} no te habilita la fecha por el fiado: juntá $${overdue} antes del partido o los puntos se pierden en la mesa.`,
        tile: 'gastos',
      });
    } else if (debt.missedWeeks >= BALANCE.debt.weeksForSanction - 1 && !debt.sanctioned) {
      items.push({
        kind: 'plata',
        cls: 'bad',
        text: `${debt.missedWeeks === 1 ? 'Va una semana' : `Van ${debt.missedWeeks} semanas`} sin pagar el fiado ($${debt.remaining} pendientes): una más y la liga no te habilita la fecha.`,
        tile: 'gastos',
      });
    } else {
      items.push({
        kind: 'plata',
        cls: 'warn',
        // Con lo último que falta no es "por semana": decía "debe $23 … la liga
        // descuenta $23 por semana" (dic 2026).
        text:
          debt.remaining <= BALANCE.economy.debtInstallment
            ? `El club debe $${debt.remaining} del fiado de la inscripción: es lo último, y la liga lo descuenta esta semana si la caja llega.`
            : `El club debe $${debt.remaining} del fiado de la inscripción: la liga descuenta $${BALANCE.economy.debtInstallment} por semana mientras la caja llegue.`,
        tile: 'gastos',
      });
    }
  }
  // Las quejas vivas primero, con nombre y motivo: es la misma lista que ve la
  // acción de hablar, así lo que dice el informe del sábado sigue estando acá.
  const week = Math.min(state.week, state.seasonLength);
  const hot = aggrieved(state, 2).filter((p) => p.status !== 'al_borde');
  for (const p of hot.slice(0, 2)) {
    items.push({
      kind: 'animo',
      cls: p.grievance!.level >= 3 ? 'bad' : 'warn',
      text: grievanceWarning(p, week),
      // Lleva adonde se arregla: la charla se elige en La semana (dic 2026;
      // antes llevaba al mapa del Vestuario, que lo muestra pero no lo cura).
      tile: 'lista',
      who: [p.id],
    });
  }
  const upset = active.filter((x) => x.status === 'molesto' && !hot.includes(x));
  if (upset.length > 0) {
    items.push({
      kind: 'animo',
      cls: 'warn',
      text:
        upset.length === 1
          ? `${upset[0].name} está molesto con cómo vienen las cosas.`
          : `${upset.length} jugadores están molestos: el vestuario pide atención.`,
      tile: 'lista',
      who: upset.map((p) => p.id),
    });
  }
  // "Lesionado" junta dos historias distintas: el que está roto de verdad y el
  // que no viene porque el laburo no lo deja. Cada una con su texto.
  // El que se rompió en el partido de hoy no "sigue" en la enfermería ni
  // "recibe el alta": recién entra (dic 2026: el Tablero del partido decía
  // "Lemos sigue en la enfermería" con la lesión de esa misma noche, y "Viera
  // recibe el alta la próxima semana" al lado de "Chino salió lesionado").
  const lesionHoy = (p: (typeof active)[number]) =>
    (state.phase === 'matchResult' || state.phase === 'match') &&
    p.timeline.some((e) => e.kind === 'lesion' && e.season === state.seasonNumber && e.week === state.week && e.text.startsWith('Se lesionó en pleno partido'));
  const returning = active.filter((x) => x.status === 'lesionado' && x.injuryWeeks === 1 && !lesionHoy(x));
  // Los que no vuelven la semana que viene, aparte (antes, con uno volviendo,
  // el que seguía roto no se nombraba).
  const injured = active.filter((x) => x.status === 'lesionado' && (x.injuryWeeks !== 1 || lesionHoy(x)));
  if (returning.length > 0) {
    // El que se resintió en el entrenamiento de esta semana no "recibe el alta":
    // recién se rompió, y lo que importa es que se pierde la fecha (dic 2026).
    const delEntrenamiento =
      state.phase === 'planning' || state.phase === 'callUp' || state.phase === 'lineup'
        ? returning.filter((p) => p.injuryReason !== 'laboral' && lesionDeEntrenamiento(state, p))
        : [];
    const backPhys = returning.filter((p) => p.injuryReason !== 'laboral' && !delEntrenamiento.includes(p));
    const backWork = returning.filter((p) => p.injuryReason === 'laboral');
    if (delEntrenamiento.length > 0) {
      items.push({
        kind: 'fisico',
        cls: 'warn',
        text:
          delEntrenamiento.length === 1
            ? `${delEntrenamiento[0].name} se resintió en el entrenamiento: se pierde esta fecha y vuelve la semana que viene.`
            : `${listaY(delEntrenamiento.map((p) => p.name))} se resintieron en el entrenamiento: se pierden esta fecha y vuelven la semana que viene.`,
        tile: 'plantilla',
        who: delEntrenamiento.map((p) => p.id),
      });
    }
    if (backPhys.length > 0) {
      items.push({
        kind: 'fisico',
        cls: 'good',
        text: `${listaY(backPhys.map((p) => p.name))} ${backPhys.length > 1 ? 'reciben' : 'recibe'} el alta la próxima semana.`,
        tile: 'plantilla',
        who: backPhys.map((p) => p.id),
      });
    }
    if (backWork.length > 0) {
      items.push({
        kind: 'fisico',
        cls: 'good',
        text: `${listaY(backWork.map((p) => p.name))} ${backWork.length > 1 ? 'se sacan' : 'se saca'} el laburo de encima: la semana que viene ${backWork.length > 1 ? 'vuelven' : 'vuelve'}.`,
        tile: 'plantilla',
        who: backWork.map((p) => p.id),
      });
    }
  }
  if (injured.length > 0) {
    const phys = injured.filter((p) => p.injuryReason !== 'laboral');
    const work = injured.filter((p) => p.injuryReason === 'laboral');
    const recien = phys.filter(lesionHoy);
    const siguen = phys.filter((p) => !recien.includes(p));
    if (recien.length > 0) {
      items.push({
        kind: 'fisico',
        cls: 'warn',
        text:
          recien.length === 1
            ? `${recien[0].name} salió lesionado del partido: ${recien[0].injuryWeeks === 1 ? 'una semana' : `${recien[0].injuryWeeks} semanas`} afuera.`
            : `${listaY(recien.map((p) => `${p.name} (${p.injuryWeeks === 1 ? 'una semana' : `${p.injuryWeeks} semanas`})`))} salieron lesionados del partido.`,
        tile: 'plantilla',
        who: recien.map((p) => p.id),
      });
    }
    if (siguen.length > 0) {
      items.push({
        kind: 'fisico',
        cls: 'warn',
        // Con cuánto le falta, como el chip de la fila ("Lesión · 2 sem"): el
        // aviso solo no decía si era para una fecha o para la temporada.
        text:
          siguen.length === 1
            ? `${siguen[0].name} sigue en la enfermería: le ${siguen[0].injuryWeeks === 1 ? 'falta una semana' : `faltan ${siguen[0].injuryWeeks} semanas`}.`
            : siguen.length === 2
              ? `${listaY(siguen.map((p) => p.name))} siguen en la enfermería.`
              : `${siguen.length} jugadores siguen en la enfermería.`,
        tile: 'plantilla',
        who: siguen.map((p) => p.id),
      });
    }
    if (work.length > 0) {
      items.push({
        kind: 'fisico',
        cls: 'warn',
        text: `${work.length === 1 ? `${work[0].name} sigue enredado` : `${work.length} jugadores siguen enredados`} con el laburo: básquet, por ahora, nada.`,
        tile: 'plantilla',
        who: work.map((p) => p.id),
      });
    }
  }
  const suspended = active.filter((x) => (x.suspendedWeeks ?? 0) > 0);
  for (const p of suspended) {
    items.push({
      kind: 'alerta',
      cls: 'bad',
      text: `${p.name} está suspendido: esta fecha la mira desde la tribuna.`,
      tile: 'quinteto',
      who: [p.id],
    });
  }
  // Después del partido, el Tablero ya mira la fecha que viene: su juez.
  const semanaQueViene = state.phase === 'matchResult' ? state.week + 1 : state.week;
  const weekRef = refereeOfWeek(state.phase === 'matchResult' ? { ...state, week: semanaQueViene } : state);
  // La tercera técnica sólo cuesta si hay fecha después y si él juega esta
  // (dic 2026, Tablero de la final de una T4: "\"Colo\" Ferreira acumula 2
  // técnicas… Una protesta y se pierde la fecha siguiente", con Ferreira
  // lesionado y sin fecha siguiente: en el verano se borran las técnicas).
  const esLaFinal = cruceDelClub(state, semanaQueViene)?.round === 'final';
  const hotheads = esLaFinal
    ? []
    : active.filter(
        (x) =>
          (x.seasonTechs ?? 0) === 2 &&
          (x.suspendedWeeks ?? 0) === 0 &&
          // Con el partido jugado, la lesión de hoy puede curarse para la que viene.
          !(state.phase !== 'matchResult' && (x.injuryWeeks ?? 0) > 0)
      );
  for (const p of hotheads) {
    const strictRef = weekRef.style === 'estricto' || weekRef.style === 'protagonista';
    items.push({
      kind: 'alerta',
      cls: strictRef ? 'bad' : 'warn',
      text: strictRef
        ? `${p.name} acumula 2 técnicas y dirige ${weekRef.name}: ${weekRef.blurb}. Una protesta y se pierde la fecha siguiente.`
        : `${p.name} acumula 2 técnicas en el año: una más y se pierde una fecha.`,
      tile: 'partido',
      who: [p.id],
    });
  }
  // "Al pasar lista vas a tener que decidir" es un aviso para antes de pasar lista: con
  // la lista ya pasada (o el partido jugado) el Tablero lo seguía mostrando, con el
  // partido terminado y el fundido ya decidido.
  const exhausted = active.filter((x) => x.status !== 'lesionado' && x.physical <= BALANCE.callUp.exhaustedThreshold);
  if (exhausted.length > 0 && state.phase === 'planning') {
    items.push({
      kind: 'fisico',
      cls: 'warn',
      text:
        exhausted.length === 1
          ? `${exhausted[0].name} viene fundido: al pasar lista vas a tener que decidir si lo cuidás.`
          : `${exhausted.length} jugadores vienen fundidos: al pasar lista habrá que decidir quién descansa.`,
      tile: 'lista',
      who: exhausted.map((p) => p.id),
    });
  }
  // La ficha de conducta cambió de mano: el que pasó a "aparece cuando quiere"
  // se avisa las dos semanas siguientes, con los hechos, para que al pasar
  // lista no cuentes con él como si nada.
  for (const p of active) {
    const desde = recordOf(p).cuandoQuiereDesde;
    if (!desde || desde.season !== state.seasonNumber || state.week - desde.week > 2) continue;
    const c = conductLabel(p);
    if (c.label !== CUANDO_QUIERE) continue;
    const r = recordOf(p);
    items.push({
      kind: 'agenda',
      cls: 'warn',
      text: `${p.name} pasó a "aparece cuando quiere": ${r.faltoSinAvisar} faltas sin avisar en ${r.convocado} fechas.`,
      tile: 'plantilla',
      who: [p.id],
    });
  }
  // El momento del mundo (recital, paro, finde largo…) se anuncia al arrancar la
  // semana "para planificar", pero sólo lo decía La semana: el Tablero quedaba
  // en "Semana tranquila: nada urgente" con medio plantel con entradas para el
  // recital del día del partido (dic 2026). Antes de pasar lista, el radar lo
  // nombra con los que más chances tienen de faltar.
  const momento = momentById(state.weekMoment?.id);
  if (momento && state.weekMoment && planificando && state.week <= state.seasonLength) {
    const enRiesgo = active
      .filter((p) => p.status !== 'lesionado' && (p.suspendedWeeks ?? 0) === 0)
      .filter((p) => momento.userChance(p) >= 0.15);
    const nombres = enRiesgo.map((p) => p.name);
    const quienes =
      enRiesgo.length === 0
        ? 'le puede pegar a cualquiera del plantel'
        : enRiesgo.length <= 5
          ? `${listaY(nombres)} ${enRiesgo.length === 1 ? 'es el que más chances tiene' : 'son los que más chances tienen'} de faltar`
          : `${enRiesgo.length} del plantel tienen chances de faltar`;
    items.push({
      kind: 'agenda',
      cls: 'warn',
      text: `${momento.title} (${state.weekMoment.day}): ${quienes}. Largar la lista con tiempo deja margen para gestionar las bajas.`,
      tile: 'lista',
      who: enRiesgo.map((p) => p.id),
    });
  }
  // El plantel corto (31/12): en la T2 de una partida quedaron 8 y el Tablero
  // decía "Semana tranquila: nada urgente". Con 8, dos bajas (una semana común)
  // dejan seis, sin aire en el banco; con 6, dos bajas y la fecha se pierde en
  // la mesa. Mismas reglas del partido: menos de cinco en la planilla es
  // forfeit, y la multa con seis corre si la votó la asamblea.
  const sanos = active.filter(isSelectable).length;
  if (planificando && sanos <= 8) {
    const paraPerder = Math.max(1, sanos - 4);
    const paraSeis = Math.max(1, sanos - 6);
    const bajas = (n: number) => `${n} ${n === 1 ? 'baja' : 'bajas'}`;
    const multaCorre = state.multaConSeis === state.seasonNumber && state.week >= (state.multaConSeisDesde ?? 0);
    items.push({
      kind: 'alerta',
      cls: sanos <= 6 ? 'bad' : 'warn',
      text:
        sanos < 5
          ? `No se juntan cinco: ${sanos} sanos para la fecha, y sin cinco en la planilla los puntos se pierden en la mesa.`
          : sanos <= 6
          ? `Plantel en el límite: ${sanos} sanos para la fecha. Con ${bajas(paraPerder)} no se juntan cinco y los puntos se pierden en la mesa. Largar la lista con tiempo deja margen para gestionar las bajas.`
          : `Plantel corto: ${sanos} sanos para la fecha. Con ${bajas(paraSeis)} se juega con seis y sin aire en el banco${multaCorre ? `, y la liga cobra la multa ($${BALANCE.economy.multaConSeis})` : ''}. Largar la lista con tiempo deja margen para gestionar las bajas.`,
      tile: 'lista',
    });
  }
  const debtors = active.filter((x) => x.feeStatus === 'pendiente' && x.weeksUnpaid >= 2);
  if (debtors.length > 0) {
    items.push({
      kind: 'plata',
      cls: 'warn',
      text: `${debtors.length === 1 ? `${debtors[0].name} debe` : `${debtors.length} jugadores deben`} la cuota hace ${debtors.length === 1 ? `${debtors[0].weeksUnpaid} semanas` : 'rato'}: pasar la gorra cuesta caro después.`,
      tile: 'cuotas',
      who: debtors.map((p) => p.id),
    });
  }
  // Los encargos de la comisión ahora se cobran al cierre: si alguno viene
  // flojo, el radar lo avisa antes de que sea tarde. Recién desde la semana 3,
  // que arrancar la temporada "en riesgo" no asusta a nadie.
  if (state.week >= 3 && state.week <= state.seasonLength) {
    const statuses = state.objectives.map((o) => ({ o, st: objectiveStatus(state, o, false) }));
    const atRisk = statuses.filter(({ st }) => st === 'en_riesgo' || st === 'fallado');
    if (atRisk.length > 0) {
      // El que ya no se puede cumplir no "viene flojo" (dic 2026: en la
      // fecha 9, con 3 de 5 ganados y una por jugar, el Tablero decía que
      // "Ganar al menos 5 partidos" venía flojo).
      const perdidos = atRisk.filter(({ st }) => st === 'fallado').length;
      items.push({
        kind: 'alerta',
        cls: perdidos > 0 ? 'bad' : 'warn',
        text:
          atRisk.length === 1
            ? perdidos === 1
              ? `${comision(state).La} ya lo ${comision(state).v('da', 'dan')} por perdido: "${atRisk[0].o.label}" no se llega a cumplir (${objectiveProgress(state, atRisk[0].o)}), y al cierre se cobra.`
              : `${comision(state).La} ${comision(state).v('mira', 'miran')} de reojo: "${atRisk[0].o.label}" viene flojo (${objectiveProgress(state, atRisk[0].o)}).`
            : perdidos === atRisk.length
              ? `${atRisk.length} ${encargos(state)} ya no se llegan a cumplir, y al cierre se cobran.`
              : perdidos > 0
                ? `${atRisk.length} ${encargos(state)} vienen flojos: ${perdidos === 1 ? 'uno ya no se llega' : `${perdidos} ya no se llegan`} a cumplir, y al cierre se cobran.`
                : `${atRisk.length} ${encargos(state)} vienen flojos, y al cierre se cobran.`,
        tile: 'objetivos',
      });
    }
  }
  // El roce del vestuario, ahora que juega: con el clima bajo, "Se fueron a
  // las manos" cae sobre esos dos. El radar lo avisa antes de que estalle y
  // lleva a La semana, donde está la acción que los sienta (sep 2026).
  // Sólo en temporada y con el clima flojo, para no encender el tile siempre.
  if (state.week <= state.seasonLength && state.club.socialClimate < 60) {
    const roce = buildSocialMap(state).pairs.find((p) => p.kind === 'roce');
    if (roce) {
      items.push({
        kind: 'social',
        cls: 'warn',
        text: `${listaY([roce.a.name, roce.b.name])} no se bancan: con el ambiente así de bajo, la cosa puede pasar a mayores. ${planificando ? 'Sentarlos a los dos es una acción de la semana.' : 'Sentarlos a los dos se elige en La semana.'}`,
        tile: 'lista',
        who: [roce.a.id, roce.b.id],
      });
    }
  }
  // La promesa al barrio ("peleamos arriba", del evento de la racha): el
  // barrio la cobra en unas fechas mirando lo que pasó desde la nota. Que no
  // se olvide: cuántas fechas faltan y cómo viene la cuenta desde entonces.
  const promesa = (state.scheduledEvents ?? []).find((e) => e.defId === 'racha_factura' && e.season === state.seasonNumber);
  if (promesa) {
    const desde = state.history.filter((m) => !m.forfeit && m.week >= (promesa.fromWeek ?? 0));
    const ganados = desde.filter((m) => m.won).length;
    const faltan = promesa.week - state.week;
    const cuando = faltan <= 0 ? 'esta semana' : faltan === 1 ? 'la fecha que viene' : `en ${faltan} fechas`;
    const cuenta = desde.length === 0 ? 'todavía no se jugó ninguna' : `desde entonces vas ${ganados}-${desde.length - ganados}`;
    items.push({
      kind: 'social',
      cls: desde.length > 0 && ganados * 2 < desde.length ? 'warn' : 'good',
      text: `El barrio anotó tu "peleamos arriba" y te lo cobra ${cuando}: ${cuenta}.`,
      tile: 'noticias',
    });
  }
  // La cena del club en marcha: el próximo eslabón y cuándo cae, con quién la
  // lleva y lo que ya se vendió, así la cadena no se olvida entre fecha y fecha.
  const cena = (state.scheduledEvents ?? []).find((e) => (e.defId === 'cena_tarjetas' || e.defId === 'cena_noche') && e.season === state.seasonNumber);
  if (cena) {
    const faltan = cena.week - state.week;
    const cuando = faltan <= 0 ? 'esta semana' : faltan === 1 ? 'la fecha que viene' : `en ${faltan} fechas`;
    const org = cena.playerId ? state.players.find((p) => p.id === cena.playerId) : undefined;
    const quien = org ? `la lleva ${org.name}` : 'la llevás vos';
    const vendidas = cena.payload?.vendidas;
    items.push({
      kind: 'social',
      cls: 'good',
      text:
        cena.defId === 'cena_tarjetas'
          ? `La cena show del club está en marcha (${quien}): ${cuando} se ve cómo viene la venta de tarjetas.`
          : `La cena show del club es ${cuando} (${quien})${vendidas ? `: ${vendidas} tarjetas vendidas` : ''}.`,
      tile: 'noticias',
    });
  }
  // La multa de la liga que no pagaste "no se olvida: crece" (dic 2026: entre
  // el primer mail y el segundo, con el doble, no se veía en ningún lado).
  const multa = (state.scheduledEvents ?? []).find((e) => e.defId === 'multa_duplicada' && e.season === state.seasonNumber);
  if (multa) {
    const faltan = multa.week - state.week;
    const cuando = faltan <= 0 ? 'esta semana' : faltan === 1 ? 'la semana que viene' : `en ${faltan} semanas`;
    items.push({
      kind: 'plata',
      cls: 'warn',
      text: `La multa de la liga sigue impaga ($20): ${cuando} llega el segundo mail, con el doble.`,
      tile: 'gastos',
    });
  }
  // La fecha del segundo equipo de la semana pasada (dic 2026): jugaba los
  // viernes y el resultado quedaba sólo en las noticias de El club; en cinco
  // semanas ninguna pantalla del recorrido de la semana lo nombraba. Si el
  // torneo cerró esa semana, la noticia del cierre manda.
  if (state.secondTeam) {
    const st = state.secondTeam;
    const deLaSemana = state.news.filter((n) => n.week === state.week - 1 && n.text.startsWith(st.name));
    const fecha = deLaSemana.find((n) => /terminó|campeón/.test(n.text)) ?? deLaSemana[0];
    if (fecha) {
      const fila = st.table.find((r) => r.teamId === SECOND_TEAM_ID);
      const va = !st.finished && fila ? ` Va ${fila.wins}-${fila.losses}, ${secondTeamPosition(st)}° de ${st.table.length}.` : '';
      items.push({
        kind: 'cancha',
        cls: fecha.tone === 'bad' ? 'warn' : 'good',
        text: `${fecha.text}${va}`,
        tile: 'tabla',
      });
    }
  }
  if (state.secondTeam && !state.secondTeam.finished) {
    const fit = state.players.filter(
      (p) => state.secondTeam!.playerIds.includes(p.id) && !p.leftClub && p.status !== 'lesionado'
    ).length;
    if (fit < 6) {
      items.push({
        kind: 'cancha',
        cls: 'warn',
        text: `El segundo equipo llega justo: ${fit} fichas en condiciones para su fecha.`,
        tile: 'tabla',
      });
    }
  }

  const order = { bad: 0, warn: 1, good: 2 } as const;
  return items.sort((a, b) => order[a.cls] - order[b.cls]);
}

/** Lo mismo, agrupado por tile: el inicio pregunta "¿qué tengo que decir acá?". */
export function watchByTile(state: GameState): Map<TileId, WatchItem[]> {
  const map = new Map<TileId, WatchItem[]>();
  for (const item of watchItems(state)) {
    map.set(item.tile, [...(map.get(item.tile) ?? []), item]);
  }
  return map;
}
