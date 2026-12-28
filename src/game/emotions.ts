// Estado emocional de cada jugador al terminar el partido: depende del
// resultado, sus minutos, su rendimiento, su rol esperado, su personalidad
// y las promesas que le hiciste. Centraliza los textos del vestuario.
//
// La personalidad decide qué siente (`pickEmotion`) y también cómo lo dice:
// las emociones que más se leen tienen pool propio por arquetipo (ver
// `voices.ts`), así el mercenario y el cumplidor molestos por lo mismo suenan
// a dos problemas distintos. Las que no tienen pool caen en el genérico.

import type { ClubPromise, GrievanceCause, Personality, Player, PlayerMood, PlayerEmotion } from './types';
import { pickVoiced, temaYaDicho, type VoicePools } from './voices';

export interface EmotionContext {
  won: boolean;
  margin: number;
  minutes: number;
  rating: number | null;
  mvp: boolean;
  /** Estaba citado (jugara o no). */
  inSquad: boolean;
  /** Promesa activa de titularidad/minutos sin romper. */
  promisedMinutes: boolean;
  /** Semana de playoffs: el partido pesa más. */
  bigGame: boolean;
  /** Nivel de la queja que ya venía arrastrando (0 = ninguna): la bronca escala. */
  grievanceLevel?: number;
  /** Semanas que lleva con esa bronca, para que el reclamo tenga memoria. */
  grievanceWeeks?: number;
  /** Alguien del plantel salió lesionado del partido: nadie dice "salimos todos enteros". */
  huboLesion?: boolean;
  /** Salió del partido antes de tiempo (resentido, lesionado, expulsado): sus pocos minutos no son una decisión del DT. */
  salioAntes?: boolean;
  /**
   * Se lesionó en este partido y se pierde las próximas fechas (dic 2026): antes
   * quedaba fuera del vestuario del informe, como si no hubiera venido.
   */
  semanasDeLesion?: number;
  /**
   * Fue el último partido del club en la temporada (la semifinal perdida, la
   * final): nadie dice "semana que viene, más" ni "a revisarlo en el entrenamiento".
   */
  finDeTemporada?: boolean;
}

/** Frases que dan por hecho que hay otro partido enseguida. */
const HAY_PROXIMO = /semana que viene|en el entrenamiento|el martes|el jueves|el lunes|la próxima|el próximo|próxima fecha|nos vemos|todas las semanas|mañana laburo|hasta el entrenamiento|y rápido/i;

const LABELS: Record<PlayerEmotion, string> = {
  euforico: 'Eufórico',
  orgulloso: 'Orgulloso',
  contento: 'Contento',
  conforme: 'Conforme',
  indiferente: 'Indiferente',
  frustrado: 'Frustrado',
  // "Molesto" es el ESTADO accionable (status); acá recién está masticando.
  molesto_minutos: 'Masticando bronca por sus minutos',
  decepcionado: 'Decepcionado consigo',
  lesionado: 'Lesionado en el partido',
};

/** Hash estable para elegir una frase distinta por jugador y semana. */
function textSeed(id: string, salt: number): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) + salt * 13) >>> 0;
}

export function moodFor(p: Player, ctx: EmotionContext, salt = 0, used?: Set<string>): PlayerMood {
  const e = pickEmotion(p, ctx);
  return {
    playerId: p.id,
    name: p.name,
    emotion: e,
    label: LABELS[e],
    text: moodText(e, ctx, textSeed(p.id, salt), used, p.personality),
    cause: causeOf(e, ctx),
  };
}

/**
 * Los humores de todo el plantel de una sola pasada, sin que dos jugadores
 * repitan la misma frase en la misma pantalla (cuatro tipos diciendo "hoy
 * entraba todo" era la marca de la casa, y no en el buen sentido).
 */
export function buildMoods(
  players: Player[],
  ctxOf: (p: Player) => EmotionContext,
  salt = 0,
  /** Lo que cada uno ya dijo en la temporada: no lo repite mientras le quede otra frase. */
  yaDicho?: (p: Player) => Iterable<string>
): PlayerMood[] {
  const used = new Set<string>();
  return players.map((p) => {
    // Medido en 30 temporadas (dic 2026): el mismo jugador repetía la misma frase
    // unas quince veces por temporada ("Lo mío, correcto. Lo del equipo, a
    // mejorar." dos veces en nueve fechas). Lo suyo de otras fechas cuenta como
    // "ya dicho" para él solo; lo de esta pantalla, para todos.
    const previas = yaDicho ? [...yaDicho(p)] : [];
    const evitar = previas.length > 0 ? new Set([...used, ...previas]) : used;
    const mood = moodFor(p, ctxOf(p), salt, evitar);
    used.add(mood.text);
    return mood;
  });
}

/**
 * La causa de queja del partido, sin armar el texto: el informe necesita
 * saberlo ANTES de escribir la frase, para que la frase ya salga escalada.
 */
export function moodCauseFor(p: Player, ctx: EmotionContext): GrievanceCause | undefined {
  return causeOf(pickEmotion(p, ctx), ctx);
}

/** ¿Esto que sintió es materia de queja con el club? (lo consume `mood.ts`) */
function causeOf(e: PlayerEmotion, ctx: EmotionContext): GrievanceCause | undefined {
  if (e === 'molesto_minutos') return 'minutos';
  // El frustrado de la derrota no te reclama nada: el que quedó afuera de la
  // lista queriendo jugar, sí.
  if (e === 'frustrado' && !ctx.inSquad) return 'minutos';
  return undefined;
}

function pickEmotion(p: Player, ctx: EmotionContext): PlayerEmotion {
  // El que se rompió en el partido habla de eso, gane o pierda el equipo.
  if (ctx.semanasDeLesion && ctx.semanasDeLesion > 0) return 'lesionado';
  const wantsMinutes =
    p.personality === 'protagonista' || p.expectedRole === 'titular' || ctx.promisedMinutes;

  // Jugó poco (o nada) y esperaba más: el resultado no lo tapa. Salvo que haya salido
  // por el cuerpo o por los jueces: Viera se resintió en el 1er cuarto, lo sacaste, y
  // después "masticaba bronca por sus minutos: no me banco perder mirando".
  if (ctx.inSquad && !ctx.salioAntes && ctx.minutes === 0 && wantsMinutes) return 'molesto_minutos';
  if (ctx.inSquad && !ctx.salioAntes && ctx.minutes > 0 && ctx.minutes < 15 && wantsMinutes) return 'molesto_minutos';
  if (!ctx.inSquad && wantsMinutes) return 'frustrado';

  if (ctx.mvp && ctx.won) return 'orgulloso';
  if (ctx.won && (ctx.rating ?? 0) >= 8) return 'euforico';
  if (!ctx.won && (ctx.rating ?? 5) <= 4 && ctx.minutes >= 15) return 'decepcionado';
  if (!ctx.won && p.personality === 'competitivo') return 'frustrado';
  // El que no pisó la cancha no habla como si hubiera jugado: sin minutos no
  // hay "entré, defendí y ayudé". Va antes que cualquier frase de partido.
  if (ctx.minutes === 0) return ctx.won ? 'conforme' : 'indiferente';
  if (ctx.won) return 'contento';
  return 'conforme';
}

/**
 * Frases de vestuario por emoción. `used` es el registro de lo ya dicho en
 * esta misma pantalla: si la frase que toca ya salió, se corre a la siguiente
 * del pool en vez de repetirla. `voiced` hace lo mismo pero probando primero
 * el pool del arquetipo: la voz propia gana, el genérico es la red.
 */
function moodText(
  e: PlayerEmotion,
  ctx: EmotionContext,
  seed: number,
  used: Set<string> | undefined,
  personality: Personality
): string {
  // Después del último partido de la temporada, fuera lo que promete otro (si queda algo).
  const sinProximo = (options: string[]) => {
    if (!ctx.finDeTemporada) return options;
    const quedan = options.filter((o) => !HAY_PROXIMO.test(o));
    return quedan.length > 0 ? quedan : options;
  };
  const pick = (todas: string[]) => {
    const options = sinProximo(todas);
    const start = seed % options.length;
    for (let i = 0; i < options.length; i++) {
      const opt = options[(start + i) % options.length];
      if (!used?.has(opt) && !temaYaDicho(opt, used)) {
        used?.add(opt);
        return opt;
      }
    }
    return options[start]; // pool agotado: alguien va a repetir, y está bien
  };
  // "Conmigo adentro ganábamos por veinte" no se dice después de ganar por
  // 22 (dic 2026: semifinal 78-56), ni "perdimos por poco" después de perder
  // por 20. Con un resultado amplio, fuera las frases que lo achican (si
  // queda alguna).
  const noVaConElMargen = ctx.won ? (ctx.margin >= 12 ? ACHICAN_LA_VICTORIA : null) : ctx.margin >= 10 ? ACHICAN_LA_DERROTA : null;
  const alMargen = (options: string[]) => {
    if (!noVaConElMargen) return options;
    const quedan = options.filter((o) => !noVaConElMargen.test(o));
    return quedan.length > 0 ? quedan : options;
  };
  const voiced = (pools: VoicePools, generic: string[]) =>
    pickVoiced(
      personality,
      ctx.finDeTemporada || noVaConElMargen
        ? { ...pools, [personality]: alMargen(sinProximo(pools[personality] ?? [])) }
        : pools,
      alMargen(sinProximo(generic)),
      seed,
      used
    );
  const weeks = ctx.grievanceWeeks ?? 0;
  switch (e) {
    case 'lesionado': {
      const semanas = ctx.semanasDeLesion ?? 0;
      // Cuánto le falta lo dice el motor: "un par de semanas" con una sola de
      // baja, o "me pierdo una fecha" después de la final, no cierran.
      if (ctx.finDeTemporada)
        return pick(
          ctx.won
            ? ['"Lo festejo rengueando, pero lo festejo. Tengo todo el verano para curarme."']
            : [
                '"Terminar el año rengueando… Bueno, tengo todo el verano para curarme."',
                '"Me voy con hielo en la pierna y la cabeza en lo que se escapó. Ya va a pasar."',
              ]
        );
      return pick([
        ...(semanas >= 3
          ? [
              '"Sentí el pinchazo y ya sabía. Va para largo: me toca mirarlos desde afuera un rato."',
              '"Lo que más me jode es dejarlos cortos justo ahora. Voy a volver, eso téngalo claro."',
            ]
          : semanas === 2
            ? [
                '"Fue un pinchazo. Hielo, paciencia y en un par de semanas estoy."',
                '"Justo ahora que venía bien. Bueno, a la camilla y a volver rápido."',
              ]
            : [
                '"Fue un pinchazo, nada más. Me pierdo una fecha y vuelvo."',
                '"Justo ahora que venía bien. Unos días de hielo y estoy."',
              ]),
        ...(ctx.won
          ? ['"Ganamos, que es lo que importa. Yo ahora me voy con la bolsa de hielo."', '"Me voy rengueando pero contento: la sacamos igual."']
          : ['"Encima de perder, esto. Qué día, por favor."', '"Perder ya duele. Perder y salir rengueando, el doble."']),
      ]);
    }
    case 'euforico':
      return ctx.bigGame
        ? voiced(EUFORICO_GRANDE, [
            '"Estos partidos son los que uno juega toda la semana en la cabeza. ¡Vamos!"',
            '"Para esto uno banca todo el año: qué partido, por favor."',
            '"Que alguien guarde la planilla de hoy, la quiero enmarcar."',
            '"Llamé a mi vieja desde el vestuario. Lloramos los dos, no lo voy a negar."',
            '"Esta la contamos en el asado por diez años, mínimo."',
          ])
        : voiced(EUFORICO, [
            '"Día redondo: ganamos y me salió todo. A festejarlo con una birra."',
            '"Hoy entraba todo. Hasta la de tres que tiré cayendo casi de espaldas."',
            '"Avisen en el grupo que la próxima ronda la pago yo."',
            '"¿Vieron el aro? Estaba gigante. Hoy no fallaba ni queriendo."',
            '"Esta camiseta no se lava, eh. Trae suerte."',
            '"Días como hoy son los que le explican a mi mujer por qué juego."',
            '"Me quedaría a jugar otro partido ahora mismo, en serio."',
            '"Que no se corte, eh. Así, todas las semanas."',
          ]);
    case 'orgulloso':
      return voiced(ORGULLOSO, [
        '"Cuando el equipo me necesitó, estuve. De esto se trata."',
        '"Los años no vienen solos, pero hoy respondí. Contento por el grupo."',
        '"Me tocó dar un paso al frente y lo di. Así se gana."',
        '"Que los pibes anoten: así se juegan estos partidos."',
        '"Hoy duermo tranquilo: cuando me buscaron, aparecí."',
        '"No siempre te toca ser el que la mete. Hoy me tocó y no la esquivé."',
        '"Después me duele todo, pero ahora no lo siento."',
      ]);
    case 'contento':
      // El que jugó casi todo no habla como el que entró del banco (dic 2026:
      // titulares de 35 minutos decían "Entré, defendí y ayudé" o "Los minutos
      // que me dieron los aproveché").
      return pick([
        ...(ctx.minutes >= 25
          ? [
              '"Cumplí con lo mío y nos llevamos el partido. Bien ahí."',
              '"Jugué casi todo y ganamos. El cansancio, ganando, ni se siente."',
              '"Hoy se laburó en serio, de punta a punta. Ganado con justicia."',
              '"Me tocó bancar muchos minutos y salió bien. A seguir así."',
            ]
          : [
              '"Entré, defendí y ayudé al equipo. Buen triunfo."',
              '"Sumé mis minutos, aporté lo mío y ganamos. No pido más nada."',
              '"De a poco me voy soltando. Y si el equipo gana, todo vale doble."',
              '"Los minutos que me dieron los aproveché. Es lo que hay que hacer."',
            ]),
        '"Buen clima, buen partido. Así dan ganas de venir a entrenar."',
        ...(ctx.huboLesion ? [] : ['"Salimos todos enteros y ganamos. ¿Qué más querés?"']),
      ]);
    case 'conforme':
      // El que no jugó no puede hablar del partido como si lo hubiera jugado.
      return ctx.minutes === 0
        ? pick([
            '"Ganamos, que es lo que importa. Yo hoy fui hinchada."',
            '"Desde el banco se ve todo más fácil, eh. Bien el equipo."',
            '"No jugué, pero me vuelvo contento igual. Se ganó."',
            '"Alentando también se suma. Hoy me tocó eso."',
            '"Tranquilo, ya va a llegar mi partido. Hoy jugaron bien los que jugaron."',
          ])
        : // Con minutos, "conforme" sólo sale en la derrota (ganando es
          // "contento"): decía "Bien. Sin mucho más para decir: bien." o
          // "Contento por el grupo" después de perder una final por 18.
          // Con un 8 o más (la figura de una derrota) no dice "ni lo mejor ni lo peor de mí".
          pick([
            '"Se perdió. Yo hice lo mío; lo demás, a revisarlo en el entrenamiento."',
            '"Hoy no alcanzó. Me voy tranquilo con lo que di, no con el resultado."',
            '"Uno de esos días. Semana que viene, más."',
            '"Ni para enmarcar ni para quemar. Se perdió y hay que seguir."',
            '"Lo mío, correcto. Lo del equipo, a mejorar."',
            ...((ctx.rating ?? 0) >= 8 ? [] : ['"Ni lo mejor ni lo peor de mí. Y el resultado tampoco ayudó."']),
            ...(ctx.huboLesion ? [] : ['"Lo importante es que no se lesionó nadie. Lo otro se arregla entrenando."']),
          ]);
    case 'indiferente':
      return pick([
        '"Otro partido más. Nos vemos en el entrenamiento."',
        '"¿Terminó? Bueno, avisen a qué hora es el próximo."',
        '"Yo vengo, juego lo que me toque y no molesto."',
        '"Todo bien, todo bien. ¿Alguien me acerca hasta el centro?"',
        '"Cumplí. Si el DT está conforme, yo también. Más o menos."',
        '"Se perdió. Pasa. Mañana laburo temprano igual."',
        '"Ni me despeiné hoy. En fin, la semana que viene será."',
      ]);
    case 'frustrado':
      // Si ya viene con bronca acumulada, la frase deja de ser una queja suelta
      // y pasa a tener memoria: es la misma historia, más adentro.
      if (!ctx.inSquad && (ctx.grievanceLevel ?? 0) >= 2) {
        return (ctx.grievanceLevel ?? 0) >= 3
          ? pick([
              `"${weeks === 1 ? 'Una semana' : `${weeks} semanas`} sin entrar en la lista. Ya está, me quedó claro dónde estoy parado."`,
              '"No me avises más para el partido, avisame cuando me necesites de verdad."',
              '"Vengo, me cambio, miro y me voy. Un día de estos dejo de venir."',
            ])
          : pick([
              `"Otra vez afuera de la lista. ${weeks === 1 ? 'Va una semana' : `Van ${weeks} semanas`}, ya no es casualidad."`,
              '"Che, ¿me estás bajando o es mi impresión? Preguntá al grupo, no soy solo yo."',
              '"Ni citado. Alguna explicación en algún momento me van a tener que dar."',
            ]);
      }
      // El que JUGÓ y está caliente por la derrota no puede hablar como el que
      // miró de traje: las voces por arquetipo de acá abajo están escritas para
      // el que quedó afuera ("de saco y corbata", "miré perder"). Si pisó la
      // cancha, la bronca es por el partido, no por los minutos.
      if (!ctx.won && ctx.minutes > 0) {
        // "El camión que nos pasó por arriba" es para la paliza, no para una de tres puntos.
        return pick([
          '"Así no. Algo tenemos que cambiar, y rápido."',
          '"Perder se pierde, pero así duele el doble."',
          '"Me voy caliente. Mejor no me hablen hasta el entrenamiento."',
          '"Hoy no me consuela nadie. Mañana sí, hoy no."',
          ...(ctx.margin >= 12 ? ['"¿Alguien anotó la patente del camión que nos pasó por arriba?"'] : []),
          '"Esto no se arregla hablando, se arregla entrenando."',
          '"No me molesta perder. Me molesta perder así."',
        ]);
      }
      // Citado y sin entrar (el competitivo que perdió mirando desde el banco,
      // dic 2026): las voces de abajo son del que quedó afuera de la lista ("de
      // saco y corbata", "ni figuré en la planilla") y él figuraba y estaba cambiado.
      if (ctx.inSquad && ctx.minutes === 0) {
        return ctx.won
          ? pick([
              '"Ganamos y yo con la pechera puesta los cuatro cuartos. Bárbaro."',
              '"Me alegro por el grupo. Igual calentar todo el partido para nada cansa."',
            ])
          : pick([
              '"Perdimos y yo con la pechera puesta los cuatro cuartos. Doble bronca."',
              '"Ver perder al equipo desde el banco, cambiado y sin entrar: lo peor que hay."',
              '"Ni un minuto para cambiar el aire. Y así se nos fue."',
            ]);
      }
      return ctx.won
        ? voiced(FRUSTRADO_GANANDO, [
            '"Ganamos, bárbaro. Pero yo mirando de afuera no sumo nada."',
            '"Me alegro por el grupo, en serio. Ahora, ¿yo para qué me cambio?"',
            '"Buena victoria. Igual algún día me gustaría participar, digo."',
            '"Toda la semana entrenando para terminar de asistente del bidón."',
            '"Sí, ganamos, aplaudo. ¿Se nota mucho que aplaudo con bronca?"',
          ])
        : voiced(FRUSTRADO_PERDIENDO, [
            '"Perdimos y yo mirando: doble bronca."',
            '"Ver perder al equipo desde afuera es lo peor que hay."',
            '"Ni jugué ni ganamos. Semana redonda."',
          ]);
    case 'molesto_minutos':
      if ((ctx.grievanceLevel ?? 0) >= 3) {
        return pick([
          `"${weeks === 1 ? 'Una semana' : `${weeks} semanas`} igual. No es un mal día, es una decisión tuya y ya la entendí."`,
          '"Dejá, no me expliques nada. A fin de año hablamos, si es que sigo."',
          `"${ctx.minutes || 'Cero'} minutos otra vez. Se lo dije al grupo: así no sigo."`,
        ]);
      }
      if ((ctx.grievanceLevel ?? 0) === 2) {
        return pick([
          `"${weeks === 1 ? 'Va una fecha' : `Van ${weeks} fechas`} con lo mismo. Ya te lo dije de buena manera, eh."`,
          '"No es el partido de hoy, es que se está haciendo costumbre."',
          '"Me estás usando de bulto para llenar la planilla. Bárbaro."',
        ]);
      }
      // El que jugó poco no puede decir que no jugó: con minutos, fuera las frases
      // de cero ("Ganamos, sí. Yo no gané nada: no jugué." después de 10 minutos).
      if (ctx.minutes > 0) {
        const pools = ctx.won ? MOLESTO_GANANDO : MOLESTO_PERDIENDO;
        const conMinutos: VoicePools = Object.fromEntries(
          Object.entries(pools).map(([k, v]) => [k, (v ?? []).filter((t) => !SOLO_SIN_MINUTOS.has(t))])
        );
        return voiced(
          conMinutos,
          (ctx.won ? MOLESTO_GANANDO_GENERICO : MOLESTO_PERDIENDO_GENERICO)(ctx.minutes).filter((t) => !SOLO_SIN_MINUTOS.has(t))
        );
      }
      return ctx.won
        ? voiced(MOLESTO_GANANDO, MOLESTO_GANANDO_GENERICO(ctx.minutes))
        : voiced(MOLESTO_PERDIENDO, MOLESTO_PERDIENDO_GENERICO(ctx.minutes));
    case 'decepcionado':
      return voiced(DECEPCIONADO, [
        '"Hoy no estuve. El equipo merecía más de mí."',
        '"Partido para el olvido. La próxima la pago con creces."',
        '"No me salió una. Prefiero ni ver el video del partido."',
        '"Pido disculpas al grupo. Esta semana entreno doble."',
        '"Esa pelota que regalé me va a dar vueltas en la cabeza toda la semana."',
        '"Me pesaron las piernas desde el arranque. Sin excusas igual."',
      ]);
  }
}

// --- Voces por arquetipo ------------------------------------------------
// Las emociones que más se leen en una temporada: la bronca por minutos
// (la que dispara quejas), la frustración del que ni entró en la lista, la
// euforia del triunfo y —desde sep 2026— las dos caras del que fue
// protagonista del partido: la figura y el que se comió la noche. Misma
// emoción, ocho registros: si tapás el nombre, tenés que poder decir quién
// habló. Lo que no está acá cae en el genérico.

const MOLESTO_GANANDO_GENERICO = (minutes: number): string[] => [
  `"Ganamos, pero para jugar ${minutes || 'cero'} minutos no sé para qué vengo."`,
  '"Felicitaciones a los que jugaron. Yo vine a hidratarme, parece."',
  '"Buenísimo el triunfo. Yo de espectador lo disfruté igual, eh."',
  '"Gran victoria. Yo hice el precalentamiento más largo de mi vida."',
  '"El banco cómodo, eso sí. Ya me hice amigo de los de la tribuna."',
  '"Me alegro, de verdad. Igual me voy con un gustito raro."',
];

const MOLESTO_PERDIENDO_GENERICO = (_minutes: number): string[] => [
  '"Perdimos y ni siquiera me dieron la chance de ayudar. Doble bronca."',
  '"Ni cuando va perdiendo el equipo me miran al banco. Tomo nota."',
  '"Para mirar desde afuera me quedo en casa, que la silla es más cómoda."',
  '"Perdimos por poco. Capaz con alguien fresco desde el banco… no sé, digo."',
  '"Yo vine a jugar. Para mirar tengo el sillón de casa, y con mate."',
  '"Perder así, sin siquiera despeinarme, es lo peor que hay."',
];

/**
 * Frases de la bronca por minutos que sólo dice el que no pisó la cancha. La bronca
 * también le llega al que jugó diez minutos, y ése no puede decir "no jugué" (nov 2026).
 */
const SOLO_SIN_MINUTOS = new Set<string>([
  '"Ganamos, sí. Yo no gané nada: no jugué."',
  '"Me alegro por ellos. Yo vine a competir, no a aplaudir."',
  '"Felicitaciones a los que jugaron. Yo vine a hidratarme, parece."',
  '"Buenísimo el triunfo. Yo de espectador lo disfruté igual, eh."',
  '"Gran victoria. Yo hice el precalentamiento más largo de mi vida."',
  '"Perdimos y ni siquiera me dieron la chance de ayudar. Doble bronca."',
  '"Perder así, sin siquiera despeinarme, es lo peor que hay."',
  '"Perdimos y encima no jugué. Menos mal que después hay birra."',
  '"Vine, alenté, perdimos. Linda tarde, eh."',
  '"Duele doble: perder y no haber podido dar una mano."',
  '"Yo estoy para cuando se complica. Hoy ni eso me dejaste."',
  '"Perdimos, no jugué y la ficha la pagué igual. Buen negocio."',
  '"Llegué primero al gimnasio para mirar el partido entero. Bien ahí."',
  '"Hice todo lo que había que hacer menos jugar, que era lo único que no dependía de mí."',
  '"Perder sin despeinarme ya no lo aguanto. Estoy grande para esto."',
  '"Perdimos. Yo miré. Podría haber mirado desde casa, con mate."',
]);

/** Las quejas que achican un resultado amplio ("ganábamos por veinte" tras ganar por 22, "perdimos por poco" tras perder por 20). */
const ACHICAN_LA_VICTORIA = /ganábamos por veinte/;
const ACHICAN_LA_DERROTA = /por poco/;

const MOLESTO_GANANDO: VoicePools = {
  competitivo: [
    '"Ganamos, sí. Yo no gané nada: no jugué."',
    '"Me alegro por ellos. Yo vine a competir, no a aplaudir."',
  ],
  social: [
    '"Todo bien, ni me quejo. ¿Vamos a tomar algo igual? Total, corrí poco."',
    '"Feliz por el grupo. Igual la próxima quiero sudar la camiseta, no doblarla."',
  ],
  protagonista: [
    '"Con este equipo, y conmigo adentro, ganábamos por veinte. Que quede dicho."',
    // "Lo daba vuelta" es de un partido perdido; ganando, se liquida.
    '"Bien los muchachos. Igual el partido lo liquidaba yo en tres minutos."',
  ],
  leal: [
    '"Yo banco igual, sabés que sí. Pero mirar de afuera duele, no te voy a mentir."',
    '"No te voy a hacer un escándalo. Te pido que mires al banco alguna vez, nada más."',
  ],
  mercenario: [
    '"Pago la ficha igual que todos. La mejor plata mal gastada del año, parece."',
    '"Si vengo a calentar el banco, avisame y me ahorro la nafta."',
  ],
  cumplidor: [
    '"Estuve a las ocho, como siempre. Los minutos que jugué contalos vos."',
    // Sin "en todo el año": salía en la fecha 1 (dic 2026).
    '"Nunca falto a entrenar, eh. Lo dejo ahí, nomás."',
  ],
  veterano: [
    '"Yo ya jugué mil partidos, tranquilo. Pero si no me vas a usar, decímelo de frente."',
    '"A mi edad los partidos se cuentan distinto. No me los hagas perder."',
  ],
  talentoso_informal: [
    '"¿Jugué? Ah, sí, esos minutos. Casi que era más cómodo no venir."',
    '"Ganamos, bárbaro. Yo entré, me despeiné y me volvieron a sentar."',
  ],
};

const MOLESTO_PERDIENDO: VoicePools = {
  competitivo: [
    '"Perdimos y me tuviste sentado. Eso me hierve más que la derrota."',
    '"No me banco perder mirando. Prefiero perder jugando, mil veces."',
  ],
  social: [
    '"Perdimos y encima no jugué. Menos mal que después hay birra."',
    '"Vine, alenté, perdimos. Linda tarde, eh."',
  ],
  protagonista: [
    '"Perdimos porque el que la tenía que agarrar estaba sentado al lado tuyo."',
    '"Cuando el equipo se cayó, ¿a quién ibas a mandar? Ah, cierto: a nadie."',
  ],
  leal: [
    '"Duele doble: perder y no haber podido dar una mano."',
    '"Yo estoy para cuando se complica. Hoy ni eso me dejaste."',
  ],
  mercenario: [
    '"Perdimos, no jugué y la ficha la pagué igual. Buen negocio."',
    '"Avisame si el mes que viene me toca jugar y lo hablamos."',
  ],
  cumplidor: [
    '"Llegué primero al gimnasio para mirar el partido entero. Bien ahí."',
    '"Hice todo lo que había que hacer menos jugar, que era lo único que no dependía de mí."',
  ],
  veterano: [
    '"Perder sin despeinarme ya no lo aguanto. Estoy grande para esto."',
    '"Estas las remonté mil veces. Desde el banco no se remonta nada."',
  ],
  talentoso_informal: [
    '"Perdimos. Yo miré. Podría haber mirado desde casa, con mate."',
    '"Si me ibas a dejar sentado, avisame y traigo la reposera."',
  ],
};

const FRUSTRADO_GANANDO: VoicePools = {
  competitivo: ['"Ganamos y yo ni me cambié. Así no se compite, así se mira."'],
  social: ['"Los felicité a todos, en serio. Igual quedar afuera de la lista es un bajón."'],
  protagonista: ['"Ganaron sin mí. Bueno: que se acostumbren, entonces."'],
  leal: ['"Aplaudo de verdad. Pero me hubiera gustado estar en la foto."'],
  mercenario: ['"Ni citado. ¿Y la ficha la pago igual? Pregunto, nomás."'],
  cumplidor: ['"Entreno toda la semana para quedar afuera de la lista."'],
  veterano: ['"Cuando ganan sin vos, empezás a entender el mensaje."'],
  talentoso_informal: ['"Ah, ¿era hoy? Buenísimo, ganamos igual."'],
};

const FRUSTRADO_PERDIENDO: VoicePools = {
  competitivo: ['"Perdimos y yo de saco y corbata. Esto se cambia ya."'],
  social: ['"Perdimos y el clima quedó espeso. Hay que juntarse a hablar, en serio."'],
  protagonista: ['"Miré perder. Sin mí es más difícil, y hoy se vio."'],
  leal: ['"Me duele por el equipo. Y un poco por mí, también."'],
  mercenario: ['"Perdimos y ni figuré en la planilla. Semana redonda."'],
  cumplidor: ['"Encima perdimos. Vine para nada, entonces."'],
  veterano: ['"Vi muchas derrotas. Las que más duelen son las que mirás."'],
  talentoso_informal: ['"Perdimos. Sinceramente, ni me enteré de cómo."'],
};

const EUFORICO: VoicePools = {
  competitivo: ['"Así se juega. Que se acostumbren a que somos esto."'],
  social: ['"¡La ronda la pago yo! Avisen en el grupo, no acepto discusión."'],
  protagonista: ['"Cuando la agarro yo, el equipo cambia. Hoy se vio, ¿no?"'],
  leal: ['"Ganar con esta camiseta y con estos tipos no tiene precio."'],
  mercenario: ['"Hoy, sinceramente, valió la ficha."'],
  cumplidor: ['"Salió todo como lo veníamos entrenando. Eso es lo que más me gusta."'],
  veterano: ['"Estas ya no me tocan tan seguido. Por eso esta me la llevo puesta."'],
  talentoso_informal: ['"Ni entrené esta semana y me salió todo. Que alguien me lo explique."'],
};

const EUFORICO_GRANDE: VoicePools = {
  competitivo: ['"Para esto entreno. Que venga el que sigue."'],
  social: ['"Esto se festeja toda la semana. Organizo yo, ¿alguien discute?"'],
  protagonista: ['"Los partidos grandes son míos. Alguien tenía que agarrarla."'],
  leal: ['"Toda una vida en el club para un partido así. Toda una vida."'],
  mercenario: ['"Hasta yo me emocioné, mirá lo que te digo."'],
  cumplidor: ['"Tantas noches de entrenamiento con frío. Hoy me las cobré."'],
  veterano: ['"Ya no me quedan muchas de estas. Me la voy a guardar."'],
  talentoso_informal: ['"Y yo que casi no vengo. Mirá si me lo perdía."'],
};

/* La figura del partido. El contraste es fuerte porque el mérito propio es
   justo lo que cada arquetipo administra distinto: el competitivo lo usa de
   combustible, el cumplidor se incomoda, el protagonista pasa factura. */
const ORGULLOSO: VoicePools = {
  competitivo: [
    '"Para esto entreno con lluvia y con frío. Hoy se vio."',
    '"Figura, bárbaro. A mí lo que me importa son los dos puntos."',
  ],
  social: [
    '"La figura fue el grupo, yo puse la puntería nomás. ¿Dónde lo festejamos?"',
    '"Ya sé que por esto me van a hacer pagar la ronda. La pago contento."',
  ],
  protagonista: [
    '"Cuando la pido, pasa esto. Ni más ni menos."',
    '"Alguien tiene que agarrarla cuando el partido pesa. Hoy fui yo, como casi siempre."',
  ],
  leal: [
    '"Por este club y por estos tipos me rompo. Hoy salió bien."',
    '"No lo hice por la planilla: lo hice porque estaban todos ahí mirándome."',
  ],
  mercenario: [
    '"Cuando rindo así, la ficha me la tendrían que pagar ellos."',
    '"Hoy trabajé bien. Me voy tranquilo, que es lo que vine a buscar."',
  ],
  cumplidor: [
    '"Hice lo que había que hacer, nada más. Lo veníamos entrenando toda la semana."',
    '"No me gusta el ruido. Ganamos y yo cumplí: con eso me alcanza."',
  ],
  veterano: [
    '"A esta altura uno elige los partidos. Hoy elegí este."',
    '"Las piernas ya no son las de antes; la cabeza sí, y hoy alcanzó."',
  ],
  talentoso_informal: [
    '"Ni sabía que iba tan bien hasta que vi la planilla."',
    '"Me salió. No me pidas que te explique cómo, porque no sé."',
  ],
};

/* La otra cara: jugó, perdió y se comió la noche. Acá el arquetipo decide
   qué hace con la culpa — el competitivo la guarda, el mercenario la suelta. */
const DECEPCIONADO: VoicePools = {
  competitivo: [
    '"Esto no me lo perdono hasta el partido que viene."',
    '"No quiero hablar. Quiero el video y la llave del gimnasio."',
  ],
  social: [
    '"Los dejé a pata, muchachos. El asado de esta semana lo pago yo, mínimo."',
    '"Perdón al grupo. Me voy con un nudo que no se me va con nada."',
  ],
  protagonista: [
    '"Si yo no aparezco, el equipo se cae. Hoy no aparecí."',
    '"Me equivoqué de día. Me pasa una vez cada mucho, eh."',
  ],
  leal: [
    '"Al club no le fallo nunca. Hoy le fallé."',
    '"Me da bronca por los muchachos, no por mí."',
  ],
  mercenario: [
    '"Un partido malo lo tiene cualquiera. No me voy a matar por esto."',
    '"Pagué la ficha para esto. Bueno: la semana que viene será."',
  ],
  cumplidor: [
    '"No hay excusa. Entrené igual que siempre y no me salió nada."',
    '"En el próximo entrenamiento voy a ser el primero en llegar. Es lo único que sé hacer."',
  ],
  veterano: [
    '"Estos días le avisan cosas a uno. Mejor no escuchar todavía."',
    '"Ya me pasó mil veces. No se hace más fácil, te aviso."',
  ],
  talentoso_informal: [
    '"Día de esos. Mañana me sale todo y nadie se acuerda de hoy."',
    '"No la metí ni de rebote. En fin: pasa."',
  ],
};

/** ¿Tiene promesa activa (sin romper) de titularidad o minutos esta temporada? */
export function hasMinutesPromise(promises: ClubPromise[], playerId: string, season: number): boolean {
  return promises.some(
    (pr) =>
      pr.playerId === playerId &&
      pr.season === season &&
      !pr.broken &&
      (pr.type === 'titularidad' || pr.type === 'minutos')
  );
}
