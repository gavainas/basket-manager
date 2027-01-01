import { cajaComprometida } from './actions';
import { BALANCE, clamp } from './balance';
import { cajaNeta, fiadoPendiente, projectedWeekClose } from './economy';
import { activePlayers, clubPosition } from './match';
import { listaY, pesos } from './nombres';
import { logClubEvent, semanaDeCierre } from './timeline';
import { comision, sinComision } from './comision';
import type { GameState, Objective } from './types';
import type { Rng } from './rng';

/**
 * La caja al terminar la fase regular si cada semana que falta (la de hoy
 * incluida: la economía se aplica al cerrarla) deja lo mismo que la que viene
 * según Finanzas. El sponsor que se termina antes deja de sumar. Null cuando
 * ya no quedan semanas por proyectar (los playoffs): ahí manda la caja de hoy.
 */
export function cajaAlFinDeLaFase(s: GameState): number | null {
  const semanas = s.seasonLength - s.week + 1;
  if (semanas <= 0) return null;
  // Las acciones tildadas en La semana se pagan una vez, no todas las semanas
  // que quedan (dic 2026: con el asado de $110 tildado en la fecha 2, la
  // proyección restaba $110 por cada fecha y pasaba el encargo de caja a "en
  // riesgo"). La cuenta de la semana las trae como gasto: se sacan del neto
  // que se repite y se restan una sola vez.
  const unaVez = s.phase === 'planning' ? cajaComprometida(s) : 0;
  const neto = projectedWeekClose(s).close - s.club.money + unaVez;
  const sponsorSemanal = s.sponsor ? s.sponsor.weekly : s.sponsorWeeks > 0 ? BALANCE.economy.sponsorWeekly : 0;
  const sponsorQueda = s.sponsor ? s.sponsor.weeksLeft : s.sponsorWeeks;
  return s.club.money - unaVez + neto * semanas - sponsorSemanal * Math.max(0, semanas - sponsorQueda);
}

/**
 * Lo mismo, descontando lo que va a quedar del fiado de la inscripción (dic
 * 2026): las cuotas del fiado que la proyección resta no se pierden, bajan la
 * deuda; lo que la deuda no llegue a bajar se cobra en el verano. Así que al
 * cierre la caja de verdad es la proyectada, más lo que se devolvió de más
 * (una vez saldado ya no se cobra), menos lo que falte.
 */
export function cajaNetaAlFinDeLaFase(s: GameState): number | null {
  const proy = cajaAlFinDeLaFase(s);
  if (proy === null) return null;
  const debe = fiadoPendiente(s);
  if (debe === 0) return proy;
  const semanas = s.seasonLength - s.week + 1;
  const devuelto = projectedWeekClose(s).deuda * semanas;
  return proy + devuelto - debe;
}

export type ObjectiveStatus ='cumplido' | 'en_riesgo' | 'en_curso' | 'fallado';

interface ObjectiveDef {
  id: string;
  label: (target: number) => string;
  /** Genera el target según la ambición de la comisión (crece con las temporadas). */
  makeTarget: (ambition: number, rng: Rng) => number;
  /** Evalúa el estado actual del objetivo. */
  status: (state: GameState, target: number, seasonOver: boolean) => ObjectiveStatus;
  /** El target no puede pasarse de las fechas que tiene la liga. */
  fitToSeason?: boolean;
  /** Cómo va, dicho corto ("3 de 5", "vamos 4°"): el número contra el que se mide. */
  progress: (state: GameState, target: number) => string;
  /**
   * Pide terminar la temporada ("Terminar entre…", "Cerrar la temporada
   * con…", "Terminar con un plantel de…"). Si el club se retira antes (game
   * over), no hubo cierre: queda incumplido (ene 2027: la quiebra en la fecha
   * 4 decía "Terminar entre los 5 primeros: Cumplido"). Los demás se juzgan
   * con lo que había al retirarse: las victorias y asados ya alcanzados, el
   * ambiente y los que se fueron (que la nota también mira en "Retención").
   */
  pideElCierre?: boolean;
}

/** Los partidos ganados en el año, playoffs incluidos (dic 2026: los de copa no contaban). */
function ganados(s: GameState): number {
  const tabla = s.standings.find((r) => r.teamId === 'club')?.wins ?? 0;
  const deCopa = s.history.filter((m) => m.won && m.week > s.seasonLength).length;
  return tabla + deCopa;
}

/**
 * Los partidos que al club todavía le pueden quedar para sumar victorias: las
 * fechas de la fase regular y, mientras siga vivo, la semifinal y la final de
 * copa, que `ganados` también cuenta. Dic 2026: sólo miraba la fase regular, y
 * con 3-5 en la fecha 9 "Ganar al menos 5 partidos" ya figuraba fallado aunque
 * ganando la última y la semifinal se cumplía.
 */
function partidosQuePuedenQuedar(s: GameState, jugados: number): number {
  const regular = Math.max(0, s.seasonLength - jugados);
  const deCopa = s.week <= s.seasonLength + 1 ? 2 : 1;
  return regular + deCopa;
}

const DEFS: ObjectiveDef[] = [
  {
    id: 'position',
    pideElCierre: true,
    label: (t) => (t === 1 ? 'Salir campeones' : `Terminar entre los ${t} primeros`),
    makeTarget: (ambition, rng) => Math.max(1, 6 - ambition - rng.int(0, 1)),
    progress: (s) => `vamos ${clubPosition(s)}°`,
    status: (s, t, over) => {
      // "Salir campeones" es ganar la Copa de Oro, no terminar primero la fase
      // regular (dic 2026: el campeón desde el 3° puesto leía "No cumplido" al
      // lado de "¡Campeones de la Copa de Oro!", y el 1° que perdía la final,
      // "Cumplido"). Sin playoffs jugados, manda la tabla.
      if (t === 1 && s.playoffs) {
        if (s.playoffs.champions.oro === 'club') return 'cumplido';
        if (over) return 'fallado';
      }
      const pos = clubPosition(s);
      if (over) return pos <= t ? 'cumplido' : 'fallado';
      return pos <= t ? 'en_curso' : 'en_riesgo';
    },
  },
  {
    id: 'wins',
    label: (t) => `Ganar al menos ${t} partidos`,
    makeTarget: (ambition, rng) => Math.min(8, 3 + ambition + rng.int(0, 1)),
    fitToSeason: true,
    progress: (s, t) => `${ganados(s)} de ${t}`,
    status: (s, t, over) => {
      const row = s.standings.find((r) => r.teamId === 'club')!;
      if (ganados(s) >= t) return 'cumplido';
      const jugados = row.wins + row.losses;
      const remaining = partidosQuePuedenQuedar(s, jugados);
      if (ganados(s) + remaining < t) return 'fallado';
      if (over) return 'fallado';
      // Dic 2026: no tenía "en riesgo". Con 0-5 y tres por ganar en cuatro
      // fechas, la visita de mitad de temporada decía "se fue conforme: los
      // objetivos vienen encaminados" la misma semana en que la comisión
      // pedía explicaciones por la racha. Si hay que ganar más de la mitad de
      // las fechas que quedan de la fase regular, viene flojo (la copa puede
      // salvarlo, pero no está asegurada).
      // El umbral es la mitad o el ritmo que la meta misma pide, lo que sea
      // mayor (dic 2026): "Ganar al menos 5" en 9 fechas ya pide más de la
      // mitad, y con la regla de la mitad sola nacía "en riesgo" con 0-0.
      // Antes de jugar no puede venir flojo.
      if (jugados === 0) return 'en_curso';
      const quedanDeLaFase = Math.max(0, s.seasonLength - jugados);
      const ritmo = Math.max(0.5, s.seasonLength > 0 ? t / s.seasonLength : 0.5);
      return t - ganados(s) > quedanDeLaFase * ritmo ? 'en_riesgo' : 'en_curso';
    },
  },
  {
    id: 'money',
    pideElCierre: true,
    label: (t) => `Cerrar la temporada con al menos $${t} en caja`,
    makeTarget: (ambition, rng) => 300 + ambition * 100 + rng.int(0, 2) * 50,
    // La caja de verdad: lo que hay menos lo que falta devolver del fiado de
    // la inscripción (dic 2026). Cerrar con $400 y $160 fiados es cerrar con
    // $240: el verano se cobra el fiado antes de cualquier otra cosa.
    progress: (s) => {
      const debe = fiadoPendiente(s);
      const hoy = `hoy ${pesos(Math.round(s.club.money))}${debe > 0 ? ` (${pesos(Math.round(cajaNeta(s)))} después de saldar la ficha)` : ''}`;
      const proy = cajaNetaAlFinDeLaFase(s);
      return proy === null ? hoy : `${hoy}; a este ritmo, ${pesos(Math.round(proy))}${debe > 0 ? ' sin deudas' : ''}`;
    },
    // Mira hacia dónde va la caja, no sólo dónde está (dic 2026): en la fecha
    // 3, con $370 contra $500 y la semana cerrando +$40, el Tablero decía que
    // "viene flojo" aunque a ese ritmo se llegaba sobrado; y al revés, con la
    // meta pasada pero perdiendo plata cada semana, no avisaba nada.
    status: (s, t, over) => {
      if (over) return cajaNeta(s) >= t ? 'cumplido' : 'fallado';
      const proy = cajaNetaAlFinDeLaFase(s) ?? cajaNeta(s);
      return proy >= t ? 'en_curso' : 'en_riesgo';
    },
  },
  {
    id: 'retention',
    label: (t) =>
      t === 0
        ? 'Que no se vaya ningún jugador'
        : t === 1
          ? 'Que no se vaya más de 1 jugador'
          : `Que no se vayan más de ${t} jugadores`,
    makeTarget: (ambition, rng) => Math.max(0, 2 - Math.floor(ambition / 2) + rng.int(0, 1)),
    progress: (s) =>
      s.playersLeftCount === 0 ? 'no se fue nadie' : s.playersLeftCount === 1 ? 'se fue 1' : `se fueron ${s.playersLeftCount}`,
    status: (s, t, over) => {
      if (s.playersLeftCount > t) return 'fallado';
      return over ? 'cumplido' : 'en_curso';
    },
  },
  {
    id: 'climate',
    label: (t) => `Mantener el ambiente social en ${t} o más`,
    makeTarget: (ambition, rng) => 55 + ambition * 3 + rng.int(0, 5),
    progress: (s) => `hoy ${Math.round(s.club.socialClimate)}`,
    status: (s, t, over) => {
      if (over) return s.club.socialClimate >= t ? 'cumplido' : 'fallado';
      return s.club.socialClimate >= t ? 'en_curso' : 'en_riesgo';
    },
  },
  {
    id: 'roster',
    pideElCierre: true,
    label: (t) => `Terminar con un plantel de ${t}+ jugadores`,
    makeTarget: (ambition, rng) => 10 + Math.min(2, Math.floor(ambition / 2)) + rng.int(0, 1),
    progress: (s) => `hoy ${activePlayers(s.players).length}`,
    status: (s, t, over) => {
      const count = activePlayers(s.players).length;
      if (over) return count >= t ? 'cumplido' : 'fallado';
      return count >= t ? 'en_curso' : 'en_riesgo';
    },
  },
  {
    id: 'asados',
    label: (t) =>
      t === 1
        ? 'Juntar al plantel: 1 asado con más de la mitad del grupo'
        : `Juntar al plantel: ${t} asados con más de la mitad del grupo`,
    makeTarget: (ambition, rng) => Math.min(3, 1 + Math.floor(ambition / 2) + rng.int(0, 1)),
    progress: (s, t) => `${(s.asadoHistory ?? []).filter((a) => a.good).length} de ${t}`,
    status: (s, t, over) => {
      const good = (s.asadoHistory ?? []).filter((a) => a.good).length;
      if (good >= t) return 'cumplido';
      const weeksLeft = Math.max(0, s.seasonLength - s.week + 1);
      if (over) return 'fallado';
      // Perdido sólo si no entra ni con las semanas de copa, que también
      // tienen asado (dic 2026, igual que las victorias); el aviso de "en
      // riesgo" sigue mirando la fase regular, para no llegar tarde.
      const conCopa = weeksLeft + (s.week <= s.seasonLength + 1 ? 2 : 1);
      if (conCopa < t - good) return 'fallado';
      return weeksLeft <= t - good + 2 ? 'en_riesgo' : 'en_curso';
    },
  },
];

/** Genera 3 objetivos distintos. La ambición crece con las temporadas y el prestigio. */
/**
 * Los tres encargos de la comisión. `seasonLength` importa porque no todas las
 * ligas tienen la misma cantidad de fechas: pedir 8 victorias en un torneo
 * corto de 7 partidos sería un objetivo imposible de fábrica.
 */
export function generateObjectives(
  seasonNumber: number,
  sportPrestige: number,
  rng: Rng,
  seasonLength = 9,
  opts: { fundacion?: boolean } = {}
): Objective[] {
  // El club que acaba de nacer (modo Carrera, primera temporada) no tiene una
  // comisión: tiene a los que pusieron plata. Y lo que piden es lo que pide
  // cualquiera que puso plata en algo que recién empieza: que el grupo no se
  // desarme, que se gane algo, y que la mesa se junte. Sin ambición todavía.
  const ambition = opts.fundacion ? 0 : Math.min(4, seasonNumber - 1 + Math.floor(sportPrestige / 35));
  const picked = opts.fundacion
    ? DEFS.filter((d) => d.id === 'retention' || d.id === 'wins' || d.id === 'asados')
    : rng.shuffle(DEFS).slice(0, 3);
  return picked.map((def) => {
    const target = def.fitToSeason
      ? Math.min(def.makeTarget(ambition, rng), Math.max(1, seasonLength - 1))
      : def.makeTarget(ambition, rng);
    return { id: def.id, label: def.label(target), target };
  });
}

export function objectiveStatus(state: GameState, obj: Objective, seasonOver: boolean): ObjectiveStatus {
  const def = DEFS.find((d) => d.id === obj.id);
  if (!def) return 'en_curso';
  if (seasonOver && def.pideElCierre && state.phase === 'gameOver') return 'fallado';
  return def.status(state, obj.target, seasonOver);
}

/** Cómo va el encargo, dicho corto, para leerlo al lado del estado. */
export function objectiveProgress(state: GameState, obj: Objective): string | null {
  const def = DEFS.find((d) => d.id === obj.id);
  return def ? def.progress(state, obj.target) : null;
}

/**
 * La comisión cobra al cierre: los objetivos dejan de ser cartón pintado.
 * Cumplir suma prestigio (la comisión te banca en el barrio); fallar lo resta
 * y queda anotado en la historia del club. Se llama UNA vez, al pasar a
 * seasonEnd (no en game over: ahí ya se perdió todo lo que había que perder).
 */
export function settleObjectives(s: GameState): void {
  const week = Math.min(s.week, s.seasonLength);
  const c = comision(s);
  for (const obj of s.objectives) {
    const st = objectiveStatus(s, obj, true);
    if (st === 'cumplido') {
      s.club.socialPrestige = clamp(s.club.socialPrestige + 2);
      s.club.sportPrestige = clamp(s.club.sportPrestige + 1);
      s.news.unshift({ week, text: `${c.La} ${c.v('tilda', 'tildan')} ${sinComision(s) ? 'el encargo' : 'el objetivo'} "${obj.label}". Palabra cumplida.`, tone: 'good' });
    } else {
      s.club.socialPrestige = clamp(s.club.socialPrestige - 3);
      s.club.sportPrestige = clamp(s.club.sportPrestige - 1);
      s.news.unshift({ week, text: `${c.La} no ${c.v('perdona', 'perdonan')}: quedó incumplido "${obj.label}". Lo van a recordar.`, tone: 'bad' });
      // En la historia va al cierre, después de los playoffs (las noticias
      // siguen con la última semana de la fase regular, que es su etiqueta).
      logClubEvent(s, 'hito', `${sinComision(s) ? 'Encargo' : 'Objetivo'} ${c.de} incumplido: "${obj.label}".`, semanaDeCierre(s));
    }
  }
  const met = s.objectives.filter((o) => objectiveStatus(s, o, true) === 'cumplido').length;
  if (met === s.objectives.length && s.objectives.length > 0) {
    logClubEvent(
      s,
      'hito',
      `${c.La} ${c.v('cerró', 'cerraron')} el año ${c.v('conforme', 'conformes')}: ${sinComision(s) ? 'los encargos' : 'los objetivos'}, cumplidos.`,
      semanaDeCierre(s)
    );
  }
}

/**
 * La visita de mitad de temporada: la comisión pasa por el entrenamiento y
 * dice en voz alta cómo viene cada objetivo. Es la reacción que faltaba entre
 * "te los encargo en la semana 1" y "te los cobro en el cierre".
 */
export function midSeasonObjectiveCheck(s: GameState): void {
  if (s.objectives.length === 0) return;
  const week = Math.min(s.week, s.seasonLength);
  const c = comision(s);
  const atRisk = s.objectives.filter((o) => {
    const st = objectiveStatus(s, o, false);
    return st === 'en_riesgo' || st === 'fallado';
  });
  if (atRisk.length === 0) {
    s.news.unshift({
      week,
      text: sinComision(s)
        ? 'Los que pusieron plata pasaron por el entrenamiento y se fueron conformes: los encargos vienen encaminados.'
        : 'La comisión pasó por el entrenamiento y se fue conforme: los objetivos vienen encaminados.',
      tone: 'good',
    });
    return;
  }
  // Lo que ya no se puede cumplir no "viene flojo" (dic 2026: "Que no se
  // vaya ningún jugador", con uno que ya se fue, "venía flojo").
  const perdidos = atRisk.filter((o) => objectiveStatus(s, o, false) === 'fallado');
  const flojos = atRisk.filter((o) => !perdidos.includes(o));
  const lista = (os: Objective[]) => listaY(os.map((o) => `"${o.label}"`));
  const partes = [
    ...(flojos.length > 0 ? [`${lista(flojos)} ${flojos.length > 1 ? 'vienen flojos' : 'viene flojo'}`] : []),
    ...(perdidos.length > 0 ? [`${lista(perdidos)} ya no se ${perdidos.length > 1 ? 'cumplen' : 'cumple'}`] : []),
  ];
  const dicho = flojos.length > 0 ? '"Confiamos en vos, pero mirá el almanaque"' : '"Eso ya fue: que no pase lo mismo con lo demás"';
  s.news.unshift({
    week,
    text: `Visita ${c.de} a mitad de temporada: ${partes.join(', y ')}. ${dicho}, dejaron dicho.`,
    tone: 'bad',
  });
  const enElLog = [
    ...(flojos.length > 0 ? [`en riesgo ${lista(flojos)}`] : []),
    ...(perdidos.length > 0 ? [`ya perdido ${lista(perdidos)}`] : []),
  ];
  logClubEvent(s, 'hito', `${c.La} ${c.v('avisó', 'avisaron')} a mitad de temporada: ${enElLog.join('; ')}.`, week);
}
