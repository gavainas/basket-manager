// Tipos centrales del juego. Todo el estado es serializable a JSON (LocalStorage).

import type { Appearance } from './appearance';
import type { CrestChoice } from './crest';

export type Position = 'Base' | 'Escolta' | 'Alero' | 'Ala-Pívot' | 'Pívot';

export type Personality =
  | 'competitivo'
  | 'social'
  | 'protagonista'
  | 'leal'
  | 'mercenario'
  | 'cumplidor'
  | 'veterano'
  | 'talentoso_informal';

export type PlayerStatus = 'disponible' | 'molesto' | 'lesionado' | 'al_borde';

/** Dificultad de faltas: cuánto te complica la vida el plantel (se elige al crear la partida). */
export type AbsenceDifficulty = 'facil' | 'medio' | 'dificil';

export type Hand = 'derecha' | 'zurda';

/** Tipo de hito en una historia personal (reutilizable para club/temporadas). */
export type TimelineKind =
  | 'llegada'
  | 'partido'
  | 'lesion'
  | 'ausencia'
  | 'animo'
  | 'social'
  | 'hito'
  | 'salida';

/**
 * Cómo dejó el club un jugador: no siguió al cerrar la pretemporada, se fue con
 * la temporada en juego (lo que cuenta `playersLeftCount`) o vino a prueba y no quedó.
 */
export interface SalidaDelClub {
  season: number;
  /** Semana de la temporada (0 = pretemporada). */
  week: number;
  /**
   * 'retiro' (dic 2026): colgó las zapatillas en la pretemporada. Antes iba
   * como 'no_siguio' y El club, Historia y el Plantel lo contaban entre los
   * que "no siguieron" mientras la crónica decía "colgó las zapatillas". Los
   * saves de antes se reconocen por su historia (ver `comoSalio`).
   * 'baja' (dic 2026): le diste la baja desde la ficha (ver `plantel.ts`).
   */
  como: 'no_siguio' | 'se_fue' | 'prueba' | 'retiro' | 'baja';
  /**
   * Por qué se fue (dic 2026, pedido de Gabi: "capaz se fue porque no puede
   * por horarios, por trabajo o porque no se banca a fulano, y cuando querés
   * que vuelva fulano ya no está"). Sale del estado real al irse (la queja,
   * el rencor, la agenda contra el horario del club, la oferta). Opcional:
   * los saves viejos no lo tienen, y ahí no se inventa.
   */
  motivo?: MotivoSalida;
  /** Con quién no se bancaba (si el motivo es 'companero'): el id y el nombre, por si después se va él también. */
  conQuien?: { id: string; name: string };
  /** Se fue caliente: con la queja en ruptura o el rencor de una promesa rota. */
  enojado?: boolean;
}

/** Por qué alguien dejó el club (ver `SalidaDelClub.motivo`). */
export type MotivoSalida =
  | 'horarios'
  | 'trabajo'
  | 'companero'
  | 'minutos'
  | 'promesa'
  | 'plata'
  | 'proyecto'
  | 'baja'
  | 'oferta'
  | 'retiro'
  | 'prueba'
  | 'otro';

/**
 * Un tramo de la carrera de una persona: un club, de qué temporada a cuál, y
 * lo que hizo ahí (dic 2026, pedido de Gabi: "si jugó 18 temporadas tiene que
 * tener la historia de los datos, dónde jugó, si ganó títulos"). Uno por pase,
 * no por partido: el guardado lleva cientos de personas y diez temporadas.
 *
 * Las temporadas son las del juego (la T1 es la primera); las de antes de la
 * T1 son cero o negativas (la prehistoria que el mundo le inventa al nacer) y
 * se muestran como año (2025 + temporada).
 */
/**
 * Lo que un jugador dejó en el club, sumado (dic 2026): la fila de "Los
 * históricos". Corto a propósito: queda guardado para siempre.
 */
export interface HistoricoDelClub {
  name: string;
  personality: Personality;
  /** Primera y última temporada con el club. */
  desde: number;
  hasta: number;
  /** Temporadas con al menos un partido o en el plantel. */
  temp: number;
  /** La racha más larga de temporadas seguidas en el club (el que se fue y volvió la corta). */
  racha?: number;
  /** Movidas del grupo que armó o en las que estuvo (pizzas, juntadas, el asadazo). */
  movidas?: number;
  pj: number;
  pts: number;
  reb: number;
  ast: number;
  min: number;
  mvp: number;
  /** Asados a los que fue. */
  asados: number;
  titulos: number;
  /** Cómo se fue, si se fue. */
  salida?: SalidaDelClub['como'];
  /** Se fue peleado (caliente, o por no bancarse a un compañero): resta un poco de cariño, no el estatus. */
  peleado?: boolean;
}

export interface TramoTrayectoria {
  club: string;
  desde: number;
  /** Última temporada jugada ahí (incluida). Sin el dato, sigue en ese club. */
  hasta?: number;
  /**
   * Partidos jugados en el tramo. En tu club, los de la planilla; afuera, una
   * estimación del mundo simulado (salvo `vs`): la pantalla la muestra con
   * "≈" y redonda, nunca con decimales. (Sin bandera aparte: en un guardado
   * con cientos de tramos, cada campo cuenta.)
   */
  pj?: number;
  /** Puntos en el tramo (igual que `pj`: reales en tu club, estimados afuera). */
  pts?: number;
  /** Partidos y puntos contra tu club: la planilla real de cada informe. */
  vs?: [number, number];
  /** Lo que ganó ahí ("Campeón Divisional B 2027", "Ascenso 2028"). */
  titulos?: string[];
  /** El tramo es en tu club. */
  tuClub?: boolean;
  /** Por qué se fue de tu club (sólo en los tramos en tu club; ver `SalidaDelClub`). */
  motivo?: MotivoSalida;
  conQuien?: { id: string; name: string };
  /** Se fue caliente: con la queja en ruptura o el rencor de una promesa rota. */
  enojado?: boolean;
  /**
   * Los clubes de antes de este tramo no se guardan: se rearman de la semilla
   * de la persona con este nivel (ver `trayectoriaCompleta`). Sólo en el
   * primer tramo de los que nacieron en el mundo.
   */
  pre?: number;
}

/** Un momento en la historia de un jugador (o del club). */
export interface TimelineEvent {
  season: number;
  /** Semana de la temporada (0 = pretemporada). */
  week: number;
  kind: TimelineKind;
  text: string;
}

/** Línea de un partido jugado: alimenta estadísticas y tendencias. */
export interface PlayerMatchEntry {
  season: number;
  week: number;
  rivalName: string;
  minutes: number;
  rating: number;
  mvp: boolean;
  won: boolean;
  points: number;
  rebounds: number;
  assists: number;
}

/** Renglón de la planilla de un partido. */
export interface BoxScoreLine {
  playerId: string;
  name: string;
  minutes: number;
  points: number;
  rebounds: number;
  assists: number;
  rating: number;
  mvp: boolean;
  /** Frase que explica la nota. */
  comment?: string;
}

/**
 * Renglón de la planilla del rival: quién les anotó. Es lo que el partido en
 * vivo ya mostraba cuarto a cuarto (`rivalBoxScore`), guardado al cerrar para
 * que el informe y la historia tengan la cara de la liga, no sólo un marcador.
 */
export interface RivalBoxLine {
  /** Id de persona del mundo (abre su ficha). */
  playerId: string;
  name: string;
  position: Position;
  points: number;
  /** Arrancó en el quinteto rival (los del banco figuran sin puntos). */
  starter: boolean;
}

// ---------- Estado emocional postpartido ----------

export type PlayerEmotion =
  | 'euforico'
  | 'orgulloso'
  | 'contento'
  | 'conforme'
  | 'indiferente'
  | 'frustrado'
  | 'molesto_minutos'
  | 'decepcionado'
  /** Se lesionó en este partido: habla del cuerpo, no de sus minutos ni del resultado. */
  | 'lesionado';

export interface PlayerMood {
  playerId: string;
  name: string;
  emotion: PlayerEmotion;
  label: string;
  text: string;
  /** Si lo que sintió es materia de queja, con qué causa (alimenta mood.ts). */
  cause?: GrievanceCause;
}

// ---------- Estado emocional unificado (mood.ts) ----------

/** Por qué está caliente. La causa manda el texto y cómo se lo puede atender. */
export type GrievanceCause = 'minutos' | 'promesa' | 'plata' | 'trato' | 'grupo' | 'proyecto';

/**
 * La queja activa de un jugador: una sola por vez (la más grave). Es la
 * memoria que le faltaba al humor: nace, escala si la ignorás, se calma si la
 * atendés y se apaga sola cuando el motivo deja de repetirse.
 */
export interface Grievance {
  cause: GrievanceCause;
  /** 1 molestia · 2 bronca · 3 ruptura. Sube por reincidencia. */
  level: number;
  /** Veces que el motivo volvió a pasar. */
  hits: number;
  season: number;
  /** Semana en la que empezó (para contar "van N fechas"). */
  sinceWeek: number;
  /** Última semana en la que el motivo se repitió (manda el decaimiento). */
  lastHitWeek: number;
  /** Veces que la atendiste: si igual vuelve a pasar, escala más rápido. */
  attended?: number;
}

export type FeeStatus = 'pagada' | 'pendiente' | 'beca_total' | 'beca_parcial';

export type ExpectedRole = 'titular' | 'rotación' | 'suplente';

export interface Player {
  id: string;
  name: string;
  age: number;
  position: Position;
  /** Habilidad real, oculta al usuario (0-100). */
  technique: number;
  /** Valoración aproximada que ve el usuario (técnica + ruido fijo). */
  visibleRating: number;
  physical: number; // 0-100
  motivation: number; // 0-100
  commitment: number; // 0-100
  social: number; // 0-100 afinidad social
  /** Confianza, oculta (0-100). Sube con buenos partidos y minutos. */
  confidence: number;
  personality: Personality;
  description: string;
  /** Retrato (design/AVATAR_SYSTEM.md). Si falta, se deriva del id del jugador. */
  appearance?: Appearance;
  /** Agenda personal: hoy solo la traen los fichados del mercado; pesa en la convocatoria. */
  agenda?: AvailabilityProfile;
  feeStatus: FeeStatus;
  /** Semanas seguidas sin pagar (solo si feeStatus = pendiente). */
  weeksUnpaid: number;
  /**
   * El moroso que se está poniendo al día (dic 2026): cada semana paga la
   * cuota y lo atrasado que toca, hasta saldarlo. Sin el dato (saves viejos),
   * no viene pagando.
   */
  saldandoCuotas?: boolean;
  expectedRole: ExpectedRole;
  status: PlayerStatus;
  /** Semanas restantes de lesión. */
  injuryWeeks: number;
  /** Por qué está de baja: lesión de verdad o un tema de laburo. Los textos
   *  ("recibió el alta") mienten si un trabajo se cuenta como lesión. */
  injuryReason?: 'fisica' | 'laboral';
  /** Semanas seguidas con estado "molesto" o "al_borde". */
  weeksUpset: number;
  /** Queja activa: la fuente única del humor accionable (ver `mood.ts`). */
  grievance?: Grievance | null;
  /** Última excusa que puso al faltar: no se le repite la próxima vez. */
  lastExcuse?: string;
  /** Rendimiento del último partido jugado (1-10), null si no jugó. */
  lastRating: number | null;
  /** Fechas seguidas sin jugar un minuto (no "sin ser titular": el que entra desde el banco las corta). */
  weeksBenched: number;
  /** Entrenamientos a los que asistió esta temporada. */
  seasonTrainings: number;
  /** Faltas técnicas acumuladas en la temporada (a la 3ª, una fecha de suspensión). */
  seasonTechs?: number;
  /** La promesa que le rompiste: el rencor persiste hasta compensarlo (o un año). */
  grudge?: { season: number; type: string; label: string } | null;
  /**
   * Cómo y cuándo dejó el club (dic 2026). El Plantel listaba juntos a los que
   * no siguieron al cerrar la pretemporada, al que no quedó tras la prueba y a
   * los que se fueron con la temporada en juego, mientras El club e Historia
   * decían "nadie se fue esta temporada". Opcional: los saves viejos no lo tienen.
   */
  salida?: SalidaDelClub;
  /** Registro semanal para promesas de titularidad/rotación: solo fechas en las que estuvo disponible. */
  promiseLog?: { season: number; week: number; started: boolean; inSquad: boolean }[];
  /** Semanas restantes de suspensión por acumulación de técnicas. */
  suspendedWeeks?: number;
  /** La ficha de conducta: lo que el club vio de él (ver `conduct.ts`). Opcional: los saves viejos arrancan sin historial. */
  record?: ConductRecord;
  /** Técnica ganada esta temporada entrenando (impulsa el progreso visible). */
  techniqueGain: number;
  leftClub: boolean;
  /**
   * El club del mundo al que se fue, si se fue a uno con nombre (el DT de
   * enfrente que lo tentó). En el verano juega ahí. Opcional (dic 2026).
   */
  seFueA?: string;
  // --- Ficha personal ---
  height: number; // cm
  hand: Hand;
  previousTeam: string;
  profession: string;
  /** Temporada en la que llegó al club. */
  joinedSeason: number;
  /** Partidos jugados con el club (para estadísticas y tendencias). */
  matchLog: PlayerMatchEntry[];
  /** Historia personal en el club. */
  timeline: TimelineEvent[];
  /**
   * Su carrera, tramo por tramo (dic 2026): los clubes de antes (si vino del
   * mundo) y el tramo en el club, que se cierra cuando se va. Opcional: los
   * saves viejos lo arman con lo que hay (ver `trayectoriaDeJugador`).
   */
  trayectoria?: TramoTrayectoria[];
}

/** Cómo se contó una convocatoria en la ficha de conducta: presente, avisó, faltó sin avisar. */
export type Presencia = 'p' | 'a' | 'f';

/**
 * La ficha de conducta (T2 del diagnóstico de septiembre): lo que el club
 * efectivamente vio de un jugador, sin el número de compromiso. Se llena
 * jugando y de acá sale la etiqueta observada ("de los que están siempre",
 * "aparece cuando quiere"). El motor sigue usando `commitment` por dentro.
 */
export interface ConductRecord {
  /** Fechas en las que se lo citó (estaba en el club y sano). */
  convocado: number;
  /** Vino (incluye llegar para el segundo tiempo). */
  presente: number;
  /** Faltó pero avisó: la vida, la agenda que te marcó al firmar, el momento del mundo. */
  avisoATiempo: number;
  /** Faltó con excusa floja o se cayó sobre la hora. */
  faltoSinAvisar: number;
  /** Semanas en las que pagó la cuota en fecha (los becados no cuentan). */
  cuotaEnFecha: number;
  /** Semanas en las que debía la cuota. */
  cuotaTarde: number;
  asadosInvitado: number;
  asadosFue: number;
  /** Las últimas convocatorias, para leer la tendencia (la primera impresión puede mentir). */
  ultimas: Presencia[];
  /**
   * Iba a faltar y lo diste vuelta vos: una charla, insistirle, recordarle lo
   * que se juega o pagarle el Uber. Cuenta como presente, pero la ficha lo
   * dice: hay una diferencia entre el que está y el que está si lo llamás.
   */
  convencido?: number;
  /** Iba a faltar y un compañero lo pasó a buscar. */
  buscado?: number;
  /**
   * Cuándo pasó a "aparece cuando quiere" (temporada y fecha): el inicio lo
   * avisa las semanas siguientes. Se borra si la etiqueta cambia.
   */
  cuandoQuiereDesde?: { season: number; week: number };
}

export interface Club {
  name: string;
  /** Los colores de la camiseta y el escudo. Los elige el jugador en el modo Carrera; si falta, el azul y blanco de siempre. */
  colors?: [string, string];
  /**
   * El escudo que eligió al fundar el club (P1-07, dic 2026; sólo Carrera).
   * Sin él, el escudo sale del id del club como el de cualquier rival.
   */
  crest?: CrestChoice;
  money: number;
  socialClimate: number; // ambiente social 0-100
  organization: number; // 0-100
  sportPrestige: number; // 0-100
  socialPrestige: number; // 0-100
}

/** Estilo de juego del rival: define contra qué tácticas sufre o castiga. */
export type RivalStyle = 'tiradores' | 'internos' | 'corredores' | 'equilibrado';

export interface Rival {
  id: string;
  name: string;
  strength: number; // 0-100
  style: RivalStyle;
}

export interface StandingRow {
  teamId: string; // 'club' para el equipo del jugador
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
}

export interface QuarterScore {
  for: number;
  against: number;
}

// ---------- Convocatoria y partido en vivo ----------

export type CallUpStatus = 'confirmado' | 'ausente' | 'lesionado';

/** Respuesta de un jugador a la convocatoria del partido de la semana. */
export interface CallUpEntry {
  playerId: string;
  playerName: string;
  status: CallUpStatus;
  /** Excusa o parte médico (null si confirmó sin drama). */
  note: string | null;
  /** Motivo estructurado de la ausencia (habilita acciones del manager). */
  reasonId?: string;
  /** Ya intentaste algo con esta ausencia (un intento por semana). */
  resolved?: boolean;
  /** Desenlace del intento, para mostrar. */
  resolution?: string;
  /** Llega para el segundo tiempo: disponible solo desde el banco. */
  lateArrival?: boolean;
  /** Confirmó pero está fundido: el manager decide si lo cuida o lo juega. */
  exhausted?: boolean;
  /** Decidiste jugarlo fundido: rinde menos y el físico puede decir basta. */
  playingExhausted?: boolean;
  /** Se cayó DESPUÉS de largar la lista: baja de último momento, sin gestión posible. */
  lastMinute?: boolean;
  /**
   * Viene, pero con menos piernas por el momento de la semana (dic 2026: los
   * parciales, "cara de no haber dormido"; el Día de la Madre, "la siesta
   * encima"). Arranca el partido con menos frescura.
   */
  cansado?: boolean;
}

export type DefenseTactic = 'hombre' | 'zona' | 'presion';
export type AttackTactic = 'estrella' | 'equipo' | 'correr';

/** Resumen del quinteto al momento de arrancar el partido. */
export interface TeamEval {
  strength: number;
  baseSkill: number;
  physicalAvg: number;
  motivationAvg: number;
  missingPositions: number;
  chemistry01: number;
  starterMinutes: number;
  rotationCount: number;
  /**
   * El grupo en la cancha (dic 2026): pares de amigos y de los que no se
   * bancan en el quinteto, el peor par por nombre, y la voz más alta de los
   * convocados con su escalón. Opcionales: un partido guardado en vivo antes
   * no los trae.
   */
  paresAmigos?: number;
  paresRivales?: number;
  /** Lo que suma la voz de los convocados al factor del grupo (`factorDelGrupo`). */
  vozSuma?: number;
  peorPar?: [string, string];
  voz?: { name: string; escalon: string };
}

/**
 * El tipo de línea de una nota del partido (P1-12, dic 2026): la lesión, la
 * expulsión o la quinta, el que llegó para el segundo tiempo, la pizarra
 * nuestra, la defensa del rival y la revancha. Antes era un emoji adelante.
 */
export type TipoNota = 'lesion' | 'roja' | 'llegada' | 'pizarra' | 'defensa' | 'rivalidad';

/** Una nota del relato o del informe: texto suelto, o con su tipo de línea (ver `game/notas.ts`). */
export type Nota = string | { texto: string; tipo: TipoNota };

export interface LiveQuarter {
  for: number;
  against: number;
  defense: DefenseTactic;
  attack: AttackTactic;
  /** Mini relato de lo que pasó en el cuarto. */
  notes: Nota[];
  /** true si es el suplementario. */
  overtime?: boolean;
  /** Puntos de cada uno de los nuestros en este cuarto (sep 2026: alimenta el relato jugada a jugada). */
  box?: Record<string, number>;
  /** Los cinco que jugaron el cuarto. */
  onCourt?: string[];
  /**
   * El cuarto por tramos (sep 2026, el reloj en vivo con el motor por
   * tramos): cada pelota muerta es un tramo con sus puntos, su planilla y los
   * cinco que lo jugaron. Los cuartos jugados antes de esto (y el
   * suplementario) no tienen tramos.
   */
  tramos?: LiveTramo[];
}

export interface LiveVitals {
  minutes: Record<string, number>;
  playerFresh: Record<string, number>;
  rivalFreshness: number;
}

/** Un tramo del cuarto: dos minutos de juego entre dos pelotas muertas. */
export interface LiveTramo {
  /** Datos reales de los extremos del tramo para acompañar el reloj visual. Opcional en saves anteriores. */
  presentation?: {
    before: LiveVitals;
    after: LiveVitals;
  };
  for: number;
  against: number;
  /** Puntos de cada uno de los nuestros en el tramo. */
  box: Record<string, number>;
  /**
   * Asistencias de cada uno de los nuestros en el tramo (dic 2026: la cancha
   * del partido en vivo muestra el pase de verdad). Sólo de lectura: la
   * planilla del partido ya las sumó. Opcional en saves anteriores.
   */
  ast?: Record<string, number>;
  /** Los cinco que jugaron el tramo. */
  onCourt: string[];
  /** Lo que pasó en la pelota muerta: cambios, minutos pedidos, la lesión. Va al relato en su minuto. */
  notes?: Nota[];
  /** Cómo defendió el rival este tramo (sep 2026: la defensa del rival cambia durante el partido). */
  rivalDefense?: DefenseTactic;
  /** Con qué pizarra jugamos este tramo: así la próxima pelota muerta sabe si cambiaste algo. */
  defense?: DefenseTactic;
  attack?: AttackTactic;
}

/**
 * Lo que el motor decide al arrancar el cuarto y sostiene tramo a tramo: el
 * día del rival, la suerte, la racha (y en qué tramo cae), los rebotes y
 * asistencias del cuarto, y los restos decimales del marcador. Vive sólo
 * mientras el cuarto está en curso.
 */
export interface QuarterContext {
  /** El día del rival (±): se sortea una vez por cuarto. */
  rivalDay: number;
  /** Cuánto del cuarto es este período: 1, o 0.5 en el suplementario (cinco minutos). Opcional en saves anteriores. */
  escala?: number;
  /** La fuerza del rival en el último tramo (con sus piernas de ese momento). */
  rivalEff: number;
  luck: number;
  momentumPts: number;
  /** El rival rompió la presión este cuarto (se sortea una vez). */
  presionRota: boolean;
  /** Tramo en el que cae la racha de cada lado (-1 si no hay), y de cuántos puntos. */
  rachaOurAt: number;
  rachaOurPts: number;
  rachaRivalAt: number;
  rachaRivalPts: number;
  rebQ: number;
  astQ: number;
  /** Rebotes de cada uno en el cuarto (para las incidencias del cierre). */
  rebBox: Record<string, number>;
  /** El ataque del último tramo (decide el suplementario si hay empate). */
  lastAtk: number;
  carryFor: number;
  carryAgainst: number;
  /** Bronca canalizada en este cuarto. */
  rage: boolean;
  /** Lo que dejó la incidencia del descanso para este cuarto. */
  atkMod: number;
  defMod: number;
  /** Lo que se decidió que pasa en este cuarto (un riesgo que se cumplió), en qué tramo. */
  eventos: { k: number; playerId: string; kind: RiesgoPendiente['kind'] }[];
  /** Ya hubo una lesión en este cuarto. */
  injured: boolean;
  /** El rival ya pidió minuto en este cuarto. */
  rivalTimeout: boolean;
  /** El rival ya cambió de defensa en este cuarto (a lo sumo una vez por cuarto). */
  rivalDefChanged?: boolean;
  /** Tramo en el que corre el minuto pedido (nuestro / del rival), -1 si no. */
  ourTimeoutAt: number;
  rivalTimeoutAt: number;
  /** Notas del cuarto que se van juntando (las de color del arranque y el cierre). */
  notes: Nota[];
  /**
   * Cuántas de las primeras notas son del descanso (los cambios del plan, del
   * DT o tuyos, los que llegaron tarde): lo que pasa en el cuarto se inserta
   * después de ellas, no antes. Sin el campo (saves viejos), al principio.
   */
  descanso?: number;
}

/** Estado del partido en curso (fase 'match'). */
export interface LiveMatchState {
  rivalId: string;
  rivalName: string;
  quarters: LiveQuarter[];
  finished: boolean;
  /** Tácticas elegidas para el próximo cuarto. */
  defense: DefenseTactic;
  attack: AttackTactic;
  /** Todos los citados al partido (titulares + banco). */
  squad: string[];
  /** Los 5 que están en cancha ahora mismo. */
  onCourt: string[];
  /** Piernas de cada citado (0-100): en cancha se gastan, en el banco se recuperan. */
  playerFresh: Record<string, number>;
  /** Minutos jugados por cada citado. */
  minutes: Record<string, number>;
  /** Planilla en vivo: puntos, rebotes y asistencias por citado. */
  stats: Record<string, { pts: number; reb: number; ast: number }>;
  /** Cambios hechos en el descanso, para el relato del próximo cuarto. */
  pendingSubNotes: Nota[];
  /**
   * Las notas de la previa (quién no llega del rival, la revancha, el que
   * arranca corto). Caen en el relato del 1er cuarto; el informe las nombra
   * "La previa", no "1er cuarto" (nov 2026). Opcional: partidos guardados antes.
   */
  previa?: Nota[];
  rivalFreshness: number;
  /** Mejor jugador en cancha: el destinatario del ataque 'estrella'. */
  starId: string;
  starName: string;
  /** Rendimiento del día por jugador (se sortea al arrancar). */
  perfs: Record<string, number>;
  /**
   * Lo que se le vio a cada uno hasta el último cuarto cerrado (D-03, dic
   * 2026): el día con un error, sólo si se nota. Es una lectura, no el dato:
   * puede equivocarse. Falta en un partido guardado de antes.
   */
  lectura?: Record<string, 'enchufado' | 'apagado'>;
  hombreQuarters: number;
  estrellaQuarters: number;
  /** El árbitro del partido (nombre y estilo): condiciona las incidencias. */
  refName?: string;
  refStyle?: 'estricto' | 'permisivo' | 'casero' | 'protagonista';
  /** Suerte acumulada, para explicar el resultado. */
  luckTotal: number;
  /** El rival metió una presión especial en el último cuarto. */
  rivalPush: boolean;
  /** Convocatoria rival del día: quiénes vinieron y cuánto pesa (opcional por compatibilidad).
   *  `presentIds` (sep 2026) son las personas del mundo que vinieron: con eso la
   *  pantalla muestra el quinteto rival con nombre y apellido. */
  rivalSquad?: { presentIds?: string[]; presentCount: number; mod: number; notes: string[] };
  /**
   * El ex del club que vino a jugar para el rival (dic 2026): uno por partido.
   * `bronca` si se fue mal (la baja, una promesa rota, la queja en ruptura):
   * juega con ganas de ganarnos. `conQuien`, el que no se bancaba.
   */
  exRival?: { id: string; name: string; hasta?: number; bronca: boolean; conQuien?: { id: string; name: string } };
  /** La referencia del ataque la elegiste vos: no se recalcula en cada cambio mientras siga en cancha. */
  starLocked?: boolean;
  /** Tensión con los jueces (0-5): percepción del equipo, afecta concentración. */
  refTension?: number;
  /** El próximo cuarto sale con bronca canalizada (+intensidad). */
  rageBoost?: boolean;
  /** Multiplicadores de una vez para el próximo cuarto que dejó una incidencia (el que salió apagado, el que defiende blando). */
  atkModNext?: number;
  defModNext?: number;
  /** Riesgos que dejó una decisión, a resolver en el próximo cuarto. */
  riesgos?: RiesgoPendiente[];
  /**
   * Los que decidiste dejar en cancha en la incidencia del descanso: juegan el
   * cuarto que viene entero, el plan y el DT no los sientan (dic 2026). Se
   * borra al arrancar el cuarto. Opcional: partidos guardados antes.
   */
  sostener?: string[];
  /** Multiplicador de la chance de lesión de cada uno por lo que resta del partido (el resentido que siguió). */
  riesgoLesion?: Record<string, number>;
  /** Los que no vuelven a entrar en este partido: expulsados, la quinta falta, el que sacaste resentido. */
  fueraDelPartido?: string[];
  /**
   * Los que ya recibieron una técnica en este partido: la segunda es la
   * expulsión (dic 2026: el relato avisaba "si vuelve a protestar es la
   * segunda técnica, y afuera" y nadie la contaba).
   */
  tecnicasHoy?: string[];
  /** Expulsados (para el informe y las noticias). */
  expulsados?: { playerId: string; name: string; motivo: string }[];
  /** Incidencia arbitral esperando una decisión del manager. */
  pendingIncident?: PendingRefIncident | null;
  /** Textos de incidencia y de color ya usados en este partido: no se repiten. */
  usedIncidents?: string[];
  /** Citados que llegan para el segundo tiempo: hasta el 3er cuarto no entran. */
  lateIds?: string[];
  /** Piloto automático de cambios entre cuartos. */
  autoRotation?: boolean;
  /** Directiva del piloto: ganar como sea o que todos sumen minutos. */
  directive?: 'ganar' | 'repartir';
  /**
   * Plan de cambios del partido cuando los cambios son tuyos (sin DT al
   * mando): 'rotar' mete una unidad distinta en cada cuarto (frescos en el 2°,
   * titulares en el 3°, cerradores al final); 'manual' deja los cinco hasta
   * que vos los muevas. Arranca en 'rotar' si hay banco (T4: jugar con cinco
   * dejó de ser el default).
   */
  plan?: MatchPlan;
  /** Tocaste el quinteto a mano en este descanso: el plan no te lo pisa. */
  manualBreak?: boolean;
  /** Reservados por una incidencia: sólo vuelven por un cambio o unidad elegidos por vos. */
  heldOut?: string[];
  /** Lesionados durante el partido (para el informe y las noticias). */
  injuries?: { playerId: string; name: string; weeks: number }[];
  /**
   * El cuarto que se está jugando, tramo a tramo (sep 2026). Entra a
   * `quarters` cuando termina. Sin esto, el próximo `PLAY_TRAMO` arranca un
   * cuarto nuevo.
   */
  enCurso?: LiveQuarter & { ctx: QuarterContext };
  /**
   * Cómo defiende el rival ahora (sep 2026). Arranca según su estilo y cambia
   * con reglas simples que no miran lo que hacés vos: presiona si pierde por
   * mucho con piernas, se mete en zona si va cómodo, vuelve a lo suyo si el
   * partido está parejo. Sin esto (saves viejos), defiende según su estilo.
   */
  rivalDefense?: DefenseTactic;
  /** Minutos pedidos por nosotros en el partido (hay dos). */
  minutosPedidos?: number;
  /** Pediste minuto: corre en el próximo tramo. */
  minutoPedido?: boolean;
  eval: TeamEval;
  /**
   * La fuerza en cancha de los dos al salto inicial, en la misma escala (dic
   * 2026): de acá lee el informe "la diferencia de nivel". Opcional: los
   * partidos guardados antes no la tienen y el informe usa la cuenta vieja.
   */
  fuerzaAlSalto?: { nuestra: number; rival: number };
}

/** Quintetos predefinidos, estilo unidades de NBA. */
export type LineupPreset = 'titulares' | 'segunda' | 'frescos' | 'cerradores';

/** Plan de cambios del partido: rotar por cuarto o mover los cinco a mano. */
export type MatchPlan = 'rotar' | 'manual';

// ---------- Cuerpo técnico ----------

export type CoachType = 'pago' | 'honorario' | 'jugador';
export type CoachProfile = 'proyecto' | 'profe' | 'quemado';

export interface Coach {
  id: string;
  name: string;
  type: CoachType;
  profile: CoachProfile;
  /** Lectura del juego (0-100): calidad de sus decisiones en el partido. */
  tactics: number;
  /** Manejo de grupo (0-100): cómo llega al vestuario. */
  people: number;
  weeklyWage: number;
  /** Si es jugador-DT, el jugador del plantel que dirige. */
  playerId?: string;
  /** Directiva que le diste para los partidos. */
  directive: 'ganar' | 'repartir';
  /** Riesgo semanal de que se lo lleve un club profesional. */
  poachRisk?: number;
}

/** Lo que pide el sponsor para renovar. */
export type SponsorCondicion =
  /** Ganar N de los partidos del contrato. */
  | 'ganar'
  /** Llegar al final con el prestigio social en N o más. */
  | 'publico'
  /** No perder ningún partido por N o más (se corta en el acto). */
  | 'sin_papelon'
  /** Llegar al final con N% del plantel al día con la cuota. */
  | 'cuotas';

/** El sponsor como contrato con condiciones (sep 2026). */
export interface SponsorContract {
  id: string;
  name: string;
  /** Lo que pone por semana. */
  weekly: number;
  weeksLeft: number;
  weeksTotal: number;
  condicion: SponsorCondicion;
  /** La meta de la condición (partidos, prestigio, puntos de paliza, porcentaje). */
  meta: number;
  /** Lo que llevás (partidos ganados en el contrato; el resto se mide al final). */
  progreso: number;
  /** Cuántas veces renovó ya (cada renovación sube el aporte). */
  renovaciones: number;
}

/**
 * Incidencia del partido con decisión pendiente (serializable). Desde sep
 * 2026 hay más situaciones que las arbitrales: cuatro faltas, un roce con un
 * rival, uno que se resiente, el árbitro casero. Las pistas de cada opción se
 * escriben con el contexto (el árbitro, la personalidad, el marcador), porque
 * la misma opción no siempre conviene.
 */
export interface PendingRefIncident {
  kind: 'falta_dudosa' | 'tecnica' | 'criterio' | 'buen_arbitraje' | 'cuatro_faltas' | 'roce' | 'resentido' | 'casero';
  playerId?: string;
  playerName?: string;
  text: string;
  options: { label: string; hint: string }[];
}

/**
 * Un riesgo que dejó una decisión y se resuelve en el próximo cuarto, en un
 * tramo al azar: la segunda técnica (expulsión), una técnica más, la quinta
 * falta. La lesión no va acá: multiplica la chance del jugador (`riesgoLesion`).
 */
export interface RiesgoPendiente {
  playerId: string;
  /** 'roja': la expulsión directa, sin técnica previa en el partido (dic 2026). */
  kind: 'expulsion' | 'roja' | 'tecnica' | 'quinta';
  chance: number;
  /**
   * Sigue en pie el resto del partido: se tira en cada cuarto que arranca con
   * él en cancha hasta que se cumpla (dic 2026: las cuatro faltas no se borran
   * en el descanso). Sin el campo, se tira una vez y se olvida.
   */
  persiste?: boolean;
}

export interface MatchResult {
  week: number;
  rivalId: string;
  rivalName: string;
  scoreFor: number;
  scoreAgainst: number;
  /** Parciales de los 4 cuartos (vacío en forfeit). */
  quarters: QuarterScore[];
  /** Jugadas destacadas del relato (vacío en forfeit). */
  highlights: Nota[];
  won: boolean;
  forfeit: boolean;
  mvpId: string | null;
  mvpName: string | null;
  summary: string;
  reasons: string[];
  lockerRoom: string[];
  effects: Nota[];
  /** Planilla del partido, ordenada por puntos (vacía en forfeit). */
  box: BoxScoreLine[];
  /** La planilla de ellos: quién les anotó, ordenada por puntos (opcional: los informes de antes no la tienen). */
  rivalBox?: RivalBoxLine[];
  /** Cómo quedó cada uno del plantel al terminar (vacío en forfeit). */
  moods?: PlayerMood[];
}

export interface Objective {
  id: string;
  label: string;
  target: number;
}

/** Resumen de una temporada ya jugada (para el palmarés del club). */
export interface PastSeason {
  season: number;
  record: string;
  position: number;
  outcome: string;
  money: number;
  /** En qué categoría se jugó ("Liga Universitaria · Divisional B"). Saves viejos: sin dato. */
  division?: string;
  /** Si esa temporada terminó con ascenso o descenso, y a dónde. */
  moved?: { kind: 'ascenso' | 'descenso'; to: string };
  /** Cuántas fechas tuvo (7 en el Comercio, 9 en el resto): etiqueta sus semanas en la historia. Saves viejos: sin dato. */
  seasonLength?: number;
  /** La figura del año (nov 2026): el nombre, para la vitrina. Saves viejos: sin dato. */
  figura?: string;
}

export type NewsTone = 'good' | 'bad' | 'neutral';

/**
 * De dónde viene una noticia, para su ícono de línea (P1-12, dic 2026): antes
 * viajaba como emoji al principio del texto (📰, 💬, 📅) y la UI lo detectaba.
 */
export type TipoNoticia = 'liga' | 'grupos' | 'barrio';

export interface NewsItem {
  week: number;
  text: string;
  tone: NewsTone;
  /** Sin tipo, la noticia es del club (la crónica la marca con un punto). */
  tipo?: TipoNoticia;
}

export interface LedgerEntry {
  week: number;
  concept: string;
  amount: number; // positivo = ingreso, negativo = gasto
}

export interface ActiveEvent {
  defId: string;
  playerId?: string;
  playerId2?: string;
  /** Un contacto de la libreta (modo Carrera) que todavía no es jugador: id en `libretaPendiente`. */
  contactId?: string;
  /** La semana en que se hizo la promesa que este eslabón cobra (mira el historial desde ahí). */
  fromWeek?: number;
  /** Lo que los eslabones anteriores dejaron decidido (tarjetas vendidas, precio…): números chicos, sin estado aparte. */
  payload?: Record<string, number>;
}

/** Evento encadenado: una decisión de hoy lo agenda para dispararse semanas
 *  después con los mismos protagonistas. Se descarta si cambia la temporada
 *  o si el protagonista dejó el club. */
export interface ScheduledEvent {
  defId: string;
  season: number;
  week: number;
  playerId?: string;
  playerId2?: string;
  /** La semana del eslabón anterior, para los que juzgan lo que pasó desde entonces. */
  fromWeek?: number;
  /** Lo decidido en los eslabones anteriores, que el siguiente necesita. */
  payload?: Record<string, number>;
}

export type Phase =
  | 'preseason'
  | 'preseasonEnd'
  | 'planning'
  | 'callUp'
  | 'lineup'
  | 'match'
  | 'matchResult'
  | 'seasonEnd'
  | 'gameOver';

// ---------- Pretemporada y fichajes ----------

/** Situación de cada jugador del plantel anterior al arrancar la pretemporada. */
export type ContinuityStatus =
  | 'confirmado'
  | 'dudando'
  | 'no_respondio'
  | 'quiere_irse'
  | 'retirado'
  | 'pide_condicion';

/** Qué tan bien conoce el usuario a un jugador fichable. */
export type KnowledgeLevel = 'muy_conocido' | 'conocido' | 'referencias' | 'poco_conocido' | 'desconocido';

/** Condiciones que puede pedir un jugador para venir o quedarse. */
export type DemandType =
  | 'fichaje_pagado' // que el club pague su pase
  | 'beca' // no pagar cuota
  | 'beca_parcial' // cuota reducida
  | 'titularidad'
  | 'minutos' // lugar asegurado en la rotación
  | 'amigo' // que también venga un amigo
  | 'competitivo' // quiere un equipo que pelee arriba
  | 'ambiente' // le importa el clima social
  | 'sin_entrenar'; // no piensa entrenar regularmente

export type FeeAttitude = 'completa' | 'parcial' | 'beca';

export interface MarketPlayer {
  id: string;
  name: string;
  age: number;
  height: number; // cm
  position: Position;
  previousTeam: string;
  /** Atributos reales, ocultos al usuario. */
  technique: number;
  physical: number;
  commitment: number;
  social: number;
  personality: Personality;
  sportRep: number; // reputación deportiva 0-100
  socialRep: number; // reputación social 0-100
  signingCost: number; // lo que cuesta traerlo (pase/gestión)
  feeAttitude: FeeAttitude; // qué cuota está dispuesto a pagar
  demand: DemandType | null;
  /** Flexibilidad oculta (0-1) para negociar su exigencia. */
  flexibility: number;
  knowledge: KnowledgeLevel;
  knowledgeSource: string; // por qué lo conocés (o no)
  availability: 'libre' | 'escuchando_ofertas';
  /** Agenda personal (días bloqueados, horarios, interior). Se conoce al contactarlo. */
  agenda?: AvailabilityProfile;
  /**
   * `descartado` (dic 2026): lo bajó el manager de la lista por las malas
   * referencias. No es un "no" del jugador: la libreta no lo trae de vuelta
   * como "el que en el verano te dijo que no".
   */
  status: 'disponible' | 'fichado' | 'rechazo' | 'perdido' | 'descartado';
  /** Estimaciones que ve el usuario (ruido según conocimiento). */
  estTechnique: number;
  estPhysical: number;
  /** Ya lo contactaste: su exigencia y su cuota son conocidas. */
  contacted: boolean;
  /** Si viene del mundo (agente libre real): el id de esa persona. */
  worldPlayerId?: string;
  // --- La libreta del modo Carrera (ver carrera.ts) ---
  /** Quién es para vos ("Tu primo", "Compañero de laburo de X"). */
  relacion?: string;
  /** Por qué vendría, y qué te va a pedir. */
  porQue?: string;
  /** Quién te lo pasó: 'vos' en la libreta del arranque, o el nombre del firmado que abrió su agenda. */
  viaDe?: string;
  /** Cuántos contactos suyos abre si firma (oculto). */
  abre?: number;
  /** Veces que preguntó "¿quién más va?" y no firmó. */
  dudas?: number;
  /** Jugó en el club (dic 2026): para ficharlo primero hay que hablar con él. */
  ex?: boolean;
  /** Lo que salió de la charla con el ex: cómo está y lo que dijo. */
  charla?: { disposicion: DisposicionDelEx; texto: string };
}

/** Un mensaje de la previa entre clubes (jugador rival real, tu vestuario o el delegado). */
export interface BanterMessage {
  side: 'rival' | 'own' | 'delegado';
  name: string;
  /** Para el retrato del rival (persona del mundo). */
  worldPlayerId?: string;
  /** Para el retrato del tuyo. */
  playerId?: string;
  personality?: Personality;
  age?: number;
  text: string;
  /** Este mensaje es la apuesta del asado: la UI muestra los botones acá. */
  isBet?: boolean;
}

/** Reacción diferida de un evento: se comunica y aplica semanas después. */
export interface DelayedNote {
  season: number;
  week: number;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
  playerId?: string;
  /** Ajustes chicos al aplicarse (solo si el jugador sigue en el club). */
  motivation?: number;
  climate?: number;
}

/**
 * Amigo invitado a probarse: entrena una semana con el equipo y recién después
 * decidís si lo sumás. Vive fuera de `players` hasta que lo aceptás.
 */
export interface TrialCandidate {
  /** El jugador ya generado, todavía fuera del plantel. */
  player: Player;
  inviterId: string;
  inviterName: string;
  /** Semana en que se sumó a entrenar. */
  arrivedWeek: number;
  /** Cómo rindió en la práctica (1-10); null hasta que entrena esa semana. */
  practiceRating: number | null;
  /** Frase de cómo se lo vio en la práctica (vacía hasta que entrena). */
  practiceNote: string;
}

/** Condición aceptada que queda registrada como promesa del club. */
export interface ClubPromise {
  playerId: string;
  playerName: string;
  type: DemandType;
  label: string;
  season: number;
  /** Ya se rompió y el jugador reaccionó (no se vuelve a evaluar). */
  broken?: boolean;
  /** Ya te encaró una vez por esta promesa (la charla previa a la ruptura). */
  warned?: boolean;
}

/** Una entrada de las listas de fin de pretemporada: id para abrir la ficha + texto a mostrar. */
export interface PreseasonSummaryEntry {
  id: string;
  label: string;
}

export interface PreseasonSummaryData {
  roster: PreseasonSummaryEntry[];
  lost: PreseasonSummaryEntry[];
  signed: PreseasonSummaryEntry[];
  emergency: PreseasonSummaryEntry[];
  moneySpent: number;
  projectedWeeklyFees: number;
  projectedWeeklyCosts: number;
  scholarships: number;
  promises: string[];
  strengths: string[];
  risks: string[];
  consequences: string[];
  /**
   * Por qué no hubo temporada, si no la hubo (dic 2026): 'quiebra' es la caja
   * que llegó en rojo al cierre de la lista después del aviso del cierre de la
   * temporada (P0-03). Sin el dato, la de siempre: la Carrera que no juntó ocho.
   */
  sinTemporada?: 'quiebra';
}

export interface PreseasonEventState {
  defId: string;
  targetIds: string[];
}

export interface PreseasonState {
  week: number; // 1..totalWeeks
  totalWeeks: number;
  gestionesLeft: number;
  /**
   * Divisional elegida en la inscripción (null = todavía no eligió; si llega
   * así al cierre, la comisión lo anota a último momento en la de siempre,
   * con recargo). undefined = save de antes de que existiera la oferta.
   */
  chosenDivisionId?: string | null;
  /** Situación de cada jugador del plantel anterior (por id). */
  continuity: Record<string, ContinuityStatus>;
  /** Condición que pide cada jugador del plantel con 'pide_condicion'. */
  playerDemands: Record<string, DemandType>;
  market: MarketPlayer[];
  /** Negociación abierta en el modal (id de jugador o de fichable). */
  negotiation: { targetId: string; isMarket: boolean } | null;
  /** Ya usaste tu contraoferta con este id. */
  counterUsed: Record<string, boolean>;
  /** Ya le pediste prioridad de agenda a este fichable. */
  priorityUsed?: Record<string, boolean>;
  /** Desenlace de la última gestión, para mostrar en el modal. */
  actionOutcome: string | null;
  /** Eventos ya disparados esta pretemporada: no se repiten ("la figura pide
   *  beca" dos semanas seguidas era el chiste contado dos veces). */
  eventLog?: string[];
  pendingEvent: PreseasonEventState | null;
  eventOutcome: string | null;
  /** Registro de todo lo que pasó en la pretemporada. */
  log: string[];
  moneySpent: number;
  summary: PreseasonSummaryData | null;
  /**
   * Modo Carrera, primera pretemporada: el "mercado" es tu libreta de
   * contactos. Fichar es pedir un favor, cada firmado abre su agenda, y si no
   * juntás el mínimo no hay temporada.
   */
  libreta?: boolean;
  /**
   * El club cambió de categoría en el verano que abre esta pretemporada
   * (ascenso o descenso, y de dónde viene). La inscripción lo cuenta en vez
   * de decir "tu categoría de siempre" de una divisional que pisás por
   * primera vez. undefined = no se movió, o save de antes.
   */
  movido?: { kind: 'ascenso' | 'descenso'; fromDivisionId: string };
}

// ---------- Mundo: ligas, clubes, equipos y jugadores rivales ----------
// Capa nueva y modular: el juego clásico sigue usando rivals/schedule/standings,
// y el mundo los espeja con entidades completas (compatibilidad vía legacyRivalId).

export type WeekDay = 'lunes' | 'martes' | 'miércoles' | 'jueves' | 'viernes' | 'sábado' | 'domingo';

export interface League {
  id: string;
  name: string;
  kind: 'universitaria' | 'libre' | 'veteranos';
  minAge?: number;
  divisionCount: number;
  rules: string[];
}

export interface Division {
  id: string;
  leagueId: string;
  name: string;
  level: number;
  gameDay: WeekDay;
  gameTimes: string[];
  altDays: WeekDay[];
}

export interface SeasonInfo {
  id: string;
  number: number;
  year: number;
  /** ISO de la fecha del partido de la semana 1. */
  startDate: string;
}

export interface WorldClub {
  id: string;
  name: string;
  /** Colores de la camiseta: [principal, vivo/secundario]. */
  colors: [string, string];
  /** Año de fundación (para la chapa institucional). */
  founded: number;
  /** Prestigio del club rival; el del usuario vive en GameState.club. */
  sportPrestige: number;
  socialPrestige: number;
  isUser?: boolean;
}

export interface Team {
  id: string;
  clubId: string;
  name: string;
  category: 'mayores' | '+35' | 'social';
  status: 'activo' | 'inactivo';
  venueId: string;
  delegate: string;
  /** DT del equipo (para rivales es color; el del usuario vive en GameState.coach). */
  coachName?: string;
  coachType?: CoachType;
  /** Id del rival del sistema clásico al que mapea (compatibilidad). */
  legacyRivalId?: string;
}

export interface Venue {
  id: string;
  name: string;
  neighborhood: string;
}

export interface CompetitionEntry {
  teamId: string;
  leagueId: string;
  divisionId: string;
  seasonId: string;
  status: 'activa' | 'baja';
  fee: number;
  registeredWeek: number;
}

/** Inscripción de un jugador: máx. una activa por playerId + leagueId + seasonId. */
export interface PlayerRegistration {
  id: string;
  playerId: string;
  teamId: string;
  leagueId: string;
  seasonId: string;
  status: 'activa' | 'baja';
  registeredWeek: number;
  endWeek?: number;
}

export interface AvailabilityProfile {
  /** Probabilidad base de estar para un partido cualquiera (0-1). */
  baseChance: number;
  blockedDays: WeekDay[];
  /** Solo puede en estos horarios (vacío = cualquiera). */
  onlyTimes: string[];
  lateChance: number;
  residence: string;
  /** Km a la capital; > 50 se considera del interior. */
  distanceKm: number;
  notes: string[];
}

/** Jugador del mundo (rivales): persona independiente de sus equipos. */
export interface WorldPlayer {
  /** Id de persona, estable de por vida (no un slot de plantel). */
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  position: Position;
  secondaryPositions: Position[];
  /** Nivel estimado desde afuera (0-100). */
  level: number;
  personality: Personality;
  commitment: number;
  reliability: number;
  prestige: number;
  availability: AvailabilityProfile;
  injuryWeeks: number;
  /**
   * Club actual, por NOMBRE (la clave estable entre temporadas: los slots
   * r1/o1 se reasignan con los ascensos). undefined = quedó libre.
   */
  clubName?: string;
  /** Temporada en la que llegó a su club actual. */
  joinedSeason?: number;
  /** Veces que jugó contra el club del usuario (conocimiento por persona). */
  timesFaced?: number;
  /** Pasó por el club del usuario antes de emigrar al mundo. */
  exUserClub?: boolean;
  /**
   * Su carrera, tramo por tramo (dic 2026). La prehistoria se la inventa el
   * mundo al nacer (determinista); desde ahí, cada verano cierra y abre
   * tramos de verdad. Opcional: los saves viejos la reciben en el próximo
   * armado del mundo.
   */
  trayectoria?: TramoTrayectoria[];
  /**
   * El ex del club guarda su ficha de cuando jugaba con nosotros (dic 2026):
   * si vuelve, vuelve la misma persona (su id, su historia, su planilla, su
   * conducta, sus amistades). La planilla va apretada en filas.
   */
  ficha?: FichaDelEx;
  /**
   * Después de un reencuentro en buenos términos, dijo "si me llamás, vengo":
   * la temporada en que lo dijo. El verano siguiente aparece en el mercado.
   */
  puertaAbierta?: number;
}

/** Un partido de la planilla, en una fila: temporada, semana, rival, minutos, nota, figura, ganó, puntos, rebotes, asistencias. */
export type FilaDePlanilla = [number, number, string, number, number, 0 | 1, 0 | 1, number, number, number];

/** La ficha guardada del que se fue (ver `WorldPlayer.ficha`). */
export type FichaDelEx = Omit<Player, 'matchLog' | 'trayectoria'> & { planilla: FilaDePlanilla[] };

/** Cómo lo encuentra al ex la charla para volver (ver `exJugadores.ts`). */
export type DisposicionDelEx = 'abiertas' | 'ya_no_esta' | 'sigue' | 'resentido' | 'neutral';

export type FixtureStatus = 'programado' | 'jugado' | 'reprogramado' | 'suspendido';

export interface WorldFixture {
  id: string;
  seasonId: string;
  leagueId: string;
  divisionId: string;
  week: number;
  date: string; // ISO
  time: string;
  homeTeamId: string;
  awayTeamId: string;
  venueId: string;
  status: FixtureStatus;
  scoreHome?: number;
  scoreAway?: number;
  isUserMatch: boolean;
  /** Etiqueta especial ('Semifinal · Copa de Oro'); vacío en fase regular. */
  label?: string;
}

// ---------- Playoffs: Copa de Oro y Copa de Plata ----------

export type CupTier = 'oro' | 'plata';
export type PlayoffRound = 'semifinal' | 'final';

/** Un cruce de playoffs. Los equipos usan ids clásicos ('club' o rivalId). */
export interface PlayoffTie {
  id: string;
  cup: CupTier;
  round: PlayoffRound;
  week: number;
  homeId: string;
  awayId: string;
  scoreHome?: number;
  scoreAway?: number;
  winnerId?: string;
  isUserMatch: boolean;
}

export interface PlayoffsState {
  /** El usuario clasificó a alguna copa. */
  qualified: boolean;
  userCup: CupTier | null;
  ties: PlayoffTie[];
  champions: { oro?: string; plata?: string };
}

export interface WorldState {
  season: SeasonInfo;
  leagues: League[];
  divisions: Division[];
  venues: Venue[];
  clubs: WorldClub[];
  teams: Team[];
  /**
   * Solo rivales: los jugadores del usuario viven en GameState.players.
   * Persiste entre temporadas: las personas siguen, los equipos se rearman.
   */
  players: WorldPlayer[];
  registrations: PlayerRegistration[];
  entries: CompetitionEntry[];
  fixtures: WorldFixture[];
  /** Contador de ids de persona (crece de por vida, nunca se reusa). */
  playerSeq?: number;
}

// ---------- Expansión del club: segundo equipo en otra liga (etapa 6) ----------

/** Renglón de la tabla del torneo del segundo equipo (incluye al club). */
export interface SecondTeamRow {
  teamId: string;
  /** Para abrir la ficha del club rival (ClubLink); el del usuario navega a plantilla. */
  clubId: string;
  name: string;
  /** Fuerza del rival (la del club se recalcula con el plantel inscripto). */
  strength: number;
  wins: number;
  losses: number;
}

/** Segundo equipo del club inscripto en otra liga. Vive una temporada. */
export interface SecondTeamState {
  leagueId: string;
  divisionId: string;
  teamId: string;
  name: string;
  /** Jugadores del plantel con ficha en este equipo (comparten semana a semana). */
  playerIds: string[];
  /** Tabla del torneo; el fixture es una rueda todos contra todos. */
  table: SecondTeamRow[];
  /** Fechas ya jugadas del torneo. */
  round: number;
  lastResult: string | null;
  finished: boolean;
}

export interface GameState {
  saveVersion: number;
  seed: number;
  /** Temporada en curso (1, 2, 3…). */
  seasonNumber: number;
  /** Objetivos que la comisión directiva fijó para esta temporada. */
  objectives: Objective[];
  /** Temporadas anteriores del club (carrera). */
  pastSeasons: PastSeason[];
  week: number; // 1..seasonLength
  seasonLength: number;
  phase: Phase;
  club: Club;
  players: Player[];
  /**
   * Los nombres de los que pasaron por el club y ya no están en `players`
   * (cada verano se borran los que se fueron). Sirve para que un recluta o un
   * jugador del mercado no llegue con el nombre de uno que la Historia ya
   * cuenta (dic 2026: "Joaco Píriz dejó el club. Se mudó por trabajo" en la
   * T3 y "Llegó Joaco Píriz a prueba" en la T4, otra persona). Opcional: los
   * guardados de antes arrancan sin memoria.
   */
  exNombres?: string[];
  /**
   * Los históricos del club (dic 2026): los números de cada uno que jugó acá,
   * guardados cada verano antes de que el plantel suelte a los que se fueron.
   * Los que siguen se cuentan en vivo desde su ficha. Opcional: los saves
   * viejos arrancan con lo que tenga el plantel de hoy.
   */
  historicos?: Record<string, HistoricoDelClub>;
  /**
   * El escalón ya anunciado de cada uno (dic 2026): para decir "ya es Leyenda"
   * una sola vez, cuando sube. Opcional: un guardado de antes lo arma callado
   * la primera vez, sin anunciar a todo el plantel de golpe.
   */
  escalonesAnunciados?: Record<string, 'referente' | 'favorito' | 'idolo' | 'leyenda'>;
  rivals: Rival[];
  /** rivalId que enfrenta el club cada semana (índice = semana - 1). */
  schedule: string[];
  standings: StandingRow[];
  /** Acciones elegidas esta semana (ids), máximo 2. */
  actionsChosen: string[];
  /** Acciones ya aplicadas esta semana con su resultado. */
  actionsLog: string[];
  /** Ids de acciones de único uso ya realizadas en la temporada. */
  actionsUsed: string[];
  pendingEvent: ActiveEvent | null;
  /** Texto con el desenlace del último evento resuelto (para mostrar en el modal). */
  eventOutcome: string | null;
  /** Ids de los implicados en ese desenlace: sus caras acompañan la reacción. */
  eventOutcomePeople?: string[];
  /** Reacciones diferidas pendientes (se aplican al avanzar la semana). */
  delayed?: DelayedNote[];
  /** Eventos encadenados pendientes: consecuencias interactivas de decisiones previas. */
  scheduledEvents?: ScheduledEvent[];
  /** Últimos eventos semanales sorteados: alimenta el cooldown anti-repetición. */
  eventLog?: { id: string; season: number; week: number }[];
  starters: string[]; // ids de los 5 titulares elegidos
  /** Ids de los jugadores de rotación (entran desde el banco, máx. 5). */
  rotation: string[];
  /** Confirmación de asistencia al partido de la semana (se sortea tras las decisiones). */
  callUp: CallUpEntry[];
  /** Partido en curso; null fuera de la fase 'match'. */
  live: LiveMatchState | null;
  lastMatch: MatchResult | null;
  history: MatchResult[];
  news: NewsItem[];
  ledger: LedgerEntry[];
  memorableMoments: string[];
  /** Historia del club: fundación, temporadas, hazañas, fichajes y salidas. */
  clubTimeline: TimelineEvent[];
  /** Jugadores que abandonaron el club durante la temporada. */
  playersLeftCount: number;
  /** Semanas restantes de contrato con sponsor (0 = sin sponsor). Espejo de `sponsor.weeksLeft`. */
  sponsorWeeks: number;
  /**
   * El sponsor como contrato con condiciones (sep 2026, la economía con arco):
   * quién es, cuánto pone, y qué pide para renovar. Sin esto y con
   * `sponsorWeeks > 0` (saves viejos), es la pizzería de siempre sin condición.
   */
  sponsor?: SponsorContract | null;
  /** Semana de la última rifa: el barrio se cansa si le vendés otra enseguida. */
  ultimaRifa?: number;
  gameOverReason: string | null;
  /**
   * Semanas seguidas que la caja cerró en rojo (sep 2026, decidido por Gabi:
   * la Carrera no quiebra en el primer aviso). La primera es un aviso de la
   * comisión; a la segunda el club se retira de la liga. Vuelve a cero apenas
   * una semana cierra en positivo. Opcional: los saves viejos arrancan en cero.
   */
  semanasEnRojo?: number;
  startingMoney: number;
  /** Promesas hechas a jugadores (condiciones aceptadas). */
  promises: ClubPromise[];
  /** Estado de la pretemporada (null durante la temporada regular). */
  preseason: PreseasonState | null;
  /** El mundo: ligas, equipos, jugadores rivales, inscripciones y fixture. */
  world: WorldState;
  /** Playoffs de la divisional (Copa de Oro / Copa de Plata); null en fase regular. */
  playoffs: PlayoffsState | null;
  /** El DT del equipo principal (null = dirigís vos). */
  coach: Coach | null;
  /** Candidatos a DT disponibles esta temporada. */
  coachMarket: Coach[];
  /** Amigo a prueba: entrena una semana antes de que decidas sumarlo (null si no hay). */
  trialCandidate: TrialCandidate | null;
  /** Divisional donde compite el club (id de world Divisions). Cambia con ascensos/descensos. */
  divisionId: string;
  /**
   * La composición de TODAS las demás divisionales del mundo (la del club son
   * `rivals`). Clave: id de divisional. Persiste entre temporadas: acá quedan
   * asentados los ascensos y descensos de toda la pirámide, jueguen donde
   * jueguen el club y sus rivales.
   */
  worldDivisions: Record<string, Rival[]>;
  /**
   * Ligas que le guardan el lugar al club porque se fue a jugar a otra: la
   * divisional donde estaba te espera para la pretemporada siguiente. Los
   * rivales de esa divisional siguen su vida en `worldDivisions` mientras
   * tanto (suben y bajan sin vos).
   */
  heldDivisionIds?: string[];
  /** Segundo equipo del club en otra liga (etapa 6); opcional para no migrar saves. */
  secondTeam?: SecondTeamState | null;
  /** Dificultad de faltas y lesiones (elegida al crear la partida; saves viejos = medio). */
  absenceDifficulty?: AbsenceDifficulty;
  /**
   * Cómo empezó la partida: 'club' (Atlético El Parque en marcha, el de
   * siempre) o 'carrera' (el club desde cero: sin plantel, con una libreta de
   * contactos). Opcional: los saves viejos son 'club'.
   */
  mode?: 'club' | 'carrera';
  /**
   * La libreta sigue viva en la temporada (modo Carrera): los contactos que
   * no firmaron en la pretemporada de la fundación —dijeron que no, dudaron,
   * o no llegaste a llamarlos— pueden volver a aparecer en un evento. Cada
   * uno sale de acá cuando vuelve a aparecer, firme o no.
   */
  libretaPendiente?: MarketPlayer[];
  /** Convocatoria al asado de esta semana (respuestas del plantel); opcional para no migrar saves. */
  asadoPlan?: AsadoPlan | null;
  /** Cómo salió el asado de esta semana (para el informe y el partido). */
  lastAsado?: AsadoReport | null;
  /** Asados de la temporada: semana, asistencia y quiénes fueron (alimenta objetivos y memoria). */
  asadoHistory?: AsadoRecord[];
  /** Ajustes vivos de afinidad entre pares (clave: ids ordenados "a|b"). Persiste entre temporadas. */
  affinityBonus?: Record<string, number>;
  /** La espina clavada: el rival que nos eliminó o nos ganó la final. Persiste hasta la revancha. */
  /**
   * La espina clavada. `rivalName` (nov 2026) es lo que lo identifica entre temporadas:
   * los ids de rival son lugares de la divisional (r1…r9 por fuerza) y se reasignan
   * cada verano, así que el id solo apuntaba a otro club en la temporada siguiente.
   */
  nemesis?: { rivalId: string; reason: string; rivalName?: string } | null;
  /**
   * Momento del mundo de esta semana: algo que pasa en la ciudad (juega la
   * Selección, paro de ómnibus, finde largo) y golpea la convocatoria de LOS
   * DOS equipos, sin mirar el compromiso de nadie. Se anuncia al arrancar la
   * semana para poder planificar. Opcional: sin migración de saves.
   */
  weekMoment?: {
    id: string;
    title: string;
    /** El anuncio de la previa ("El jueves juega la Selección…"). */
    text: string;
    /** Día del momento, para el calendario semanal. */
    day: WeekDay;
  } | null;
  /** La previa que se pica: mensajes entre clubes esta semana (feed efímero). */
  weekBanter?: {
    week: number;
    messages: BanterMessage[];
  } | null;
  /**
   * Temporada en la que la asamblea de delegados aprobó multar al que
   * presenta la planilla con seis o menos (dic 2026: el texto lo anunciaba y
   * no pasaba nada). Opcional: los saves viejos no la tienen.
   */
  multaConSeis?: number;
  /** Desde qué fecha corre esa multa: la que sigue a la asamblea (sin él, desde el arranque). */
  multaConSeisDesde?: number;
  /**
   * La semilla del mundo de esta partida (dic 2026, P1-17): se fija al crearla
   * y no cambia. De ella salen el orden del fixture del club y cómo vota cada
   * delegado en la asamblea: dos partidas distintas no arrancan contra el mismo
   * rival ni votan igual. Opcional: un save viejo la toma de `seed` en su
   * próximo verano, y la temporada en juego no se toca.
   */
  worldSeed?: number;
  /**
   * Lo que se arregló con el juez antes del partido (`arbitro_de_la_fecha`,
   * dic 2026): el que prometió "ni una palabra" no se come una técnica ese
   * partido, y el saludo al juez baja un poco las técnicas del equipo. Vale
   * sólo para la fecha en que se decidió.
   */
  juezDeLaFecha?: { season: number; week: number; bocaCerrada?: string; saludo?: boolean } | null;
  /**
   * La asamblea aprobó la cuota extra para árbitros pagos (dic 2026): desde la
   * fecha `desde` y hasta el fin de esa temporada, el juez casero no dirige.
   */
  arbitrosPagos?: { season: number; desde: number };
  /** Apuesta de asado con el rival de la semana (el que pierde lo paga). */
  asadoBet?: {
    week: number;
    rivalId: string;
    rivalName: string;
    status: 'propuesta' | 'aceptada' | 'rechazada' | 'ganada' | 'perdida';
  } | null;
  /** Ganaste una apuesta: el próximo asado lo paga el rival (se consume al usarlo). */
  asadoBetPrize?: { rivalName: string } | null;
  /** Cuándo se largó la lista esta semana: 2 días antes (default) o sobre la hora. */
  callUpTiming?: 'temprana' | 'tarde';
  /**
   * Deuda de inscripción: la liga de siempre te fió porque te conoce (las
   * nuevas cobran contado). Se paga en cuotas semanales automáticas; cada
   * semana que la caja no llega hay presión, y a la tercera impaga la liga
   * no te habilita la fecha. Opcional para no migrar saves.
   */
  inscriptionDebt?: {
    /** Lo que la liga fió al cierre de la pretemporada. */
    total: number;
    /** Lo que falta devolver. */
    remaining: number;
    leagueName: string;
    /** Semanas seguidas en que la cuota del fiado no se pudo pagar. */
    missedWeeks: number;
    /** La liga ya avisó: la próxima fecha no se habilita si no te ponés al día. */
    sanctionPending?: boolean;
    /** El castigo ya cayó una vez (los puntos se perdieron en la mesa). */
    sanctioned?: boolean;
  } | null;
}

// ---------- Asado con convocatoria ----------

export type AsadoAnswer = 'va' | 'duda' | 'no_va';

export interface AsadoRsvp {
  playerId: string;
  answer: AsadoAnswer;
  /** Por qué no viene (solo para no_va): laburo, familia, bronca… */
  reason?: string;
}

export interface AsadoPlan {
  /** Semana para la que vale la convocatoria (si cambia la semana, se descarta). */
  week: number;
  rsvps: AsadoRsvp[];
}

export type AsadoTier = 'fieston' | 'bueno' | 'flojo' | 'papelon';

export interface AsadoReport {
  week: number;
  season: number;
  /** Ids de los que estuvieron en la mesa. */
  attended: string[];
  /** Los que faltaron, con su motivo (incluye a los que confirmaron y se cayeron). */
  missed: { playerId: string; reason: string }[];
  /** Asistencia sobre el plantel activo (0-1). */
  ratio: number;
  tier: AsadoTier;
  rained: boolean;
  /** Frases de color: sociedades nuevas, anécdotas, caras largas. */
  highlights: string[];
}

export interface AsadoRecord {
  week: number;
  ratio: number;
  /** true si fue más de la mitad del plantel: cuenta para la comisión. */
  good: boolean;
  attended: string[];
}
