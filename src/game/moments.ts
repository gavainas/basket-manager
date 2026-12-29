// Momentos del mundo: la ciudad también juega. Una semana cualquiera, juega
// la Selección, hay paro de ómnibus o cae un finde largo — y la convocatoria
// lo siente EN LOS DOS EQUIPOS, sin mirar el compromiso de nadie. El momento
// se anuncia al arrancar la semana (previa y calendario), así que se puede
// planificar: no es mala suerte, es la vida avisando.

import { BALANCE } from './balance';
import { DIVISIONS } from '../data/worldData';
import { userFixtureOfWeek, weekDayOfDate } from './world';
import type { GameState, Player, WeekDay, WorldPlayer } from './types';
import type { Rng } from './rng';

const DAYS: WeekDay[] = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** El día n lugares antes de otro (para "la víspera del partido"). */
function daysBefore(day: WeekDay, n: number): WeekDay {
  const i = DAYS.indexOf(day);
  return DAYS[(i - n + 14) % 7];
}

export interface WeekMomentDef {
  id: string;
  title: string;
  /** Día del momento, relativo al día de partido. */
  day: (gameDay: WeekDay) => WeekDay;
  /**
   * Anuncio de la previa (sale en noticias y en el calendario). `deMañana`:
   * el partido es antes del mediodía (la Liga del Comercio, domingos 10:00), y
   * lo que choca con él no puede ser "a la noche" (ver `partidoDeMañana`).
   */
  announce: (gameDay: WeekDay, deMañana?: boolean, deTarde?: boolean) => string;
  /** Prob. de que un jugador TUYO falte por esto. No mira el compromiso. */
  userChance: (p: Player) => number;
  /** Excusas propias del momento (se sortean sin repetir en la lista). */
  excuses: string[];
  /** Prob. de que un jugador RIVAL falte por lo mismo: el mundo es parejo. */
  rivalChance: (p: WorldPlayer) => number;
  /** Nota de la previa rival ("a ellos también se les van"). */
  rivalNote: (count: number) => string;
  /** El momento le suma gente al asado de la semana (se juntan igual). */
  asadoBoost?: number;
  /**
   * Faltar por esto es elegir otra cosa (la Selección, un recital, el clásico):
   * el vestuario se lo puede chicanear con "para el picado nunca falta". El
   * paro, el temporal, el corte de luz, los parciales o el Día de la Madre, no
   * (dic 2026: le decían eso al que faltó por rendir un parcial).
   */
  porGusto?: boolean;
  /**
   * A quién deja con menos piernas el momento, si viene igual (dic 2026: el
   * anuncio decía "el que viene, viene con cara de no haber dormido" y llegaban
   * frescos). Le pasa al de los dos equipos: el mundo es parejo.
   */
  cansa?: (age: number) => boolean;
  /** Cómo llega el que viene cansado (se sortean sin repetir en la lista). */
  cansadoNotes?: string[];
}

/**
 * Con cuánta frescura arranca el que llega cansado por el momento de la
 * semana: un poco menos que el que llega para el segundo tiempo (0,88).
 */
export const PIERNAS_DEL_MOMENTO = 0.93;

/**
 * Cuánto le baja la frescura de arranque al rival el mismo momento: la parte
 * de su convocatoria a la que le toca, por lo que pierde cada uno.
 */
export function cansancioDelRival(s: GameState, presentIds: string[], frescuraDeArranque: number): number {
  const moment = momentById(s.weekMoment?.id);
  if (!moment?.cansa || presentIds.length === 0) return 0;
  const edades = presentIds.map((id) => s.world.players.find((x) => x.id === id)?.age).filter((a): a is number => a !== undefined);
  const tocados = edades.filter((a) => moment.cansa!(a)).length;
  return Math.round((tocados / presentIds.length) * frescuraDeArranque * (1 - PIERNAS_DEL_MOMENTO));
}

export const WEEK_MOMENTS: WeekMomentDef[] = [
  {
    id: 'seleccion',
    porGusto: true,
    title: 'Juega la Selección',
    day: (gameDay) => gameDay,
    announce: (gameDay, deMañana, deTarde) =>
      `Hay repechaje el ${gameDay} ${deMañana ? 'a la mañana, a la misma hora que el partido' : deTarde ? 'a la tarde, a la misma hora que el partido' : 'a la noche — el mismo día de la fecha'}. Media ciudad va a estar mirando eso, y los planteles de TODA la liga van a juntar monedas.`,
    // A la cancha van todos: el compromiso con el club no compite con la
    // camiseta del país. Los sociales arman banda y arrastran.
    userChance: (p) => 0.14 + (p.social >= 70 ? 0.08 : 0),
    excuses: [
      'Consiguió entradas para la Selección hace un mes. "Esto no se repite", se disculpó.',
      'Se va a verla a la casa del cuñado con proyector. Invitó a medio plantel, encima.',
      'Juntada de la barra de siempre para el partido de la Selección. "Es LA fecha", argumentó.',
      'El hermano lo sumó al viaje al estadio a último momento. No lo dudó ni un segundo.',
    ],
    rivalChance: () => 0.18,
    rivalNote: (n) =>
      n === 1
        ? 'La Selección también les pegó a ellos: uno se fue a la cancha.'
        : `La Selección también les pegó a ellos: ${n} se fueron a verla.`,
    asadoBoost: 0.15,
  },
  {
    id: 'paro',
    title: 'Paro de transporte',
    day: (gameDay) => gameDay,
    announce: (gameDay) =>
      `Anunciaron paro de ómnibus para el ${gameDay}. El que no tiene auto o vive lejos la va a pelear — acá y en todos los clubes de la liga.`,
    userChance: (p) => (p.agenda && p.agenda.distanceKm > 30 ? 0.4 : 0.06),
    excuses: [
      'Sin ómnibus no llega: vive del otro lado de la ciudad y nadie lo podía pasar a buscar.',
      'El paro lo dejó a pie. "Si arranco caminando llego para el descuento", calculó.',
      'Entre el paro y la lluvia de la tarde, no consiguió cómo moverse.',
    ],
    rivalChance: (p) => (p.availability.distanceKm > 30 ? 0.4 : 0.07),
    rivalNote: (n) =>
      n === 1
        ? 'El paro también los golpeó: uno de los de lejos no llega.'
        : `El paro también los golpeó: ${n} de ellos quedaron a pie.`,
  },
  {
    id: 'finde_largo',
    porGusto: true,
    title: 'Finde largo',
    day: (gameDay) => daysBefore(gameDay, 1),
    announce: () =>
      'Media ciudad se va: las escapadas familiares no miran el fixture, y va a faltar gente en todas las canchas.',
    // La familia no pregunta el compromiso: le pasa al capitán igual que al colgado.
    userChance: () => 0.13,
    excuses: [
      'La familia reservó la escapada del finde largo hace meses. Perdió la pulseada sin pelearla.',
      'Se fue a la costa con los amigos: "lo tenía pago de antes del fixture", juró.',
      'Aprovechó el feriado para visitar a los viejos al interior. Vuelve cuando se termine el feriado.',
    ],
    rivalChance: () => 0.13,
    rivalNote: (n) =>
      n === 1
        ? 'El finde largo también los desarmó: uno de ellos se fue de escapada.'
        : `El finde largo también los desarmó: se les fueron ${n} de escapada.`,
  },
  {
    id: 'recital',
    porGusto: true,
    title: 'Recital en el parque',
    day: (gameDay) => gameDay,
    announce: (gameDay) =>
      `Hay un recital enorme en el parque el ${gameDay}. Los más pibes de todos los planteles consiguieron entradas hace meses.`,
    userChance: (p) => (p.age <= 25 ? 0.22 : 0.03),
    excuses: [
      'Tiene entradas para el recital desde marzo. "Lo siento, esto es sagrado", avisó.',
      'Va al recital con la novia: era eso o la relación, explicó sin que le preguntaran.',
      'Campamento en la puerta del recital desde temprano. Mandó foto de la fila.',
    ],
    rivalChance: (p) => (p.age <= 25 ? 0.22 : 0.03),
    rivalNote: (n) =>
      n === 1
        ? 'El recital les vació el banco: un pibe de ellos fue con entradas.'
        : `El recital les vació el banco: ${n} pibes de ellos tenían entradas.`,
  },
  {
    id: 'mundialito',
    porGusto: true,
    title: 'Final del Mundialito del barrio',
    day: (gameDay) => daysBefore(gameDay, 1),
    // El día lo dice (dic 2026): era "Se juega este finde" y el momento cae la
    // víspera del partido, que en las ligas de martes a sábado no es finde.
    announce: (gameDay) =>
      `Se juega el ${daysBefore(gameDay, 1)}, la víspera de la fecha, en la canchita de fútbol de la vuelta. Medio vestuario juega o va a hinchar — y en los otros clubes pasa lo mismo.`,
    userChance: (p) => (p.social >= 65 ? 0.18 : 0.05),
    excuses: [
      'Juega la final del Mundialito con los del barrio. "Es una final, entendeme", pidió.',
      'Va a la final del Mundialito a hinchar por los primos, y después viene el festejo. Prometió que llegaba igual… nadie le creyó.',
      'Quedó de parrillero oficial de la final del barrio. El puesto no se delega.',
    ],
    rivalChance: () => 0.1,
    rivalNote: (n) =>
      n === 1
        ? 'El Mundialito del barrio también les sacó uno.'
        : `El Mundialito del barrio también les sacó ${n}.`,
  },
  {
    id: 'tormenta',
    title: 'Temporal anunciado',
    day: (gameDay) => gameDay,
    announce: (gameDay) =>
      `Anuncian temporal fuerte para el ${gameDay}. Se juega igual (el gimnasio es techado), pero llegar va a ser otra historia — para los dos equipos.`,
    userChance: (p) => 0.08 + (p.agenda && p.agenda.distanceKm > 50 ? 0.2 : 0),
    excuses: [
      'Con el temporal se le inundó la entrada de la casa: se quedó achicando agua.',
      'La ruta desde donde vive estaba cortada por el agua. Mandó video del arroyo.',
      '"Con esta agua no saco el auto ni loco", avisó apenas arrancó a llover.',
    ],
    rivalChance: (p) => 0.08 + (p.availability.distanceKm > 50 ? 0.2 : 0),
    rivalNote: (n) =>
      n === 1
        ? 'El temporal también los complicó: uno de ellos quedó aislado.'
        : `El temporal también los complicó: ${n} de ellos no llegaron.`,
  },
  // --- Sesión 3 de design/MUNDO_REVISION_2026-10.md: cuatro momentos más ---
  {
    id: 'parciales',
    title: 'Semana de parciales',
    day: (gameDay) => gameDay,
    announce: () =>
      'Arrancaron los parciales en la facultad. Los más pibes de todos los planteles están encerrados con los apuntes, y el que viene, viene con cara de no haber dormido.',
    userChance: (p) => (p.age <= 24 ? 0.24 : 0.02),
    cansa: (age) => age <= 24,
    cansadoNotes: [
      'Viene, con cara de no haber dormido: estudió hasta las cuatro.',
      'Confirmó desde la biblioteca. Llega con los apuntes en el bolso y las piernas pesadas.',
      'Viene, pero rindió esta mañana y durmió tres horas. Se nota.',
    ],
    excuses: [
      'Rinde un parcial a las ocho de la mañana siguiente y está "en modo biblioteca". Mandó foto del resumen, por si no le creían.',
      'Tiene dos parciales en la semana y los padres lo amenazaron con el auto. Eligió el auto.',
      'Juró que venía al segundo tiempo y después mandó: "no doy más, perdón, mañana rindo Anatomía".',
    ],
    rivalChance: (p) => (p.age <= 24 ? 0.24 : 0.02),
    rivalNote: (n) =>
      n === 1
        ? 'Los parciales también les sacaron un pibe a ellos.'
        : `Los parciales también les sacaron ${n} pibes a ellos.`,
  },
  {
    id: 'clasico_futbol',
    porGusto: true,
    title: 'Clásico del fútbol',
    day: (gameDay) => gameDay,
    announce: (gameDay, deMañana) =>
      `Se juega el ${gameDay} ${deMañana ? 'al mediodía' : 'a la tardecita'} y la ciudad se parte en dos. En todos los planteles hay alguno que no se lo pierde ni por una final.`,
    userChance: (p) => (p.social >= 60 ? 0.16 : 0.05),
    excuses: [
      'Va al clásico con el padre, como todos los años. "Esto no se negocia", avisó, y nadie discutió.',
      'Consiguió entrada para el clásico por un cuñado. Dijo que capaz llegaba para el final; llegó al bar.',
      'Juntada de clásico en lo de un amigo, con parrilla. Mandó foto del fuego y un "perdón" chiquito abajo.',
    ],
    rivalChance: () => 0.12,
    rivalNote: (n) =>
      n === 1
        ? 'El clásico del fútbol también les sacó uno.'
        : `El clásico del fútbol también les sacó ${n}.`,
    asadoBoost: 0.1,
  },
  {
    id: 'corte_luz',
    title: 'Corte de luz en la zona',
    // "A la tarde" no alcanzaba a un partido de las 20:00 o las 22:00, y el
    // anuncio sigue con los gimnasios a luz de emergencia (ene 2027).
    day: (gameDay) => gameDay,
    announce: (gameDay, deMañana) =>
      `La UTE anunció un corte programado para el ${gameDay} ${deMañana ? 'a la mañana' : 'de la tarde a la noche'} en media ciudad. Los gimnasios juegan con luz de emergencia, y el que vive en la zona del corte no sabe si sale de la casa.`,
    userChance: (p) => 0.06 + (p.agenda && p.agenda.distanceKm > 30 ? 0.1 : 0),
    excuses: [
      'Se quedó sin luz y el portón eléctrico no abre. "Estoy encerrado con el auto adentro", mandó.',
      'Con el corte se le cortó el ascensor y vive en un noveno. Bajó, pero para la farmacia.',
      'Se le fue la luz justo cuando iba a planchar la camiseta. Dijo eso, textual.',
    ],
    rivalChance: (p) => 0.06 + (p.availability.distanceKm > 30 ? 0.1 : 0),
    rivalNote: (n) =>
      n === 1
        ? 'El corte de luz también les complicó a uno.'
        : `El corte de luz también los complicó: ${n} de ellos quedaron a oscuras.`,
  },
  {
    id: 'dia_de_la_madre',
    title: 'Día de la Madre',
    // Siempre es un domingo, y sólo la semana en que cae (ver `esLaSemanaDelDiaDeLaMadre`).
    day: () => 'domingo',
    announce: () =>
      'Toca el almuerzo con la vieja, y ese no se negocia. Los de más de treinta llegan con la siesta encima, si llegan: pasa en todos los clubes.',
    userChance: (p) => (p.age >= 30 ? 0.17 : 0.04),
    cansa: (age) => age >= 30,
    cansadoNotes: [
      'Viene, con la siesta encima y el almuerzo de la vieja todavía haciendo efecto.',
      'Confirmó desde la sobremesa: "llego, llego". Con la tira de asado adentro, las piernas no son las mismas.',
      'Viene directo del almuerzo familiar, con los ravioles a cuestas.',
    ],
    excuses: [
      'Almuerzo del Día de la Madre con las dos familias. Terminó a las siete y él terminó en el sillón.',
      '"Es el día de mi vieja", dijo, y colgó. Nadie se animó a volver a llamar.',
      'Le tocó organizar el almuerzo de la madre y la suegra juntas. Pidió que le avisen el resultado y que no lo juzguen.',
    ],
    rivalChance: (p) => (p.age >= 30 ? 0.17 : 0.04),
    rivalNote: (n) =>
      n === 1
        ? 'El Día de la Madre también les sacó a uno de los grandes.'
        : `El Día de la Madre también les sacó ${n} de los grandes.`,
  },
];

/**
 * El título del momento dentro de una frase: "juega la Selección", "final del
 * Mundialito del barrio"… Sólo baja la primera letra (la ficha decía "juega la
 * selección" y "día de la madre"), y el Día de la Madre, nombre de la fecha,
 * queda como está.
 */
export function tituloEnFrase(m: Pick<WeekMomentDef, 'id' | 'title'>): string {
  if (m.id === 'dia_de_la_madre') return m.title;
  return `${m.title.charAt(0).toLowerCase()}${m.title.slice(1)}`;
}

export function momentById(id: string | undefined | null): WeekMomentDef | undefined {
  return id ? WEEK_MOMENTS.find((m) => m.id === id) : undefined;
}

/** El día de partido de la divisional del club (para fechar el momento). */
export function userGameDay(s: GameState): WeekDay {
  // El partido de esta fecha pudo pasarse a otro día (el cambio que pidió el
  // delegado rival): manda la fecha del fixture, si la hay.
  const fx = s.world ? userFixtureOfWeek(s.world, s.week) : undefined;
  const movido = fx?.date ? weekDayOfDate(fx.date) : null;
  if (movido) return movido;
  return DIVISIONS.find((d) => d.id === s.divisionId)?.gameDay ?? 'lunes';
}

/**
 * El partido de esta fecha es antes del mediodía (dic 2026): en la Liga del
 * Comercio (domingos 10:00 y 11:30) el anuncio decía "el clásico se juega el
 * domingo a la tardecita" o "repechaje el domingo a la noche — el mismo día de
 * la fecha", y la gente faltaba igual a un partido de la mañana. El momento
 * sigue siendo el mismo y pega igual; el anuncio dice la franja en que choca.
 */
export function partidoDeMañana(s: GameState): boolean {
  const fx = s.world ? userFixtureOfWeek(s.world, s.week) : undefined;
  const horas = fx?.time ? [fx.time] : (DIVISIONS.find((d) => d.id === s.divisionId)?.gameTimes ?? []);
  return horas.length > 0 && horas.every((h) => h < '13:00');
}

/**
 * El partido de esta fecha es de tarde, entre las 13:00 y las 19:00 (dic
 * 2026): en la Liga de la Plaza (sábados 17:00) el repechaje de la Selección
 * era "el sábado a la noche — el mismo día de la fecha", y con el partido a
 * las 17:00 no chocaba con nada.
 */
export function partidoDeTarde(s: GameState): boolean {
  const fx = s.world ? userFixtureOfWeek(s.world, s.week) : undefined;
  const horas = fx?.time ? [fx.time] : (DIVISIONS.find((d) => d.id === s.divisionId)?.gameTimes ?? []);
  return horas.length > 0 && horas.every((h) => h >= '13:00' && h < '19:00');
}

/**
 * El Día de la Madre en Uruguay: el segundo domingo de mayo del año, en ISO.
 */
export function diaDeLaMadre(year: number): string {
  // El 1° de mayo cae en el día `d` (0 = domingo); el primer domingo es el 1 + (7 - d) % 7.
  const d = new Date(Date.UTC(year, 4, 1)).getUTCDay();
  const primero = 1 + ((7 - d) % 7);
  return `${year}-05-${String(primero + 7).padStart(2, '0')}`;
}

/**
 * ¿La fecha de esta semana es la del día después del Día de la Madre? (dic
 * 2026). El momento se anuncia como "el almuerzo con la vieja" la víspera del
 * partido, y salía cualquier semana: en la Partida directa, "Día de la Madre
 * (domingo)" el 5 de abril, y en una liga de los jueves, "Día de la Madre
 * (miércoles)". Ahora sólo sale cuando el partido es el lunes siguiente al
 * segundo domingo de mayo (en las ligas de otro día, ese domingo no es la
 * víspera de nada y el momento no sale).
 */
export function esLaSemanaDelDiaDeLaMadre(s: GameState): boolean {
  const fecha = s.world ? userFixtureOfWeek(s.world, s.week)?.date : undefined;
  if (!fecha) return false;
  const partido = new Date(`${fecha}T12:00:00Z`);
  const vispera = new Date(partido.getTime() - 86_400_000).toISOString().slice(0, 10);
  return vispera === diaDeLaMadre(partido.getUTCFullYear());
}

/**
 * Sortea el momento del mundo de la semana que arranca. Solo fase regular, no
 * repite el de la semana pasada, y lo anuncia en noticias: el chiste es verlo
 * venir y planificar, no enterarse al pasar lista.
 */
/** Los momentos que en una temporada pasan una sola vez. */
const UNA_VEZ_POR_AÑO = new Set(['dia_de_la_madre', 'mundialito']);

export function rollWeekMoment(s: GameState, rng: Rng): void {
  const previous = s.weekMoment?.id ?? null;
  s.weekMoment = null;
  if (s.week > s.seasonLength) return;
  if (!rng.chance(BALANCE.moments.chance)) return;
  // Hay momentos que pasan una vez por año (dic 2026: el Día de la Madre
  // salía dos veces en la misma temporada): si ya salieron, no vuelven.
  const yaPasaron = new Set(
    WEEK_MOMENTS.filter((m) => UNA_VEZ_POR_AÑO.has(m.id) && s.news.some((n) => n.tipo === 'barrio' && n.text.startsWith(`${m.title}:`))).map((m) => m.id)
  );
  // El Día de la Madre sólo en su semana, y esa semana, si hay momento, es ése:
  // la fecha la pone el almanaque, no el sorteo. Medido en 60 temporadas de la
  // Partida directa: antes salía 26 veces (24 fuera de su semana); ahora 28,
  // todas en la fecha 6, y el total de momentos casi no cambia (187 → 184).
  // El sorteo es el mismo de siempre (la misma tirada, para no mover el azar
  // del resto de la semana); fuera de su semana, el Día de la Madre que salga
  // se cambia por el momento que le sigue en la lista.
  const pool = WEEK_MOMENTS.filter((m) => m.id !== previous && !yaPasaron.has(m.id));
  const sorteado = rng.pick(pool);
  const madre = esLaSemanaDelDiaDeLaMadre(s) && !yaPasaron.has('dia_de_la_madre');
  const sinMadre = pool.filter((m) => m.id !== 'dia_de_la_madre');
  const def = madre
    ? momentById('dia_de_la_madre')!
    : sorteado.id === 'dia_de_la_madre'
      ? sinMadre[pool.indexOf(sorteado) % sinMadre.length]
      : sorteado;
  const gameDay = userGameDay(s);
  const day = def.day(gameDay);
  const text = def.announce(gameDay, partidoDeMañana(s), partidoDeTarde(s));
  s.weekMoment = { id: def.id, title: def.title, text, day };
  s.news.unshift({ week: s.week, text: `${def.title}: ${text}`, tone: 'neutral', tipo: 'barrio' });
}
