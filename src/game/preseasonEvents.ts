import { BALANCE, clamp } from './balance';
import { apellido, listaY, pesos } from './nombres';
import { createRecruit } from '../data/recruits';
import { marketToPlayer, ORIGIN_SITUATIONS } from '../data/market';
import { inscriptionOffer, isMarketFigure, paseDelClub, plazaBound, promesaDe } from './preseason';
import { Rng } from './rng';
import { mudarAlClub } from './world';
import { plantelCompleto } from './plantel';
import type { GameState, MarketPlayer, Player, PreseasonEventState } from './types';

export interface PreseasonEventDef {
  id: string;
  title: string;
  weight: number;
  canFire: (s: GameState) => boolean;
  /** Elige los implicados (ids de jugadores o fichables). Null si no hay objetivo. */
  pickTargets?: (s: GameState, rng: Rng) => string[] | null;
  text: (s: GameState, targetIds: string[]) => string;
  options: (s: GameState, targetIds: string[]) => { label: string; hint?: string }[];
  /** Muta el estado (ya clonado) y devuelve el desenlace. */
  resolve: (s: GameState, targetIds: string[], optionIndex: number, rng: Rng) => string;
}

// ---------- Helpers ----------

function confirmed(s: GameState): Player[] {
  const p = s.preseason!;
  return s.players.filter((x) => !x.leftClub && p.continuity[x.id] === 'confirmado');
}

function playerById(s: GameState, id: string): Player {
  const p = s.players.find((x) => x.id === id);
  if (!p) throw new Error(`Jugador no encontrado en evento de pretemporada: ${id}`);
  return p;
}

function marketById(s: GameState, id: string): MarketPlayer {
  const mp = s.preseason!.market.find((m) => m.id === id);
  if (!mp) throw new Error(`Fichable no encontrado en evento de pretemporada: ${id}`);
  return mp;
}

/**
 * Quién te pasa el dato de un fichable: el confirmado con más calle del
 * plantel, o un conocido si todavía no hay nadie (dic 2026: en la Carrera,
 * con el club recién fundado y cero confirmados, "tu capitán te manda un
 * audio"). Devuelve el nombre o null.
 */
/**
 * El del plantel que más se mueve: él trae el dato. Si se habla de alguien
 * (`sobre`), no avisa uno con su mismo apellido: "Diego Núñez te manda un
 * audio sobre Rolando Núñez: Ojo con ese" se leía como un pariente (dic 2026).
 */
function quienAvisa(s: GameState, sobre?: string): string | null {
  const otroApellido = (p: Player) => !sobre || apellido(p.name) !== apellido(sobre);
  const [p] = [...confirmed(s)].filter(otroApellido).sort((a, b) => b.social - a.social || a.name.localeCompare(b.name));
  return p ? p.name : null;
}

/**
 * Dónde jugó antes, para meterlo en una frase. `previousTeam` mezcla clubes
 * con situaciones ("Sin club", "Se mudó de otra ciudad": ver
 * ORIGIN_SITUATIONS) y decía "en Sin club terminaron todos peleados con él".
 */
function dondeJugo(mp: MarketPlayer): string {
  const t = mp.previousTeam;
  if (t in ORIGIN_SITUATIONS || /^(Sin club|Liga )/.test(t)) return 'en el último equipo donde jugó';
  if (t.startsWith('Juveniles ')) return `en las j${t.slice(1)}`;
  return `en ${t}`;
}

function log(s: GameState, text: string): void {
  s.preseason!.log.unshift(`S${s.preseason!.week}: ${text}`);
}

function spend(s: GameState, concept: string, amount: number): void {
  s.club.money -= amount;
  s.ledger.push({ week: 0, concept, amount: -amount });
  s.preseason!.moneySpent += amount;
}

function earn(s: GameState, concept: string, amount: number): void {
  s.club.money += amount;
  s.ledger.push({ week: 0, concept, amount });
}

/** La ficha que se paga al cierre: la de la liga elegida, o la de siempre si todavía no elegiste. */
function feeAlCierre(s: GameState): number {
  const offer = inscriptionOffer(s);
  const chosen = offer.find((o) => o.divisionId === s.preseason!.chosenDivisionId && !o.locked);
  return (chosen ?? offer.find((o) => o.isCurrent))?.fee ?? BALANCE.economy.inscriptionFee;
}

/** Lo que se va de mantenimiento entre esta semana y el cierre. */
function upkeepHastaElCierre(s: GameState): number {
  const p = s.preseason!;
  return Math.max(0, p.totalWeeks - p.week) * BALANCE.preseason.weeklyUpkeep;
}

/**
 * Los que pueden venir de a dos: disponibles y sin pedido. Con el club
 * rumbo a la plaza, ninguna figura (dic 2026: el dúo ofrecía una figura que,
 * llamada de a una, cortaba el teléfono al escuchar "Liga de la Plaza").
 */
function candidatosDelDuo(s: GameState): MarketPlayer[] {
  const enLaPlaza = plazaBound(s);
  // El ex del club no "juega desde chico" con uno del mercado: con él primero se habla (dic 2026).
  return s.preseason!.market.filter((m) => m.status === 'disponible' && !m.demand && !m.ex && !(enLaPlaza && isMarketFigure(m)));
}

// ---------- Eventos ----------

export const PRESEASON_EVENTS: PreseasonEventDef[] = [
  {
    id: 'ps_beca_exigida',
    title: 'La figura pide beca',
    weight: 10,
    canFire: (s) => confirmed(s).some((p) => p.feeStatus === 'pagada' && p.visibleRating >= 62),
    pickTargets: (s, rng) => {
      const cands = confirmed(s).filter((p) => p.feeStatus === 'pagada' && p.visibleRating >= 62);
      return cands.length ? [rng.pick(cands).id] : null;
    },
    // En la primera pretemporada de la Carrera el club tiene días y nadie pagó
    // una cuota todavía: "Acá pago cuota como cualquiera" no tenía de dónde salir.
    text: (s, ids) =>
      s.mode === 'carrera' && s.seasonNumber === 1
        ? `${playerById(s, ids[0]).name} recién se sumó y ya te frena antes del picado: "Vine por vos, pero en otros clubes me quieren y no pagaría un peso. Dame la beca o lo pienso".`
        : `${playerById(s, ids[0]).name} te frena antes del picado: "En otros clubes me quieren y no pagaría un peso. Acá pago cuota como cualquiera. Dame la beca o lo pienso".`,
    options: () => [
      { label: 'Becarlo', hint: 'Se asegura su continuidad, pero la cuota no entra y alguno va a protestar' },
      { label: 'Negarse', hint: 'Puede empezar a dudar de seguir' },
    ],
    resolve: (s, ids, opt, rng) => {
      const p = playerById(s, ids[0]);
      if (opt === 0) {
        p.feeStatus = 'beca_total';
        p.motivation = clamp(p.motivation + 10);
        s.promises.push({ playerId: p.id, playerName: p.name, type: 'beca', label: `${p.name}: ${promesaDe('beca')}`, season: s.seasonNumber });
        for (const c of confirmed(s).filter((x) => x.personality === 'cumplidor')) c.motivation = clamp(c.motivation - 3);
        log(s, `Becaste a ${p.name} por esta temporada para retenerlo.`);
        return `${p.name} queda becado por esta temporada y confirmado. Algún cumplidor ya murmuró: "¿Y yo por qué pago?".`;
      }
      if (rng.chance(0.6)) {
        s.preseason!.continuity[p.id] = 'dudando';
        return `${p.name} apretó los dientes: "Está bien, pero lo voy a pensar". Ahora está dudando.`;
      }
      p.commitment = clamp(p.commitment + 3);
      return `${p.name} lo aceptó mejor de lo esperado: "Tenés razón, acá somos todos iguales".`;
    },
  },
  {
    id: 'ps_duo_amigos',
    title: 'Vienen juntos o no viene ninguno',
    weight: 8,
    canFire: (s) => candidatosDelDuo(s).length >= 2,
    pickTargets: (s, rng) => {
      const cands = candidatosDelDuo(s);
      if (cands.length < 2) return null;
      const shuffled = rng.shuffle(cands);
      return [shuffled[0].id, shuffled[1].id];
    },
    text: (s, ids) => {
      const a = marketById(s, ids[0]);
      const b = marketById(s, ids[1]);
      // Ninguno pide que el club le pague el pase (dic 2026): se lo pagan ellos.
      const cost = paseDelClub(a) + paseDelClub(b);
      const pases = a.signingCost + b.signingCost;
      return `${listaY([a.name, b.name])} juegan juntos desde chicos y avisan: o los fichás a los dos, o no viene ninguno. ${cost > 0 ? `Costaría $${cost} en total.` : pases > 0 ? 'Cada uno se paga su pase: al club no le cuesta nada.' : 'Los dos tienen el pase libre.'}`;
    },
    options: (s, ids) => {
      const a = marketById(s, ids[0]);
      const b = marketById(s, ids[1]);
      const cost = paseDelClub(a) + paseDelClub(b);
      return [
        cost > 0
          ? {
              label: `Fichar a los dos ($${cost})`,
              hint: s.club.money < cost ? 'No alcanza la caja: si no hay plata, se van juntos a otro club' : 'Dos refuerzos de un saque',
            }
          : a.signingCost + b.signingCost > 0
            ? { label: 'Fichar a los dos (se pagan el pase)', hint: 'Dos refuerzos de un saque, sin poner un peso' }
            : { label: 'Fichar a los dos (pase libre)', hint: 'Dos refuerzos de un saque, sin poner un peso' },
        { label: 'Dejarlo pasar', hint: 'Se pierden las dos opciones' },
      ];
    },
    resolve: (s, ids, opt, rng) => {
      const a = marketById(s, ids[0]);
      const b = marketById(s, ids[1]);
      if (opt === 1) {
        a.status = 'perdido';
        b.status = 'perdido';
        return 'Les deseaste suerte. Van a jugar juntos, pero en otro club.';
      }
      const cost = paseDelClub(a) + paseDelClub(b);
      // El pase libre no pide caja: con la caja en rojo decía "No te alcanza… ($0)" (P0-24).
      // Sin plata la oferta se cierra (dic 2026): "vienen juntos o no viene
      // ninguno" y no quedaban esperando para ficharlos de a uno.
      if (cost > 0 && s.club.money < cost) {
        a.status = 'perdido';
        b.status = 'perdido';
        log(s, `${listaY([a.name, b.name])} arreglaron juntos con otro club: no alcanzó la caja.`);
        return `No te alcanza la caja para los dos ($${cost}). Esperaron una semana y arreglaron juntos con otro club: "Vienen juntos o no viene ninguno" era en serio.`;
      }
      if (cost > 0) spend(s, `Fichaje doble: ${listaY([a.name, b.name])}`, cost);
      for (const mp of [a, b]) {
        const player = marketToPlayer(mp, mp.feeAttitude === 'completa' ? 'pagada' : mp.feeAttitude === 'parcial' ? 'beca_parcial' : 'beca_total', 'suplente', s.seasonNumber, rng);
        s.players.push(player);
        s.preseason!.continuity[player.id] = 'confirmado';
        mp.status = 'fichado';
        // Si venía del mundo, se muda: el pool no lo tiene dos veces.
        mudarAlClub(s.world, mp, player);
      }
      // Vienen juntos: se potencian entre ellos.
      s.club.socialClimate = clamp(s.club.socialClimate + 3);
      log(s, `Fichaje doble: ${listaY([a.name, b.name])} llegan juntos.`);
      return `¡${listaY([a.name, b.name])} son del club! Llegaron juntos, con la química ya hecha.${rng.chance(0.5) ? ' En el primer picado se entendieron de memoria.' : ''}`;
    },
  },
  {
    id: 'ps_veterano_vuelve',
    title: 'Un viejo conocido quiere volver',
    weight: 7,
    // "Histórico del club" no existe en un club que se fundó hace un año (la
    // Carrera), y el Griego vuelve una sola vez: si ya está (o estuvo) en el
    // plantel, una segunda vuelta armaba dos "Griego" Kalitis (nov 2026).
    canFire: (s) => s.mode !== 'carrera' && !s.players.some((p) => p.name === '"Griego" Kalitis'),
    text: () =>
      '"El Griego" Kalitis, histórico del club, apareció por la cancha: "Me pica el bichito, ¿me anotás? Cuota completa, la pago sin drama. Eso sí: mis rodillas ya no son las de antes".',
    options: () => [
      { label: 'Sumarlo al plantel', hint: 'Paga cuota completa; físico justo pero pesa en el vestuario' },
      { label: 'Decirle que no con cariño', hint: 'El grupo lo va a lamentar un poco' },
    ],
    resolve: (s, _ids, opt, rng) => {
      if (opt === 0) {
        const vet = createRecruit(rng, {
          minTechnique: 52, maxTechnique: 62, season: s.seasonNumber, taken: s.players.map((p) => p.name),
          llegada: { week: 0, text: 'Volvió del retiro en la pretemporada: es un histórico del club.' },
        });
        vet.name = '"Griego" Kalitis';
        vet.previousTeam = 'Histórico del club: vuelve del retiro';
        vet.age = 36;
        vet.physical = rng.int(38, 50);
        vet.social = 90;
        vet.commitment = 85;
        vet.personality = 'veterano';
        vet.expectedRole = 'suplente';
        vet.description = 'Histórico del club. Vuelve para una última vuelta olímpica, o al menos para el tercer tiempo.';
        s.players.push(vet);
        s.preseason!.continuity[vet.id] = 'confirmado';
        s.club.socialClimate = clamp(s.club.socialClimate + 5);
        log(s, 'El Griego Kalitis volvió al club.');
        return 'El Griego se puso la camiseta ahí mismo. El grupo lo recibió con un aplauso: el vestuario ya vale más.';
      }
      s.club.socialClimate = clamp(s.club.socialClimate - 2);
      return 'Se fue con una sonrisa triste: "Avisame si les falta gente". Algunos veteranos del club fruncieron el ceño.';
    },
  },
  {
    id: 'ps_malas_referencias',
    title: 'Malas referencias',
    weight: 8,
    canFire: (s) => s.preseason!.market.some((m) => m.status === 'disponible' && m.socialRep < 45 && !m.ex),
    pickTargets: (s, rng) => {
      const cands = s.preseason!.market.filter((m) => m.status === 'disponible' && m.socialRep < 45 && !m.ex);
      return cands.length ? [rng.pick(cands).id] : null;
    },
    text: (s, ids) => {
      const mp = marketById(s, ids[0]);
      const quien = quienAvisa(s, mp.name);
      return `${quien ?? 'Un conocido del barrio'} te manda un audio sobre ${mp.name}: "Ojo con ese. Como jugador no te digo nada, pero ${dondeJugo(mp)} terminaron todos peleados con él".`;
    },
    options: () => [
      { label: 'Bajarlo de la lista', hint: 'Te evitás un posible problema de vestuario' },
      { label: 'Seguir igual, pero averiguar más', hint: 'Mejorás tus referencias sobre él' },
    ],
    resolve: (s, ids, opt, rng) => {
      const mp = marketById(s, ids[0]);
      if (opt === 0) {
        // Lo bajaste vos: no es que te dijo que no (la libreta no lo trae de vuelta).
        mp.status = 'descartado';
        const quien = quienAvisa(s, mp.name);
        return `Listo: ${mp.name} queda descartado. ${quien ? `${quien} te manda` : 'Te mandan'} un pulgar arriba.`;
      }
      mp.estTechnique = Math.round(clamp(mp.technique + rng.range(-5, 5), 20, 95));
      mp.estPhysical = Math.round(clamp(mp.physical + rng.range(-5, 5), 20, 95));
      if (mp.knowledge === 'desconocido' || mp.knowledge === 'poco_conocido') mp.knowledge = 'referencias';
      return `Hiciste unas llamadas más sobre ${mp.name}. Ahora tenés una idea mucho más clara de lo que puede dar en la cancha… y de lo que puede romper afuera.`;
    },
  },
  {
    id: 'ps_rifa_urgente',
    title: 'La caja no llega',
    weight: 12,
    // La tesorera mira la ficha de la liga elegida (o la de siempre) y lo que
    // falta gastar hasta el cierre. Antes comparaba contra la ficha de la
    // divisional de siempre más un margen fijo, y decía "hay $410 y la
    // inscripción cuesta $300" con la caja sobrando.
    canFire: (s) => s.club.money < feeAlCierre(s) + upkeepHastaElCierre(s),
    text: (s) => {
      const fee = feeAlCierre(s);
      const resto = upkeepHastaElCierre(s);
      const planilla =
        s.club.money < fee
          ? `hay ${pesos(s.club.money)} y la inscripción cuesta $${fee}`
          : `hay ${pesos(s.club.money)}, la inscripción cuesta $${fee} y de acá al cierre se van otros $${resto} de mantenimiento: no llega`;
      return `La tesorera te muestra la planilla: ${planilla}. "Podemos armar una rifa relámpago este fin de semana, pero hay que ponerse ya".`;
    },
    options: () => [
      { label: 'Organizar la rifa ($25)', hint: 'Recauda según el prestigio social; te lleva una gestión de la semana' },
      { label: 'No hay tiempo para eso', hint: 'La caja queda como está; la gestión queda para el plantel' },
    ],
    resolve: (s, _ids, opt, rng) => {
      // "No hay tiempo" es tiempo de verdad (dic 2026: la rifa no costaba más
      // que los $25 y no hacerla no daba nada): armarla se come una gestión.
      if (opt === 1) return 'Decidiste no dispersarte: el fin de semana es para cerrar el plantel. La tesorera guardó la planilla sin decir nada, pero lo dijo todo.';
      if (s.club.money < 25) return 'No había ni para los premios de la rifa. La tesorera se fue meneando la cabeza.';
      spend(s, 'Premios de la rifa relámpago', 25);
      if (s.preseason && s.preseason.gestionesLeft > 0) s.preseason.gestionesLeft -= 1;
      const income = Math.round(rng.int(80, 200) * (0.7 + (s.club.socialPrestige / 100) * 0.6));
      earn(s, 'Rifa relámpago de pretemporada', income);
      // "Limpios" es después de los premios (dic 2026: decía el bruto).
      const limpio = income - 25;
      log(s, `La rifa relámpago recaudó $${income}: $${limpio} limpios después de los premios.`);
      return limpio > 0
        ? `El barrio respondió: la rifa recaudó $${income} y dejó $${limpio} limpios para la inscripción, después de los $25 de premios.`
        : `La rifa recaudó $${income}: apenas cubrió los $25 de los premios. El barrio no estaba para rifas.`;
    },
  },
  {
    id: 'ps_sponsor_logo',
    title: 'Sponsor con condiciones',
    weight: 8,
    canFire: () => true,
    text: () =>
      'El dueño de la ferretería ofrece $140 para la pretemporada, pero quiere su logo bien grande en el pecho de la camiseta. "Grande, eh. Que se vea desde la tribuna".',
    options: (s) => [
      {
        label: 'Aceptar la plata',
        // El club de la Carrera tiene semanas: todavía no hay "socios tradicionales".
        hint: s.mode === 'carrera' ? '+$140 ahora; al grupo no le gusta la camiseta tapada' : '+$140 ahora; a los socios tradicionales no les gusta',
      },
      { label: 'La camiseta no se toca', hint: s.mode === 'carrera' ? 'El grupo lo valora' : 'Los socios lo valoran' },
    ],
    resolve: (s, _ids, opt) => {
      if (opt === 0) {
        earn(s, 'Aporte de la ferretería (logo en camiseta)', 140);
        s.club.socialPrestige = clamp(s.club.socialPrestige - 3);
        log(s, 'La ferretería puso $140 a cambio del logo en el pecho.');
        return s.mode === 'carrera'
          ? 'Trato hecho: $140 a la caja. En el grupo del plantel ya circula un fotomontaje de la camiseta con el logo gigante.'
          : 'Trato hecho: $140 a la caja. En el grupo de socios ya circula un fotomontaje de la camiseta con el logo gigante.';
      }
      s.club.socialPrestige = clamp(s.club.socialPrestige + 2);
      // El club de la Carrera tiene semanas: todavía no hay socios (dic 2026).
      return `"La camiseta no se toca". La frase se repitió toda la semana ${s.mode === 'carrera' ? 'en el grupo del plantel' : 'entre los socios'}, con orgullo.`;
    },
  },
  {
    id: 'ps_trae_amigo',
    title: 'Uno trae a otro',
    weight: 9,
    canFire: (s) => confirmed(s).some((p) => p.personality === 'social' || p.personality === 'leal'),
    pickTargets: (s, rng) => {
      const cands = confirmed(s).filter((p) => p.personality === 'social' || p.personality === 'leal');
      return cands.length ? [rng.pick(cands).id] : null;
    },
    text: (s, ids) =>
      `${playerById(s, ids[0]).name} te escribe: "Tengo un amigo que quiere jugar. No te puedo decir cuánto vale porque soy amigo, pero es buena gente y paga cuota, eso seguro".`,
    options: () => [
      { label: 'Que venga', hint: 'Un jugador más, nivel sorpresa' },
      { label: 'Mejor no sumar incógnitas', hint: 'El plantel queda como está' },
    ],
    resolve: (s, ids, opt, rng) => {
      const sponsor = playerById(s, ids[0]);
      if (opt === 1) {
        sponsor.motivation = clamp(sponsor.motivation - 3);
        return `${sponsor.name} lo entendió, aunque le quedó un gustito amargo: "Bueno, después no digas que no te ofrecí gente".`;
      }
      const friend = createRecruit(rng, {
        minTechnique: 40, maxTechnique: 70, season: s.seasonNumber, taken: s.players.map((p) => p.name),
        llegada: { week: 0, text: `Llegó en la pretemporada de la mano de ${sponsor.name}.` },
      });
      friend.description = `Amigo de ${sponsor.name}. Nadie sabe bien cuánto vale, pero paga la cuota.`;
      s.players.push(friend);
      s.preseason!.continuity[friend.id] = 'confirmado';
      sponsor.motivation = clamp(sponsor.motivation + 5);
      log(s, `Se sumó ${friend.name}, amigo de ${sponsor.name}.`);
      return `Se sumó ${friend.name} (${friend.position}). ${sponsor.name} lo abrazó como si hubieran ganado algo. Cuánto vale en la cancha, se verá.`;
    },
  },
  {
    id: 'ps_confirmado_desaparece',
    title: 'Un confirmado se borró',
    weight: 8,
    canFire: (s) => confirmed(s).some((p) => p.personality !== 'leal' && p.personality !== 'veterano'),
    pickTargets: (s, rng) => {
      const cands = confirmed(s).filter((p) => p.personality !== 'leal' && p.personality !== 'veterano');
      return cands.length ? [rng.pick(cands).id] : null;
    },
    text: (s, ids) =>
      `${playerById(s, ids[0]).name} había confirmado, pero hace una semana que no aparece ni contesta. Alguien lo vio entrenando en otra cancha.`,
    options: () => [
      { label: 'Llamarlo ya mismo', hint: 'Encararlo antes de que se enfríe; te lleva una gestión' },
      { label: 'Darle espacio', hint: 'Capaz vuelve solo; si no, queda como "no respondió"' },
    ],
    resolve: (s, ids, opt, rng) => {
      const p = playerById(s, ids[0]);
      // Llamar es una gestión, y darle espacio a veces alcanza (dic 2026: darle
      // espacio era siempre peor que llamarlo, que no costaba nada).
      if (opt === 0 && s.preseason!.gestionesLeft > 0) s.preseason!.gestionesLeft -= 1;
      if (opt === 1 && rng.chance(0.35)) {
        return `Le diste espacio. A los cuatro días ${p.name} apareció en el entrenamiento como si nada: "Estuve con unos temas, ya está". Sigue firme.`;
      }
      if (opt === 0 && rng.chance(0.6)) {
        p.motivation = clamp(p.motivation + 4);
        return `Lo llamaste sin vueltas. ${p.name} se rió: "Estaba probando zapatillas nuevas, tranquilo. Sigo firme".`;
      }
      s.preseason!.continuity[p.id] = 'no_respondio';
      return opt === 0
        ? `${p.name} no atendió. La cosa no pinta bien: queda como "no respondió".`
        : `Le diste espacio. ${p.name} queda en la lista de los que no responden.`;
    },
  },
];

export function getPreseasonEvent(id: string): PreseasonEventDef {
  const def = PRESEASON_EVENTS.find((e) => e.id === id);
  if (!def) throw new Error(`Evento de pretemporada desconocido: ${id}`);
  return def;
}

/**
 * Los eventos que regalan jugadores. El diagnóstico de septiembre midió que
 * con ellos la pretemporada se ganaba sin jugarla (tres jugadores gratis en
 * cuatro semanas): ahora se disparan sólo si te falta gente para el mínimo, y
 * en la libreta del modo Carrera nunca — ahí la red de contactos ES el juego.
 */
const GIFT_EVENTS = new Set(['ps_duo_amigos', 'ps_veterano_vuelve', 'ps_trae_amigo']);

/** Sortea el evento de la semana de pretemporada (o null). */
export function rollPreseasonEvent(s: GameState, rng: Rng): PreseasonEventState | null {
  const shortOfPlayers = confirmed(s).length < BALANCE.preseason.minPlayers;
  const giftsAllowed = !s.preseason?.libreta && shortOfPlayers;
  // Con el plantel en el tope (o a uno, para el dúo), no salen los que suman jugadores (dic 2026).
  const fireable = PRESEASON_EVENTS.filter(
    (e) => e.canFire(s) && (giftsAllowed || !GIFT_EVENTS.has(e.id)) && (!GIFT_EVENTS.has(e.id) || plantelCompleto(s, e.id === 'ps_duo_amigos' ? 2 : 1) === null)
  );
  // La misma escena dos veces en la misma pretemporada rompe la ilusión: lo ya
  // visto sale del sorteo. Solo si no queda nada fresco se relaja el filtro,
  // antes que dejar la semana muda.
  const used = new Set(s.preseason?.eventLog ?? []);
  const fresh = fireable.filter((e) => !used.has(e.id));
  let pool = fresh.length > 0 ? fresh : fireable;
  // Y si el sorteado no tiene a quién tocarle, se re-sortea entre los demás.
  while (pool.length > 0) {
    const total = pool.reduce((sum, e) => sum + e.weight, 0);
    let roll = rng.range(0, total);
    let def = pool[pool.length - 1];
    for (const cand of pool) {
      roll -= cand.weight;
      if (roll <= 0) {
        def = cand;
        break;
      }
    }
    const targets = def.pickTargets ? def.pickTargets(s, rng) : [];
    if (targets !== null) {
      if (s.preseason) s.preseason.eventLog = [...(s.preseason.eventLog ?? []), def.id];
      return { defId: def.id, targetIds: targets };
    }
    pool = pool.filter((e) => e !== def);
  }
  return null;
}

/** Resuelve el evento de pretemporada pendiente. */
export function resolvePreseasonEvent(state: GameState, optionIndex: number): GameState {
  const pending = state.preseason?.pendingEvent;
  if (!pending) return state;
  const s: GameState = structuredClone(state);
  const rng = new Rng(s.seed);
  const def = getPreseasonEvent(pending.defId);
  const outcome = def.resolve(s, pending.targetIds, optionIndex, rng);
  s.preseason!.eventOutcome = outcome;
  s.preseason!.pendingEvent = null;
  s.seed = rng.nextSeed();
  return s;
}
