// Los ex del club (dic 2026). Pedido de Gabi: "el ex del mercado puede tener
// puntos de gestión, querer hablar con él. Si vuelve y jugó mucho tiempo en
// nuestro club tiene que volver con las puertas abiertas. Capaz se fue porque
// no puede por horarios, por trabajo o porque no se banca a fulano, y cuando
// querés que vuelva fulano ya no está".
//
// El que se fue y anda por el mundo guarda su ficha de acá (`WorldPlayer.ficha`)
// y su trayectoria con el motivo de la salida. En el verano puede aparecer en
// el mercado; para ficharlo primero hay que hablar con él (una gestión), y la
// charla dice cómo está: con las puertas abiertas, con el motivo que ya no
// está, con el motivo que sigue o resentido. Si vuelve, vuelve él: el mismo
// id, su historia, su planilla y sus amistades.

import { clamp } from './balance';
import { worldToMarket } from '../data/market';
import { DIVISIONS } from '../data/worldData';
import { agendaChocaConElClub, motivoEnFrase } from './motivoSalida';
import { listaY } from './nombres';
import { logPlayerEvent } from './timeline';
import { Rng, seedFromString } from './rng';
import { desarchivarFicha, temporadasEnTuClub, titulosEnTuClub, trayectoriaAlFichar, trayectoriaCompleta } from './trayectoria';
import { amigosDe } from './plantel';
import { dayLabel } from './world';
import type { DemandType, DisposicionDelEx, ExpectedRole, FeeStatus, GameState, LiveMatchState, MarketPlayer, Player, TramoTrayectoria, WorldPlayer } from './types';

/** El último paso del ex por el club (su tramo en tu club, con el motivo). */
export function ultimoPasoPorElClub(wp: Pick<WorldPlayer, 'trayectoria'>): TramoTrayectoria | undefined {
  const tray = wp.trayectoria ?? [];
  for (let i = tray.length - 1; i >= 0; i--) if (tray[i].tuClub) return tray[i];
  return undefined;
}

/** ¿Es un ex del club con ficha guardada (puede volver la misma persona)? */
export function esExConFicha(wp: WorldPlayer | undefined): wp is WorldPlayer & { ficha: NonNullable<WorldPlayer['ficha']> } {
  return !!wp && !!wp.exUserClub && !!wp.ficha;
}

/** "una temporada" / "4 temporadas". */
export function temporadasEnFrase(n: number): string {
  return n === 1 ? 'una temporada' : `${n} temporadas`;
}

export interface LecturaDelEx {
  disposicion: DisposicionDelEx;
  texto: string;
  /** Si dice que sí (con o sin condiciones). */
  viene: boolean;
  temporadas: number;
  titulos: string[];
}

/** La divisional en la que va a jugar el club: la elegida en la inscripción, o la de siempre. */
function divisionDelClub(s: GameState): string {
  return s.preseason?.chosenDivisionId ?? s.divisionId;
}

/**
 * Cómo está el ex para volver. Lo que pesa, en orden: el enojo con que se
 * fue (la baja, una promesa rota, la queja en ruptura) —que los años en el
 * club ablandan—, el motivo que todavía sigue (el compañero que no se bancaba
 * sigue en el plantel, el horario le sigue pisando), y después lo bueno: los
 * años y los títulos (las puertas abiertas) o el motivo que ya no está. El
 * azar es propio (sale de la persona y la temporada): hablar no mueve el
 * resto de la pretemporada.
 */
export function leerAlEx(s: GameState, wp: WorldPlayer): LecturaDelEx {
  const tramo = ultimoPasoPorElClub(wp);
  const tray = wp.trayectoria ?? [];
  const temporadas = temporadasEnTuClub(tray, s.seasonNumber);
  const titulos = titulosEnTuClub(tray);
  const nombre = `${wp.firstName} ${wp.lastName}`;
  const rng = new Rng(seedFromString(`charla_ex_${wp.id}_${s.seasonNumber}`));
  const largo = temporadas >= 3 || titulos.length > 0;
  const motivo = tramo?.motivo;
  const conQuien = tramo?.conQuien;
  const sigueElOtro = conQuien ? s.players.find((p) => p.id === conQuien.id && !p.leftClub) : undefined;
  const div = DIVISIONS.find((d) => d.id === divisionDelClub(s));
  const horarioChoca = motivo === 'horarios' && !!wp.ficha && agendaChocaConElClub(divisionDelClub(s), wp.ficha);
  const cuandoEstaba = `${temporadasEnFrase(Math.max(1, temporadas))} en el club`;
  const lectura = (disposicion: DisposicionDelEx, texto: string, viene = true): LecturaDelEx => ({ disposicion, texto, viene, temporadas, titulos });

  // Resentido: le diste la baja, le rompiste una promesa o se fue con la queja en ruptura.
  const resentido = motivo === 'baja' || motivo === 'promesa' || !!tramo?.enojado;
  if (resentido) {
    // Los años en el club ablandan: no corta, pero pide caro.
    if (largo && rng.chance(0.7)) {
      return lectura('resentido', `${nombre} no se olvidó de cómo se fue, pero ${cuandoEstaba} pesan: "Vuelvo, pero esta vez las cosas claras desde el principio". Pide, y pide fuerte.`);
    }
    if (!largo && rng.chance(0.35)) {
      return lectura('resentido', `${nombre} escuchó sin apuro y al final puso precio: "Si quieren que vuelva, que se note". No regala nada.`);
    }
    const porque =
      motivo === 'baja'
        ? `"Me diste la baja, ¿y ahora me llamás?". Cortó sin saludar.`
        : motivo === 'promesa'
          ? `"La última vez me prometieron algo y no lo cumplieron. No hay segunda". No hubo forma.`
          : `"Para volver a lo mismo, no". Se fue mal y no se olvidó.`;
    return lectura('resentido', `${nombre} te dejó hablar y después: ${porque}`, false);
  }

  // El motivo que todavía sigue.
  if (motivo === 'companero' && sigueElOtro) {
    return lectura('sigue', `${nombre} fue derecho: "Mientras esté ${sigueElOtro.name}, no vuelvo. No es con vos".`, false);
  }
  if (motivo === 'horarios' && horarioChoca && div) {
    return lectura('sigue', `"Me encantaría, pero los ${dayLabel(div.gameDay)} sigo sin poder", te dijo ${nombre}. El horario que lo alejó sigue igual.`, false);
  }
  const cambioElLaburo = motivo === 'trabajo' && rng.chance(0.5);
  if (motivo === 'trabajo' && !cambioElLaburo) {
    return lectura('sigue', `"El laburo sigue igual que cuando me fui", te dijo ${nombre}. Por ahora no puede: capaz el año que viene.`, false);
  }

  // Las puertas abiertas: muchos años, o un título juntos.
  if (largo || (wp.puertaAbierta !== undefined && wp.puertaAbierta >= s.seasonNumber - 1)) {
    const conTitulo = titulos.length > 0 ? ` y ${titulos.length === 1 ? 'una vuelta olímpica' : `${titulos.length} vueltas olímpicas`}` : '';
    const plural = temporadas > 1 || titulos.length > 0;
    return lectura(
      'abiertas',
      `${nombre} atendió al primer ring: "¿Volver? Si es mi casa". ${cuandoEstaba.replace(/^./, (c) => c.toUpperCase())}${conTitulo} no se ${plural ? 'olvidan' : 'olvida'}. No pide nada: viene sin vueltas.`
    );
  }

  // El motivo que ya no está.
  if (motivo === 'companero' && conQuien) {
    return lectura('ya_no_esta', `"Ahora que ${conQuien.name} no está, vuelvo", te dijo ${nombre}. Lo de aquella vez quedó atrás.`);
  }
  if (motivo === 'horarios' && div) {
    return lectura('ya_no_esta', `"Con los partidos los ${dayLabel(div.gameDay)} sí llego", te dijo ${nombre}. Lo que lo había alejado era el horario, y eso cambió.`);
  }
  if (cambioElLaburo) {
    return lectura('ya_no_esta', `${nombre} cambió de laburo: "Ahora tengo las noches libres. Si me hacés un lugar, vuelvo".`);
  }
  return lectura('neutral', `${nombre} se acordó de todos: "Qué bueno que me llamen". Para volver, pone sus condiciones como cualquiera.`);
}

/** Lo que pide el ex resentido que igual vuelve: caro. */
function pedidoDelResentido(mp: MarketPlayer): DemandType {
  return mp.technique >= 60 ? 'titularidad' : 'beca';
}

/**
 * La charla con el ex (la gestión ya se gastó al abrirla). Deja dicho cómo
 * está y le acomoda la ficha del mercado: con las puertas abiertas no pide
 * nada y el pase es libre; con el motivo que ya no está, tampoco pide; el
 * resentido que vuelve pide fuerte y no afloja; el que dice que no, no viene.
 * Devuelve si la negociación sigue.
 */
export function hablarConElEx(s: GameState, mp: MarketPlayer): boolean {
  const wp = s.world.players.find((x) => x.id === mp.worldPlayerId);
  if (!esExConFicha(wp)) return true;
  const l = leerAlEx(s, wp);
  mp.charla = { disposicion: l.disposicion, texto: l.texto };
  // Ya se habló: el aviso de la ficha del mercado queda viejo.
  mp.knowledgeSource = mp.knowledgeSource.replace(' Para ficharlo, primero hay que hablar con él.', '');
  // Al ex se lo conoce: jugó acá.
  mp.knowledge = 'muy_conocido';
  mp.estTechnique = Math.round(mp.technique);
  mp.estPhysical = Math.round(mp.physical);
  switch (l.disposicion) {
    case 'abiertas':
      mp.demand = null;
      mp.signingCost = 0;
      mp.flexibility = 1;
      return true;
    case 'ya_no_esta':
      mp.demand = null;
      mp.signingCost = Math.round(mp.signingCost / 2);
      return true;
    case 'resentido':
      if (!l.viene) break;
      mp.demand = pedidoDelResentido(mp);
      mp.flexibility = 0.05;
      return true;
    case 'neutral':
      return true;
  }
  if (!l.viene) {
    mp.status = 'rechazo';
    return false;
  }
  return true;
}

/**
 * Si el fichable es un ex con su ficha guardada, vuelve él: la misma persona
 * (id, historia, planilla, conducta, amistades), con la edad y el nivel que
 * le dejó el tiempo afuera, la trayectoria del mundo y un renglón nuevo en su
 * historia. Devuelve null si no es un ex (el que llama crea uno nuevo).
 */
export function volverAlClub(s: GameState, mp: MarketPlayer, feeStatus: FeeStatus, role: ExpectedRole): Player | null {
  const wp = s.world.players.find((x) => x.id === mp.worldPlayerId);
  if (!esExConFicha(wp)) return null;
  if (s.players.some((x) => x.id === wp.ficha.id)) return null;
  const p = desarchivarFicha(wp.ficha);
  const antes = p.technique;
  // El tiempo afuera: la edad y el nivel que le dejó el mundo.
  const nivelAlIrse = Math.max(20, Math.min(95, Math.round(antes)));
  p.technique = clamp(Math.round(antes + (wp.level - nivelAlIrse)), 20, 92);
  // La valoración es la que se vio en el mercado (dic 2026): el ex salía
  // "≈84" en el mercado, "muy conocido", y al volver la ficha decía "≈76"
  // (arrastraba el ruido de la valoración de cuando se fue). Igual que un
  // fichaje cualquiera (`marketToPlayer`).
  p.visibleRating = clamp(Math.round(mp.estTechnique));
  p.age = wp.age;
  p.leftClub = false;
  delete p.salida;
  delete p.seFueA;
  p.feeStatus = feeStatus;
  p.expectedRole = role;
  p.status = 'disponible';
  p.injuryWeeks = 0;
  p.weeksUpset = 0;
  p.weeksBenched = 0;
  p.weeksUnpaid = 0;
  p.suspendedWeeks = 0;
  p.seasonTechs = 0;
  p.seasonTrainings = 0;
  p.techniqueGain = 0;
  p.lastRating = null;
  p.grievance = null;
  p.grudge = null;
  p.motivation = clamp(Math.max(p.motivation, 64));
  const tramo = ultimoPasoPorElClub(wp);
  const afuera = Math.max(0, s.seasonNumber - 1 - (tramo?.hasta ?? s.seasonNumber - 1));
  const desde = wp.clubName ? `, desde ${wp.clubName}` : '';
  p.joinedSeason = s.seasonNumber;
  p.previousTeam = wp.clubName ?? p.previousTeam;
  p.trayectoria = trayectoriaAlFichar(trayectoriaCompleta(wp, s.seasonNumber), s.seasonNumber);
  logPlayerEvent(
    p,
    s.seasonNumber,
    0,
    'llegada',
    afuera > 0
      ? `Volvió al club después de ${temporadasEnFrase(afuera)} afuera${desde}.`
      : `Volvió al club${desde}: se había ido hacía nada.`
  );
  return p;
}

/**
 * Lo que hace la vuelta en el vestuario: con las puertas abiertas, sus amigos
 * de siempre lo reciben con ganas; si vuelve el que no se bancaba a uno que
 * sigue (lo trajiste igual, resentido), ese lo mira de reojo. Devuelve la
 * frase para el desenlace (o '').
 */
export function recibimiento(s: GameState, p: Player, disposicion: DisposicionDelEx | undefined): string {
  const amigos = amigosDe(s, p);
  if (amigos.length === 0) return '';
  const golpe = disposicion === 'abiertas' ? 6 : disposicion === 'ya_no_esta' ? 4 : 2;
  for (const a of amigos) {
    a.motivation = clamp(a.motivation + golpe);
    logPlayerEvent(a, s.seasonNumber, 0, 'social', `Volvió ${p.name} al club: se alegró de tenerlo de nuevo en el vestuario.`);
  }
  const nombres = amigos.slice(0, 3).map((a) => a.name);
  const lista = nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
  return ` ${lista} ${amigos.length === 1 ? 'lo recibió' : 'lo recibieron'} como si nunca se hubiera ido.`;
}

/**
 * Los ex que aparecen en el mercado del verano (dic 2026). El libre que ya
 * estaba en el mercado se marca como ex; además, cada verano, alguno de los
 * que juegan en otro club escucha si lo llamás: más seguido si el motivo por
 * el que se fue ya no está o si dijo "si me llamás, vengo" en un reencuentro.
 * Con azar propio (no mueve el mercado de siempre) y a lo sumo dos.
 */
export function exesAlMercado(s: GameState): void {
  const ps = s.preseason;
  if (!ps || ps.libreta) return;
  const rng = new Rng(seedFromString(`ex_mercado_${s.worldSeed ?? s.seed}_${s.seasonNumber}`));
  for (const mp of ps.market) {
    const wp = s.world.players.find((x) => x.id === mp.worldPlayerId);
    if (esExConFicha(wp)) marcarEx(s, mp, wp);
  }
  const yaEstan = new Set(ps.market.map((m) => m.worldPlayerId).filter(Boolean));
  const candidatos = s.world.players.filter((wp) => esExConFicha(wp) && wp.clubName && !yaEstan.has(wp.id) && wp.age <= 36);
  let sumados = 0;
  for (const wp of candidatos) {
    if (sumados >= 2) break;
    const l = leerAlEx(s, wp);
    const dijoQueViene = wp.puertaAbierta !== undefined && wp.puertaAbierta >= s.seasonNumber - 1;
    const chance = dijoQueViene ? 1 : l.disposicion === 'abiertas' || l.disposicion === 'ya_no_esta' ? 0.45 : 0.12;
    if (!rng.chance(chance)) continue;
    const mp = worldToMarket(wp, wp.clubName!, rng);
    marcarEx(s, mp, wp);
    ps.market.push(mp);
    sumados += 1;
  }
}

function marcarEx(s: GameState, mp: MarketPlayer, wp: WorldPlayer): void {
  const tramo = ultimoPasoPorElClub(wp);
  const n = temporadasEnTuClub(wp.trayectoria, s.seasonNumber);
  mp.ex = true;
  mp.knowledge = 'muy_conocido';
  mp.estTechnique = Math.round(mp.technique);
  mp.estPhysical = Math.round(mp.physical);
  // Su ficha de acá (el físico y lo social que le conocíamos).
  if (wp.ficha) {
    mp.height = wp.ficha.height;
    mp.physical = clamp(wp.ficha.physical - Math.max(0, wp.age - wp.ficha.age) * 2);
    mp.estPhysical = Math.round(mp.physical);
  }
  const cuando = tramo?.hasta !== undefined ? ` Se fue después de la T${tramo.hasta}.` : '';
  mp.knowledgeSource = `Jugó ${temporadasEnFrase(Math.max(1, n))} con nosotros.${cuando} Para ficharlo, primero hay que hablar con él.`;
}

// ---------- El reencuentro (dic 2026) ----------
// Pedido de Gabi: "me gusta lo del reencuentro, que tenga un condimento
// adicional". Cuando el rival trae a un ex del club se dice en la previa y
// en el scouting, el relato lo nombra (su primera canasta y la que les da la
// ventaja, una vez cada una), el que se fue mal juega con ganas de ganarnos,
// el que no se bancaba lo tiene enfrente, y después del partido el vestuario
// lo comenta: los puntos que nos hizo, o que se quedó charlando y si lo
// llamás, viene.

export type ExEnElRival = NonNullable<LiveMatchState['exRival']>;

/** "4 temporadas con nosotros, se fue después de la T6 porque no se bancaba a X". null si no tiene paso por el club. */
export function historiaDelEx(wp: Pick<WorldPlayer, 'trayectoria'>, season: number): string | null {
  const tramo = ultimoPasoPorElClub(wp);
  if (!tramo) return null;
  const n = Math.max(1, temporadasEnTuClub(wp.trayectoria, season));
  const cuando =
    tramo.hasta === undefined ? '' : tramo.hasta >= season ? ', se fue esta misma temporada' : `, se fue después de la T${tramo.hasta}`;
  const frase = motivoEnFrase(tramo);
  const porque = frase && cuando ? ` porque ${frase}` : '';
  return `${temporadasEnFrase(n)} con nosotros${cuando}${porque}`;
}

/** ¿Se fue mal? La baja, una promesa rota o la queja en ruptura. */
function seFueMal(t: TramoTrayectoria | undefined): boolean {
  return !!t && (t.motivo === 'baja' || t.motivo === 'promesa' || !!t.enojado);
}

/** El ex del club que vino a jugar para el rival hoy (a lo sumo uno: el que más tiempo estuvo). */
export function exEnElRival(s: GameState, presentIds: readonly string[] | undefined): ExEnElRival | null {
  let mejor: { wp: WorldPlayer; tramo: TramoTrayectoria; n: number } | null = null;
  for (const id of presentIds ?? []) {
    const wp = s.world.players.find((x) => x.id === id);
    if (!wp?.exUserClub) continue;
    const tramo = ultimoPasoPorElClub(wp);
    if (!tramo) continue;
    const n = temporadasEnTuClub(wp.trayectoria, s.seasonNumber);
    if (!mejor || n > mejor.n) mejor = { wp, tramo, n };
  }
  if (!mejor) return null;
  const { wp, tramo } = mejor;
  return {
    id: wp.id,
    name: `${wp.firstName} ${wp.lastName}`,
    ...(tramo.hasta !== undefined ? { hasta: tramo.hasta } : {}),
    bronca: seFueMal(tramo),
    ...(tramo.conQuien ? { conQuien: tramo.conQuien } : {}),
  };
}

/** Los amigos de antes que hoy están en la convocatoria. */
function amigosEnLaConvocatoria(s: GameState, ex: ExEnElRival, squad: readonly string[]): Player[] {
  const wp = s.world.players.find((x) => x.id === ex.id);
  if (!wp?.ficha) return [];
  return amigosDe(s, desarchivarFicha(wp.ficha)).filter((a) => squad.includes(a.id));
}

/**
 * La línea de la previa: quién es, cuánto estuvo y por qué se fue; si viene
 * con bronca o pasó a saludar a los de siempre; y si el que no se bancaba
 * está en la convocatoria, que ni se saludaron.
 */
export function previaDelEx(s: GameState, ex: ExEnElRival, squad: readonly string[]): string {
  const wp = s.world.players.find((x) => x.id === ex.id);
  const historia = wp ? historiaDelEx(wp, s.seasonNumber) : null;
  const quien = `Del otro lado juega ${ex.name}, el ex${historia ? `: ${historia}` : ''}.`;
  const elOtro = ex.conQuien && squad.includes(ex.conQuien.id) ? ex.conQuien : undefined;
  const cruce = elOtro ? ` Con ${elOtro.name} ni se saludaron.` : '';
  if (ex.bronca) return `${quien} Viene con bronca: le quiere ganar.${cruce}`;
  const amigos = amigosEnLaConvocatoria(s, ex, squad).filter((a) => a.id !== elOtro?.id);
  const saludo =
    amigos.length > 0
      ? ` Antes del salto pasó a saludar a ${listaY(amigos.slice(0, 3).map((a) => a.name))}.`
      : ' Antes del salto pasó a saludar a nuestro banco.';
  return `${quien}${saludo}${cruce}`;
}

/** Lo que el scouting cuenta del ex que tiene el rival ("Juega Fulano: 4 temporadas con nosotros…"). */
export function scoutingDelEx(s: GameState, roster: readonly WorldPlayer[]): string[] {
  const out: string[] = [];
  for (const wp of roster) {
    if (!wp.exUserClub) continue;
    const historia = historiaDelEx(wp, s.seasonNumber);
    if (!historia) continue;
    out.push(`Juega ${wp.firstName} ${wp.lastName}, ex del club: ${historia}.`);
    if (out.length >= 2) break;
  }
  return out;
}

/**
 * Después del partido, lo que el vestuario dice del ex (una línea, o nada).
 * El que se fue bien y no tiene a nadie que lo espante a veces se queda
 * charlando: dice que si lo llamás, viene (queda marcado para el verano).
 */
export function reencuentroDespues(s: GameState, ex: ExEnElRival, puntos: number, won: boolean): string | null {
  const wp = s.world.players.find((x) => x.id === ex.id);
  const corto = ex.name.split(' ').slice(1).join(' ') || ex.name;
  const rng = new Rng(seedFromString(`reencuentro_${ex.id}_${s.seasonNumber}_${s.week}`));
  const sigueElOtro = ex.conQuien && s.players.some((p) => p.id === ex.conQuien!.id && !p.leftClub);
  if (!ex.bronca && !sigueElOtro && wp && rng.chance(0.35)) {
    wp.puertaAbierta = s.seasonNumber;
    return `${ex.name} se quedó charlando con los pibes: dice que si lo llamás, viene.`;
  }
  if (puntos >= 15) {
    if (!won && ex.bronca) return `"Nos hizo ${puntos} el desagradecido", se escuchó en el vestuario.`;
    if (!won) return `"Nos hizo ${puntos} ${corto}: lo conocemos de memoria y no lo pudimos parar", se lamentó uno de los que jugó con él.`;
    return `${ex.name} nos hizo ${puntos}, pero el partido fue nuestro.`;
  }
  if (won && ex.bronca) return `Le ganamos al ex: ${ex.name} se fue sin saludar.`;
  return null;
}
