import { addPairBonus } from './asado';
import { settleAsadoBet } from './banter';
import { BALANCE, clamp } from './balance';
import { recordCallUpConduct } from './conduct';
import { buildMoods, hasMinutesPromise, moodCauseFor, type EmotionContext } from './emotions';
import { fragilityOf, MATCH_INJURY_NOTES, rollInjuryWeeks } from './injuries';
import { leagueNewsForWeek, refereeOfWeek, rivalryWith, settleRivalryAfterMatch, type OtherResult } from './leagueLife';
import { bumpGrievance, siguienteEnLaFicha, sootheGrievance } from './mood';
import { fallbackNote, quarterFlavor, rollRefIncident } from './narrative';
import { aporteEnPlanilla, computeRating, type PlayerRating } from './rating';
import { canastaDecisiva } from './relato';
import { fechaLabel, logClubEvent, logPlayerEvent, semanaDeLaHistoria } from './timeline';
import { listaY } from './nombres';
import { cansancioDelRival, momentById, PIERNAS_DEL_MOMENTO } from './moments';
import { cruceDelClub } from './playoffs';
import { rollRivalMatchday, USER_TEAM_ID } from './world';
import { standingsPosition } from './standings';
import { exEnElRival, previaDelEx, reencuentroDespues } from './exJugadores';
import { escalonDe, factorDelGrupo, paresDelQuinteto, vozDelGrupo } from './historicos';
import type {
  AttackTactic,
  BoxScoreLine,
  DefenseTactic,
  GameState,
  LineupPreset,
  LiveMatchState,
  LiveQuarter,
  MatchPlan,
  MatchResult,
  Player,
  PlayerMood,
  Position,
  QuarterContext,
  Rival,
  RivalBoxLine,
  TeamEval,
  WorldPlayer,
  Nota,
} from './types';
import { Rng, seedFromString } from './rng';
import { claveNota, conTexto, nota, textoNota } from './notas';

const ALL_POSITIONS: Position[] = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];
const Q_NAMES = ['1er cuarto', '2do cuarto', '3er cuarto', '4to cuarto'];

/** Fuerza efectiva de un jugador: técnica modulada por físico, motivación y confianza. */
export function playerEffective(p: Player): number {
  const physicalFactor = 0.55 + 0.45 * (p.physical / 100);
  const motivationFactor = 0.72 + 0.28 * (p.motivation / 100);
  const confidenceFactor = 0.9 + 0.2 * (p.confidence / 100);
  return p.technique * physicalFactor * motivationFactor * confidenceFactor;
}

export function isSelectable(p: Player): boolean {
  return !p.leftClub && p.status !== 'lesionado' && !(p.suspendedWeeks && p.suspendedWeeks > 0);
}

export function activePlayers(players: Player[]): Player[] {
  return players.filter((p) => !p.leftClub);
}

/** Ids de los que faltan al partido de esta semana con alguna excusa. */
export function matchAbsentIds(state: GameState): Set<string> {
  return new Set(state.callUp.filter((c) => c.status === 'ausente').map((c) => c.playerId));
}

/** Disponible para el partido de la semana: sano, en el club y sin excusa. */
export function availableForMatch(state: GameState, p: Player): boolean {
  return isSelectable(p) && !matchAbsentIds(state).has(p.id);
}

/** Los que figuran en la planilla de la fecha: sanos, en el club y sin excusa (llegar tarde cuenta). */
export function presentesEnLaPlanilla(state: GameState): number {
  const absent = matchAbsentIds(state);
  return state.players.filter((p) => isSelectable(p) && !absent.has(p.id)).length;
}

/**
 * La multa que votó la asamblea de delegados si la fecha se presenta con seis
 * o cinco; 0 si no corre (dic 2026). Corre "desde la fecha que viene" a la
 * asamblea, como dice el texto: antes se cobraba la misma semana en que se
 * votaba. La usan el partido, la proyección de la caja y la Convocatoria,
 * para que los tres cuenten igual (la Convocatoria contaba sólo confirmados).
 */
export function multaConSeisDeLaFecha(state: GameState): number {
  if (state.multaConSeis !== state.seasonNumber) return 0;
  if (state.week < (state.multaConSeisDesde ?? 0)) return 0;
  const n = presentesEnLaPlanilla(state);
  return n >= 5 && n <= 6 ? BALANCE.economy.multaConSeis : 0;
}

/** Ids que no pueden ARRANCAR el partido: los ausentes y los que avisaron que
 *  llegan para el segundo tiempo (esos solo entran desde el banco). */
/** Los que tienen titularidad prometida esta temporada y la promesa sigue en pie. */
export function titularidadPrometida(state: GameState): Set<string> {
  return new Set(
    (state.promises ?? [])
      .filter((pr) => pr.type === 'titularidad' && !pr.broken && pr.season === state.seasonNumber)
      .map((pr) => pr.playerId)
  );
}

/** El quinteto sugerido para la fecha: sin los que no pueden arrancar y con los de promesa. */
export function suggestStartersFor(state: GameState): string[] {
  return suggestStarters(state.players, noStartIds(state), titularidadPrometida(state));
}

export function noStartIds(state: GameState): Set<string> {
  const ids = matchAbsentIds(state);
  for (const c of state.callUp) {
    if (c.lateArrival && c.status === 'confirmado') ids.add(c.playerId);
  }
  return ids;
}

/**
 * Repara titulares y rotación después de cualquier cambio de disponibilidad
 * (descansar a un fundido, una gestión de ausencia, un evento). Saca a los que
 * ya no pueden jugar y, si el quinteto quedó incompleto, lo vuelve a sugerir:
 * nunca más un forfeit con banco de sobra por un titular que quedó "fantasma".
 * Muta el estado recibido (que debe ser un clon).
 */
export function sanitizeLineup(s: GameState): void {
  const absent = matchAbsentIds(s);
  const noStart = noStartIds(s);
  const byId = (id: string) => s.players.find((p) => p.id === id);

  s.starters = s.starters.filter((id) => {
    const p = byId(id);
    return !!p && isSelectable(p) && !noStart.has(id);
  });
  if (s.starters.length < 5) {
    s.starters = suggestStarters(s.players, noStart, titularidadPrometida(s));
    s.rotation = suggestRotation(s.players, s.starters, absent);
    return;
  }
  const antes = s.rotation.length;
  s.rotation = s.rotation.filter((id) => {
    const p = byId(id);
    return !!p && isSelectable(p) && !absent.has(id) && !s.starters.includes(id);
  });
  // Si el banco perdió a alguien (una baja de último momento, un fundido que
  // mandaste a descansar), el lugar se vuelve a llenar con los que vinieron y
  // quedaban mirando: la pizarra decía "vas con 9 y tenés 11" con un banco de
  // cuatro. Sólo se agrega, nunca se saca a los que elegiste.
  if (s.rotation.length < antes && s.rotation.length < BALANCE.rotation.maxPlayers) {
    const extra = suggestRotation(s.players, [...s.starters, ...s.rotation], absent);
    s.rotation = [...s.rotation, ...extra].slice(0, BALANCE.rotation.maxPlayers);
  }
}

/** ¿Puede pisar la cancha ahora? Los que llegan al segundo tiempo, recién
 *  desde el 3er cuarto (con 2 cuartos ya jugados). */
export function canEnterCourt(live: LiveMatchState, playerId: string): boolean {
  if ((live.fueraDelPartido ?? []).includes(playerId)) return false;
  return live.quarters.length >= 2 || !(live.lateIds ?? []).includes(playerId);
}

/** Elegibilidad automática: una reserva del manager no la levanta el DT. */
function canAutoEnter(live: LiveMatchState, id: string): boolean {
  return canEnterCourt(live, id) && !(live.heldOut ?? []).includes(id);
}

/**
 * Sale de la cancha (lesión, expulsión, quinta falta, o porque lo sacaste) y
 * entra el recambio con más piernas que pueda entrar; sin banco, quedan
 * cuatro. Devuelve el que entró, si hubo. Muta `live`.
 */
export function reemplazar(s: GameState, live: LiveMatchState, outId: string, preferidos: string[] = []): Player | undefined {
  // `preferidos`: en el descanso, los que el plan pone en el cuarto que viene
  // (ver resolveIncident). Entre ellos, el de más piernas; si no hay, como siempre.
  const pref = (id: string) => (preferidos.includes(id) ? 1 : 0);
  const sub = live.squad
    .filter((id) => !live.onCourt.includes(id) && id !== outId && canAutoEnter(live, id))
    .map((id) => s.players.find((x) => x.id === id)!)
    .filter((x) => !!x && isSelectable(x))
    .sort((a, b) => pref(b.id) - pref(a.id) || (live.playerFresh[b.id] ?? 70) - (live.playerFresh[a.id] ?? 70))[0];
  live.onCourt = live.onCourt.filter((id) => id !== outId);
  if (sub) live.onCourt.push(sub.id);
  if (live.starId === outId && live.onCourt.length > 0) {
    live.starLocked = false;
    refreshStar(s, live);
  }
  return sub;
}

/** Lo que no vuelve a entrar en este partido. */
export function fueraDelPartido(live: LiveMatchState, playerId: string): void {
  live.fueraDelPartido = [...(live.fueraDelPartido ?? []), playerId];
}

/**
 * Una nota de color que no se repite en el mismo partido: elige una variante
 * libre del pool y la anota como usada. Si ya salieron todas, calla — el
 * silencio es mejor que el eco ("La pelota se mueve sola…" tres veces por
 * partido era la repetición más visible del juego).
 */
/**
 * Las notas de remontada: salen al arrancar el cuarto, cuando el que va abajo
 * por diez o más sale a morder. Dicen la intención, no el resultado: el
 * informe sólo las deja entre los momentos clave si ese cuarto lo ganó el que
 * iba abajo (dic 2026: "Unión Vecinal achica el partido a pura garra" en un
 * 4° cuarto que ganamos 20-17 y cerramos 15 arriba).
 */
const REMONTADA_NUESTRA = [
  'Abajo en el marcador, el equipo salió con otra cara: a morder cada pelota.',
  'La desventaja despertó al equipo: otra intensidad, otra defensa.',
  'Nadie quiere irse con esta derrota: el equipo aprieta los dientes y va.',
];
function remontadaRival(rival: string): string[] {
  return [
    `${rival} no se entrega: salió a descontar con todo.`,
    `${rival} achica el partido a pura garra: nada está sellado.`,
    `Del otro banco piden una más: ${rival} sigue vivo.`,
  ];
}

function freshLiveNote(live: LiveMatchState, pool: string[], rng: Rng): string | null {
  const used = (live.usedIncidents ??= []);
  const fresh = pool.filter((t) => !used.includes(t));
  if (fresh.length === 0) return null;
  const text = rng.pick(fresh);
  used.push(text);
  return text;
}

/** Minutos estimados de titulares y rotación según cuántos suplentes entran. */
export function minutesPlan(rotationCount: number): { starterMinutes: number; subMinutes: number } {
  const R = BALANCE.rotation;
  const n = Math.min(rotationCount, R.maxPlayers);
  const subMinutes = n > 0 ? R.minutesPerSub : 0;
  const starterMinutes = Math.round((R.totalMinutes - n * subMinutes) / 5);
  return { starterMinutes, subMinutes };
}

/** Jugadores de la rotación que efectivamente pueden entrar (disponibles y no titulares). */
export function rotationPlayers(state: GameState): Player[] {
  const absent = matchAbsentIds(state);
  return state.players
    .filter(
      (p) => isSelectable(p) && !absent.has(p.id) && state.rotation.includes(p.id) && !state.starters.includes(p.id)
    )
    .slice(0, BALANCE.rotation.maxPlayers);
}

export function evaluateTeam(state: GameState, starterIds: string[]): TeamEval {
  const absent = matchAbsentIds(state);
  const starters = state.players.filter((p) => starterIds.includes(p.id) && !absent.has(p.id));
  const rotation = state.players
    .filter(
      (p) => isSelectable(p) && !absent.has(p.id) && state.rotation.includes(p.id) && !starterIds.includes(p.id)
    )
    .slice(0, BALANCE.rotation.maxPlayers);

  const { starterMinutes, subMinutes } = minutesPlan(rotation.length);
  const overload = Math.max(0, starterMinutes - BALANCE.rotation.overloadThreshold);
  const staminaFactor = 1 - overload * BALANCE.rotation.overloadPenaltyPerMin;

  const starterEff = starters.map(playerEffective);
  const rotEff = rotation.map(playerEffective);
  const avg = (arr: number[]) => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0);

  const baseSkill = avg(starters.map((p) => p.technique));
  const covered = new Set(starters.map((p) => p.position));
  const missingPositions = ALL_POSITIONS.filter((pos) => !covered.has(pos)).length;

  const socialAvg = avg(starters.map((p) => p.social));
  // El asado de la semana entra a la cancha: mesa llena empuja, papelón pesa.
  const asadoGlow =
    state.lastAsado && state.lastAsado.week === state.week
      ? state.lastAsado.tier === 'fieston'
        ? 0.06
        : state.lastAsado.tier === 'bueno'
          ? 0.03
          : state.lastAsado.tier === 'papelon'
            ? -0.05
            : 0
      : 0;
  // El grupo en la cancha (dic 2026): los amigos que comparten quinteto, los
  // que no se bancan, y la voz de los que tienen años en el club.
  const pares = paresDelQuinteto(starters, state.affinityBonus);
  const voz = vozDelGrupo([...starters, ...rotation], state.seasonNumber);
  const chemistry01 = Math.max(0, Math.min(1, (0.6 * state.club.socialClimate + 0.4 * socialAvg) / 100 + asadoGlow));
  const grupoFactor = 1 + pares.suma + voz.suma;
  const chemFactor = 0.94 + 0.12 * chemistry01;
  const orgFactor = 0.97 + 0.06 * (state.club.organization / 100);
  const coverageFactor = 1 - missingPositions * BALANCE.match.positionMissingPenalty;

  // Fuerza ponderada por minutos: los titulares cargan más peso, pero jugar
  // sin recambio los penaliza (staminaFactor) y una rotación larga los cuida.
  const R = BALANCE.rotation;
  const rawStrength =
    (avg(starterEff) * staminaFactor * starterMinutes * 5 + avg(rotEff) * subMinutes * rotation.length) /
    R.totalMinutes;

  return {
    strength: rawStrength * chemFactor * orgFactor * coverageFactor * grupoFactor,
    baseSkill,
    physicalAvg: avg(starters.map((p) => p.physical)),
    motivationAvg: avg(starters.map((p) => p.motivation)),
    missingPositions,
    chemistry01,
    starterMinutes,
    rotationCount: rotation.length,
    paresAmigos: pares.amigos,
    paresRivales: pares.rivales,
    vozSuma: voz.suma,
    ...(pares.peor ? { peorPar: [pares.peor[0].name, pares.peor[1].name] as [string, string] } : {}),
    ...(voz.quien && voz.escalon ? { voz: { name: voz.quien.name, escalon: voz.escalon.label } } : {}),
  };
}

/** El signo de una clave: qué resultado explica. Un elogio no explica una
 *  derrota (y viceversa): las claves que contradicen el marcador confunden
 *  más de lo que cuentan, así que se filtran por resultado. */
type ReasonSign = 'pro' | 'contra' | 'neutro';
interface Reason {
  weight: number;
  text: string;
  sign: ReasonSign;
}

function buildReasons(
  evalTeam: TeamEval,
  rivalStrength: number,
  luck: number,
  won: boolean,
  extra: Reason[] = [],
  margin = 0,
  cuartos: { for: number; against: number }[] = [],
  fuerzaAlSalto?: { nuestra: number; rival: number }
): string[] {
  const reasons: Reason[] = [...extra];
  // Las de piernas y ánimo salen de cómo llegaron, pero dicen algo de un
  // cuarto: si ese cuarto se perdió, no se dicen (dic 2026: "la frescura se
  // notó en el último cuarto" después de perder el 4° 12-21).
  const primero = cuartos[0];
  const ultimo = cuartos[cuartos.length - 1];
  const ganoElPrimero = !primero || primero.for >= primero.against;
  const ganoElUltimo = !ultimo || ultimo.for >= ultimo.against;
  // La diferencia de nivel va en la escala con que se juega (dic 2026): la
  // fuerza del equipo (técnica con físico y ánimo, química, puestos) contra la
  // del rival. Con la técnica pura (≈70 contra ≈55) el informe decía "la
  // diferencia de nivel estuvo a favor nuestro" contra rivales parejos.
  const gap = fuerzaAlSalto ? fuerzaAlSalto.nuestra - fuerzaAlSalto.rival : evalTeam.strength - rivalStrength;

  if (gap > 7) reasons.push({ weight: gap, text: 'La diferencia de nivel estuvo a favor nuestro.', sign: 'pro' });
  if (gap < -7) reasons.push({ weight: -gap, text: 'El rival tenía un equipo superior en los papeles.', sign: 'contra' });
  if (evalTeam.physicalAvg < 55)
    reasons.push({ weight: 60 - evalTeam.physicalAvg, text: 'El equipo llegó con las piernas pesadas.', sign: 'contra' });
  if (evalTeam.physicalAvg > 78 && ganoElUltimo)
    reasons.push({ weight: evalTeam.physicalAvg - 70, text: 'La frescura física se notó en el último cuarto.', sign: 'pro' });
  if (evalTeam.motivationAvg < 50)
    reasons.push({ weight: 60 - evalTeam.motivationAvg, text: 'Varios jugadores estaban desmotivados y se notó.', sign: 'contra' });
  if (evalTeam.motivationAvg > 78 && ganoElPrimero)
    reasons.push({ weight: evalTeam.motivationAvg - 70, text: 'El equipo salió enchufado desde el arranque.', sign: 'pro' });
  if (evalTeam.missingPositions > 0)
    reasons.push({
      weight: evalTeam.missingPositions * 9,
      text: `Faltó cubrir ${evalTeam.missingPositions === 1 ? 'una posición natural' : `${evalTeam.missingPositions} posiciones naturales`} en el quinteto.`,
      sign: 'contra',
    });
  if (evalTeam.chemistry01 > 0.72)
    reasons.push({ weight: 8, text: 'La química del grupo empujó en los momentos calientes.', sign: 'pro' });
  if (evalTeam.chemistry01 < 0.45)
    reasons.push({ weight: 10, text: 'El mal ambiente del vestuario se trasladó a la cancha.', sign: 'contra' });
  // El grupo en la cancha (dic 2026): se dice con nombre, para que se entienda
  // de dónde salió.
  if ((evalTeam.paresAmigos ?? 0) >= 2)
    reasons.push({ weight: 7, text: 'Un quinteto de amigos: se buscaron toda la noche sin mirarse.', sign: 'pro' });
  // Un par que no se banca es lo común (casi nueve de cada diez quintetos): se dice con dos.
  if (evalTeam.peorPar && (evalTeam.paresRivales ?? 0) >= 2)
    reasons.push({
      weight: 9,
      text: `${evalTeam.peorPar[0]} y ${evalTeam.peorPar[1]} en el mismo quinteto: la pelota no circuló entre ellos.`,
      sign: 'contra',
    });
  if (evalTeam.voz && (evalTeam.voz.escalon === 'Ídolo' || evalTeam.voz.escalon === 'Leyenda'))
    reasons.push({ weight: 6, text: `La voz de ${evalTeam.voz.name} ordenó al equipo en los momentos calientes.`, sign: 'pro' });
  if (luck > 6)
    reasons.push(
      won
        ? { weight: luck, text: 'La pelota entró en los momentos justos.', sign: 'pro' }
        : { weight: luck, text: 'Ni con suerte alcanzó: el rival fue más.', sign: 'contra' }
    );
  if (luck < -6)
    reasons.push(
      won
        ? { weight: -luck, text: 'Ganamos hasta con la pelota esquiva: doble mérito.', sign: 'pro' }
        : { weight: -luck, text: 'La pelota no quiso entrar; hubo mala fortuna.', sign: 'contra' }
    );

  // Solo claves que explican lo que pasó: elogios si ganaste, deudas si perdiste.
  const fits = reasons.filter((r) => r.sign === 'neutro' || (won ? r.sign === 'pro' : r.sign === 'contra'));
  fits.sort((a, b) => b.weight - a.weight);
  const top = fits.slice(0, 3).map((r) => r.text);
  if (top.length === 0)
    // "Parejo" sólo si lo fue: perder por 12 no es un partido que "se escapó por detalles".
    top.push(
      margin <= 6
        ? won
          ? 'Fue un partido parejo que se definió por detalles.'
          : 'Partido parejo que se escapó por detalles.'
        : // "De punta a punta" sólo si el que ganó no perdió ningún cuarto (dic
          // 2026: salía en un 57-67 con el 1er cuarto ganado 17-15).
          won
          ? cuartos.some((q) => q.against > q.for)
            ? 'Sin una clave sola: no todos los cuartos fueron nuestros, pero en el total fuimos más.'
            : 'Sin una clave sola: el equipo fue más de punta a punta.'
          : cuartos.some((q) => q.for > q.against)
            ? 'Sin una clave sola: algún cuarto fue nuestro, pero en el total el rival fue más.'
            : 'Sin una clave sola: el rival fue más de punta a punta.'
    );
  return top;
}

/**
 * Una de las variantes según la fecha, sin tocar el azar del partido (las
 * temporadas con semilla no cambian): de una fecha a la siguiente nunca sale la
 * misma (dic 2026: "despidió a X con aplausos: partidazo" salía igual una y
 * otra vez en la misma temporada).
 */
function rotar(state: GameState, variantes: string[], nombre?: string): string {
  const inicio = (state.week + state.seasonNumber) % variantes.length;
  // Con memoria (dic 2026): la rotación por fecha repetía la frase cada tres
  // fechas, y el festejo que sale "cada tanto" caía siempre en la misma ("Batista
  // propuso unas birras…" cuatro veces en diez partidos). Desde la variante de la
  // fecha, la que el vestuario hace más tiempo que no dice esta temporada (o no
  // dijo nunca). Se compara sin el nombre, que cambia de una vez a otra.
  const ultimaVez = (v: string) => {
    const pedazos = (nombre ? v.split(nombre) : [v]).map((x) => x.trim()).filter((x) => x.length >= 8);
    if (pedazos.length === 0) return -1;
    for (let i = state.history.length - 1; i >= 0; i--) {
      if ((state.history[i].lockerRoom ?? []).some((d) => pedazos.every((x) => d.includes(x)))) return i;
    }
    return -1;
  };
  let elegida = variantes[inicio];
  let masVieja = Infinity;
  for (let k = 0; k < variantes.length; k++) {
    const v = variantes[(inicio + k) % variantes.length];
    const u = ultimaVez(v);
    if (u < masVieja) {
      masVieja = u;
      elegida = v;
    }
  }
  return elegida;
}

function lockerRoomNotes(
  state: GameState,
  result: {
    won: boolean; margin: number; shortHanded?: boolean; clutch?: boolean; comeback?: boolean; squadCount?: number; mvpPartidazo?: boolean;
    /** Después viene la chicana al que faltó por flojo: el vestuario ya tiene de qué hablar. */
    chicana?: boolean;
  },
  starters: Player[],
  mvp: Player | null,
  rng: Rng
): string[] {
  const notes: string[] = [];

  // La final manda sobre todo lo demás (nov 2026): el vestuario de la copa
  // ganada hablaba del MVP como en cualquier fecha.
  const final = cruceDelClub(state, state.week);
  if (final?.round === 'final') {
    notes.push(
      result.won
        ? final.cup === 'oro'
          ? 'Campeones de la Copa de Oro: vuelta olímpica con la camiseta empapada, y alguien ya llamó a la imprenta por los banderines.'
          : 'Campeones de la Copa de Plata: no es la grande, pero la vuelta olímpica se dio igual y la copa ya tiene lugar en la cantina.'
        : 'Las medallas de finalista quedaron colgando en silencio. Alguien dijo "el año que viene" y nadie le contestó.'
    );
  }

  // La épica manda: si el partido tuvo historia, el vestuario habla de eso.
  const n = result.squadCount ?? 0;
  if (result.shortHanded && result.won) {
    // Desde la segunda del año, el vestuario tampoco la cuenta como la
    // primera (dic 2026: "Gesta para contar en el asado por años" tres
    // semanas seguidas). La historia del club ya anotó la de hoy.
    const gestas = state.clubTimeline.filter(
      (e) => e.season === state.seasonNumber && e.kind === 'partido' && /^(Gesta|Otra gesta|La \S+ gesta)/.test(e.text)
    ).length;
    notes.push(
      gestas <= 1
        ? `Los ${n} que estuvieron se abrazaron como campeones. Gesta para contar en el asado por años.`
        : gestas === 2
          ? `Otra vez ${n} y otra vez ganada: abrazos, y alguien ya pide la foto para la cantina.`
          : rotar(
              state,
              [
                `Con ${n}, otra vez. En el vestuario ya es costumbre, pero el abrazo no se negocia.`,
                `Otra más con ${n}. Ya nadie lleva la cuenta de cuántas van, y está bien así.`,
                `Con ${n} y ganada: el vestuario lo festejó como si fuera la primera.`,
              ],
              String(n)
            )
    );
  } else if (result.shortHanded && !result.won) {
    // Con variantes y memoria (dic 2026): en 24 temporadas medidas, la misma
    // frase salía 31 veces de más.
    notes.push(
      rotar(
        state,
        [
          `"Con ${n} no se podía más", dijo alguien. Adentro del vestuario nadie reprochó nada; afuera, en el barrio, ya se verá.`,
          `Los ${n} que fueron se miraron y nadie tuvo que decir nada: se dejó todo con lo que había.`,
          `Con ${n} y las piernas a la miseria, la derrota se aceptó sin reproches: más no se podía pedir.`,
          `"Si somos ${n}, somos ${n}", dijo uno, y nadie le discutió. Se perdió, pero se perdió poniendo la cara.`,
        ],
        String(n)
      )
    );
  } else if (result.comeback) {
    notes.push('El vestuario tardó en creerlo: la remontada se festejó dos veces.');
  } else if (result.clutch && result.won) {
    notes.push(
      rotar(state, [
        'Ganada en la hora: gritos, abrazos y alguna lágrima disimulada.',
        'Ganada en la última: el vestuario retumbó y alguien se colgó del aro de la puerta.',
        'En la hora y con el corazón en la boca: nadie se quería ir del vestuario.',
      ])
    );
  } else if (result.clutch && !result.won) {
    notes.push(
      rotar(state, [
        '"La teníamos…", repetía el banco. La derrota en la hora es la que más cuesta dormir.',
        'Nadie habló durante un rato largo. Perderla en la última pesa el doble.',
        'Alguno repasaba la última jugada con las manos, en el aire. Ninguno la podía soltar.',
      ])
    );
  }

  const matchAbsent = matchAbsentIds(state);
  const benched = state.players.filter(
    (p) =>
      isSelectable(p) &&
      !matchAbsent.has(p.id) &&
      !starters.some((s) => s.id === p.id) &&
      !state.rotation.includes(p.id) &&
      p.personality === 'protagonista'
  );

  if (benched.length > 0 && rng.chance(0.7)) {
    const b = rng.pick(benched);
    notes.push(`${b.name} se fue del vestuario sin saludar: quería ser titular.`);
  }
  if (result.won && mvp && rng.chance(0.6)) {
    // "Partidazo" sólo si lo fue: la figura de un partido sin brillos (subida al piso de la
    // figura) también se lleva el aplauso, pero el informe ya dice "lo mejor de un partido
    // sin brillos" y no puede decir las dos cosas (nov 2026).
    notes.push(
      result.mvpPartidazo === false
        ? `El grupo despidió a ${mvp.name} con un aplauso: fue lo mejor del partido.`
        : rotar(state, [
            `El grupo despidió a ${mvp.name} con aplausos: partidazo.`,
            `Cuando entró ${mvp.name} al vestuario lo recibieron aplaudiendo: partidazo.`,
            `"¡Que hable, que hable!", le pedían a ${mvp.name}. Partidazo, y lo sabe.`,
          ], mvp.name)
    );
  }
  if (!result.won && result.margin > 15) {
    const vets = starters.filter((p) => p.personality === 'veterano');
    if (vets.length > 0) notes.push(`${rng.pick(vets).name} pidió la palabra: "Esto se levanta entrenando, no señalando culpables".`);
    // Variantes con memoria (dic 2026): en 24 temporadas medidas salía igual
    // 14 veces de más.
    else
      notes.push(
        rotar(state, [
          'El vestuario quedó en silencio después de la paliza.',
          'Nadie habló en el vestuario: bolsos, duchas cortas y cada uno a su casa.',
          'Después de la paliza, el vestuario fue un velorio: ni la música se animó.',
          'Se escuchaban las canillas y nada más. Hay derrotas que no admiten charla.',
        ])
      );
  }
  if (!result.won) {
    const comps = starters.filter((p) => p.personality === 'competitivo');
    // Variantes: "pateó un bolso" salía tres veces por temporada, igual (dic 2026).
    if (comps.length > 0 && rng.chance(0.5)) {
      const n = rng.pick(comps).name;
      notes.push(
        rotar(state, [
          `${n} pateó un bolso: no tolera perder.`,
          `${n} se sentó solo en el fondo del vestuario, con la toalla en la cabeza. Perder no le entra.`,
          `${n} se fue sin bañarse y sin saludar: "mañana hablamos". No tolera perder.`,
          `${n} le dio un manotazo a la puerta del locker. La puerta ganó; él sigue sin tolerar perder.`,
        ], n)
      );
    }
  }
  if (result.won && rng.chance(0.4)) {
    // Las pizzas las organiza uno que estuvo: "Rodri Batista organizó unas pizzas" salía
    // con Batista en la cama con gripe.
    const socials = state.players.filter((p) => isSelectable(p) && !matchAbsent.has(p.id) && p.personality === 'social');
    if (socials.length > 0) {
      const host = rng.pick(socials);
      const festejos = [
        `${host.name} organizó unas pizzas post partido. Sumó al ambiente.`,
        `${host.name} armó la juntada en la cantina después del partido. Sumó al ambiente.`,
        `${host.name} propuso unas birras en el bar de la esquina y fueron casi todos. Sumó al ambiente.`,
      ];
      // La ficha dice cuál fue (dic 2026: "Armó el festejo post victoria para
      // todo el grupo." salía igual varias veces por temporada). La rotación
      // del vestuario mira al club; si a este ya le tocó ese festejo en la
      // temporada, organiza uno que todavía no armó.
      const fichas = [
        'Organizó las pizzas post partido para todo el grupo.',
        'Armó la juntada en la cantina después de la victoria.',
        'Propuso las birras en el bar de la esquina después de ganar, y fueron casi todos.',
      ];
      // Sin romper la vuelta del vestuario: sólo entre los que la ronda
      // todavía no usó (los menos dichos esta temporada).
      const yaLoArmo = (i: number) => host.timeline.some((e) => e.season === state.seasonNumber && e.text === fichas[i]);
      const usos = festejos.map((v) => {
        const pedazos = v.split(host.name).map((x) => x.trim()).filter((x) => x.length >= 8);
        return state.history.filter((m) => (m.lockerRoom ?? []).some((d) => pedazos.every((x) => d.includes(x)))).length;
      });
      let cual = Math.max(0, festejos.indexOf(rotar(state, festejos, host.name)));
      const deLaRonda = fichas.map((_, i) => i).filter((i) => usos[i] === Math.min(...usos));
      if (yaLoArmo(cual)) cual = deLaRonda.find((i) => !yaLoArmo(i)) ?? cual;
      notes.push(festejos[cual]);
      logPlayerEvent(host, state.seasonNumber, state.week, 'social', fichas[cual]);
    }
  }
  // Un partido sin historia también deja un vestuario (dic 2026): una derrota
  // por cinco sin protagonistas en el banco ni competitivos dejaba el
  // informe con el título "El vestuario" y nada abajo. Se elige por fecha,
  // sin tocar el azar del partido.
  if (notes.length === 0 && !result.chicana) {
    const pool = result.won
      ? VESTUARIO_TRANQUILO.ganado
      : result.margin <= 6
        ? VESTUARIO_TRANQUILO.porPoco
        : VESTUARIO_TRANQUILO.perdido;
    notes.push(pool[(state.seasonNumber * 7 + state.week) % pool.length]);
  }
  return notes.slice(0, 2);
}

/** Lo que dice el vestuario cuando el partido no tuvo una historia aparte. */
const VESTUARIO_TRANQUILO = {
  ganado: [
    'Festejo corto: dos puntos, ducha y a la cantina a comentar las jugadas.',
    'Se ganó sin estridencias. El que madrugaba se fue primero; el resto se quedó un rato más.',
    'Vestuario contento sin exagerar: alguno puso música y nadie se quejó.',
  ],
  porPoco: [
    'Se escapó por poco y se notó: mucha jugada repasada en voz baja y ninguna excusa en voz alta.',
    'Bronca de las buenas: se perdió por poco y cada uno se acordaba de la que erró.',
    'Nadie levantó la voz. Uno se quedó tirando libres con el gimnasio ya medio a oscuras.',
  ],
  perdido: [
    'Bolsos al hombro y pocas palabras: el rival fue más y no hubo mucho para discutir.',
    'Derrota sin drama: nadie se peleó, nadie buscó culpables, cada uno a su casa.',
    'Autocrítica en voz baja. Alguno dijo que así no alcanza, y nadie le discutió.',
  ],
};

/** Candidato a momento memorable de un partido: se guarda el más grande, no todos. */
interface MatchMoment {
  peso: number;
  texto: string;
}

/**
 * Un partido deja a lo sumo UN momento memorable: el más grande. Antes una
 * final ganada en la hora, de batacazo y contra el rival de la espina dejaba
 * tres ("la ganamos en la hora", "batacazo histórico", "nos sacamos la
 * espina"), y la evaluación de la temporada —25 puntos por momento— los
 * contaba como tres historias distintas: un solo partido la ponía en
 * "Excelente". La historia es una: la que más pesa.
 */
function keepBestMoment(s: GameState, candidatos: MatchMoment[]): void {
  if (candidatos.length === 0) return;
  const mejor = candidatos.reduce((a, b) => (b.peso > a.peso ? b : a));
  s.memorableMoments.push(mejor.texto);
}

/** Tabla, partidos de los demás rivales, historial y noticias: común a todo final de partido. */
function concludeMatch(s: GameState, result: MatchResult, rng: Rng, momentos: MatchMoment[] = []): void {
  const rivalId = result.rivalId;
  // En playoffs (semana > fase regular) la tabla queda congelada: los cruces
  // de copa no suman a la fase regular y los resuelve el módulo de playoffs.
  const isPlayoffs = s.week > s.seasonLength;
  if (!isPlayoffs) {
    const clubRow = s.standings.find((r) => r.teamId === 'club')!;
    const rivalRow = s.standings.find((r) => r.teamId === rivalId)!;
    if (result.won) {
      clubRow.wins += 1;
      rivalRow.losses += 1;
    } else {
      clubRow.losses += 1;
      rivalRow.wins += 1;
    }
    clubRow.pointsFor += result.scoreFor;
    clubRow.pointsAgainst += result.scoreAgainst;
    rivalRow.pointsFor += result.scoreAgainst;
    rivalRow.pointsAgainst += result.scoreFor;
  }

  // Resultado del usuario al fixture del mundo.
  const userFx = s.world.fixtures.find((f) => f.week === s.week && f.isUserMatch);
  if (userFx) {
    userFx.status = 'jugado';
    const userHome = userFx.homeTeamId === USER_TEAM_ID;
    userFx.scoreHome = userHome ? result.scoreFor : result.scoreAgainst;
    userFx.scoreAway = userHome ? result.scoreAgainst : result.scoreFor;
  }

  // Los demás partidos de la divisional salen del fixture (tabla y calendario coherentes).
  const otherFixtures = isPlayoffs ? [] : s.world.fixtures.filter((f) => f.week === s.week && !f.isUserMatch);
  const otherResults: OtherResult[] = [];
  for (const fx of otherFixtures) {
    const homeRivalId = s.world.teams.find((t) => t.id === fx.homeTeamId)?.legacyRivalId;
    const awayRivalId = s.world.teams.find((t) => t.id === fx.awayTeamId)?.legacyRivalId;
    const a = s.rivals.find((r) => r.id === homeRivalId);
    const b = s.rivals.find((r) => r.id === awayRivalId);
    if (!a || !b) continue;
    const pa = a.strength ** 2 / (a.strength ** 2 + b.strength ** 2);
    const aWins = rng.chance(pa);
    const rowA = s.standings.find((r) => r.teamId === a.id)!;
    const rowB = s.standings.find((r) => r.teamId === b.id)!;
    const winScore = rng.int(...BALANCE.world.rivalWinScore);
    const loseScore = winScore - rng.int(...BALANCE.world.rivalMargin);
    if (aWins) {
      rowA.wins += 1;
      rowB.losses += 1;
      rowA.pointsFor += winScore;
      rowA.pointsAgainst += loseScore;
      rowB.pointsFor += loseScore;
      rowB.pointsAgainst += winScore;
    } else {
      rowB.wins += 1;
      rowA.losses += 1;
      rowB.pointsFor += winScore;
      rowB.pointsAgainst += loseScore;
      rowA.pointsFor += loseScore;
      rowA.pointsAgainst += winScore;
    }
    fx.status = 'jugado';
    fx.scoreHome = aWins ? winScore : loseScore;
    fx.scoreAway = aWins ? loseScore : winScore;
    otherResults.push({
      winnerName: aWins ? a.name : b.name,
      loserName: aWins ? b.name : a.name,
      winnerLegacyId: aWins ? a.id : b.id,
      winScore,
      loseScore,
      winnerOdds: aWins ? pa : 1 - pa,
    });
  }

  s.lastMatch = result;
  s.history.push(result);
  s.news.unshift({
    week: s.week,
    text: result.forfeit
      ? `Perdimos por forfeit contra ${result.rivalName}.`
      : `${result.won ? 'Victoria' : 'Derrota'} ${result.scoreFor}-${result.scoreAgainst} vs ${result.rivalName}.`,
    tone: result.won ? 'good' : 'bad',
  });
  // La liga habla: revanchas cumplidas y lo que pasó en las otras canchas.
  const espina = settleRivalryAfterMatch(s);
  if (espina) momentos.push({ peso: 4, texto: espina });
  keepBestMoment(s, momentos);
  // La apuesta del asado se liquida acá: el que pierde paga, sin apelación.
  const betLine = settleAsadoBet(s);
  if (betLine) result.effects.push(betLine);
  leagueNewsForWeek(s, otherResults, rng);
  s.live = null;
  s.phase = 'matchResult';
}

/** No hay quinteto completo: se pierde por forfeit. */
function simulateForfeit(s: GameState, rival: Rival, rng: Rng): GameState {
  const [low, high] = BALANCE.match.forfeitScore;
  const result: MatchResult = {
    week: s.week,
    rivalId: rival.id,
    rivalName: rival.name,
    scoreFor: low,
    scoreAgainst: high,
    quarters: [],
    highlights: [],
    won: false,
    forfeit: true,
    mvpId: null,
    mvpName: null,
    summary: `No llegamos a juntar cinco jugadores disponibles y perdimos los puntos contra ${rival.name}.`,
    reasons: ['El club no pudo presentar un quinteto completo.'],
    lockerRoom: ['La vergüenza del forfeit golpeó al grupo entero.'],
    effects: ['Motivación general -8', 'Prestigio deportivo -5', 'Prestigio social -3'],
    box: [],
  };
  s.players = s.players.map((p) => (p.leftClub ? p : { ...p, motivation: clamp(p.motivation - 8) }));
  s.club.sportPrestige = clamp(s.club.sportPrestige - 5);
  s.club.socialPrestige = clamp(s.club.socialPrestige - 3);
  logClubEvent(s, 'ausencia', `Papelón: perdimos por forfeit contra ${rival.name} por no juntar cinco.`);
  concludeMatch(s, result, rng);
  return s;
}

/** Lo que la liga exige antes del partido cuando el fiado tiene la sanción encima. */
function atrasadoDelFiado(debt: NonNullable<GameState['inscriptionDebt']>): number {
  return Math.min(debt.remaining, BALANCE.economy.debtInstallment * Math.max(1, debt.missedWeeks));
}

/**
 * La liga no habilitó al club por el fiado impago: los puntos se pierden en
 * la mesa. Es la consecuencia deportiva de la deuda — cae una sola vez por
 * temporada, avisada la semana anterior, y evitable pagando sobre la hora.
 */
function simulateDebtForfeit(
  s: GameState,
  rival: Rival,
  debt: NonNullable<GameState['inscriptionDebt']>,
  rng: Rng
): GameState {
  const [low, high] = BALANCE.match.forfeitScore;
  debt.sanctionPending = false;
  debt.sanctioned = true;
  const result: MatchResult = {
    week: s.week,
    rivalId: rival.id,
    rivalName: rival.name,
    scoreFor: low,
    scoreAgainst: high,
    quarters: [],
    highlights: [],
    won: false,
    forfeit: true,
    mvpId: null,
    mvpName: null,
    summary: `La ${debt.leagueName} no habilitó al club por el fiado impago de la inscripción: los puntos se los llevó ${rival.name} sin jugar.`,
    // Con lo atrasado, que es lo que el Tablero pedía juntar ("juntá $240 antes
    // del partido"); el total sólo decía "$280" y no cuadraba con el aviso (dic 2026).
    reasons: [
      `Había que juntar $${atrasadoDelFiado(debt)} de cuotas atrasadas del fiado ($${debt.remaining} en total) y la caja no llegaba: la liga cortó por lo sano.`,
    ],
    lockerRoom: ['El plantel se enteró en la puerta del gimnasio: vinieron a jugar y los mandaron de vuelta. Nadie entendía nada.'],
    effects: ['Motivación general -7', 'Prestigio deportivo -4', 'Prestigio social -4'],
    box: [],
  };
  s.players = s.players.map((p) => (p.leftClub ? p : { ...p, motivation: clamp(p.motivation - 7) }));
  s.club.sportPrestige = clamp(s.club.sportPrestige - 4);
  s.club.socialPrestige = clamp(s.club.socialPrestige - 4);
  logClubEvent(s, 'ausencia', `Vergüenza administrativa: la liga no habilitó al club por la deuda y perdimos con ${rival.name} en la mesa.`);
  concludeMatch(s, result, rng);
  return s;
}

/**
 * Arranca el partido de la semana: sortea el rendimiento del día de cada
 * jugador y deja el estado en fase 'match' para jugarlo cuarto a cuarto.
 * Si no hay quinteto completo, resuelve el forfeit directamente.
 */
export function startLiveMatch(state: GameState, rng: Rng): GameState {
  const s: GameState = structuredClone(state);
  const rivalId = s.schedule[s.week - 1];
  const rival = s.rivals.find((r) => r.id === rivalId)!;

  // La lista ya es definitiva (gestiones hechas, bajas sobre la hora caídas):
  // lo que cada uno hizo con esta convocatoria va a su ficha de conducta.
  recordCallUpConduct(s);

  // El fiado impago se cobra acá: con la sanción encima, la liga exige ponerse
  // al día ANTES del partido. Si la caja llega (una rifa a tiempo salva la
  // fecha), se paga sobre la hora; si no, los puntos se pierden en la mesa.
  const debt = s.inscriptionDebt;
  if (debt?.sanctionPending && s.week <= s.seasonLength) {
    const overdue = atrasadoDelFiado(debt);
    if (s.club.money >= overdue) {
      s.club.money -= overdue;
      debt.remaining -= overdue;
      debt.missedWeeks = 0;
      debt.sanctionPending = false;
      s.ledger.push({ week: s.week, concept: `Fiado de la inscripción: pago sobre la hora (${debt.leagueName})`, amount: -overdue });
      s.news.unshift({
        week: s.week,
        text: `Sobre la hora, el club juntó $${overdue} y se puso al día con el fiado: la ${debt.leagueName} habilitó la fecha.`,
        tone: 'good',
      });
    } else {
      return simulateDebtForfeit(s, rival, debt, rng);
    }
  }

  const absent = matchAbsentIds(s);
  const noStart = noStartIds(s);
  // El forfeit es no juntar 5 en la planilla. Los que llegan al segundo tiempo
  // cuentan para la planilla, pero no pueden arrancar: si por ellos el quinteto
  // inicial queda corto, se arranca con menos y entran en el 3er cuarto.
  const present = s.players.filter((p) => isSelectable(p) && !absent.has(p.id));
  if (present.length < 5) return simulateForfeit(s, rival, rng);
  const starters = s.players.filter((p) => s.starters.includes(p.id) && isSelectable(p) && !noStart.has(p.id));
  if (starters.length === 0) return simulateForfeit(s, rival, rng);
  // La multa que votó la asamblea: planilla con seis o menos (dic 2026).
  const multa = multaConSeisDeLaFecha(s);
  if (multa > 0) {
    const cuantos = present.length === 6 ? 'seis' : 'cinco';
    s.club.money -= multa;
    s.ledger.push({ week: s.week, concept: `Multa de la liga: planilla con ${cuantos}`, amount: -multa });
    s.news.unshift({
      week: s.week,
      text: `Fuimos con ${cuantos} y la liga cobró la multa que votó la asamblea: $${multa}. Arocena la anotó en la planilla antes del salto inicial.`,
      tone: 'bad',
    });
  }

  const M = BALANCE.liveMatch;
  const evalTeam = evaluateTeam(s, s.starters);
  const rotation = rotationPlayers(s);
  const squad = [...starters, ...rotation];

  const perfs: Record<string, number> = {};
  const playerFresh: Record<string, number> = {};
  const minutes: Record<string, number> = {};
  const stats: Record<string, { pts: number; reb: number; ast: number }> = {};
  for (const p of squad) {
    // El día (D-03): cada uno según su personalidad; el talentoso informal es
    // una lotería, el veterano rinde lo de siempre.
    const amplitud = BALANCE.dia.rango[p.personality] ?? 0.22;
    perfs[p.id] = playerEffective(p) * rng.range(1 - amplitud, 1 + amplitud);
    // El jugador-DT juega pensando en los cambios: el doble rol se paga.
    if (s.coach?.type === 'jugador' && s.coach.playerId === p.id) {
      perfs[p.id] *= 0.94;
    }
    playerFresh[p.id] = clamp(M.freshStartBase + M.freshStartPhysical * p.physical);
    // Llega para el segundo tiempo: entra sin calentar y con menos nafta.
    if (s.callUp.some((c) => c.playerId === p.id && c.lateArrival)) {
      playerFresh[p.id] = Math.round(playerFresh[p.id] * 0.88);
    }
    // Viene cansado por el momento de la semana (los parciales, el Día de la Madre).
    if (s.callUp.some((c) => c.playerId === p.id && c.cansado)) {
      playerFresh[p.id] = Math.round(playerFresh[p.id] * PIERNAS_DEL_MOMENTO);
    }
    minutes[p.id] = 0;
    stats[p.id] = { pts: 0, reb: 0, ast: 0 };
  }
  const star = [...starters].sort((a, b) => playerEffective(b) - playerEffective(a))[0];

  // La convocatoria del rival se sortea recién el día del partido.
  const rivalSquad = rollRivalMatchday(s, rivalId, rng);
  // Conocimiento por persona: a los que pisan la cancha contra vos los vas
  // conociendo de verdad, y eso persiste de temporada a temporada.
  for (const wpId of rivalSquad.presentIds) {
    const wp = s.world.players.find((x) => x.id === wpId);
    if (wp) wp.timesFaced = (wp.timesFaced ?? 0) + 1;
  }

  // La previa: el árbitro anunciado y la historia con este rival, si la hay.
  const ref = refereeOfWeek(s);
  const prematchNotes: Nota[] = [...rivalSquad.notes, `Dirige ${ref.name}: ${ref.blurb}.`];
  const rivalry = rivalryWith(s, rivalId);
  if (rivalry) prematchNotes.push(nota('rivalidad', rivalry.text));
  // El reencuentro (dic 2026): si el rival trae a un ex del club, se dice
  // quién es y cómo se fue. El que se fue mal le quiere ganar.
  const exRival = exEnElRival(s, rivalSquad.presentIds);
  if (exRival) prematchNotes.push(nota('rivalidad', previaDelEx(s, exRival, squad.map((p) => p.id))));

  // Los que avisaron que llegan al segundo tiempo: citados, pero sin pisar la
  // cancha hasta el 3er cuarto. Si el arranque queda corto por ellos, se avisa.
  const lateIds = squad
    .filter((p) => s.callUp.some((c) => c.playerId === p.id && c.lateArrival && c.status === 'confirmado'))
    .map((p) => p.id);
  if (starters.length < 5) {
    const lateNames = listaY(s.players.filter((p) => lateIds.includes(p.id)).map((p) => p.name));
    prematchNotes.push(
      `Arrancamos con ${starters.length}: ${lateNames || 'el resto'} llega${lateIds.length > 1 ? 'n' : ''} para el segundo tiempo.`
    );
  }

  s.live = {
    rivalId,
    rivalName: rival.name,
    quarters: [],
    finished: false,
    defense: 'zona',
    attack: 'equipo',
    refName: ref.name,
    refStyle: ref.style,
    squad: squad.map((p) => p.id),
    onCourt: starters.map((p) => p.id),
    playerFresh,
    minutes,
    stats,
    pendingSubNotes: prematchNotes,
    previa: [...prematchNotes],
    rivalSquad: {
      presentIds: rivalSquad.presentIds,
      presentCount: rivalSquad.presentCount,
      mod: exRival?.bronca ? rivalSquad.mod * M.exConBronca : rivalSquad.mod,
      notes: rivalSquad.notes,
    },
    ...(exRival ? { exRival } : {}),
    refTension: 0,
    rageBoost: false,
    pendingIncident: null,
    lateIds,
    // Con DT contratado, los cambios arrancan en sus manos y con su directiva.
    autoRotation: !!s.coach,
    directive: s.coach?.directive ?? 'ganar',
    // Sin DT: con banco, el plan por defecto rota por cuarto. Jugar con cinco
    // es una decisión que se toma, no lo que pasa si no tocás nada.
    plan: defaultMatchPlan(rotation.length),
    manualBreak: false,
    // Al rival el momento de la semana le pesa igual (cansancioDelRival, moments.ts).
    rivalFreshness: clamp(M.rivalFreshStart + rng.int(-4, 4) - cansancioDelRival(s, rivalSquad.presentIds, M.rivalFreshStart)),
    rivalDefense: rivalDefensePorEstilo(rival.style),
    starId: star.id,
    starName: star.name,
    perfs,
    hombreQuarters: 0,
    estrellaQuarters: 0,
    luckTotal: 0,
    rivalPush: false,
    eval: evalTeam,
  };
  s.live.fuerzaAlSalto = fuerzaEnCancha(s, s.live, rival);
  s.phase = 'match';
  return s;
}

/**
 * Cambio entre cuartos: sale un jugador de la cancha y entra uno del banco.
 * Devuelve el mismo estado si el cambio no es válido. Sin azar: puro swap.
 */
export function substitute(state: GameState, outId: string, inId: string): GameState {
  const live = state.live;
  if (!live || live.finished) return state;
  if (!live.onCourt.includes(outId) || live.onCourt.includes(inId) || !live.squad.includes(inId)) return state;

  const outP = state.players.find((p) => p.id === outId);
  const inP = state.players.find((p) => p.id === inId);
  if (!outP || !inP || !isSelectable(inP)) return state;
  // El que llega al segundo tiempo no puede entrar antes del 3er cuarto.
  if (!canEnterCourt(live, inId)) return state;

  const onCourt = live.onCourt.map((id) => (id === outId ? inId : id));
  const star = starFor(state.players, { ...live, onCourt });

  return {
    ...state,
    live: {
      ...live,
      onCourt,
      starId: star.id,
      starName: star.name,
      // Si la referencia elegida fue la que salió, se suelta.
      starLocked: !!live.starLocked && onCourt.includes(star.id) && star.id === live.starId,
      // Sólo un cambio hecho en el descanso entre cuartos frena el plan del
      // cuarto que viene (P0-12): el de una pelota muerta a mitad de cuarto ya
      // se jugó ese cuarto, y la unidad del siguiente entra como estaba previsto.
      manualBreak: !!live.manualBreak || !live.enCurso,
      heldOut: (live.heldOut ?? []).filter((id) => id !== inId),
      // Si lo sacás vos, lo que decidiste en la incidencia queda sin efecto.
      ...(live.sostener ? { sostener: live.sostener.filter((id) => id !== outId) } : {}),
      pendingSubNotes: [...live.pendingSubNotes, `Cambio: entra ${inP.name} por ${outP.name}.`],
    },
  };
}

/** Con cuántos suplentes el plan por defecto pasa a rotar por cuarto. */
export const PLAN_MIN_BENCH = 2;

/** El plan con el que arranca el partido según el banco citado. */
export function defaultMatchPlan(benchCount: number): MatchPlan {
  return benchCount >= PLAN_MIN_BENCH ? 'rotar' : 'manual';
}

/** Qué unidad manda el plan 'rotar' antes de cada cuarto (el arranque es tuyo). */
export const PLAN_BY_QUARTER: Record<number, LineupPreset> = {
  1: 'frescos',
  2: 'titulares',
  3: 'cerradores',
};

export const PLAN_LABELS: Record<MatchPlan, string> = {
  rotar: 'Rota solo',
  manual: 'A mano',
};

/**
 * El plan de cambios entre cuartos, cuando los cambios son tuyos. Corre antes
 * del piloto del DT: si el DT está al mando, el plan no toca nada. Un cambio
 * hecho a mano en el descanso lo frena por ese cuarto (lo que vos armaste no
 * se pisa), y en el siguiente vuelve a rotar. Uno hecho en una pelota muerta,
 * con el cuarto en juego, no lo frena.
 */
function applyMatchPlan(s: GameState, live: LiveMatchState): void {
  const plan = planDelProximoCuarto(s, live);
  live.manualBreak = false;
  if (!plan) return;
  if (plan.frenado) {
    live.pendingSubNotes.push('El plan respeta los cambios que hiciste a mano en este descanso.');
    return;
  }
  const { preset, five, recienLlegados } = plan;
  if (five.length < 5) return;
  const changed = five.some((id) => !live.onCourt.includes(id));
  if (!changed) return;
  live.onCourt = five;
  refreshStar(s, live);
  const why =
    plan.qIndex >= 4
      ? `vuelven los cerradores para el ${plan.qIndex === 4 ? 'suplementario' : `${plan.qIndex - 3}° suplementario`}`
      : preset === 'frescos'
        ? 'entra la unidad "Piernas frescas" para el 2° cuarto'
        : preset === 'titulares'
          ? 'vuelven los titulares para el 3° cuarto'
          : 'salen los cerradores para el último cuarto';
  const conLlegados =
    recienLlegados.length > 0
      ? `, con ${listaY(recienLlegados.map((id) => s.players.find((p) => p.id === id)?.name ?? ''))}, que ${recienLlegados.length === 1 ? 'recién llegó' : 'recién llegaron'}`
      : '';
  live.pendingSubNotes.push(`↺ Plan de cambios: ${why}${conLlegados}.`);
  const sigue = (plan.sostenidos ?? []).map((id) => s.players.find((p) => p.id === id)?.name).filter((n): n is string => !!n);
  if (sigue.length > 0) {
    live.pendingSubNotes.push(`${listaY(sigue)} ${sigue.length === 1 ? 'sigue' : 'siguen'} en cancha, como lo decidiste en el descanso.`);
  }
}

/** Lo que el plan "Rota solo" va a hacer al arrancar el próximo cuarto. */
export interface PlanProximoCuarto {
  /** El cuarto que viene, contado desde 0 (1 = el 2° cuarto). */
  qIndex: number;
  preset: LineupPreset;
  /** Un cambio a mano en este descanso frena el plan por este cuarto. */
  frenado: boolean;
  /** Los cinco que pone el plan (vacío si está frenado o el banco no alcanza). */
  five: string[];
  /** Los que llegaron para el segundo tiempo y el plan mete con los titulares. */
  recienLlegados: string[];
  /** Los que el plan iba a sentar y siguen porque así lo decidiste en la incidencia. */
  sostenidos?: string[];
}

/**
 * Lo que va a hacer el plan de cambios cuando arranque el próximo cuarto, sin
 * tocar nada. Es la misma cuenta que usa `applyMatchPlan` (no hay azar entre
 * el descanso y el salto), así que la pantalla del descanso puede mostrar
 * quiénes entran y quiénes salen antes de que pase (dic 2026: antes la cancha
 * del descanso mostraba a los cinco que se iban y el cambio de cinco recién se
 * leía en el relato del cuarto siguiente). Null si el plan no tiene nada que
 * hacer: lo manejás a mano, el DT está al mando, o no quedan cuartos del plan.
 */
export function planDelProximoCuarto(s: GameState, live: LiveMatchState): PlanProximoCuarto | null {
  if (live.finished || live.autoRotation || (live.plan ?? 'manual') !== 'rotar') return null;
  const qIndex = live.quarters.length;
  // En el suplementario (y en cada uno que siga) vuelven los cerradores, como
  // en el último cuarto (dic 2026: el plan no hacía nada y jugaban cinco
  // minutos más los que terminaron el 4°, fundidos o no).
  const preset = qIndex >= 4 ? 'cerradores' : PLAN_BY_QUARTER[qIndex];
  if (!preset) return null;
  if (live.manualBreak) return { qIndex, preset, frenado: true, five: [], recienLlegados: [] };
  const five = presetFive(s, live, preset);
  if (five.length < 5) return { qIndex, preset, frenado: false, five: [], recienLlegados: [] };
  // El que llegó para el segundo tiempo entra con los titulares del 3° cuarto, por el
  // de su puesto con menos piernas. Antes el plan nunca lo miraba: no podía ser de la
  // unidad fresca del 2° (no había llegado), el 3° es de los titulares que elegiste y
  // el 4° de los cerradores, y casi la mitad de las veces se volvía sin jugar ("Ganamos,
  // sí. Yo no gané nada: no jugué") después de haber cambiado el trabajo por venir.
  const recienLlegados: string[] = [];
  if (preset === 'titulares' && qIndex === 2) {
    const late = live.lateIds ?? [];
    const byId = (id: string) => s.players.find((p) => p.id === id);
    for (const id of late) {
      const p = byId(id);
      if (!p || !isSelectable(p) || five.includes(id) || (live.minutes[id] ?? 0) > 0 || !canAutoEnter(live, id)) continue;
      const sale = five
        .filter((x) => byId(x)?.position === p.position && !late.includes(x) && !recienLlegados.includes(x))
        .sort((a, b) => (live.playerFresh[a] ?? 70) - (live.playerFresh[b] ?? 70))[0];
      if (!sale) continue;
      five[five.indexOf(sale)] = id;
      recienLlegados.push(id);
    }
  }
  const sostenidos = sostenerEnCancha(s, live, five, recienLlegados);
  return { qIndex, preset, frenado: false, five, recienLlegados, ...(sostenidos.length > 0 ? { sostenidos } : {}) };
}

/**
 * Los que decidiste dejar en cancha en una incidencia del descanso ("Bancarlo
 * y calmarlo", "Dejarlo, que juegue con cuidado"…) juegan el cuarto que viene
 * entero: ni el plan ni el DT los sientan (dic 2026, decidido por delegación de Gabi). Antes
 * el plan "Rota solo" los mandaba al banco la mitad de las veces (66 de 134
 * medidos) y el riesgo, que sólo se tira con él en cancha, no se corría: la
 * decisión salía gratis. Si quedó afuera del partido (quinta, roja, lesión) no
 * vuelve. Muta `five`: entra por uno de los que el plan iba a meter, del mismo
 * puesto si hay; nunca por uno recién llegado del trabajo.
 */
function sostenerEnCancha(s: GameState, live: LiveMatchState, five: string[], protegidos: string[] = []): string[] {
  const kept: string[] = [];
  const byId = (id: string) => s.players.find((p) => p.id === id);
  for (const id of live.sostener ?? []) {
    const p = byId(id);
    if (!p || five.includes(id) || !live.onCourt.includes(id) || !live.squad.includes(id)) continue;
    if (!canEnterCourt(live, id) || !isSelectable(p)) continue;
    const candidatos = five.filter((x) => !protegidos.includes(x) && !(live.sostener ?? []).includes(x));
    const nuevos = candidatos.filter((x) => !live.onCourt.includes(x));
    const sale =
      nuevos.find((x) => byId(x)?.position === p.position) ??
      nuevos[0] ??
      candidatos.find((x) => byId(x)?.position === p.position) ??
      candidatos[candidatos.length - 1];
    if (!sale) continue;
    five[five.indexOf(sale)] = id;
    kept.push(id);
  }
  return kept;
}

/** Diferencia de puntos acumulada (positiva si vamos ganando). */
function matchDiff(live: LiveMatchState): number {
  return live.quarters.reduce((t, q) => t + q.for - q.against, 0);
}

/** Piernas promedio de los que están en cancha. */
export function courtFreshness(live: { onCourt: string[]; playerFresh: Record<string, number> }): number {
  const vals = live.onCourt.map((id) => live.playerFresh[id] ?? 70);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
}

export const PRESET_LABELS: Record<LineupPreset, string> = {
  titulares: 'Titulares',
  segunda: '2da unidad',
  frescos: 'Piernas frescas',
  cerradores: 'Cerradores',
};

/** Los 5 del preset, elegidos entre los citados del partido. */
function presetFive(state: GameState, live: LiveMatchState, preset: LineupPreset, manual = false): string[] {
  const squad = live.squad
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is Player => !!p && isSelectable(p) && (manual ? canEnterCourt(live, p.id) : canAutoEnter(live, p.id)));
  const freshOf = (id: string) => live.playerFresh[id] ?? 70;
  const originalStarters = new Set(state.starters);

  let ordered: Player[];
  switch (preset) {
    case 'titulares':
      ordered = [...squad.filter((p) => originalStarters.has(p.id)), ...squad.filter((p) => !originalStarters.has(p.id))];
      break;
    case 'segunda':
      // El banco primero; se completa con los titulares menos usados.
      ordered = [
        ...squad.filter((p) => !originalStarters.has(p.id)).sort((a, b) => playerEffective(b) - playerEffective(a)),
        ...squad.filter((p) => originalStarters.has(p.id)).sort((a, b) => (live.minutes[a.id] ?? 0) - (live.minutes[b.id] ?? 0)),
      ];
      break;
    case 'frescos':
      ordered = [...squad].sort((a, b) => freshOf(b.id) - freshOf(a.id));
      break;
    case 'cerradores':
      // Los mejores acá y ahora: nivel del día pesado por las piernas que quedan.
      ordered = [...squad].sort(
        (a, b) =>
          (live.perfs[b.id] ?? playerEffective(b)) * (0.7 + 0.3 * (freshOf(b.id) / 100)) -
          (live.perfs[a.id] ?? playerEffective(a)) * (0.7 + 0.3 * (freshOf(a.id) / 100))
      );
      break;
  }
  // Los titulares son los que vos elegiste: se respetan tal cual. Las otras
  // unidades las arma el juego, y el juego no deja un puesto sin cubrir si
  // hay con quién cubrirlo.
  const five = preset === 'titulares' ? ordered.slice(0, 5) : conCobertura(ordered);
  return five.map((p) => p.id);
}

/**
 * Los cinco primeros del orden, pero sin dejar una posición natural sin
 * cubrir si hay en el banco uno que la cubre: sale el último del quinteto
 * cuya posición está repetida, entra el que tapa el hueco. Antes "Piernas
 * frescas" podía mandar dos bases y ningún pívot, y el informe de testing lo
 * vio ("dejó al equipo sin base dos cuartos seguidos"). Se busca sólo en los
 * tres siguientes del orden: medido con `npm run sim`, buscar en todo el
 * banco tapaba el hueco con el titular fundido y eso se pagaba en piernas
 * (0.59 titulares fundidos por partido contra 0.10, y cinco puntos menos de
 * victorias); con tres, los tramos sin puesto bajan a la mitad sin mover
 * nada más.
 */
function conCobertura(ordered: Player[], profundidad = 8): Player[] {
  const five = ordered.slice(0, 5);
  if (five.length < 5) return five;
  const pool = ordered.slice(5, profundidad);
  for (const pos of ALL_POSITIONS) {
    if (five.some((p) => p.position === pos)) continue;
    const entra = pool.find((p) => p.position === pos);
    if (!entra) continue;
    const sale = [...five].reverse().find((p) => five.filter((q) => q.position === p.position).length > 1);
    if (!sale) continue;
    five[five.indexOf(sale)] = entra;
    pool.splice(pool.indexOf(entra), 1);
  }
  return five;
}

/**
 * Los titulares que el plan de cambios no tiene con quién descansar: los de
 * un puesto sin nadie del mismo puesto en el banco (sep 2026, de jugar la
 * fecha 1 con el único base lesionado: la pizarra decía "Batista mira desde
 * afuera" y el informe "Silva jugó todo el partido: terminó fundido", sin que
 * nada dijera por qué el plan no lo descansó). "Piernas frescas" tapa el
 * puesto con el titular más fresco (`conCobertura`), así que ese titular
 * juega casi los 40; o, si ni así lo alcanza, el cuarto va sin ese puesto.
 */
export function titularesSinRecambio(players: Player[], starterIds: string[], rotationIds: string[]): Player[] {
  const banco = players.filter((p) => rotationIds.includes(p.id) && !starterIds.includes(p.id));
  return players.filter((p) => starterIds.includes(p.id) && !banco.some((b) => b.position === p.position));
}

/** Las posiciones naturales que quedan sin cubrir con estos cinco. */
export function posicionesSinCubrir(players: Player[]): Position[] {
  const covered = new Set(players.map((p) => p.position));
  return ALL_POSITIONS.filter((pos) => !covered.has(pos));
}

const NOTA_UNIDAD = '↺ A la cancha la ';

/** Aplica un quinteto predefinido (cambios entre cuartos, con nota al relato). */
export function applyLineupPreset(state: GameState, preset: LineupPreset): GameState {
  const s: GameState = structuredClone(state);
  const live = s.live;
  if (!live || live.finished) return s;
  const five = presetFive(s, live, preset, true);
  if (five.length < 5) return s;
  live.heldOut = (live.heldOut ?? []).filter((id) => !five.includes(id));
  if (live.sostener) live.sostener = live.sostener.filter((id) => five.includes(id));
  const changed = five.some((id) => !live.onCourt.includes(id));
  live.onCourt = five;
  // Como con un cambio suelto: sólo frena el plan si se eligió en el descanso.
  live.manualBreak = !!live.manualBreak || !live.enCurso;
  refreshStar(s, live);
  if (changed) {
    // Probar unidades en la misma pelota muerta deja una sola línea, la que
    // quedó: el relato decía "A la cancha la unidad 2da" y debajo "A la cancha
    // la unidad Cerradores", y entró una sola. "2da unidad" ya dice "unidad".
    live.pendingSubNotes = live.pendingSubNotes.filter((n) => !textoNota(n).startsWith(NOTA_UNIDAD));
    live.pendingSubNotes.push(
      preset === 'segunda' ? `${NOTA_UNIDAD}"${PRESET_LABELS[preset]}".` : `${NOTA_UNIDAD}unidad "${PRESET_LABELS[preset]}".`
    );
  }
  return s;
}

/**
 * La referencia del ataque: el mejor de los que están en cancha, salvo que la
 * hayas elegido vos (`starLocked`) y siga en cancha.
 */
function starFor(players: Player[], live: Pick<LiveMatchState, 'onCourt' | 'starId' | 'starLocked'>): Player {
  const court = players.filter((p) => live.onCourt.includes(p.id));
  if (live.starLocked) {
    const kept = court.find((p) => p.id === live.starId);
    if (kept) return kept;
  }
  return [...court].sort((a, b) => playerEffective(b) - playerEffective(a))[0];
}

function refreshStar(s: GameState, live: LiveMatchState): void {
  if (live.onCourt.length === 0) return;
  const star = starFor(s.players, live);
  live.starId = star.id;
  live.starName = star.name;
  if (live.starLocked && !live.onCourt.includes(live.starId)) live.starLocked = false;
}

/** Elegís vos a quién dársela: queda fija mientras siga en cancha. */
export function setStar(state: GameState, playerId: string): GameState {
  const live = state.live;
  if (!live || live.finished || !live.onCourt.includes(playerId)) return state;
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return state;
  return { ...state, live: { ...live, starId: p.id, starName: p.name, starLocked: true } };
}

/**
 * El quinteto rival del día: de los que vinieron, el mejor por puesto en el
 * orden de la pizarra (base, escolta, alero, ala-pívot, pívot), completado con
 * los mejores que queden. Es de lectura: el motor sigue jugando con la fuerza
 * del equipo, no jugador por jugador.
 */
export function rivalLineup(state: GameState, live: LiveMatchState): { court: WorldPlayer[]; bench: WorldPlayer[] } {
  const ids = live.rivalSquad?.presentIds ?? [];
  const present = ids
    .map((id) => state.world.players.find((p) => p.id === id))
    .filter((p): p is WorldPlayer => !!p)
    .sort((a, b) => b.level - a.level);
  const court: WorldPlayer[] = [];
  for (const pos of ALL_POSITIONS) {
    const pick = present.find((p) => !court.includes(p) && (p.position === pos || p.secondaryPositions.includes(pos)));
    if (pick) court.push(pick);
  }
  for (const p of present) {
    if (court.length >= 5) break;
    if (!court.includes(p)) court.push(p);
  }
  const ordered = ALL_POSITIONS.map((pos) => court.find((p) => p.position === pos) ?? null);
  const rest = court.filter((p) => !ordered.includes(p));
  const five = ordered.map((p) => p ?? rest.shift()!).filter(Boolean);
  return { court: five, bench: present.filter((p) => !five.includes(p)) };
}

/**
 * Los puntos rivales repartidos entre su quinteto, cuarto a cuarto. Es un
 * reparto de lectura, determinista por partido y cuarto (no toca el RNG de la
 * temporada): el marcador del cuarto ya está decidido, esto sólo dice quién
 * los metió.
 */
export function rivalBoxScore(state: GameState, live: LiveMatchState): Record<string, number> {
  const out: Record<string, number> = {};
  cuartosDe(live).forEach((_q, i) => {
    const share = rivalQuarterBox(state, live, i);
    for (const [id, pts] of Object.entries(share)) out[id] = (out[id] ?? 0) + pts;
  });
  return out;
}

/** Los puntos rivales de UN cuarto (jugado o en curso), repartidos entre su quinteto (ver `rivalBoxScore`). */
export function rivalQuarterBox(state: GameState, live: LiveMatchState, qIndex: number): Record<string, number> {
  const q = cuartoN(live, qIndex);
  if (!q) return {};
  if (!q.tramos || q.tramos.length === 0) return rivalPuntosRepartidos(state, live, q.against, `${qIndex}`);
  const out: Record<string, number> = {};
  q.tramos.forEach((_t, k) => {
    for (const [id, pts] of Object.entries(rivalTramoBox(state, live, qIndex, k))) out[id] = (out[id] ?? 0) + pts;
  });
  return out;
}

/** Los puntos rivales de UN tramo, repartidos entre su quinteto. Semilla propia por tramo: lo ya contado no cambia. */
export function rivalTramoBox(state: GameState, live: LiveMatchState, qIndex: number, k: number): Record<string, number> {
  const t = cuartoN(live, qIndex)?.tramos?.[k];
  if (!t) return {};
  return rivalPuntosRepartidos(state, live, t.against, `${qIndex}:${k}`);
}

/**
 * La planilla del rival para el informe: su quinteto con los puntos que le
 * repartió `rivalBoxScore` (ordenado por puntos), y detrás el banco que vino,
 * sin puntos (el motor no los hace anotar). Vacía si no conocemos a nadie del
 * rival (partidas viejas sin `presentIds`).
 */
export function buildRivalBox(state: GameState, live: LiveMatchState): RivalBoxLine[] {
  const { court, bench } = rivalLineup(state, live);
  if (court.length === 0) return [];
  const pts = rivalBoxScore(state, live);
  const linea = (p: WorldPlayer, starter: boolean): RivalBoxLine => ({
    playerId: p.id,
    name: `${p.firstName} ${p.lastName}`,
    position: p.position,
    points: starter ? pts[p.id] ?? 0 : 0,
    starter,
  });
  return [
    ...court.map((p) => linea(p, true)).sort((a, b) => b.points - a.points),
    ...bench.map((p) => linea(p, false)),
  ];
}

function rivalPuntosRepartidos(state: GameState, live: LiveMatchState, pts: number, clave: string): Record<string, number> {
  const { court } = rivalLineup(state, live);
  if (court.length === 0) return {};
  const rng = new Rng(seedFromString(`${live.rivalId}:${state.week}:${clave}:${pts}`));
  // El peso es el nivel, como del lado nuestro pesa el rendimiento (30 a 90):
  // el mejor mete más, pero no todo. Con "nivel − 30" (hasta dic 2026) uno de
  // 80 pesaba 50 contra 1 de un compañero de 30, y desde la T4 salían
  // planillas como "51, 0, 0, 0, 0" o un goleador con 48 de 76 en la final:
  // la mediana del goleador rival era el 45% de los puntos de su equipo y
  // uno de cada ocho titulares terminaba los 40 minutos en cero.
  return distributeBaskets(
    pts,
    court.map((p) => ({ id: p.id, w: Math.max(20, p.level) })),
    rng
  );
}

/** Cambia el plan de cambios a mitad de partido (con DT al mando no aplica). */
export function setMatchPlan(state: GameState, plan: MatchPlan): GameState {
  const live = state.live;
  if (!live || live.finished) return state;
  return { ...state, live: { ...live, plan } };
}

/**
 * Los cinco con los que el DT (si está al mando de los cambios) va a arrancar
 * el próximo cuarto, sin tocar nada: corre su piloto sobre una copia del
 * partido. No hay azar en el piloto, así que es lo que va a pasar (dic 2026,
 * como `planDelProximoCuarto` para "Rota solo"). Null si los cambios son tuyos,
 * en el salto inicial o con el cuarto en juego.
 */
export function cincoDelDT(s: GameState, live: LiveMatchState): string[] | null {
  if (live.finished || !live.autoRotation || live.enCurso || live.quarters.length === 0) return null;
  const copia = structuredClone(live);
  autoRotate(s, copia);
  return copia.onCourt;
}

/**
 * Piloto automático de cambios: corre antes de cada cuarto si está activado.
 * "Ganar": descansa a los fundidos y mete a los mejores para cerrar.
 * "Repartir": además se asegura de que el banco sume minutos.
 */
function autoRotate(s: GameState, live: LiveMatchState): void {
  if (!live.autoRotation) return;
  const qIndex = live.quarters.length;
  if (qIndex === 0) return; // el arranque es tuyo

  const freshOf = (id: string) => live.playerFresh[id] ?? 70;
  const byId = (id: string) => s.players.find((p) => p.id === id)!;
  // Sin DT contratado, "el DT" es quien hace los cambios (el botón del
  // tablero táctico lo ofrece igual): con artículo, hay que declinarlo
  // ("Cambio del DT", "al DT no le quita el sueño", "El DT movió el banco"),
  // que "Cambio de el DT" se leía en el relato de cada partido dirigido así.
  const dt = s.coach ? s.coach.name : 'el DT';
  const dtSujeto = s.coach ? s.coach.name : 'El DT';
  const dtDe = s.coach ? `de ${s.coach.name}` : 'del DT';
  const dtA = s.coach ? `a ${s.coach.name}` : 'al DT';
  const notes: string[] = [];
  const enCanchaAntes = [...live.onCourt];

  // Un DT con poca lectura de juego aguanta de más a los fundidos.
  const tiredThreshold = s.coach ? 30 + s.coach.tactics * 0.28 : 45;

  const leeElJuego = !s.coach || s.coach.tactics >= BALANCE.rotation.coachReadsGame;

  if (live.directive === 'repartir' && qIndex <= 2) {
    // Que todos toquen la pelota: entran dos que todavía no jugaron. El DT
    // que lee el juego los mete por el más jugado de su mismo puesto; el que
    // no, por el más jugado y listo. (Con dos por descanso, en un plantel de
    // once uno o dos se quedan sin jugar; subirlo a tres reparte de verdad
    // pero deja a los titulares en 10-20' y suma ~40 broncas de minutos por
    // 60 temporadas en el harness: anotado en BALANCE.md como decisión.)
    const cold = live.squad
      .filter((id) => !live.onCourt.includes(id) && (live.minutes[id] ?? 0) === 0 && canAutoEnter(live, id) && isSelectable(byId(id)))
      .slice(0, 2);
    const cambios: string[] = [];
    for (const inId of cold) {
      const porMinutos = [...live.onCourt].sort((a, b) => (live.minutes[b] ?? 0) - (live.minutes[a] ?? 0));
      const mismoPuesto = porMinutos.find((id) => byId(id).position === byId(inId).position);
      const outId = leeElJuego && mismoPuesto ? mismoPuesto : porMinutos[0];
      if (!outId) break;
      live.onCourt = live.onCourt.map((id) => (id === outId ? inId : id));
      cambios.push(`${byId(inId).name} por ${byId(outId).name}`);
    }
    if (cambios.length > 0) {
      notes.push(`${dtSujeto} movió el banco: ${cambios.length === 1 ? 'entra' : 'entran'} ${listaY(cambios)}.`);
    }
  }

  if (qIndex >= 3 && live.directive !== 'repartir') {
    // Último cuarto y suplementarios: cierran los mejores disponibles (dic
    // 2026: en el suplementario el DT sólo descansaba a los fundidos).
    const closers = presetFive(s, live, 'cerradores');
    if (closers.some((id) => !live.onCourt.includes(id))) {
      live.onCourt = closers;
      notes.push(`↺ ${dtSujeto} mandó a los cerradores para ${qIndex === 3 ? 'el último cuarto' : 'el suplementario'}.`);
    }
  } else if (qIndex === 2 && live.directive !== 'repartir' && matchDiff(live) >= BALANCE.rotation.coachRestLead) {
    // Entretiempo con el partido cómodo: hasta el DT que juega a ganar le da
    // aire a los titulares y minutos al banco. Los cerradores vuelven al final.
    const fresh = presetFive(s, live, 'frescos');
    if (fresh.some((id) => !live.onCourt.includes(id))) {
      live.onCourt = fresh;
      notes.push(`↺ Con el partido cómodo, ${dt} mueve el banco: descansan los titulares.`);
    }
  } else {
    // Regla general: el fundido descansa si hay recambio con piernas. El DT
    // que lee el juego mira la pizarra al elegir el recambio: si el que sale
    // era el único en su puesto, entra uno del puesto aunque tenga un poco
    // menos de piernas. El que no la lee mete al más fresco y listo, y el
    // relato lo dice: sus sesgos se leen como estilo, no como ruido.
    for (const outId of [...live.onCourt]) {
      if (freshOf(outId) >= tiredThreshold) continue;
      const bench = live.squad
        .filter((id) => !live.onCourt.includes(id) && isSelectable(byId(id)) && canAutoEnter(live, id))
        .sort((a, b) => freshOf(b) - freshOf(a));
      const freshest = bench[0];
      if (!freshest || freshOf(freshest) <= freshOf(outId) + 12) continue;
      const saliente = byId(outId);
      const unicoEnSuPuesto = !live.onCourt.some((id) => id !== outId && byId(id).position === saliente.position);
      const delPuesto = bench.find((id) => byId(id).position === saliente.position && freshOf(id) > freshOf(outId) + 12);
      const candidate = leeElJuego && unicoEnSuPuesto && delPuesto ? delPuesto : freshest;
      live.onCourt = live.onCourt.map((id) => (id === outId ? candidate : id));
      const entrante = byId(candidate);
      const hueco = unicoEnSuPuesto && entrante.position !== saliente.position;
      notes.push(
        hueco
          ? `Cambio ${dtDe}: entra ${entrante.name} por ${saliente.name}, que pedía el cambio. Quedamos sin ${saliente.position.toLowerCase()} natural${
              leeElJuego ? ': no había recambio del puesto con piernas' : `, y ${dtA} no le quita el sueño`
            }.`
          : `Cambio ${dtDe}: entra ${entrante.name} por ${saliente.name}, que pedía el cambio.`
      );
    }
  }

  // El que decidiste dejar en cancha en la incidencia juega el cuarto (ver
  // `sostenerEnCancha`): el DT tampoco lo sienta. Se cuenta contra los que
  // estaban al terminar el cuarto, no contra los que el DT ya movió.
  let notaSigue: string | null = null;
  if ((live.sostener ?? []).length > 0) {
    const five = [...live.onCourt];
    const sigue = sostenerEnCancha(s, { ...live, onCourt: enCanchaAntes }, five);
    if (sigue.length > 0) {
      live.onCourt = five;
      notaSigue = `${listaY(sigue.map((id) => byId(id).name))} ${sigue.length === 1 ? 'sigue' : 'siguen'} en cancha, como lo decidiste en el descanso.`;
    }
  }

  if (notes.length > 0 || notaSigue) {
    refreshStar(s, live);
    live.pendingSubNotes.push(...notes.slice(0, 2), ...(notaSigue ? [notaSigue] : []));
  }
}

/** Con cuántos puntos cae cada canasta cuando el tramo se reparte: casi siempre dobles, uno de cada cuatro o cinco un triple. */
const TRIPLE_CHANCE = 0.22;

/**
 * Reparte los PUNTOS de un tramo en canastas (dobles, algún triple, y un
 * libre sólo cuando la cuenta lo pide), y cada canasta a un jugador con
 * probabilidad según su peso.
 *
 * Antes los puntos se repartían de a uno con `distribute`: con seis o siete
 * puntos entre cinco jugadores cada uno se llevaba uno o dos, y el relato
 * —que reconstruye canastas a partir de la planilla del tramo— los cantaba
 * de a uno: veintisiete "un punto de X" en un cuarto de treinta puntos. No
 * sonaba a básquet. El total del tramo es el mismo; lo que cambia es que la
 * planilla por jugador queda en múltiplos de canasta, como en la cancha.
 */
function distributeBaskets(total: number, weights: { id: string; w: number }[], rng: Rng): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of weights) out[x.id] = 0;
  if (weights.length === 0) return out;
  const ws = weights.map((x) => Math.max(0.01, x.w));
  const sum = ws.reduce((t, w) => t + w, 0);
  const pickId = () => {
    let r = rng.next() * sum;
    for (let i = 0; i < ws.length; i++) {
      r -= ws[i];
      if (r < 0) return weights[i].id;
    }
    return weights[weights.length - 1].id;
  };
  let rest = total;
  while (rest > 0) {
    // Con tres para repartir, la mitad de las veces es un triple: así el
    // libre suelto queda para el final del tramo, no para cada tramo impar.
    const pts = rest <= 2 ? rest : rest === 3 ? (rng.chance(0.5) ? 3 : 2) : rng.chance(TRIPLE_CHANCE) ? 3 : 2;
    out[pickId()] += pts;
    rest -= pts;
  }
  return out;
}

/** Reparte un total entero entre ids según pesos (el resto se sortea). Para rebotes y asistencias; los puntos van por `distributeBaskets`. */
function distribute(total: number, weights: { id: string; w: number }[], rng: Rng): Record<string, number> {
  const sum = weights.reduce((t, x) => t + Math.max(0.01, x.w), 0);
  const out: Record<string, number> = {};
  let assigned = 0;
  for (const x of weights) {
    const v = Math.floor((total * Math.max(0.01, x.w)) / sum);
    out[x.id] = v;
    assigned += v;
  }
  const ids = weights.map((x) => x.id);
  for (let rest = total - assigned; rest > 0; rest--) {
    out[rng.pick(ids)] += 1;
  }
  return out;
}

const REB_POS_WEIGHT: Record<Position, number> = { Base: 0.9, Escolta: 1.1, Alero: 1.7, 'Ala-Pívot': 2.4, Pívot: 3 };
const AST_POS_WEIGHT: Record<Position, number> = { Base: 3, Escolta: 1.8, Alero: 1.2, 'Ala-Pívot': 0.8, Pívot: 0.6 };

/** Cuántos tramos tiene un cuarto: uno cada dos minutos, con una pelota muerta entre tramo y tramo. */
export const TRAMOS_POR_CUARTO = 5;

/** Minutos que podés pedir por partido. */
export const MINUTOS_POR_PARTIDO = 2;

/** Los cuartos del partido, con el que está en curso al final (si hay). */
export function cuartosDe(live: LiveMatchState): LiveQuarter[] {
  return live.enCurso ? [...live.quarters, live.enCurso] : live.quarters;
}

/** El cuarto número `qIndex`, jugado o en curso. */
export function cuartoN(live: LiveMatchState, qIndex: number): LiveQuarter | undefined {
  return cuartosDe(live)[qIndex];
}

/** Marcador del partido hasta ahora, con el cuarto en curso. */
export function marcador(live: LiveMatchState): { f: number; a: number } {
  return cuartosDe(live).reduce((t, q) => ({ f: t.f + q.for, a: t.a + q.against }), { f: 0, a: 0 });
}

/**
 * Pedir minuto (sep 2026): corre en el próximo tramo del cuarto en curso, le
 * baja el ataque al rival ese tramo y les da un respiro a los cinco. Hay dos
 * por partido, y sólo con la pelota en juego.
 */
export function pedirMinuto(state: GameState): GameState {
  const live = state.live;
  if (!live || live.finished || !live.enCurso || live.minutoPedido) return state;
  if ((live.minutosPedidos ?? 0) >= MINUTOS_POR_PARTIDO) return state;
  return { ...state, live: { ...live, minutoPedido: true, minutosPedidos: (live.minutosPedidos ?? 0) + 1 } };
}

/** Con qué defensa arranca cada estilo de rival. */
export function rivalDefensePorEstilo(style: Rival['style']): DefenseTactic {
  return style === 'corredores' ? 'presion' : style === 'internos' ? 'hombre' : 'zona';
}

/** La defensa del rival ahora (los saves de antes no la tienen: la de su estilo). */
export function rivalDefenseDe(live: LiveMatchState, rival: Rival): DefenseTactic {
  return live.rivalDefense ?? rivalDefensePorEstilo(rival.style);
}

export const RIVAL_DEFENSE_LABELS: Record<DefenseTactic, string> = { zona: 'Zona', hombre: 'Hombre', presion: 'Presión' };

/** Cómo se anuncia el cambio de defensa del rival en el relato (una nota de tipo 'defensa': cae al final del tramo, te enterás viéndolos). */
export function rivalDefenseNote(rivalName: string, def: DefenseTactic): Nota {
  return nota('defensa', `${rivalName} ${def === 'presion' ? 'pasa a presionar la salida' : def === 'hombre' ? 'pasa a marcar hombre' : 'se mete atrás en zona'}.`);
}

/**
 * Cuánto pega la defensa del rival en nuestro ataque, según cómo respondemos:
 * contra la presión hay que mover la pelota (y tener piernas para sacarla);
 * contra la marca hombre esperan entre dos a la referencia y rinde correr;
 * contra la zona la referencia con la mano caliente la castiga y correr no
 * sirve. Es un multiplicador chico: responder bien vale puntos, no partidos.
 */
export function rivalDefenseFactor(def: DefenseTactic, attack: AttackTactic, teamFresh: number, hot: number): number {
  const R = BALANCE.liveMatch.rivalDefensa;
  if (def === 'presion') {
    if (teamFresh < R.presionPiernas) return R.presionFundidos;
    return attack === 'equipo' ? R.presionVsEquipo : R.presionBase;
  }
  if (def === 'hombre') {
    if (attack === 'estrella') return hot >= R.manoCaliente ? 1 : R.hombreVsEstrella;
    return attack === 'correr' ? R.hombreVsCorrer : 1;
  }
  if (attack === 'estrella') return hot >= R.manoCaliente ? R.zonaVsEstrellaCaliente : 1;
  return attack === 'correr' ? R.zonaVsCorrer : 1;
}

/**
 * El rival decide su defensa en la pelota muerta, sin mirar la nuestra: si
 * pierde por mucho y tiene piernas, presiona; si va cómodo, se mete atrás;
 * si el partido está parejo, vuelve a lo suyo; si presiona y se quedó sin
 * piernas, afloja. A lo sumo un cambio por cuarto, y con azar para que no
 * sea una tabla. Devuelve la nota del cambio, si lo hubo.
 */
function rivalDecideDefensa(live: LiveMatchState, rival: Rival, ctx: QuarterContext, rng: Rng): Nota | null {
  const R = BALANCE.liveMatch.rivalDefensa;
  if (ctx.rivalDefChanged) return null;
  const actual = rivalDefenseDe(live, rival);
  const suya = rivalDefensePorEstilo(rival.style);
  const { f, a } = marcador(live);
  const diffRival = a - f;
  let nueva = actual;
  if (diffRival <= -R.presionaDesde && live.rivalFreshness >= R.presionaConPiernas && actual !== 'presion') {
    if (rng.chance(R.chanceCambio)) nueva = 'presion';
  } else if (diffRival >= R.zonaDesde && actual !== 'zona') {
    if (rng.chance(R.chanceCambio)) nueva = 'zona';
  } else if (actual === 'presion' && live.rivalFreshness < R.presionaConPiernas - 10) {
    if (rng.chance(R.chanceCambio)) nueva = suya === 'presion' ? 'hombre' : suya;
  } else if (Math.abs(diffRival) < R.parejo && actual !== suya) {
    if (rng.chance(R.chanceVolver)) nueva = suya;
  }
  if (nueva === actual) return null;
  live.rivalDefense = nueva;
  ctx.rivalDefChanged = true;
  return rivalDefenseNote(rival.name, nueva);
}

/**
 * La fuerza de los dos lados ahora mismo: el ataque sale de los cinco en
 * cancha con sus piernas y la táctica; la defensa es un multiplicador sobre
 * el rival. Se calcula al arrancar el cuarto (con las notas de color) y de
 * nuevo en cada tramo, en silencio, con los cinco y las piernas de ese
 * momento: un cambio o una táctica nueva pesan desde la próxima pelota muerta.
 */
/**
 * Qué tan parejo rinde de un partido a otro (D-03), para la ficha: conocer al
 * plantel es saber con quién es una lotería. Null para el del medio.
 */
export function regularidad(p: Player): { label: string; title: string } | null {
  const a = BALANCE.dia.rango[p.personality] ?? 0.22;
  if (a >= 0.25) return { label: 'Irregular', title: 'De un partido a otro cambia mucho: puede hacer un partidazo o desaparecer.' };
  if (a <= 0.14) return { label: 'Regular', title: 'Rinde casi siempre lo mismo: rara vez sorprende, para bien o para mal.' };
  return null;
}

/** El día del jugador, de 0,7 a 1,3 (1 = su nivel de siempre; sin sorteo, 1). */
export function diaDe(live: LiveMatchState, p: Player): number {
  const perf = live.perfs[p.id];
  if (perf === undefined) return 1;
  return perf / Math.max(1, playerEffective(p));
}

/** Lo que el día mueve la fuerza del jugador: una parte, no todo (`BALANCE.dia.peso`). */
export function factorDelDia(live: LiveMatchState, p: Player): number {
  return 1 + (diaDe(live, p) - 1) * BALANCE.dia.peso;
}

/** El grupo de 0 a 1: la química del plantel y el ánimo de los convocados. */
function grupoParaRemontar(s: GameState, live: LiveMatchState): number {
  const convocados = s.players.filter((p) => live.squad.includes(p.id));
  const animo = convocados.length
    ? convocados.reduce((t, p) => t + (p.motivation + p.confidence) / 200, 0) / convocados.length
    : 0.5;
  return clamp01(0.5 * live.eval.chemistry01 + 0.5 * animo);
}

/** Cuánto más fuerte es el rival, en proporción (0,1 = 10% más). Del salto si está; si no, la cuenta vieja. */
export function brechaConRival(live: LiveMatchState, rival: Rival): number {
  const f = live.fuerzaAlSalto;
  if (f && f.nuestra > 0) return (f.rival - f.nuestra) / f.nuestra;
  return (rival.strength - live.eval.baseSkill) / Math.max(1, live.eval.baseSkill);
}

function porBrecha(brecha: number): number {
  const R = BALANCE.remontada;
  return Math.max(R.brechaMin, Math.min(R.brechaMax, 1 - brecha * 100 * (R.brechaPorPunto / 100)));
}

/** La garra para remontar (P0-15): grupo, piernas de los que están y la voz del escalón. */
export function garraDeRemontada(s: GameState, live: LiveMatchState, rival: Rival): number {
  const R = BALANCE.remontada;
  const g = R.garraBase + R.garraGrupo * grupoParaRemontar(s, live) + R.garraPiernas * (courtFreshness(live) / 100) + R.garraVozPorPunto * (live.eval.vozSuma ?? 0);
  return g * porBrecha(brechaConRival(live, rival));
}

/** Lo que aflojamos yendo arriba (P0-15): fundidos y peleados nos remontan. */
export function aflojadaAlFrente(s: GameState, live: LiveMatchState, rival: Rival): number {
  const R = BALANCE.remontada;
  const a = R.aflojadaBase + R.aflojadaCansancio * (1 - courtFreshness(live) / 100) + R.aflojadaGrupo * (1 - grupoParaRemontar(s, live));
  // Para el rival, la brecha va al revés: si él es el más débil, le cuesta más.
  return a * porBrecha(-brechaConRival(live, rival));
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/**
 * Lo que se le vio a cada uno (D-03): el día más un error que es el mismo
 * todo el partido (una impresión, no un dado por cuarto), y sólo si pasa el
 * umbral. El que no jugó todavía no tiene lectura. Con su propio azar: no toca
 * el del partido.
 */
function lecturaDelDia(s: GameState, live: LiveMatchState): Record<string, 'enchufado' | 'apagado'> {
  const D = BALANCE.dia;
  const out: Record<string, 'enchufado' | 'apagado'> = {};
  // Lo que se le vio no contradice la planilla que está al lado (dic 2026): el
  // "enchufado" con 0 puntos y el "no le entra" del goleador del equipo salían
  // en casi todos los partidos (11% de cada lectura, medido en 150 partidos).
  // La impresión puede errar, pero no contra lo que se ve en la misma fila.
  const pts = (id: string) => live.stats[id]?.pts ?? 0;
  const goleo = Math.max(0, ...live.squad.map(pts));
  for (const id of live.squad) {
    if ((live.minutes[id] ?? 0) <= 0) continue;
    const p = s.players.find((x) => x.id === id);
    if (!p || live.perfs[id] === undefined) continue;
    const error = new Rng(seedFromString(`${live.rivalId}:${s.seasonNumber}:${s.week}:lectura:${id}`)).range(-D.lecturaRuido, D.lecturaRuido);
    const senal = diaDe(live, p) - 1 + error;
    if (senal >= D.lecturaUmbral && pts(id) > 0) out[id] = 'enchufado';
    else if (senal <= -D.lecturaUmbral && !(goleo > 0 && pts(id) === goleo)) out[id] = 'apagado';
  }
  return out;
}

function fuerzas(
  s: GameState,
  live: LiveMatchState,
  rival: Rival,
  ctx: QuarterContext,
  onCourt: Player[],
  rng: Rng,
  notes: Nota[] | null
): { atk: number; defMult: number; star: Player; hot: number } {
  const M = BALANCE.liveMatch;
  const teamFresh = courtFreshness(live);
  const freshOf = (id: string) => live.playerFresh[id] ?? 70;
  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  // El día cuenta (D-03), con una parte de su peso: ver `BALANCE.dia`.
  const effAvg = avg(
    onCourt.map((p) => playerEffective(p) * factorDelDia(live, p) * (M.freshFactorMin + M.freshFactorSpan * (freshOf(p.id) / 100)))
  );
  const covered = new Set(onCourt.map((p) => p.position));
  const missing = ALL_POSITIONS.filter((pos) => !covered.has(pos)).length;
  const coverageFactor = 1 - missing * BALANCE.match.positionMissingPenalty;
  const chemFactor = 0.94 + 0.12 * live.eval.chemistry01;
  const orgFactor = 0.97 + 0.06 * (s.club.organization / 100);

  // La referencia del ataque: la que elegiste, o el mejor de los que están.
  const star = onCourt.find((p) => p.id === live.starId) ?? [...onCourt].sort((a, b) => playerEffective(b) - playerEffective(a))[0];
  const starEff = Math.max(1, playerEffective(star));
  const hot = (live.perfs[star.id] ?? starEff) / starEff; // 0.78..1.22
  let atkMult: number;
  let flavor: string | null = null;
  const note = (pool: string[]) => (notes ? freshLiveNote(live, pool, rng) : null);
  if (live.attack === 'estrella') {
    atkMult = M.estrellaBase + M.estrellaHotSpan * (hot - 0.78) - M.estrellaDecay * live.estrellaQuarters;
    if (hot > 1.08) flavor = note([`${star.name} está encendido: la pide y la mete.`, `Todo pasa por ${star.name}, y hoy tiene la mano caliente.`]);
    else if (hot < 0.92)
      flavor = note([`${star.name} no tiene la mano y el plan de dársela siempre a él hace agua.`, `Insistimos con ${star.name}, aunque está rindiendo por debajo de lo esperado.`]);
    else if (live.estrellaQuarters >= 2) flavor = note([`El rival ya le tomó la mano a ${star.name}: lo esperan entre dos.`]);
  } else if (live.attack === 'correr') {
    atkMult = M.correrBase + M.correrFreshSpan * (teamFresh / 100);
    flavor =
      teamFresh >= 60
        ? note(['Corremos cada rebote: puntos fáciles de contraataque.', 'El partido se juega a nuestro ritmo: correr y correr.'])
        : note(['Queremos correr pero no queda nafta: las contras las hacen ellos.']);
  } else {
    atkMult = M.equipoBase + M.equipoChemBonus * live.eval.chemistry01;
    if (notes && live.eval.chemistry01 > 0.7 && rng.chance(0.5))
      flavor = note([
        'La pelota se mueve sola: el equipo juega de memoria y de buen humor.',
        'El equipo se entiende: la química ayuda a mover la pelota.',
        'Se nota el buen clima: el que la mueve festeja igual que el que la mete.',
      ]);
  }
  if (notes && flavor) notes.push(flavor);
  if (notes && missing > 0) {
    // En minúscula, como en el resto de la prosa ("sin base natural"): el
    // relato decía "falta un Base natural" con el puesto en mayúscula.
    const pos = ALL_POSITIONS.find((p) => !covered.has(p))!.toLowerCase();
    const n = note([`Con este quinteto falta un ${pos} natural y se nota.`, `Seguimos sin ${pos} de oficio en cancha, y el rival lo huele.`]);
    if (n) notes.push(n);
  }

  // Bronca canalizada y tensión con los jueces: pegan en la concentración.
  if (ctx.rage) atkMult *= 1.05;
  atkMult *= ctx.atkMod;
  atkMult *= 1 - 0.012 * (live.refTension ?? 0);
  // Si el DT maneja los cambios, su lectura del juego suma (o resta).
  if (live.autoRotation && s.coach) atkMult *= 1 + (s.coach.tactics - 55) * 0.0012;

  // El grupo con los cinco que están en cancha ahora (los cambios lo mueven).
  const grupoFactor = factorDelGrupo(onCourt, live.eval.vozSuma ?? 0, s.affinityBonus);
  const atk = effAvg * chemFactor * orgFactor * coverageFactor * grupoFactor * atkMult;

  // --- Defensa ---
  const pushDef = (pool: string[]) => {
    const n = note(pool);
    if (n && notes) notes.push(n);
  };
  let defMult = 1;
  if (live.defense === 'presion') {
    if (teamFresh < M.presionTiredThreshold) {
      defMult = M.presionTiredMult;
      pushDef(['Presionamos sin piernas y nos pasan con dos pases: regalo tras regalo.', 'La presión sin nafta es un colador: cada salida rival termina en bandeja.']);
    } else if (ctx.presionRota) {
      defMult = M.presionBreakMult;
      pushDef(['Nos leyeron la presión: dos pases largos y bandeja. La apuesta salió cara.', 'Rompieron la presión de memoria: pase por arriba y dos puntos fáciles.']);
    } else {
      defMult = M.presionRivalMult;
      pushDef(['La presión a toda cancha ahoga la salida del rival: pelotas recuperadas y bandejas.', 'La presión les hace contar los segundos: sacan la pelota a los tumbos.']);
    }
    if (rival.style === 'tiradores') defMult *= M.tiradoresVsHombre;
  } else if (live.defense === 'hombre') {
    if (teamFresh >= M.hombreTiredThreshold) {
      defMult = M.hombreRivalMult;
      pushDef(['La marca individual asfixia la salida del rival.', 'Cada uno con el suyo y sin regalar un centímetro: el rival no encuentra tiros cómodos.']);
    } else {
      defMult = M.hombreTiredMult;
      pushDef(['Queremos presionar pero las piernas no llegan: quedan pasillos por todos lados.']);
    }
    if (rival.style === 'tiradores') defMult *= M.tiradoresVsHombre;
    if (rival.style === 'internos') pushDef(['Chocar con sus grandotes cuesta doble: cada marca es una batalla.']);
  } else {
    if (rival.style === 'tiradores') {
      defMult *= M.tiradoresVsZona;
      pushDef(['La zona les deja tiros abiertos y sus tiradores no perdonan.', 'Contra la zona mueven la pelota hasta encontrar al tirador libre, y la meten.']);
    }
    if (rival.style === 'internos') defMult *= M.internosVsZona;
  }
  if (rival.style === 'corredores') {
    defMult *= 1 + M.corredoresTiredBoost * (1 - teamFresh / 100);
    if (teamFresh < 45) pushDef(['Nos corren la cancha entera y llegamos siempre tarde a las marcas.']);
  }
  // El rival aprende: cuartos y cuartos de defensa agresiva le enseñan a salir.
  if ((live.defense === 'hombre' || live.defense === 'presion') && live.hombreQuarters >= 2) {
    defMult *= 1 + M.aggressiveAdapt * (live.hombreQuarters - 1);
    pushDef(['El rival ya sabe salir contra nuestra marca: la rompen de memoria.']);
  }
  if (teamFresh < 30) pushDef(['El equipo juega de memoria: no quedan piernas.']);
  defMult *= ctx.defMod;
  // Un grupo unido también defiende junto: las ayudas llegan y nadie deja
  // solo al compañero (dic 2026). El mismo factor que empuja el ataque baja
  // lo que anota el rival; uno partido, al revés.
  defMult /= 1 + (grupoFactor - 1) * BALANCE.quimica.enDefensa;

  return { atk, defMult, star, hot };
}

/**
 * Arranca un cuarto: el plan de cambios y el DT, los que llegan tarde, el
 * quinteto completo, las notas del descanso, el empuje del que va abajo, y
 * todo lo que el motor decide de una vez para el cuarto entero (el día del
 * rival, la suerte, las rachas y en qué tramo caen). Deja `live.enCurso`.
 */
function startQuarter(s: GameState, live: LiveMatchState, rival: Rival, rng: Rng): void {
  const M = BALANCE.liveMatch;
  const qIndex = live.quarters.length; // 0..3
  const notes: Nota[] = [];

  // Primero el plan de cambios (si los cambios son tuyos), después el piloto
  // del DT (si está al mando): los dos corren antes de que arranque el cuarto.
  applyMatchPlan(s, live);
  autoRotate(s, live);

  // En el entretiempo caen los que venían del trabajo: ya pueden entrar.
  if (qIndex === 2 && (live.lateIds ?? []).length > 0) {
    const tarde = (live.lateIds ?? []).map((id) => s.players.find((p) => p.id === id)?.name).filter((n): n is string => !!n);
    if (tarde.length === 1) live.pendingSubNotes.unshift(nota('llegada', `Llegó ${tarde[0]} para el segundo tiempo: ya está para entrar.`));
    else if (tarde.length > 1) live.pendingSubNotes.unshift(nota('llegada', `Llegaron ${listaY(tarde)} para el segundo tiempo: ya están para entrar.`));
  }

  // Si en cancha hay menos de 5 (arranque corto o lesión sin recambio), se
  // completa con el banco disponible apenas se pueda.
  while (live.onCourt.length < 5) {
    const cand = live.squad
      .filter((id) => {
        const p = s.players.find((x) => x.id === id);
        return !!p && isSelectable(p) && !live.onCourt.includes(id) && canAutoEnter(live, id);
      })
      .sort((a, b) => (live.playerFresh[b] ?? 70) - (live.playerFresh[a] ?? 70))[0];
    if (!cand) break;
    live.onCourt.push(cand);
    const name = s.players.find((x) => x.id === cand)?.name;
    if (name) live.pendingSubNotes.push(`Entra ${name}: el equipo completa el quinteto.`);
  }

  // Cambios hechos en el descanso: abren el relato del cuarto. Lo que pasa
  // después (una lesión, una expulsión, tu pizarra) se inserta detrás de
  // ellos: el informe decía "Pereyra se lesionó. Entra Batista" y recién
  // después "el DT movió el banco: entra Pereyra", como si hubiera entrado
  // lesionado.
  notes.push(...live.pendingSubNotes);
  const notasDelDescanso = notes.length;
  live.pendingSubNotes = [];

  const { f: sumFor, a: sumAgainst } = marcador(live);

  // Remontadas: el que va abajo sale a morder y el que va cómodo afloja.
  // Empuje en puntos, proporcional al déficit: nada está sentenciado. Desde
  // P0-15 (dic 2026) pesa lo que armaste: con grupo, piernas y voz se remonta;
  // fundidos y peleados, nos remontan. Contra uno mucho más fuerte, cuesta más.
  let momentumPts = 0;
  if (qIndex > 0) {
    const diff = sumFor - sumAgainst;
    if (diff <= -M.comebackDeficit) {
      momentumPts = Math.min(M.comebackMaxPoints, -diff * M.comebackFactor) * garraDeRemontada(s, live, rival);
      const n = freshLiveNote(
        live,
        REMONTADA_NUESTRA,
        rng
      );
      if (n) notes.push(n);
    } else if (diff >= M.comebackDeficit) {
      momentumPts = -Math.min(M.comebackMaxPoints, diff * M.comebackFactor) * aflojadaAlFrente(s, live, rival);
      const n = freshLiveNote(
        live,
        remontadaRival(rival.name),
        rng
      );
      if (n) notes.push(n);
    }
    // El envión: el que sigue abajo pero achicó en el cuarto pasado viene
    // lanzado. Para los dos lados.
    const ultimo = live.quarters[live.quarters.length - 1];
    if (ultimo) {
      const parcial = ultimo.for - ultimo.against;
      if (diff < 0 && parcial >= M.envionMin) {
        momentumPts += Math.min(M.envionMax, parcial * M.envionFactor) * garraDeRemontada(s, live, rival);
      } else if (diff > 0 && -parcial >= M.envionMin) {
        momentumPts -= Math.min(M.envionMax, -parcial * M.envionFactor) * aflojadaAlFrente(s, live, rival);
      }
    }
  }

  // El suplementario (P1-02, dic 2026): cinco minutos jugados por el mismo
  // motor, con las piernas, las faltas y las decisiones que se traen. Si
  // vuelve a quedar empatado, hay otro.
  const overtime = qIndex >= 4;
  if (overtime) {
    const n = qIndex - 3;
    notes.push(
      // Sin "Suplementario:" adelante: el informe ya lo pone de rótulo.
      n === 1
        ? 'Cinco minutos más, con las piernas que quedan.'
        : 'Siguen empatados y nadie se quiere ir: cinco minutos más.'
    );
  }
  const escala = overtime ? M.otMinutes / M.quarterMinutes : 1;

  // Lo que se decide una vez por cuarto.
  const presionRota = rng.chance(
    M.presionBreakBase + Math.max(0, rival.strength - 55) * M.presionBreakStrength + (rival.style === 'corredores' ? 0.12 : 0)
  );
  const rivalDay = rng.range(1 - M.rivalDayVariance, 1 + M.rivalDayVariance);
  const luck = rng.range(-M.luckPerQuarter, M.luckPerQuarter);
  live.luckTotal += luck;

  // Rachas: a veces a un equipo se le prende el aro y mete un parcial que
  // cambia el partido. Le puede tocar a cualquiera, incluso a los dos.
  let rachaOurAt = -1;
  let rachaOurPts = 0;
  let rachaRivalAt = -1;
  let rachaRivalPts = 0;
  if (rng.chance(M.rachaChance)) {
    rachaOurAt = rng.int(0, TRAMOS_POR_CUARTO - 1);
    rachaOurPts = rng.int(M.rachaMin, M.rachaMax);
    notes.push(
      freshLiveNote(
        live,
        [
          'Entramos en racha: nuestro ataque encuentra un impulso.',
          'Se prendió el aro nuestro: buen momento para sumar.',
          'Parcial nuestro a pura corrida: el gimnasio se vino abajo.',
        ],
        rng
      ) ?? 'Otra racha nuestra: el aro está enorme.'
    );
  }
  if (rng.chance(M.rachaChance)) {
    rachaRivalAt = rng.int(0, TRAMOS_POR_CUARTO - 1);
    rachaRivalPts = rng.int(M.rachaMin, M.rachaMax);
    notes.push(
      freshLiveNote(
        live,
        [`A ${rival.name} se le prendió el aro: meten de todos lados.`, `Racha de ${rival.name}: levantaron el ataque.`],
        rng
      ) ?? `${rival.name} vuelve a embocar todo.`
    );
  }

  // Los riesgos que dejó la incidencia del descanso: se tiran ahora y, si se
  // cumplen, caen en un tramo al azar del cuarto. El que persiste (la quinta
  // con cuatro faltas) y no se cumplió queda para el cuarto que siga.
  const riesgosAhora = live.riesgos ?? [];
  const cumplidos = riesgosAhora.filter((r) => rng.chance(r.chance) && live.onCourt.includes(r.playerId));
  const siguen = riesgosAhora.filter((r) => r.persiste && !cumplidos.includes(r));

  const ctx: QuarterContext = {
    rivalDay,
    rivalEff: rivalEffAhora(live, rival, rivalDay),
    luck,
    momentumPts,
    presionRota,
    rachaOurAt,
    rachaOurPts,
    rachaRivalAt,
    rachaRivalPts,
    rebQ: Math.round(rng.int(M.boxRebMin, M.boxRebMax) * escala),
    astQ: Math.round((rng.int(M.boxAstMin, M.boxAstMax) + (live.attack === 'equipo' ? M.equipoAstExtra : 0)) * escala),
    escala,
    rebBox: {},
    carryFor: 0,
    carryAgainst: 0,
    rage: !!live.rageBoost,
    atkMod: live.atkModNext ?? 1,
    defMod: live.defModNext ?? 1,
    eventos: cumplidos.map((r) => ({ k: rng.int(0, TRAMOS_POR_CUARTO - 1), playerId: r.playerId, kind: r.kind })),
    injured: false,
    rivalTimeout: false,
    ourTimeoutAt: -1,
    rivalTimeoutAt: -1,
    lastAtk: 0,
    notes,
    descanso: notasDelDescanso,
  };
  live.rageBoost = false;
  live.atkModNext = undefined;
  live.defModNext = undefined;
  live.riesgos = siguen.length > 0 ? siguen : undefined;
  // Lo de dejarlo en cancha vale para este cuarto: ya arrancó con él.
  live.sostener = undefined;

  // Las notas de color del arranque: la táctica, el quinteto, la defensa.
  const onCourt = live.onCourt.map((id) => s.players.find((p) => p.id === id)!);
  fuerzas(s, live, rival, ctx, onCourt, rng, notes);

  live.enCurso = {
    for: 0,
    against: 0,
    defense: live.defense,
    attack: live.attack,
    notes: [],
    box: {},
    onCourt: [...live.onCourt],
    tramos: [],
    ...(overtime ? { overtime: true } : {}),
    ctx,
  };
}

/**
 * La fuerza en cancha de los dos lados, en la misma escala con que el motor
 * los enfrenta (dic 2026, sólo para mostrar). La técnica de los nuestros
 * (≈70) y el nivel del rival (≈55) iban en escalas distintas: el rival
 * "parejo" parecía regalado. Acá los dos llevan piernas y ánimo: lo nuestro
 * es el rendimiento de los cinco en cancha (técnica con físico, ánimo,
 * confianza y piernas del partido) con química, organización y puestos; lo
 * del rival, su nivel con la gente que trajo y las piernas que le quedan.
 * No entra el azar del día ni la táctica.
 */
export function fuerzaEnCancha(s: GameState, live: LiveMatchState, rival: Rival): { nuestra: number; rival: number } {
  const M = BALANCE.liveMatch;
  const enCancha = s.players.filter((p) => live.onCourt.includes(p.id));
  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const effAvg = avg(enCancha.map((p) => rindeEnCancha(p, live.playerFresh[p.id] ?? 70)));
  const covered = new Set(enCancha.map((p) => p.position));
  const missing = ALL_POSITIONS.filter((pos) => !covered.has(pos)).length;
  const nuestra =
    effAvg *
    (0.94 + 0.12 * live.eval.chemistry01) *
    (0.97 + 0.06 * (s.club.organization / 100)) *
    (1 - missing * BALANCE.match.positionMissingPenalty) *
    factorDelGrupo(enCancha, live.eval.vozSuma ?? 0, s.affinityBonus);
  const rivalFresh = M.freshFactorMin + M.freshFactorSpan * (live.rivalFreshness / 100);
  return { nuestra: Math.round(nuestra), rival: Math.round(rival.strength * (live.rivalSquad?.mod ?? 1) * rivalFresh) };
}

/**
 * La fuerza en cancha que se espera antes del partido (Quinteto, la semana):
 * la misma cuenta que `fuerzaEnCancha` con las piernas con que llegan los
 * cinco y el rival entero (su convocatoria se sabe recién el día del partido).
 */
export function fuerzaPrevia(s: GameState, starterIds: string[], rival: Rival): { nuestra: number; rival: number } {
  const M = BALANCE.liveMatch;
  const cinco = s.players.filter((p) => starterIds.includes(p.id) && isSelectable(p));
  if (cinco.length === 0) return { nuestra: 0, rival: Math.round(rival.strength) };
  const ev = evaluateTeam(s, cinco.map((p) => p.id));
  const avg = cinco.reduce((t, p) => t + rindeEnCancha(p, clamp(M.freshStartBase + M.freshStartPhysical * p.physical)), 0) / cinco.length;
  const nuestra =
    avg *
    (0.94 + 0.12 * ev.chemistry01) *
    (0.97 + 0.06 * (s.club.organization / 100)) *
    (1 - ev.missingPositions * BALANCE.match.positionMissingPenalty) *
    factorDelGrupo(cinco, ev.vozSuma ?? 0, s.affinityBonus);
  return { nuestra: Math.round(nuestra), rival: Math.round(rindeRival(rival.strength, M.rivalFreshStart)) };
}

/**
 * El pronóstico con las dos fuerzas (P0-13): lo que dice el Quinteto antes del
 * salto ("se ve superior", "parejo", "el rival parece más fuerte") y lo que
 * después mira el informe para el batacazo. Un solo corte para los dos, así el
 * informe nunca llama batacazo a ganarle a uno que el Quinteto daba parejo.
 * Medido con `npm run sim` (80 temp.): "superior" gana 69–92% según la forma
 * de jugar; "parejo", 35–71%; "más fuerte", 14–35%.
 */
export function pronostico(f: { nuestra: number; rival: number }): 'superior' | 'parejo' | 'inferior' {
  const m = BALANCE.match.pronosticoMargen;
  return f.nuestra > f.rival + m ? 'superior' : f.nuestra > f.rival - m ? 'parejo' : 'inferior';
}

/** Lo que rinde uno en cancha con las piernas que le quedan, en la escala de la fuerza del rival. */
export function rindeEnCancha(p: Player, fresh: number): number {
  const M = BALANCE.liveMatch;
  return playerEffective(p) * (M.freshFactorMin + M.freshFactorSpan * (fresh / 100));
}

/** Lo que rinde un jugador rival con las piernas que le quedan a su equipo (misma escala). */
export function rindeRival(level: number, rivalFreshness: number): number {
  const M = BALANCE.liveMatch;
  return level * (M.freshFactorMin + M.freshFactorSpan * (rivalFreshness / 100));
}

/** La fuerza del rival ahora: su nivel del día con las piernas que le quedan (y la presión del cierre, si la metió). */
function rivalEffAhora(live: LiveMatchState, rival: Rival, rivalDay: number): number {
  const M = BALANCE.liveMatch;
  const rivalFreshFactor = M.freshFactorMin + M.freshFactorSpan * (live.rivalFreshness / 100);
  return rival.strength * (live.rivalSquad?.mod ?? 1) * rivalDay * rivalFreshFactor * (live.rivalPush ? M.pushRivalBoost : 1);
}

/** Cierra el cuarto en curso: las notas del cierre, la incidencia, el desgaste del descanso, y el final o el suplementario. */
function closeQuarter(s: GameState, live: LiveMatchState, rng: Rng): void {
  const M = BALANCE.liveMatch;
  const q = live.enCurso!;
  const ctx = q.ctx;
  const notes = ctx.notes;
  const qIndex = live.quarters.length;
  const onCourt = live.onCourt.map((id) => s.players.find((p) => p.id === id)!);
  const qPts = q.box ?? {};

  const qDiff = q.for - q.against;
  // "Demoledor" y "nos pasaron por arriba" son para diez o más: un 17-11 en un partido
  // que se ganó por uno se leía exagerado. De seis a nueve, el cuarto se ganó (o se
  // perdió) claro, y se dice así.
  if (qDiff >= 10) notes.push(`Parcial demoledor: ${q.for}-${q.against}.`);
  else if (qDiff >= 6) notes.push(`Cuarto ganado con claridad: ${q.for}-${q.against}.`);
  else if (qDiff <= -10) notes.push(`Nos pasaron por arriba: ${q.for}-${q.against}.`);
  else if (qDiff <= -6) notes.push(`Cuarto que se nos fue: ${q.for}-${q.against}.`);

  const qTop = [...onCourt].sort((a, b) => (qPts[b.id] ?? 0) - (qPts[a.id] ?? 0))[0];
  // Desde 9, no desde 7: con el reparto en canastas (sep 2026) un jugador
  // llega a 7 u 8 en casi todos los cuartos y la nota salía 1,7 veces por
  // partido; con 9 sale una de cada dos y vuelve a ser un cuarto de racha.
  if (qTop && (qPts[qTop.id] ?? 0) >= 9) notes.push(`${qTop.name} metió ${qPts[qTop.id]} puntos en el cuarto.`);

  // Incidencias deportivas y arbitrales del cuarto.
  const star = onCourt.find((p) => p.id === live.starId) ?? onCourt[0];
  if (star) notes.push(...quarterFlavor({ qIndex, ourQ: q.for, rivalQ: q.against, onCourt, qPts, qReb: ctx.rebBox, starId: star.id, live }, rng));
  if (onCourt.length > 0) {
    const refNote = rollRefIncident(s, live, onCourt, qIndex, rng);
    if (refNote) notes.push(refNote);
  }
  if (notes.length === 0) notes.push(fallbackNote(rng));

  if (live.defense === 'hombre' || live.defense === 'presion') live.hombreQuarters += 1;
  if (live.attack === 'estrella') live.estrellaQuarters += 1;

  // Aviso de fundidos, para invitar al cambio.
  const gassed = onCourt.filter((p) => (live.playerFresh[p.id] ?? 70) < 30);
  if (gassed.length > 0 && qIndex < 3) notes.push(`${gassed[0].name} está fundido y mira al banco: pide el cambio.`);

  if (qIndex === 1) {
    for (const id of live.squad) live.playerFresh[id] = clamp((live.playerFresh[id] ?? 70) + M.halftimeRecovery);
    live.rivalFreshness = clamp(live.rivalFreshness + M.halftimeRecovery);
  }

  live.quarters.push({
    for: q.for,
    against: q.against,
    defense: q.defense,
    attack: q.attack,
    notes: notes.slice(0, 5),
    box: qPts,
    onCourt: [...live.onCourt],
    tramos: q.tramos,
    ...(q.overtime ? { overtime: true } : {}),
  });
  delete live.enCurso;
  live.lectura = lecturaDelDia(s, live);

  // --- Final y suplementario ---
  // Empatados al cierre del 4° cuarto (o de un suplementario), se juega otro
  // suplementario: el próximo tramo lo arranca con su nota. Después de cinco
  // (no pasa nunca), el que tuvo más ataque en el último tramo mete un libre.
  if (qIndex >= 3) {
    const { f: totalFor, a: totalAgainst } = marcador(live);
    const suplementarios = live.quarters.filter((x) => x.overtime).length;
    if (totalFor === totalAgainst && suplementarios < MAX_SUPLEMENTARIOS) {
      live.pendingSubNotes.push(
        suplementarios === 0 ? `Empate en ${totalFor}: hay suplementario.` : `Otra vez iguales, ${totalFor}-${totalAgainst}: otro suplementario.`
      );
      return;
    }
    const ultimo = live.quarters[live.quarters.length - 1];
    if (totalFor === totalAgainst) {
      if (ctx.lastAtk >= ctx.rivalEff) {
        // El libre lo mete la referencia (o el primero en cancha): la planilla cierra.
        const quien = live.onCourt.includes(live.starId) ? live.starId : live.onCourt[0];
        ultimo.for += 1;
        if (quien) {
          ultimo.box = { ...(ultimo.box ?? {}), [quien]: (ultimo.box?.[quien] ?? 0) + 1 };
          const st = live.stats[quien] ?? (live.stats[quien] = { pts: 0, reb: 0, ast: 0 });
          st.pts += 1;
        }
      } else ultimo.against += 1;
    }
    // Lo que quedó para la pelota muerta (cómo salió un minuto pedido en el
    // último tramo) ya no tiene pelota muerta: va al último tramo del partido.
    if (live.pendingSubNotes.length > 0) {
      const t = ultimo.tramos?.[ultimo.tramos.length - 1];
      if (t) t.notes = [...(t.notes ?? []), ...live.pendingSubNotes];
      else ultimo.notes = [...ultimo.notes, ...live.pendingSubNotes];
      live.pendingSubNotes = [];
    }
    live.finished = true;
  }
}

/** Tope de suplementarios: cinco, y el que sigue lo define un libre. */
const MAX_SUPLEMENTARIOS = 5;

/** Cómo se anuncia cada pizarra nuestra cuando cambia (una nota de tipo 'pizarra': cae en la pelota muerta). */
const PIZARRA_DEFENSA: Record<DefenseTactic, string> = {
  zona: 'nos metemos en zona',
  hombre: 'pasamos a marcar hombre',
  presion: 'salimos a presionar',
};
const PIZARRA_ATAQUE: Record<AttackTactic, string> = {
  equipo: 'la movemos entre todos',
  estrella: 'todo pasa por {n}',
  correr: 'a correr',
};

/**
 * La nota de la pizarra: qué cambiaste respecto de lo que se jugó en el tramo
 * anterior (o en el cuarto anterior, si este recién arranca). Sin cambio no hay
 * nota; en el primer tramo del partido tampoco (la pizarra inicial se ve en la
 * cabecera del cuarto). Devuelve una sola frase aunque cambien las dos cosas.
 */
export function notaDePizarra(s: GameState, live: LiveMatchState, qIndex: number, k: number): Nota | null {
  const q = live.enCurso;
  // El tramo anterior; al arrancar un cuarto, el último tramo del cuarto
  // anterior (la pizarra del cuarto es la de su arranque y pudo cambiar
  // adentro), y si no tiene tramos (saves viejos), la del cuarto.
  const prevQ = k === 0 && qIndex > 0 ? live.quarters[qIndex - 1] : undefined;
  const prevTramo = k > 0 ? q?.tramos?.[k - 1] : prevQ?.tramos?.[prevQ.tramos.length - 1];
  const prevDef = prevTramo?.defense ?? prevQ?.defense;
  const prevAtk = prevTramo?.attack ?? prevQ?.attack;
  const partes: string[] = [];
  if (prevDef && prevDef !== live.defense) partes.push(PIZARRA_DEFENSA[live.defense]);
  if (prevAtk && prevAtk !== live.attack) {
    const star = s.players.find((p) => p.id === live.starId);
    partes.push(PIZARRA_ATAQUE[live.attack].replace('{n}', star ? star.name : 'la referencia'));
  }
  if (partes.length === 0) return null;
  const frase = partes.join(' y ');
  return nota('pizarra', `Pizarra: ${frase}.`);
}

/**
 * Un tramo del cuarto (sep 2026: el motor por tramos). Dos minutos de juego:
 * la pelota muerta de antes trae los cambios y los minutos pedidos, la fuerza
 * se calcula con los cinco que están ahora, y el marcador, la planilla, las
 * piernas y los minutos avanzan su parte. El quinto tramo cierra el cuarto.
 * Muta `s` (que tiene que ser un clon).
 */
function playTramoInPlace(s: GameState, rng: Rng): void {
  const live = s.live;
  if (!live || live.finished || live.pendingIncident) return;
  const M = BALANCE.liveMatch;
  const rival = s.rivals.find((r) => r.id === live.rivalId)!;
  if (!live.enCurso) startQuarter(s, live, rival, rng);
  const q = live.enCurso!;
  const ctx = q.ctx;
  const qIndex = live.quarters.length;
  const K = TRAMOS_POR_CUARTO;
  const k = q.tramos!.length;
  const byId = (id: string) => s.players.find((p) => p.id === id)!;
  const freshOf = (id: string) => live.playerFresh[id] ?? 70;
  const tramoNotes: Nota[] = [];
  const before = { minutes: { ...live.minutes }, playerFresh: { ...live.playerFresh }, rivalFreshness: live.rivalFreshness };

  // La pelota muerta: los cambios hechos con el reloj corriendo entran acá.
  if (k > 0 && live.pendingSubNotes.length > 0) {
    tramoNotes.push(...live.pendingSubNotes);
    live.pendingSubNotes = [];
  }

  // El rival responde. Si pierde por mucho en el último cuarto, presiona a
  // fondo (en cualquier tramo, no sólo al arrancar); si le metimos un parcial
  // en los últimos tramos, pide minuto para cortarlo.
  const { f: sumFor, a: sumAgainst } = marcador(live);
  if (qIndex >= 3 && !live.rivalPush && sumFor - sumAgainst >= M.pushDeficit) {
    live.rivalPush = true;
    for (const id of live.onCourt) live.playerFresh[id] = clamp(freshOf(id) - M.pushFreshCost);
    const n = `${rival.name} adelantó líneas y presiona a toda cancha: hay que aguantar el cierre.`;
    if (k === 0) ctx.notes.push(n);
    else tramoNotes.push(n);
  }
  const ultimos = q.tramos!.slice(-2).reduce((t, x) => t + x.for - x.against, 0);
  if (M.rivalPideMinuto && k > 0 && !ctx.rivalTimeout && ultimos >= M.timeoutRun) {
    ctx.rivalTimeout = true;
    ctx.rivalTimeoutAt = k;
    tramoNotes.push(`${rival.name} pide minuto para cortar el parcial.`);
  }
  if (live.minutoPedido) {
    live.minutoPedido = false;
    ctx.ourTimeoutAt = k;
    for (const id of live.onCourt) live.playerFresh[id] = clamp(freshOf(id) + M.timeoutFresh);
    tramoNotes.push('Minuto pedido: el equipo se junta, respira y se ordena.');
  }

  // Lo que una decisión tuya dejó pendiente y hoy se cumple: la segunda
  // técnica, una técnica más, la quinta falta.
  for (const ev of ctx.eventos.filter((e) => e.k === k && live.onCourt.includes(e.playerId))) {
    const p = byId(ev.playerId);
    // Si ya tenía una técnica hoy, la que se cumple es la segunda: expulsión
    // (sigue abajo, como la del riesgo de "doble técnica").
    if (ev.kind === 'tecnica' && (live.tecnicasHoy ?? []).includes(p.id)) ev.kind = 'expulsion';
    if (ev.kind === 'tecnica') {
      p.seasonTechs = (p.seasonTechs ?? 0) + 1;
      live.tecnicasHoy = [...(live.tecnicasHoy ?? []), p.id];
      live.refTension = clamp((live.refTension ?? 0) + 1, 0, 5);
      const n = `Técnica para ${p.name}: volvió a protestar y el árbitro no se lo dejó pasar.`;
      tramoNotes.push(n);
      ctx.notes.push(n);
      continue;
    }
    if (ev.kind === 'expulsion') {
      p.seasonTechs = (p.seasonTechs ?? 0) + 1;
      live.refTension = clamp((live.refTension ?? 0) + 1, 0, 5);
      logPlayerEvent(p, s.seasonNumber, s.week, 'hito', 'Expulsado por doble técnica en pleno partido.');
    }
    if (ev.kind === 'roja') {
      live.refTension = clamp((live.refTension ?? 0) + 1, 0, 5);
      logPlayerEvent(p, s.seasonNumber, s.week, 'hito', 'Expulsado directo: se le fue encima a un rival y el juez no dudó.');
    }
    fueraDelPartido(live, p.id);
    live.expulsados = [...(live.expulsados ?? []), { playerId: p.id, name: p.name, motivo: ev.kind === 'expulsion' ? 'doble técnica' : ev.kind === 'roja' ? 'roja directa' : 'cinco faltas' }];
    const sub = reemplazar(s, live, p.id);
    const n = nota(
      'roja',
      ev.kind === 'expulsion'
        ? `Segunda técnica para ${p.name}: expulsado. ${sub ? `Entra ${sub.name}.` : 'No queda recambio: seguimos con cuatro.'}`
        : ev.kind === 'roja'
          ? `${p.name} volvió a cruzarse y el juez lo echó sin vueltas: roja directa. ${sub ? `Entra ${sub.name}.` : 'No queda recambio: seguimos con cuatro.'}`
          : `${p.name} hizo la quinta falta: afuera. ${sub ? `Entra ${sub.name}.` : 'No queda recambio: seguimos con cuatro.'}`
    );
    tramoNotes.push(n);
    ctx.notes.splice(ctx.descanso ?? 0, 0, n);
  }

  // Tu pizarra: si cambiaste la defensa o el ataque desde el tramo anterior
  // (o desde el cuarto anterior, si es el arranque), el relato lo dice en la
  // pelota muerta. El rival avisaba sus cambios y vos no: tocabas "Presión" y
  // nada confirmaba que había entrado.
  const pizarra = notaDePizarra(s, live, qIndex, k);
  if (pizarra) {
    // Al arrancar el cuarto va con las decisiones del descanso, antes del
    // color del cuarto: es tu decisión. Y cuenta como del descanso, así una
    // lesión del cuarto queda detrás de ella.
    if (k === 0) {
      ctx.notes.splice(ctx.descanso ?? 0, 0, pizarra);
      ctx.descanso = (ctx.descanso ?? 0) + 1;
    } else tramoNotes.push(pizarra);
  }

  // El rival decide cómo defender este tramo (sin mirar lo nuestro).
  const cambioRival = rivalDecideDefensa(live, rival, ctx, rng);
  if (cambioRival) tramoNotes.push(cambioRival);
  const defRival = rivalDefenseDe(live, rival);

  const courtIds = [...live.onCourt];
  const onCourt = courtIds.map(byId);
  const { atk: atkBase, defMult, star, hot } = fuerzas(s, live, rival, ctx, onCourt, rng, null);
  // Y su defensa pega en nuestro ataque según cómo respondemos.
  const atk = atkBase * rivalDefenseFactor(defRival, live.attack, courtFreshness(live), hot);
  ctx.lastAtk = atk;
  // Las piernas del rival también se gastan tramo a tramo: los dos lados se cansan por igual.
  ctx.rivalEff = rivalEffAhora(live, rival, ctx.rivalDay);
  const atkT = ctx.rivalTimeoutAt === k ? atk * M.timeoutCut : atk;
  const defT = ctx.ourTimeoutAt === k ? defMult * M.timeoutCutPropio : defMult;

  // --- Marcador del tramo: la parte que le toca del cuarto, con su ruido y
  // los restos decimales del tramo anterior, así el cuarto suma lo mismo que
  // antes de partirlo. ---
  const pace = live.attack === 'correr' ? M.correrPace : 0;
  // En el suplementario cada tramo es de un minuto: la mitad de todo.
  const escala = ctx.escala ?? 1;
  const qBase = (BALANCE.match.baseScore / 4 + pace) * escala;
  const diffQ = (((atkT - ctx.rivalEff) * BALANCE.match.strengthToPoints) / 4 + ctx.luck + ctx.momentumPts) * escala;
  const eOur = (qBase + diffQ / 2) / K + rng.range(-0.7, 0.7) + ctx.carryFor;
  const eRiv = ((qBase - diffQ / 2) * defT) / K + rng.range(-0.7, 0.7) + ctx.carryAgainst;
  let ourT = Math.max(0, Math.round(eOur));
  let rivalT = Math.max(0, Math.round(eRiv));
  ctx.carryFor = Math.max(-1, Math.min(1, eOur - ourT));
  ctx.carryAgainst = Math.max(-1, Math.min(1, eRiv - rivalT));
  if (ctx.rachaOurAt === k) ourT += ctx.rachaOurPts;
  if (ctx.rachaRivalAt === k) rivalT += ctx.rachaRivalPts;
  // El minuto se lee en el relato: cómo salieron los dos minutos que
  // siguieron (P0-14). Va a la pelota muerta siguiente, debajo de esas jugadas.
  // En el suplementario el tramo es de un minuto (dic 2026: decía "los dos
  // minutos que siguieron" también ahí).
  if (ctx.ourTimeoutAt === k) {
    const lapso = escala < 1 ? 'el minuto que siguió fue' : 'los dos minutos que siguieron fueron';
    live.pendingSubNotes.push(
      ourT > rivalT
        ? `El minuto sirvió: ${lapso} ${ourT}-${rivalT} para nosotros.`
        : ourT === rivalT
          ? escala < 1
            ? `Después del minuto, un minuto parejo: ${ourT}-${rivalT}.`
            : `Después del minuto, dos minutos parejos: ${ourT}-${rivalT}.`
          : `Ni con el minuto: ${lapso} ${rivalT}-${ourT} para ellos.`
    );
  }

  // --- Planilla del tramo: puntos, y la parte de rebotes y asistencias ---
  const perfOf = (id: string) => live.perfs[id] ?? 50;
  const tPts = distributeBaskets(
    ourT,
    onCourt.map((p) => ({ id: p.id, w: perfOf(p.id) * (live.attack === 'estrella' && p.id === star.id ? M.estrellaPtsBias : 1) })),
    rng
  );
  const parte = (total: number) => Math.floor((total * (k + 1)) / K) - Math.floor((total * k) / K);
  const tReb = distribute(
    parte(ctx.rebQ),
    onCourt.map((p) => ({ id: p.id, w: REB_POS_WEIGHT[p.position] * (0.6 + perfOf(p.id) / 150) })),
    rng
  );
  const tAst = distribute(
    parte(ctx.astQ),
    onCourt.map((p) => ({ id: p.id, w: AST_POS_WEIGHT[p.position] * (0.6 + perfOf(p.id) / 150) })),
    rng
  );
  q.box ??= {};
  for (const p of onCourt) {
    const st = live.stats[p.id] ?? (live.stats[p.id] = { pts: 0, reb: 0, ast: 0 });
    st.pts += tPts[p.id] ?? 0;
    st.reb += tReb[p.id] ?? 0;
    st.ast += tAst[p.id] ?? 0;
    q.box[p.id] = (q.box[p.id] ?? 0) + (tPts[p.id] ?? 0);
    ctx.rebBox[p.id] = (ctx.rebBox[p.id] ?? 0) + (tReb[p.id] ?? 0);
  }
  q.for += ourT;
  q.against += rivalT;

  // --- Desgaste y minutos: la parte del tramo ---
  for (const p of onCourt) {
    let drain = M.playerDrainBase;
    if (live.defense === 'hombre') drain += M.playerDrainHombre + (rival.style === 'internos' ? M.internosHombreDrain : 0);
    if (live.defense === 'presion') drain += M.presionDrainExtra + (rival.style === 'internos' ? M.internosHombreDrain : 0);
    if (live.attack === 'correr') drain += M.correrDrainExtra;
    if (defRival === 'presion') drain += M.rivalDefensa.presionDesgasteNuestro;
    drain += Math.max(0, 60 - p.physical) * M.playerDrainLowPhysical;
    live.playerFresh[p.id] = clamp(freshOf(p.id) - (drain / K) * escala);
    live.minutes[p.id] = (live.minutes[p.id] ?? 0) + (M.quarterMinutes / K) * escala;
  }
  for (const id of live.squad) {
    if (!live.onCourt.includes(id)) live.playerFresh[id] = clamp((live.playerFresh[id] ?? 70) + (M.benchRecovery / K) * escala);
  }
  let rivalDrain = rival.style === 'corredores' ? M.rivalDrain - 2 : M.rivalDrain;
  if (live.defense === 'hombre') rivalDrain += M.hombreRivalDrain;
  if (live.defense === 'presion') rivalDrain += M.presionRivalDrain;
  if (live.attack === 'correr') rivalDrain += 2;
  if (defRival === 'presion') rivalDrain += M.rivalDefensa.presionDesgasteRival;
  // Si vinieron cortos de banco, se funden más rápido.
  if ((live.rivalSquad?.presentCount ?? 10) <= 6) rivalDrain += 2;
  live.rivalFreshness = clamp(live.rivalFreshness - (rivalDrain / K) * escala);

  // Lesiones en cancha: correr fundido o defender a los golpes pasa factura,
  // y a los frágiles les pasa más seguido. Sale de la cancha y queda de baja.
  // Una por cuarto alcanza para el drama.
  if (!ctx.injured) {
    const aggressiveDef = live.defense === 'hombre' || live.defense === 'presion';
    const injuryDiffMult = BALANCE.absenceDifficulty[s.absenceDifficulty ?? 'medio'].injury;
    for (const p of onCourt) {
      const frag = fragilityOf(p);
      let injChance = ((M.matchInjuryBase * (0.5 + frag / 60) * injuryDiffMult) / K) * escala;
      if (freshOf(p.id) < 35) injChance *= M.matchInjuryTiredMult;
      injChance *= live.riesgoLesion?.[p.id] ?? 1;
      if (aggressiveDef) injChance *= M.matchInjuryAggressiveMult;
      // Jugarlo fundido fue tu decisión al pasar lista: el cuerpo la cobra.
      if (s.callUp.some((c) => c.playerId === p.id && c.playingExhausted)) injChance *= 1.6;
      if (!rng.chance(injChance)) continue;

      const weeks = rollInjuryWeeks(frag, rng);
      const how = rng.pick(MATCH_INJURY_NOTES);
      const real = s.players.find((x) => x.id === p.id)!;
      real.status = 'lesionado';
      real.injuryWeeks = weeks;
      logPlayerEvent(real, s.seasonNumber, s.week, 'lesion', `Se lesionó en pleno partido: ${how}`);
      live.injuries = [...(live.injuries ?? []), { playerId: p.id, name: p.name, weeks }];
      // Llegó fundido, avisó, lo jugaste igual y se rompió: eso no es mala
      // suerte, es cómo lo trataron. Entra como bronca por el trato, ya caliente.
      if (s.callUp.some((c) => c.playerId === p.id && c.playingExhausted)) {
        bumpGrievance(s, real, 'trato', {
          floor: 2,
          note: 'Avisó que llegaba fundido, lo mandaron a la cancha igual y se rompió. Lo toma personal.',
        });
      }

      // Sale y entra el recambio con más piernas; sin banco, quedan cuatro.
      const sub = reemplazar(s, live, p.id);
      // En la última jugada del partido no hay cambio que contar: decía "Entra
      // Diego Núñez en su lugar" y Núñez terminaba con 0 minutos (dic 2026).
      const { f: aFavor, a: enContra } = marcador(live);
      const ultimaJugada =
        k + 1 >= K && qIndex >= 3 && (aFavor !== enContra || live.quarters.filter((x) => x.overtime).length + (qIndex >= 4 ? 1 : 0) >= MAX_SUPLEMENTARIOS);
      const despues = ultimaJugada
        ? 'Fue sobre la chicharra: ya no quedaba partido para el cambio.'
        : sub
          ? `Entra ${sub.name} en su lugar.`
          : 'No queda recambio: seguimos con cuatro.';
      // El que entra juega el resto del tramo: los minutos ya se habían
      // contado enteros para el lesionado, y si el plan lo sentaba en el
      // descanso quedaba "Entra X" con X en 0 minutos (dic 2026).
      if (sub && !ultimaJugada) {
        const medio = (M.quarterMinutes / K / 2) * escala;
        live.minutes[sub.id] = (live.minutes[sub.id] ?? 0) + medio;
        live.minutes[p.id] = Math.max(0, (live.minutes[p.id] ?? 0) - medio);
      }
      const n = nota('lesion', `${p.name} ${how} ${despues}`);
      ctx.notes.splice(ctx.descanso ?? 0, 0, n);
      tramoNotes.push(n);
      ctx.injured = true;
      break;
    }
  }

  q.tramos!.push({
    presentation: { before, after: { minutes: { ...live.minutes }, playerFresh: { ...live.playerFresh }, rivalFreshness: live.rivalFreshness } },
    for: ourT, against: rivalT, box: tPts, onCourt: courtIds,
    ...(Object.keys(tAst).length > 0 ? { ast: tAst } : {}),
    notes: tramoNotes.length > 0 ? tramoNotes : undefined, rivalDefense: defRival,
    defense: live.defense, attack: live.attack,
  });

  if (k + 1 >= K) closeQuarter(s, live, rng);
}

/** Juega el próximo tramo (dos minutos) del cuarto en curso, o arranca uno nuevo. */
export function playTramo(state: GameState, rng: Rng): GameState {
  const s: GameState = structuredClone(state);
  playTramoInPlace(s, rng);
  return s;
}

/** Juega lo que falta del cuarto en curso (o el próximo entero) con las tácticas y los 5 en cancha de state.live. */
export function playQuarter(state: GameState, rng: Rng): GameState {
  const s: GameState = structuredClone(state);
  if (!s.live || s.live.finished) return s;
  const hasta = s.live.quarters.length + 1;
  let guard = 0;
  while (s.live && !s.live.finished && s.live.quarters.length < hasta && ++guard <= TRAMOS_POR_CUARTO) {
    playTramoInPlace(s, rng);
  }
  return s;
}


/**
 * Los minutos que jugó uno en un cuarto: tramo a tramo (cada tramo es la
 * quinta parte del cuarto). Los cuartos sin tramos (partidos guardados antes
 * de sep 2026) cuentan el cuarto entero para los cinco que lo jugaron.
 */
export function minutosEnElCuarto(q: LiveQuarter, id: string): number {
  const largo = q.overtime ? BALANCE.liveMatch.otMinutes : BALANCE.liveMatch.quarterMinutes;
  if (q.tramos && q.tramos.length > 0) {
    return q.tramos.filter((t) => t.onCourt.includes(id)).length * (largo / TRAMOS_POR_CUARTO);
  }
  return (q.onCourt ?? []).includes(id) ? largo : 0;
}

/**
 * El desgaste físico extra (post partido) que le dejó a uno la defensa
 * agresiva: por cada cuarto en hombre (×1) o en presión (×2), la parte de
 * los minutos de ese cuarto que estuvo en cancha. El suplementario no suma.
 */
export function desgasteDefensivo(live: LiveMatchState, id: string): number {
  const M = BALANCE.liveMatch;
  const porCuarto = (d: DefenseTactic | undefined) =>
    d === 'presion' ? M.hombreWearPerQuarter * 2 : d === 'hombre' ? M.hombreWearPerQuarter : 0;
  let extra = 0;
  for (const q of live.quarters) {
    if (q.overtime) continue;
    if (q.tramos && q.tramos.length > 0) {
      // Tramo a tramo, con la defensa de ese tramo (se puede cambiar en una pelota muerta).
      for (const t of q.tramos) if (t.onCourt.includes(id)) extra += porCuarto(t.defense ?? q.defense) / TRAMOS_POR_CUARTO;
    } else {
      extra += porCuarto(q.defense) * (minutosEnElCuarto(q, id) / M.quarterMinutes);
    }
  }
  return extra;
}

/** Cierra el partido jugado: efectos sobre jugadores y club, tabla e informe. */
export function finishLiveMatch(state: GameState, rng: Rng): GameState {
  const s: GameState = structuredClone(state);
  const live = s.live;
  if (!live || !live.finished) return s;

  const M = BALANCE.liveMatch;
  const rival = s.rivals.find((r) => r.id === live.rivalId)!;
  const absent = matchAbsentIds(s);
  const starters = s.players.filter((p) => s.starters.includes(p.id) && isSelectable(p) && !absent.has(p.id));
  // Los que salieron a la cancha en el salto, aunque se hayan lesionado en el
  // partido (dic 2026: el titular que se rompía en el 4° y era la figura salía
  // "desde el banco": `isSelectable` ya lo veía lesionado).
  const delSalto = new Set(s.players.filter((p) => s.starters.includes(p.id) && !absent.has(p.id)).map((p) => p.id));
  const evalTeam = live.eval;

  const scoreFor = live.quarters.reduce((t, q) => t + q.for, 0);
  const scoreAgainst = live.quarters.reduce((t, q) => t + q.against, 0);
  const won = scoreFor > scoreAgainst;
  const margin = Math.abs(scoreFor - scoreAgainst);

  // Desgaste según minutos realmente jugados; la defensa agresiva suma cansancio
  // extra (la presión a toda cancha gasta el doble que la marca hombre).
  const totalMinutes = 40 + live.quarters.filter((q) => q.overtime).length * M.otMinutes;
  const hombreQ = live.quarters.filter((q) => !q.overtime && q.defense === 'hombre').length;
  const presionQ = live.quarters.filter((q) => !q.overtime && q.defense === 'presion').length;
  const minutesOf = (id: string) => live.minutes[id] ?? 0;
  // El desgaste extra de la defensa agresiva lo pagan los que la corrieron
  // (dic 2026): cada cuarto en hombre o en presión se le cobra a los que
  // estuvieron en cancha ese cuarto, por los minutos que jugaron en él. Antes
  // se contaban los cuartos y se repartía entre todos por sus minutos del
  // partido: el que jugó el 1° en zona pagaba la presión del 4°.
  const wearFor = (id: string, mins: number) => Math.round(mins * BALANCE.rotation.wearPerMinute + desgasteDefensivo(live, id));

  // Rendimiento individual y MVP: pesa el rendimiento del día por los minutos jugados.
  const played = s.players
    .filter((p) => live.squad.includes(p.id) && minutesOf(p.id) > 0)
    .map((p) => ({ p, perf: live.perfs[p.id] ?? playerEffective(p), mins: minutesOf(p.id) }));
  played.sort((a, b) => b.perf - a.perf);
  // La figura es el que más aportó en la planilla (puntos, rebotes y asistencias con el
  // peso de su puesto); a igual aporte, el que mejor jugó por minutos, como antes.
  const notaSinFigura = (x: (typeof played)[number]) => {
    const st = live.stats[x.p.id] ?? { pts: 0, reb: 0, ast: 0 };
    return computeRating({
      position: x.p.position, minutes: x.mins, points: st.pts, rebounds: st.reb, assists: st.ast,
      perf: x.perf, effective: playerEffective(x.p), won, margin, mvp: false,
    }).rating;
  };
  const mvpCandidates = played
    .map((x) => {
      const st = live.stats[x.p.id] ?? { pts: 0, reb: 0, ast: 0 };
      return {
        p: x.p,
        aporte: Math.round(aporteEnPlanilla(x.p.position, st.pts, st.reb, st.ast)),
        nota: notaSinFigura(x),
        score: x.perf * Math.sqrt(x.mins / totalMinutes),
      };
    })
    .sort((a, b) => b.aporte - a.aporte || b.score - a.score);
  // Entre los que aportaron casi lo mismo (dentro del 10% del mejor), la figura
  // es el de mejor nota (dic 2026): con Cardozo 11-11-5 (aporte 32, nota 8) y
  // Viera 17-5-6 (30, nota 9) en los mismos 30', la planilla mostraba a la
  // figura con menos nota que un compañero. El que aportó claramente más
  // sigue siendo la figura aunque otro tenga mejor nota por minuto.
  const banda = mvpCandidates.filter((c) => c.aporte >= mvpCandidates[0]?.aporte * 0.9);
  const elegido = [...banda].sort((a, b) => b.nota - a.nota || b.aporte - a.aporte || b.score - a.score)[0];
  const mvp = elegido ? elegido.p : starters[0];
  const mvpFromBench = !delSalto.has(mvp.id);

  // Nota del partido por jugador: producción según el rol + su día + contexto.
  const ratings: Record<string, PlayerRating> = {};
  for (const x of played) {
    const st = live.stats[x.p.id] ?? { pts: 0, reb: 0, ast: 0 };
    ratings[x.p.id] = computeRating({
      position: x.p.position,
      minutes: x.mins,
      points: st.pts,
      rebounds: st.reb,
      assists: st.ast,
      perf: x.perf,
      effective: playerEffective(x.p),
      won,
      margin,
      mvp: x.p.id === mvp.id,
    });
  }

  const effects: Nota[] = [];
  const B = BALANCE.matchEffects;
  // Batacazo (P0-13): ganarle a un rival que en la cancha era más fuerte, con
  // la misma cuenta y el mismo corte que el pronóstico del Quinteto. Antes
  // comparaba la técnica de los titulares con el nivel del rival (otra escala).
  // Un partido guardado de antes de la fuerza al salto sigue con la vara vieja.
  const upset =
    won &&
    (live.fuerzaAlSalto ? pronostico(live.fuerzaAlSalto) === 'inferior' : rival.strength > evalTeam.baseSkill + 5);

  // La épica del resultado: con lo justo, en la hora, o de atrás.
  const shortHanded = live.squad.length <= B.shortHandedSquad;
  const clutch = margin <= B.clutchMargin;
  let runFor = 0;
  let runAgainst = 0;
  let maxDeficit = 0;
  let maxLead = 0;
  // Tramo por tramo si están (dos minutos), así un 0-12 en el medio de un
  // cuarto que se empata al final también cuenta.
  for (const q of live.quarters) {
    const pasos = q.tramos && q.tramos.length > 0 ? q.tramos : [{ for: q.for, against: q.against }];
    for (const t of pasos) {
      runFor += t.for;
      runAgainst += t.against;
      maxDeficit = Math.max(maxDeficit, runAgainst - runFor);
      maxLead = Math.max(maxLead, runFor - runAgainst);
    }
  }
  const comeback = won && maxDeficit >= B.comebackDeficit;
  // Épica (P0-15): de atrás contra el primero de la tabla o contra uno mucho
  // más fuerte. La normal suma al grupo; la épica es "una locura".
  const rivalPrimero = s.phase !== 'preseason' && s.week >= 3 && standingsPosition(s, live.rivalId) === 1;
  const epica = comeback && (rivalPrimero || brechaConRival(live, rival) >= BALANCE.remontada.epicaBrecha);
  const nosRemontaron = !won && maxLead >= B.comebackDeficit;

  // Cuánto pega el resultado en el ánimo: la gesta con 7 vale más que la
  // paliza, y la derrota ajustada duele menos que el baile.
  const baseMorale = shortHanded
    ? won
      ? B.shortHandedWinMotivation
      : B.shortHandedLossMotivation
    : won
      ? margin >= B.blowoutMargin
        ? B.blowoutWinMotivation
        : clutch
          ? B.closeWinMotivation
          : B.winMotivation
      : margin >= B.blowoutMargin
        ? B.blowoutLossMotivation
        : clutch
          ? B.closeLossMotivation
          : B.lossMotivation;

  // Lo que se movió de verdad la motivación de cada uno por el resultado
  // (con el DT, la personalidad y el techo blando): el informe dice eso, no
  // la base (dic 2026: decía "+5" y a uno con 80 de ánimo le subía 3).
  const cambiosDeMoral: number[] = [];
  const hayReferenteMayor = s.players.some((p) => {
    if (p.leftClub) return false;
    const e = escalonDe(p, s.seasonNumber)?.id;
    return e === 'idolo' || e === 'leyenda';
  });
  s.players = s.players.map((p) => {
    if (p.leftClub) return p;
    const np = { ...p };
    const mins = live.squad.includes(p.id) ? minutesOf(p.id) : 0;

    if (mins >= 20) {
      // Cargó con el peso del partido.
      np.lastRating = ratings[p.id]?.rating ?? 5;
      np.physical = clamp(np.physical - wearFor(p.id, mins) + rng.range(-3, 3));
      np.weeksBenched = 0;
      // Con la nota recalibrada, el 7 es buen partido y el 4 noche floja: la
      // confianza sube con lo bueno pero deja de ser un trinquete (las noches
      // flojas ahora existen y descuentan).
      np.confidence = clamp(np.confidence + (np.lastRating >= 7 ? 4 : np.lastRating <= 4 ? -4 : 0));
    } else if (mins > 0) {
      // Sumó minutos desde el banco.
      np.lastRating = ratings[p.id]?.rating ?? 5;
      np.physical = clamp(np.physical - wearFor(p.id, mins) + rng.range(-2, 2));
      np.weeksBenched = 0;
      // La vara del banco es la de su rol: con pocos minutos la nota ancla más
      // abajo, así que un 6 ya es "cumplió y suma" (con la vara del titular,
      // el suplente no crecía nunca y las estrategias que rotan lo pagaban).
      np.confidence = clamp(np.confidence + (np.lastRating >= 6 ? 3 : np.lastRating <= 4 ? -3 : 0));
      if (np.personality === 'protagonista' || np.expectedRole === 'titular') {
        // Jugar poco no les alcanza, pero molesta menos que no jugar.
        np.motivation = clamp(np.motivation + B.rotationMotivationHit);
        if (np.motivation < BALANCE.weekly.lowMotivationThreshold && np.status === 'disponible') {
          np.status = 'molesto';
          np.weeksUpset = 0;
        }
      } else if (np.expectedRole === 'suplente') {
        np.motivation = clamp(np.motivation + B.subMinutesBoost);
      }
    } else if (absent.has(np.id)) {
      // Faltó con excusa: ni desgaste ni resentimiento por banco. Se lo perdió.
      return np;
    } else if (isSelectable(np)) {
      np.physical = clamp(np.physical - BALANCE.match.physicalWearBench);
      np.weeksBenched += 1;
      const wantsMinutes =
        np.personality === 'protagonista' ||
        (np.expectedRole === 'titular' && np.weeksBenched >= 2) ||
        (np.expectedRole === 'rotación' && np.weeksBenched >= 3);
      if (wantsMinutes) {
        const hit =
          np.expectedRole === 'rotación' && np.personality !== 'protagonista'
            ? B.rotationMotivationHit
            : B.benchedMotivationHit;
        np.motivation = clamp(np.motivation + hit);
        if (np.motivation < BALANCE.weekly.lowMotivationThreshold && np.status === 'disponible') {
          np.status = 'molesto';
          np.weeksUpset = 0;
        }
      }
    }

    if (mins > 0 && np.lastRating !== null) {
      const st = live.stats[np.id] ?? { pts: 0, reb: 0, ast: 0 };
      np.matchLog = [
        ...np.matchLog,
        {
          season: s.seasonNumber,
          week: s.week,
          rivalName: rival.name,
          minutes: mins,
          rating: np.lastRating,
          mvp: np.id === mvp.id,
          won,
          points: st.pts,
          rebounds: st.reb,
          assists: st.ast,
        },
      ];
    }

    // Un DT que llega al grupo suaviza las derrotas y contagia en las victorias.
    const coachTouch = s.coach && s.coach.people >= 70 ? 1 : 0;
    // Y un Ídolo o una Leyenda en el plantel sostiene al grupo en la derrota (dic 2026).
    const referenteTouch = baseMorale < 0 && hayReferenteMayor ? BALANCE.quimica.derrotaConReferente : 0;
    const moraleDelta = baseMorale + coachTouch + referenteTouch;
    const personalityScale = np.personality === 'competitivo' ? 1.5 : np.personality === 'social' ? 0.6 : 1;
    // Techo blando: la alegría rinde menos cuanto más arriba está el ánimo
    // (ganar seguido ya no clava a todo el plantel en 99). Perder pega entero.
    const softcap =
      moraleDelta > 0
        ? Math.max(B.moraleSoftcapMinFactor, (100 - np.motivation) / B.moraleSoftcapSpan)
        : 1;
    const moralAntes = np.motivation;
    np.motivation = clamp(np.motivation + moraleDelta * personalityScale * Math.min(1, softcap));
    cambiosDeMoral.push(np.motivation - moralAntes);

    if (np.id === mvp.id) {
      np.confidence = clamp(np.confidence + B.mvpConfidence);
      np.motivation = clamp(np.motivation + 4);
      np.timeline = [
        ...np.timeline,
        {
          season: s.seasonNumber,
          week: s.week,
          kind: 'partido' as const,
          text: `Figura del partido ante ${rival.name} (${won ? 'victoria' : 'derrota'} ${scoreFor}-${scoreAgainst}).`,
        },
      ];
    }
    return np;
  });

  const prestigeDelta =
    (won ? B.winSportPrestige + (upset ? B.upsetWinBonus : 0) : margin > 18 ? B.lossSportPrestige - 1 : B.lossSportPrestige) +
    (shortHanded && won ? 1 : 0);
  s.club.sportPrestige = clamp(s.club.sportPrestige + prestigeDelta);
  if (won) s.club.socialClimate = clamp(s.club.socialClimate + 3);
  else if (margin >= B.blowoutMargin) s.club.socialClimate = clamp(s.club.socialClimate - 4);

  // Confianza y memoria de la épica (los np ya están asignados a s.players).
  // Los momentos del partido se juntan acá y al cierre queda uno solo, el que
  // más pesa (ver keepBestMoment).
  const byIdNow = (id: string) => s.players.find((p) => p.id === id);
  const momentos: MatchMoment[] = [];
  if (clutch && won) {
    for (const id of live.onCourt) {
      const p = byIdNow(id);
      if (p) p.confidence = clamp(p.confidence + B.clutchConfidence);
    }
    if (rng.chance(0.4)) momentos.push({ peso: 2, texto: `${fechaLabel(s)}: la ganamos en la hora contra ${rival.name} (${scoreFor}-${scoreAgainst}).` });
  }
  if (clutch && !won) {
    for (const x of played) {
      const p = byIdNow(x.p.id);
      if (p && p.personality === 'competitivo') p.motivation = clamp(p.motivation - 2);
    }
  }
  if (comeback) {
    // Suma al grupo (P0-15): los que la dieron vuelta juntos quedan más
    // cerca, y el clima lo festeja. La épica, el doble y más.
    const jugaron = played.map((x) => x.p.id);
    for (const x of played) {
      const p = byIdNow(x.p.id);
      if (!p) continue;
      p.confidence = clamp(p.confidence + (epica ? 5 : 3));
      if (epica) p.motivation = clamp(p.motivation + 3);
    }
    for (let i = 0; i < jugaron.length; i++)
      for (let j = i + 1; j < jugaron.length; j++) addPairBonus(s, jugaron[i], jugaron[j], epica ? 2 : 1);
    s.club.socialClimate = clamp(s.club.socialClimate + (epica ? 4 : 2));
    if (epica) {
      s.club.sportPrestige = clamp(s.club.sportPrestige + 2);
      const contra = rivalPrimero ? `al puntero, ${rival.name}` : `a ${rival.name}, que era mucho más`;
      momentos.push({ peso: 6, texto: `${fechaLabel(s)}: de ${maxDeficit} abajo a ganarle ${contra}. Una locura que se va a contar años.` });
      s.news.unshift({ week: s.week, text: `Remontada épica: estuvimos ${maxDeficit} abajo y le ganamos ${contra}. En el barrio no se habla de otra cosa.`, tone: 'good' });
    } else {
      momentos.push({ peso: 4, texto: `${fechaLabel(s)}: de ${maxDeficit} abajo a ganarle a ${rival.name}. Remontada para contar.` });
      s.news.unshift({ week: s.week, text: `Remontada ante ${rival.name}: estuvimos ${maxDeficit} abajo y la dimos vuelta.`, tone: 'good' });
    }
  }
  if (nosRemontaron) {
    // Y al revés: ir ganando por diez y perderla pesa (P0-15).
    for (const x of played) {
      const p = byIdNow(x.p.id);
      if (!p) continue;
      p.confidence = clamp(p.confidence - 2);
      if (p.personality === 'competitivo') p.motivation = clamp(p.motivation - 2);
    }
    s.news.unshift({ week: s.week, text: `Estuvimos ${maxLead} arriba contra ${rival.name} y la perdimos. En el vestuario nadie habló.`, tone: 'bad' });
  }
  if (!won && margin >= B.blowoutMargin) {
    for (const p of starters) {
      const real = byIdNow(p.id);
      if (real) real.confidence = clamp(real.confidence - 3);
    }
  }
  if (shortHanded) {
    const n = live.squad.length;
    if (won) {
      // Con el rival, y distinta si ya pasó: el cierre listaba tres veces
      // "ganamos siendo 7. Los que estuvieron, estuvieron." (nov 2026).
      // Y desde la tercera se cuenta: en una temporada en la Plaza el cierre tuvo
      // cuatro "otra vez con lo justo… y otra vez se ganó" seguidos (nov 2026).
      const antes = s.memorableMoments.filter((t) => /ganamos siendo \d|con lo justo/.test(t)).length;
      const ORDINALES = ['tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava', 'novena'];
      momentos.push({
        peso: 3,
        texto:
          antes === 0
            ? `${fechaLabel(s)}: ganamos siendo ${n} contra ${rival.name}. Los que estuvieron, estuvieron.`
            : antes === 1
              ? `${fechaLabel(s)}: otra vez con lo justo, ${n} contra ${rival.name}, y otra vez se ganó.`
              : `${fechaLabel(s)}: la ${ORDINALES[antes - 2] ?? `número ${antes + 1}`} ganada con lo justo (${n} contra ${rival.name}). En el barrio ya es costumbre.`,
      });
      // La crónica y la historia del club también se cuentan distinto desde la
      // segunda (dic 2026: la Historia de una T4 tenía tres "Gesta: victoria
      // ante X con solo 7 jugadores." seguidos, y la del año anterior cinco).
      const gestasDelAño = s.clubTimeline.filter((e) => e.season === s.seasonNumber && e.kind === 'partido' && /^(Gesta|Otra gesta|La \S+ gesta)/.test(e.text)).length;
      const ordinal = ORDINALES[gestasDelAño - 2] ?? `número ${gestasDelAño + 1}`;
      s.news.unshift({
        week: s.week,
        text:
          gestasDelAño === 0
            ? `Gesta con lo justo: le ganamos a ${rival.name} siendo ${n}. El barrio todavía lo comenta.`
            : gestasDelAño === 1
              ? `Otra vez con lo justo: le ganamos a ${rival.name} siendo ${n}. Ya van dos.`
              : `Ya es costumbre: le ganamos a ${rival.name} siendo ${n}, la ${ordinal} del año con lo justo.`,
        tone: 'good',
      });
      logClubEvent(
        s,
        'partido',
        gestasDelAño === 0
          ? `Gesta: victoria ante ${rival.name} con solo ${n} jugadores.`
          : gestasDelAño === 1
            ? `Otra gesta: ${n} contra ${rival.name}, y otra vez se ganó.`
            : `La ${ordinal} gesta del año: ${n} contra ${rival.name}.`,
        semanaDeLaHistoria(s)
      );
      for (const x of played) {
        const p = byIdNow(x.p.id);
        // Dos gestas ante el mismo rival (la fase regular y la copa) dejaban
        // el mismo renglón dos veces en la ficha (dic 2026).
        if (p)
          logPlayerEvent(
            p,
            s.seasonNumber,
            semanaDeLaHistoria(s),
            'hito',
            siguienteEnLaFicha(p, s.seasonNumber, [
              `Estuvo el día de la gesta: ganarle a ${rival.name} siendo ${n}.`,
              `Otra gesta ante ${rival.name}, y otra vez estuvo: ganarle siendo ${n}.`,
            ])
          );
      }
    } else {
      // Con lo justo nadie reprocha el resultado… el tema es quiénes faltaron.
      const weakAbsent = s.callUp.filter(
        (c) => c.status === 'ausente' && c.reasonId && !['enfermo', 'viaje', 'guardia', 'agenda'].includes(c.reasonId)
      );
      if (weakAbsent.length > 0) {
        for (const c of weakAbsent) {
          const faltador = byIdNow(c.playerId);
          if (!faltador) continue;
          for (const x of played) addPairBonus(s, x.p.id, faltador.id, -1);
          logPlayerEvent(faltador, s.seasonNumber, semanaDeLaHistoria(s), 'ausencia', `Faltó con excusa floja el día que el equipo jugó con ${n}. El grupo tomó nota.`);
        }
        const names = listaY(weakAbsent.map((c) => c.playerName));
        s.news.unshift({ week: s.week, text: `Quedó picando en el grupo: ${names} ${weakAbsent.length === 1 ? 'faltó' : 'faltaron'} justo cuando el equipo fue con ${n}.`, tone: 'bad' });
      }
    }
  }

  const moraleTag = shortHanded
    ? won
      ? ` (gesta con ${live.squad.length})`
      : ` (con ${live.squad.length}, nadie reprocha nada)`
    : won && comeback
      ? epica ? ' (remontada épica)' : ' (remontada)'
      : clutch
        ? won
          ? ' (ganada en la hora)'
          : ' (perdida en la hora: duele distinto)'
        : margin >= B.blowoutMargin
          ? won
            ? ' (paliza a favor)'
            : ' (paliza en contra)'
          : '';
  const moralMedia = cambiosDeMoral.length ? Math.round(cambiosDeMoral.reduce((t, x) => t + x, 0) / cambiosDeMoral.length) : baseMorale;
  effects.push(`Motivación del plantel ${moralMedia >= 0 ? '+' : ''}${moralMedia} en promedio${moraleTag}`);
  effects.push(`Prestigio deportivo ${prestigeDelta >= 0 ? '+' : ''}${prestigeDelta}${shortHanded && won ? ' (la liga habla de la gesta)' : ''}`);
  const mostUsed = [...played].sort((a, b) => b.mins - a.mins);
  // "Silva, Fernández y Viera", no "Silva, Fernández, Viera" (listaY, nombres.ts).
  if (mostUsed.length > 0) {
    // Los que vinieron y se quedaron en el banco los 40: el informe los nombra,
    // así la bronca por minutos de abajo tiene su porqué arriba.
    const sinEntrar = s.players.filter((p) => live.squad.includes(p.id) && minutesOf(p.id) === 0 && isSelectable(p) && !absent.has(p.id));
    effects.push(
      `Minutos: ${played.length} jugador${played.length > 1 ? 'es' : ''} sumaron cancha; el más exigido, ${mostUsed[0].p.name} (${mostUsed[0].mins}', desgaste -${wearFor(mostUsed[0].p.id, mostUsed[0].mins)} aprox.).${
        sinEntrar.length > 0 ? ` ${listaY(sinEntrar.map((p) => p.name))} no ${sinEntrar.length > 1 ? 'entraron' : 'entró'}.` : ''
      }`
    );
    // "Terminó fundido" es el físico que le quedó, no los minutos (dic 2026):
    // el que jugó los 40 con piernas de sobra no está fundido, y lo dice
    // distinto. El umbral es el mismo con que la convocatoria lo avisa.
    const ironmen = mostUsed.filter((x) => x.mins >= totalMinutes);
    const fisicoDespues = (id: string) => s.players.find((p) => p.id === id)?.physical ?? 100;
    const fundidos = ironmen.filter((x) => fisicoDespues(x.p.id) <= BALANCE.callUp.exhaustedThreshold);
    const enteros = ironmen.filter((x) => !fundidos.includes(x));
    const losN = totalMinutes === 40 ? 'los 40' : `los ${totalMinutes}`;
    if (fundidos.length > 0) {
      effects.push(
        `${listaY(fundidos.map((x) => x.p.name))} ${fundidos.length > 1 ? 'jugaron todo el partido: terminaron fundidos' : 'jugó todo el partido: terminó fundido'}.`
      );
    }
    if (enteros.length > 0) {
      effects.push(
        `${listaY(enteros.map((x) => x.p.name))} ${enteros.length > 1 ? `jugaron ${losN}` : `jugó ${losN}`}, y ${enteros.length > 1 ? 'les quedan' : 'le quedan'} piernas.`
      );
    }
  }
  if (hombreQ + presionQ > 0)
    effects.push(
      `Defensa agresiva (${[hombreQ > 0 ? `hombre ×${hombreQ}` : '', presionQ > 0 ? `presión ×${presionQ}` : '']
        .filter(Boolean)
        .join(', ')}): desgaste extra repartido entre los que la corrieron.`
    );
  if (upset) effects.push('¡Batacazo! Ganarle a un rival superior sumó prestigio extra.');
  for (const inj of live.injuries ?? []) {
    effects.push(nota('lesion', `${inj.name} salió lesionado: ${inj.weeks} semana${inj.weeks > 1 ? 's' : ''} de baja.`));
    s.news.unshift({
      week: s.week,
      text: `${inj.name} se lesionó en el partido: ${inj.weeks} semana${inj.weeks > 1 ? 's' : ''} afuera.`,
      tone: 'bad',
    });
  }
  for (const ex of live.expulsados ?? []) {
    effects.push(nota('roja', `${ex.name} se fue expulsado (${ex.motivo}).`));
    if (ex.motivo === 'doble técnica') s.news.unshift({ week: s.week, text: `${ex.name} fue expulsado por doble técnica. En la liga ya lo tienen fichado.`, tone: 'bad' });
  }
  // Tres técnicas en el año: el informe llega a la liga y cae la suspensión.
  for (const p of s.players) {
    if ((p.seasonTechs ?? 0) >= BALANCE.suspension.techsForSuspension) {
      p.seasonTechs = 0;
      p.suspendedWeeks = BALANCE.suspension.weeks;
      effects.push(nota('roja', `${p.name} acumuló ${BALANCE.suspension.techsForSuspension} técnicas: una fecha de suspensión.`));
      s.news.unshift({
        week: s.week,
        text: `La liga suspendió a ${p.name} por acumulación de técnicas: se pierde la próxima fecha.`,
        tone: 'bad',
      });
      logPlayerEvent(p, s.seasonNumber, s.week, 'hito', 'Suspendido una fecha por acumulación de faltas técnicas. Fama de calentón en toda la liga.');
    }
  }

  // Claves tácticas del resultado.
  const endFresh = courtFreshness(live);
  const star = s.players.find((p) => p.id === live.starId);
  const starEff = star ? Math.max(1, playerEffective(star)) : 1;
  const hot = star ? (live.perfs[star.id] ?? starEff) / starEff : 1;
  const zonaQuarters = live.quarters.filter((q) => !q.overtime && q.defense === 'zona').length;
  const subsMade = played.filter((x) => !delSalto.has(x.p.id)).length;
  const extraReasons: Reason[] = [];
  if (live.hombreQuarters >= 3) {
    // "Presión" es una táctica con nombre: el motivo nombra la que se jugó de
    // verdad (antes decía "la presión constante" después de cuatro cuartos en hombre).
    const agresiva =
      presionQ === 0 ? 'La marca hombre a hombre' : hombreQ === 0 ? 'La presión a toda cancha' : 'La defensa agresiva';
    if (endFresh < 35 && !won)
      extraReasons.push({ weight: 11, text: `${agresiva} todo el partido nos dejó sin piernas en el cierre.`, sign: 'contra' });
    else if (won) extraReasons.push({ weight: 8, text: `${agresiva} incomodó al rival de principio a fin.`, sign: 'pro' });
  }
  if (live.estrellaQuarters >= 3) {
    if (hot < 0.92) extraReasons.push({ weight: 10, text: `Apostamos todo a ${live.starName} y no era su día.`, sign: 'contra' });
    else if (hot > 1.08) extraReasons.push({ weight: 10, text: `${live.starName} cargó el equipo al hombro y respondió.`, sign: 'pro' });
  }
  if (rival.style === 'tiradores' && zonaQuarters >= 3)
    extraReasons.push({ weight: 9, text: 'La zona les regaló tiros abiertos a sus tiradores todo el partido.', sign: 'contra' });
  if (rival.style === 'corredores' && endFresh < 35)
    extraReasons.push({ weight: 9, text: 'Su ritmo de contraataque castigó nuestras piernas gastadas.', sign: 'contra' });
  // No si alguno jugó los 40: el mismo informe dice "jugó todo el partido:
  // terminó fundido" (dic 2026, dos veces en una Partida directa por la interfaz).
  const alguienJugoTodo = played.some((x) => x.mins >= totalMinutes);
  if (subsMade >= 3 && endFresh > 55 && !alguienJugoTodo)
    extraReasons.push({ weight: 7, text: 'Los cambios mantuvieron piernas frescas hasta el final.', sign: 'pro' });
  if (subsMade === 0 && endFresh < 35)
    extraReasons.push({ weight: 8, text: 'Sin tocar el banco, el quinteto llegó fundido al cierre.', sign: 'contra' });
  if (s.lastAsado && s.lastAsado.week === s.week) {
    // Si hubo asado, su clave le gana a la genérica de química: es la misma
    // historia, contada con nombre y apellido.
    if (s.lastAsado.tier === 'fieston' || s.lastAsado.tier === 'bueno')
      extraReasons.push({ weight: 11, text: 'El asado de la semana se notó: el grupo entró de buen humor y conectado.', sign: 'pro' });
    else if (s.lastAsado.tier === 'papelon')
      extraReasons.push({ weight: 11, text: 'Las caras largas del asado fallido entraron a la cancha con el equipo.', sign: 'contra' });
  }

  const porPuntos = margin === 1 ? 'por 1 punto' : `por ${margin} puntos`;
  const summary = won
    ? margin >= B.blowoutMargin
      ? `Victoria amplia ante ${rival.name}, ${porPuntos}.`
      : `Triunfo contra ${rival.name} ${porPuntos}.`
    : margin >= B.blowoutMargin
      ? `Derrota amplia contra ${rival.name}, ${porPuntos}.`
      : `Derrota ante ${rival.name}, ${porPuntos}.`;

  // El relato del informe sale de lo que realmente pasó cuarto a cuarto
  // (sin repetir la misma observación de cuartos consecutivos).
  // Sin tope corto: el informe cuenta el partido entero (antes cortaba en el
  // 2do cuarto y se perdía la racha del final, que es justo lo que se relee).
  const seenNotes = new Set<string>();
  // La presentación del juez ("Dirige Cacho Ferreira: …") es de la previa, no
  // un momento del partido: salía primera en "Momentos clave".
  // Tampoco los cambios de rutina del plan o del DT ("↺ Plan de cambios: entra la unidad
  // 'Piernas frescas'"): pasan todos los partidos, siguen en el relato, y en un 61-60 se
  // comían los lugares de los momentos clave mientras la canasta del final no aparecía.
  // Y el puesto sin cubrir se dice una vez: "falta un ala-pívot natural y se nota" y
  // "seguimos sin ala-pívot de oficio" ocupaban dos o tres de los cinco lugares.
  const decisiva = clutch ? canastaDecisiva(s, live) : null;
  let sinPuestoDicho = false;
  const sinPuesto = (n: string) => {
    if (!/natural y se nota\.$|de oficio en cancha, y el rival lo huele\.$/.test(n)) return false;
    if (!sinPuestoDicho) return (sinPuestoDicho = true), false;
    return true;
  };
  // Lo de la previa cae en las notas del 1er cuarto, pero pasó antes del salto.
  // Las notas se comparan por su clave (texto y tipo): las que tienen tipo
  // son objetos, y después de guardar y cargar no son el mismo objeto.
  const previa = new Set((live.previa ?? []).map(claveNota));
  const highlights = live.quarters.flatMap((q, i): Nota[] => {
    const etiqueta = q.overtime ? (i === 4 ? 'Suplementario' : `${i - 3}° suplementario`) : Q_NAMES[i];
    // La remontada que no fue: el que iba abajo salió a morder, pero el cuarto
    // no lo ganó. En el relato queda (fue lo que se vio al arrancar); entre los
    // momentos clave, no.
    const remontadaQueNoFue = (t: string) =>
      (REMONTADA_NUESTRA.includes(t) && q.for <= q.against) ||
      (remontadaRival(rival.name).includes(t) && q.against <= q.for);
    const notas = q.notes
      .filter((n) => !textoNota(n).startsWith('Dirige ') && !textoNota(n).startsWith('↺') && !sinPuesto(textoNota(n)))
      .filter((n) => !remontadaQueNoFue(textoNota(n)))
      .filter((n) => !seenNotes.has(claveNota(n)) && (seenNotes.add(claveNota(n)), true))
      .map((n) => conTexto(n, `${i === 0 && previa.has(claveNota(n)) ? 'La previa' : etiqueta}: ${textoNota(n)}`));
    if (decisiva && decisiva.qIndex === i) {
      const j = decisiva.jugada;
      notas.push(
        `${etiqueta}: a los ${j.minuto}, ${j.f}-${j.a}. ${j.texto} ${
          decisiva.sobreElFinal
            ? won
              ? 'Fue la que lo ganó.'
              : 'Fue la que nos ganó.'
            : won
              ? 'Desde ahí no nos alcanzaron más.'
              : 'Desde ahí no los alcanzamos más.'
        }`
      );
    }
    return notas;
  });
  if (mvpFromBench) highlights.push(`${mvp.name} entró desde el banco y cambió el partido: figura inesperada.`);

  // La planilla de ellos: el partido en vivo ya decía quién les anotaba
  // (reparto de lectura, determinista); se guarda al cerrar para que el
  // informe y la historia tengan nombres del otro lado y no sólo un marcador.
  const rivalBox = buildRivalBox(s, live);
  const goleadorRival = rivalBox[0];
  if (goleadorRival && goleadorRival.points > 0) {
    // "Nos lastimó" es de la derrota (dic 2026: salía también ganando por 17).
    highlights.push(
      !won
        ? `El que más nos lastimó fue ${goleadorRival.name}: ${goleadorRival.points} puntos para ${rival.name}.`
        : margin <= 6
          ? `El que más nos complicó fue ${goleadorRival.name}: ${goleadorRival.points} puntos para ${rival.name}.`
          : `Del otro lado, el que más sumó fue ${goleadorRival.name}: ${goleadorRival.points} puntos para ${rival.name}.`
    );
  }

  // La chicana es para el que faltó por flojo ("se me complicó", el plan de la semana),
  // no para el que estaba con gripe, de guardia o lesionado (nov 2026). Del
  // momento de la semana, sólo si faltar fue elegir otra cosa: no el paro, el
  // temporal ni el parcial (dic 2026).
  const momentoPorGusto = !!momentById(s.weekMoment?.id)?.porGusto;
  const absentOnes = s.callUp.filter(
    (c) => c.status === 'ausente' && (c.reasonId === 'vago' || (c.reasonId === 'momento' && momentoPorGusto))
  );
  const lockerRoom = lockerRoomNotes(
    s,
    {
      won, margin, shortHanded, clutch, comeback, squadCount: live.squad.length,
      mvpPartidazo: (ratings[mvp.id]?.sinPiso ?? 8) >= 8,
      chicana: !won && absentOnes.length > 0,
    },
    starters,
    won ? mvp : null,
    rng
  );
  if (!won && absentOnes.length > 0 && lockerRoom.length < 2) {
    lockerRoom.push(`"Para el picado nunca falta", tiró uno del grupo cuando se habló de la ausencia de ${absentOnes[0].playerName}.`);
  }
  // El reencuentro, en el vestuario (dic 2026): los puntos que nos hizo el
  // ex, o que se quedó charlando y si lo llamás, viene. Una línea, a lo sumo.
  if (live.exRival) {
    const delEx = reencuentroDespues(s, live.exRival, rivalBox.find((l) => l.playerId === live.exRival!.id)?.points ?? 0, won);
    if (delEx) lockerRoom.push(delEx);
  }

  const statsOf = (id: string) => live.stats[id] ?? { pts: 0, reb: 0, ast: 0 };
  const box: BoxScoreLine[] = played
    .map(({ p, mins }) => ({
      playerId: p.id,
      name: p.name,
      minutes: mins,
      points: statsOf(p.id).pts,
      rebounds: statsOf(p.id).reb,
      assists: statsOf(p.id).ast,
      rating: ratings[p.id]?.rating ?? 5,
      mvp: p.id === mvp.id,
      comment: ratings[p.id]?.comment,
    }))
    .sort((a, b) => b.points - a.points);

  // Cómo quedó cada uno: el resultado no tapa los minutos que no jugaste.
  const bigGame = s.week > s.seasonLength;
  // El cruce que se perdió (o la final, se gane o no) es el último partido del año.
  const cruce = cruceDelClub(s, s.week);
  const finDeTemporada = !!cruce && (!won || cruce.round === 'final');
  // El que se lesionó hoy ya no es seleccionable, pero estuvo: va al vestuario
  // con lo suyo (dic 2026: antes desaparecía de la fila del informe).
  const lesionHoy = new Map((live.injuries ?? []).map((i) => [i.playerId, i.weeks]));
  const moodPlayers = s.players.filter(
    (p) => !p.leftClub && (isSelectable(p) || lesionHoy.has(p.id)) && !absent.has(p.id)
  );
  const moodCtx = (p: Player): EmotionContext => ({
    won,
    margin,
    minutes: minutesOf(p.id),
    rating: ratings[p.id]?.rating ?? null,
    mvp: p.id === mvp.id,
    inSquad: live.squad.includes(p.id),
    promisedMinutes: hasMinutesPromise(s.promises, p.id, s.seasonNumber),
    bigGame,
    finDeTemporada,
    grievanceLevel: p.grievance?.cause === 'minutos' ? p.grievance.level : 0,
    grievanceWeeks: p.grievance ? Math.max(1, Math.min(s.week, s.seasonLength) - p.grievance.sinceWeek + 1) : 0,
    // Lesionado o resentido (no los expulsados): cualquiera de los dos y nadie sale "entero".
    huboLesion:
      (live.injuries ?? []).length > 0 ||
      (live.fueraDelPartido ?? []).some((id) => !(live.expulsados ?? []).some((e) => e.playerId === id)),
    salioAntes: (live.fueraDelPartido ?? []).includes(p.id) || lesionHoy.has(p.id),
    semanasDeLesion: lesionHoy.get(p.id),
  });

  // Lo que sintió hoy deja rastro: alimenta su queja activa (o la apaga si le
  // diste cancha). Va ANTES de escribir las frases, para que la frase ya salga
  // escalada: "van 3 fechas con lo mismo" en vez de la queja de siempre.
  for (const p of moodPlayers) {
    const cause = moodCauseFor(p, moodCtx(p));
    if (cause) bumpGrievance(s, p, cause);
    else if (p.grievance?.cause === 'minutos' && minutesOf(p.id) >= 15) sootheGrievance(s, p, 'hechos');
  }

  const moods: PlayerMood[] = buildMoods(moodPlayers, moodCtx, s.week, (p) =>
    s.history.flatMap((m) => (m.moods ?? []).filter((x) => x.playerId === p.id).map((x) => x.text))
  );

  const result: MatchResult = {
    week: s.week,
    rivalId: rival.id,
    rivalName: rival.name,
    scoreFor,
    scoreAgainst,
    quarters: live.quarters.map((q) => ({ for: q.for, against: q.against })),
    highlights,
    won,
    forfeit: false,
    mvpId: mvp.id,
    mvpName: mvp.name,
    summary,
    reasons: buildReasons(evalTeam, rival.strength, live.luckTotal, won, extraReasons, margin, live.quarters, live.fuerzaAlSalto),
    lockerRoom,
    effects,
    box,
    rivalBox,
    moods,
  };

  if (upset) {
    // "Histórico" si el rival era muy superior (12 o más arriba, el corte de
    // "Rival muy superior"): con el batacazo medido con la fuerza al salto
    // (P0-13) sale hasta una vez por temporada, y cada uno no es histórico.
    const f = live.fuerzaAlSalto;
    const historico = !f || f.rival - f.nuestra >= 12;
    const que = `ante ${rival.name} (${scoreFor}-${scoreAgainst}).`;
    momentos.push({ peso: 5, texto: `${fechaLabel(s)}: ${historico ? 'batacazo histórico' : 'batacazo'} ${que}` });
    logClubEvent(s, 'partido', `${historico ? 'Batacazo histórico' : 'Batacazo'} ${que}`);
  }
  if (won && margin >= 25) {
    momentos.push({ peso: 1, texto: `${fechaLabel(s)}: paliza inolvidable a ${rival.name} por ${margin} puntos.` });
    logClubEvent(s, 'partido', `Paliza inolvidable a ${rival.name} por ${margin} puntos.`);
  }

  concludeMatch(s, result, rng, momentos);
  return s;
}

/** Posición del club en la tabla (1 = primero). */
export function clubPosition(state: GameState): number {
  return standingsPosition(state, 'club');
}

/** Fechas de fase regular que el club ya jugó (las que cuentan en la tabla). */
export function clubGamesPlayed(state: GameState): number {
  const row = state.standings.find((r) => r.teamId === 'club');
  return row ? row.wins + row.losses : 0;
}

/**
 * El récord del club como lo contaría alguien en la tribuna: con el partido de
 * hoy incluido apenas termina. La tabla (`standings`) recién se entera en
 * `concludeMatch`, cuando apretás "Ver el informe"; en el medio la barra de
 * recursos decía 0-0 con el partido ganado 66-53. `today` trae el marcador en
 * curso (o final) cuando hay partido con al menos un cuarto jugado. En playoffs
 * la tabla queda congelada, así que ahí el de hoy no suma al récord.
 */
export function clubRecord(state: GameState): {
  wins: number;
  losses: number;
  today: { scoreFor: number; scoreAgainst: number; finished: boolean } | null;
} {
  const row = state.standings.find((r) => r.teamId === 'club');
  let wins = row?.wins ?? 0;
  let losses = row?.losses ?? 0;
  const live = state.live;
  if (!live || (live.quarters.length === 0 && !live.enCurso)) return { wins, losses, today: null };
  const { f: scoreFor, a: scoreAgainst } = marcador(live);
  if (live.finished && state.week <= state.seasonLength) {
    if (scoreFor > scoreAgainst) wins += 1;
    else losses += 1;
  }
  return { wins, losses, today: { scoreFor, scoreAgainst, finished: live.finished } };
}

/** Rotación sugerida: los mejores disponibles que no son titulares. */
export function suggestRotation(players: Player[], starterIds: string[], absent: Set<string> = new Set()): string[] {
  const pool = players
    .filter((p) => isSelectable(p) && !absent.has(p.id) && !starterIds.includes(p.id))
    .sort((a, b) => playerEffective(b) - playerEffective(a));
  const max = BALANCE.rotation.maxPlayers;
  // Primero un recambio por puesto, después los mejores que sobren. Antes eran
  // los cinco mejores a secas: con once confirmados quedaba afuera el único
  // suplente de un puesto, y el plan de cambios no podía descansar a ese
  // titular ("Viera jugó todo el partido: terminó fundido" con el plan por
  // defecto). Mismo criterio que el quinteto sugerido.
  const chosen: Player[] = [];
  for (const pos of ALL_POSITIONS) {
    if (chosen.length >= max) break;
    const best = pool.find((p) => p.position === pos && !chosen.includes(p));
    if (best) chosen.push(best);
  }
  for (const p of pool) {
    if (chosen.length >= max) break;
    if (!chosen.includes(p)) chosen.push(p);
  }
  return chosen.sort((a, b) => playerEffective(b) - playerEffective(a)).map((p) => p.id);
}

/** Quinteto sugerido: los 5 disponibles más fuertes cubriendo posiciones. */
export function suggestStarters(
  players: Player[],
  absent: Set<string> = new Set(),
  prometidos: Set<string> = new Set()
): string[] {
  const selectable = players
    .filter((p) => isSelectable(p) && !absent.has(p.id))
    .sort((a, b) => playerEffective(b) - playerEffective(a));
  // Primero los que tienen titularidad prometida y pueden jugar (P1-18): la
  // sugerencia no puede ser la que rompe la promesa sin que lo decidas vos.
  const chosen: Player[] = selectable.filter((p) => prometidos.has(p.id)).slice(0, 5);
  // Después, el mejor de cada posición que todavía no esté cubierta.
  for (const pos of ALL_POSITIONS) {
    if (chosen.length >= 5) break;
    if (chosen.some((p) => p.position === pos)) continue;
    const best = selectable.find((p) => p.position === pos && !chosen.includes(p));
    if (best) chosen.push(best);
  }
  // Completar con los mejores restantes.
  for (const p of selectable) {
    if (chosen.length >= 5) break;
    if (!chosen.includes(p)) chosen.push(p);
  }
  return chosen.slice(0, 5).map((p) => p.id);
}
