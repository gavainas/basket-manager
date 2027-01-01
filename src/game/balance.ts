// Números de balance centralizados. Modificar acá para ajustar la dificultad
// sin tocar la lógica del juego.

export const BALANCE = {
  season: {
    weeks: 9,
  },

  economy: {
    startingMoney: 550,
    inscriptionFee: 300,
    courtRentWeekly: 165,
    refereeWeekly: 80,
    feeWeekly: 30, // cuota por jugador
    partialScholarshipFactor: 0.5,
    sponsorWeekly: 70,
    sponsorDurationWeeks: 4,
    // Imprevistos: el club siempre encuentra en qué gastarte plata.
    mishapChance: 0.25,
    mishapMin: 30,
    mishapMax: 90,
    // Fiado de la inscripción: la cuota semanal con que se devuelve.
    debtInstallment: 80,
    // La economía con arco (sep 2026). Medido con `npm run sim`: sin gestión
    // el club quebraba en ~10% de las temporadas, y el único camino era la
    // gorra. Dos cosas que pasan solas y bajan eso a la mitad:
    // el moroso que se pone al día por su cuenta (paga hasta dos semanas), y
    // el imprevisto que, cuando no hay caja, se arregla con alambre (cuesta
    // organización, no plata).
    morosoPagaSolo: 0.08, // chance semanal de que un moroso pague lo que debe (con 0.18 la quiebra desaparecía del todo)
    morosoPagaMaxSemanas: 1,
    alambreColchon: 40, // si el imprevisto dejaría la caja debajo de esto, se arregla con alambre
    alambreOrganizacion: 3, // lo que cuesta en organización arreglarlo con alambre
    // El sponsor como contrato: renueva si cumplís, y cada renovación sube el aporte.
    sponsorRenewBonus: 10,
    sponsorMaxWeekly: 120,
    // La quiebra en dos pasos (sep 2026, decidido por Gabi el 22/9): la
    // primera semana que cierra en rojo es un aviso de la comisión, y el club
    // se retira de la liga recién con esta cantidad de semanas seguidas en
    // rojo. Antes el primer rojo era game over, y una Carrera inscripta con
    // $8 quebraba en la fecha 2 por dos pesos.
    semanasEnRojoParaQuebrar: 2,
    // La multa que aprueba la asamblea de delegados por presentar la planilla
    // con seis o menos (lo mismo que la multa por la planilla fuera de hora).
    multaConSeis: 20,
  },

  /**
   * El grupo en la cancha (dic 2026, Gabi: "un equipo unido con buena química
   * tiene que ser algo muy bueno en el juego"). Un factor propio sobre la
   * fuerza del equipo (aparte de la química de siempre, que sale del clima,
   * lo social del quinteto y el asado): los amigos que comparten quinteto, los
   * que no se bancan, y la voz de los que tienen años en el club (la escalera
   * de `historicos.ts`). Medido en la T1 (104 quintetos automáticos): 84% sin
   * ningún par de amigos y 87% con al menos un par que no se banca; por eso
   * el par rival resta poco (es lo común) y la amistad, que se construye con
   * asados, suma más. Un quinteto de amigos con una Leyenda: ≈ +6,5% en
   * ataque y el rival anota ≈3% menos; uno partido: hasta −4% y +2%.
   */
  quimica: {
    /** Por cada par de amigos en el quinteto (afinidad ≥ 70). */
    parAmigos: 0.012,
    topeAmigos: 0.045,
    /** Por cada par que no se banca en el quinteto (afinidad ≤ 35). */
    parRivales: -0.01,
    topeRivales: 0.04,
    /** Cuánto del factor llega a la defensa (las ayudas): la mitad que al ataque. */
    enDefensa: 0.5,
    /**
     * La voz del líder: cuenta sólo el escalón más alto entre los convocados
     * (sumar a todos llevaba la carrera larga al 80% de victorias desde la T3,
     * con medio plantel de Referentes).
     */
    voz: { referente: 0.005, favorito: 0.01, idolo: 0.015, leyenda: 0.02 },
    /** Con un Ídolo o una Leyenda en el plantel, perder pega un punto menos de moral. */
    derrotaConReferente: 1,
    /** Lo que baja el clima social cuando se va (no por retiro) alguien de la escalera. */
    salida: { referente: 2, favorito: 4, idolo: 7, leyenda: 10 },
  },
  /**
   * El "día" de cada jugador (D-03, dic 2026, Gabi: "el día cuenta", pero "no
   * le daría TANTA importancia"). Se sortea al salto y dura los 40 minutos;
   * nadie lo sabe antes. El reparto de los puntos lo usa entero (como antes);
   * la fuerza del equipo, sólo una parte (`peso`): la figura en un mal día y
   * el suplente en un buen día quedan cerca, y la decisión pasa también por
   * las piernas, el marcador y la bronca del que sale.
   */
  dia: {
    /** Cuánto del día llega a la fuerza: 0,3 → un día extremo mueve ≈ ±7% al jugador. */
    peso: 0.3,
    /** Media amplitud del sorteo por personalidad (antes, 0,22 para todos). */
    rango: {
      talentoso_informal: 0.3,
      protagonista: 0.25,
      mercenario: 0.23,
      competitivo: 0.21,
      social: 0.21,
      leal: 0.18,
      cumplidor: 0.14,
      veterano: 0.13,
    } as Record<string, number>,
    /** La lectura de la planilla, desde el 2° cuarto: el día más un error, y el umbral. */
    lecturaRuido: 0.08,
    lecturaUmbral: 0.1,
  },
  /**
   * Las remontadas con sentido (P0-15, dic 2026, Gabi: "si hacés mal las cosas
   * te remontan y si hacés bien podés remontar"; "si juega el último contra el
   * primero, menos chance"). El empuje del que va abajo (`liveMatch.comeback*`)
   * se multiplica por la **garra** cuando vamos abajo y por la **aflojada**
   * cuando vamos arriba. Las dos salen de lo que el manager armó: el grupo
   * (química, moral), las piernas de los cinco que están y la voz del
   * escalón; y de la diferencia de fuerza con el rival.
   */
  remontada: {
    /** Garra (nosotros abajo): base + grupo + piernas + voz. */
    garraBase: 0.45,
    garraGrupo: 0.7,
    garraPiernas: 0.5,
    garraVozPorPunto: 6, // vozSuma (0–0,02) × esto: una Leyenda suma 0,12
    /** Aflojada (nosotros arriba): base + cansancio + grupo partido. */
    aflojadaBase: 0.7,
    aflojadaCansancio: 0.8,
    aflojadaGrupo: 0.6,
    /** Diferencia de fuerza: cada 1% de ventaja del rival le saca 3% al que va abajo (nosotros). */
    brechaPorPunto: 3,
    brechaMin: 0.4,
    brechaMax: 1.4,
    /** Remontada épica: ganarla de atrás al primero de la tabla o a uno ≥ 10% más fuerte. */
    epicaBrecha: 0.1,
  },
  match: {
    baseScore: 62,
    strengthToPoints: 0.55, // cuánto pesa la diferencia de fuerza en el marcador
    randomPoints: 10, // amplitud del azar en puntos
    physicalWearBench: 3,
    positionMissingPenalty: 0.055, // penalización por posición sin cubrir
    // El corte del pronóstico del Quinteto y del batacazo (P0-13): más de esto
    // de diferencia en la fuerza en cancha es "superior" o "más fuerte".
    pronosticoMargen: 6,
    // El forfeit se anota 20-0 para el que se presentó (FIBA, dic 2026): [el
    // que pierde, el que gana]. Antes era 20-60, como un partido jugado.
    forfeitScore: [0, 20] as [number, number],
  },

  // La nota del partido (1-10). Recalibrada en la 2ª pasada (ago 2026): con la
  // fórmula vieja (base 3.0, pendiente 7.2, tope 0.78) la media de un titular
  // era 8.2 y las notas 1-5 no existían (1.1% medido con sim:notas). Toda la
  // producción del equipo se reparte entre 5, así que el tope por minuto se
  // tocaba casi siempre. Objetivo: media ~6.5, la banda 3-6 viva, el 10 raro.
  rating: {
    perMinCap: 1.0, // tope de producción por minuto que puntúa (el 10 existe, pero es leyenda)
    base: 2.4, // nota = base + perMin × pendiente + (día − 1) × hotSpan
    perMinSlope: 5.6,
    hotSpan: 4, // el día bueno/malo (perf vs nivel) aproxima eficiencia y defensa
    winBonus: 0.4, // ganar/perder mueve la nota ±
    blowoutBonus: 0.2, // paliza a favor
    sampleMinutes: 16, // con menos muestra, la nota tira al "cumplió"
    cameoAnchor: 5.4,
    mvpFloor: 8, // la figura del partido nunca baja de esto
  },

  // Dificultad de faltas (se elige al crear la partida): multiplica las
  // ausencias y lesiones. En difícil, armar el equipo con los que vinieron
  // es el juego; en fácil, casi siempre están todos.
  // La dificultad (sep 2026: también la economía): con Fácil hay un colchón de
  // caja, menos imprevistos y los comercios se animan más; con Difícil, al
  // revés. `cajaExtra` se suma a la caja inicial en los tres modos.
  absenceDifficulty: {
    facil: { label: 'Fácil', life: 0.5, excuse: 0.6, injury: 0.6, maxOut: 2, cajaExtra: 120, mishap: 0.6, sponsorChance: 0.1 },
    medio: { label: 'Medio', life: 1, excuse: 1, injury: 1, maxOut: 3, cajaExtra: 0, mishap: 1, sponsorChance: 0 },
    dificil: { label: 'Difícil', life: 1.9, excuse: 1.6, injury: 1.5, maxOut: 4, cajaExtra: -60, mishap: 1.4, sponsorChance: -0.08 },
  },

  // Confirmación de asistencia previa al partido: los de poco compromiso fallan
  // más, pero la vida le pasa a cualquiera (enfermedad, viajes, guardias).
  callUp: {
    maxOut: 3, // nunca se caen más de 3 por semana
    commitmentThreshold: 60, // debajo de esto un jugador puede fallar
    excuseChanceFactor: 0.5, // prob. de excusa = (umbral - compromiso)/100 × esto
    lifeChance: 0.05, // prob. semanal de imprevisto de la vida, para todos por igual
    informalExtra: 0.08, // el talentoso informal falla aunque tenga compromiso
    upsetExtra: 0.06, // molesto o al borde: menos ganas de venir
    injuryBase: 0.02, // todos juegan/viven afuera: nadie está exento de romperse
    injuryChanceFactor: 0.1, // extra de lesión afuera por poco compromiso (juega en todos lados)
    exhaustedThreshold: 46, // físico ≤ esto: confirma pero avisa que está fundido (decisión del manager)
  },

  // Partido en vivo, cuarto a cuarto.
  liveMatch: {
    luckPerQuarter: 5, // amplitud del azar en puntos por cuarto
    rivalDayVariance: 0.1, // el rival también tiene días buenos y malos (±)
    // Remontadas: el que va abajo se enchufa, el que va cómodo se relaja.
    comebackDeficit: 9, // diferencia que despierta al que pierde
    comebackFactor: 0.7, // puntos de empuje por punto de déficit al arrancar el cuarto (P0-15: era 0,15)
    comebackMaxPoints: 10, // tope de ese empuje por cuarto (P0-15: era 3); lo multiplica BALANCE.remontada
    // El envión (P0-15, Gabi: "9 abajo podés ganar más si el cuarto siguiente
    // achicás la diferencia"): el que sigue abajo pero ganó el cuarto pasado
    // por envionMin o más arranca el siguiente con puntos de más.
    envionMin: 4,
    envionFactor: 0.5, // puntos por punto del cuarto ganado
    envionMax: 5,
    // Rachas: parciales calientes que dan vuelta partidos (para ambos lados).
    rachaChance: 0.15, // prob. por cuarto de que a un equipo se le prenda el aro
    rachaMin: 3,
    rachaMax: 7,
    // Lesiones en cancha: piernas gastadas y defensa agresiva pagan factura.
    matchInjuryBase: 0.006, // prob. base por jugador por cuarto
    matchInjuryTiredMult: 1.8, // con menos de 35 de piernas
    matchInjuryAggressiveMult: 1.25, // marcando hombre o presionando
    freshStartBase: 55, // piernas iniciales de cada jugador = base + físico × factor
    freshStartPhysical: 0.45,
    freshFactorMin: 0.88, // multiplicador de fuerza = min + span × piernas/100
    freshFactorSpan: 0.24,
    playerDrainBase: 11, // caída de piernas por cuarto en cancha
    playerDrainHombre: 5, // extra por marcar hombre
    playerDrainLowPhysical: 0.06, // extra por punto de físico debajo de 60
    benchRecovery: 8, // recuperación por cuarto en el banco
    halftimeRecovery: 7, // recuperación de todos en el entretiempo
    quarterMinutes: 10, // minutos que suma cada cuarto en cancha
    otMinutes: 5, // minutos del suplementario
    rivalFreshStart: 82,
    rivalDrain: 7,
    hombreRivalMult: 0.9, // marca hombre con piernas: el rival anota menos
    hombreTiredMult: 1.08, // marca hombre fundido: te pasan por arriba
    hombreTiredThreshold: 45, // piernas mínimas para sostener la marca hombre
    hombreRivalDrain: 3, // la presión también desgasta al rival
    estrellaBase: 0.88, // ataque estrella: mult = base + span × (calentura - 0.78)
    estrellaHotSpan: 0.6,
    estrellaDecay: 0.03, // el rival le toma la mano por cada cuarto repetido
    equipoBase: 0.97, // ataque de equipo: mult = base + bonus × química
    equipoChemBonus: 0.08,
    // Presión a toda cancha: máxima recompensa defensiva, máximo desgaste…
    // y una apuesta: si te la rompen, son puntos de regalo.
    presionRivalMult: 0.84, // con piernas, ahoga al rival
    presionTiredMult: 1.12, // sin piernas, te pasan con dos pases
    presionTiredThreshold: 55, // exige más frescura que la marca hombre
    presionDrainExtra: 10, // desgaste extra por cuarto presionando
    presionRivalDrain: 6, // el rival también sufre la presión
    presionBreakBase: 0.25, // prob. base de que el rival rompa la presión ese cuarto
    presionBreakStrength: 0.005, // extra por punto de fuerza rival sobre 55
    presionBreakMult: 1.1, // cuarto en que la presión sale mal
    aggressiveAdapt: 0.03, // el rival aprende a salir: por cuarto previo de defensa agresiva
    // Correr la cancha: más posesiones para los dos; paga con piernas frescas.
    correrBase: 0.9, // atkMult = base + span × piernas/100
    correrFreshSpan: 0.33,
    correrPace: 2, // puntos extra de ritmo para ambos por cuarto
    correrDrainExtra: 4, // desgaste extra por cuarto corriendo
    tiradoresVsZona: 1.08, // los tiradores castigan la zona
    tiradoresVsHombre: 0.95, // y sufren la marca individual
    internosHombreDrain: 4, // marcar hombre a los grandotes desgasta extra
    internosVsZona: 0.95, // la zona les cierra la pintura
    corredoresTiredBoost: 0.12, // los corredores castigan las piernas gastadas
    // Minutos pedidos (sep 2026, el motor por tramos): el rival lo pide cuando
    // le metemos un parcial en los últimos dos tramos; vos tenés dos por partido.
    rivalPideMinuto: false, // apagado por pedido de Gabi ("enreda la sesión del partido"); el código queda
    timeoutRun: 6, // parcial (en dos tramos) que hace pedir minuto al rival
    timeoutCut: 0.92, // el ataque nuestro baja esto en el tramo del minuto que pide el rival
    // El minuto que pedís vos (dos por partido): el ataque del rival baja esto
    // en ese tramo. Con 0.92 valía 0,25 puntos y no se notaba (P0-14, dic
    // 2026); con 0.6, algo más de un punto: corta un parcial sin dar vuelta
    // un partido. El del rival sigue en 0.92 (es automático y no tiene tope).
    timeoutCutPropio: 0.6,
    timeoutFresh: 2, // piernas que recuperan los cinco con nuestro minuto
    pushDeficit: 8, // si el rival pierde por esto en el último cuarto, presiona
    pushFreshCost: 5,
    pushRivalBoost: 1.05,
    // El ex que se fue mal y vuelve a jugarnos en contra (dic 2026): le quiere
    // ganar. Un empujoncito al rival de ese partido, no un refuerzo: se nota
    // en un partido parejo y no mueve la temporada.
    exConBronca: 1.015,
    hombreWearPerQuarter: 1, // desgaste físico extra post partido por cuarto en hombre
    // Planilla: reparto de puntos/rebotes/asistencias por cuarto.
    boxRebMin: 7,
    boxRebMax: 12,
    boxAstMin: 3,
    boxAstMax: 6,
    estrellaPtsBias: 1.8, // la figura se lleva más tiros con ataque 'estrella'
    equipoAstExtra: 2, // mover la pelota genera más asistencias
    // La defensa del rival (sep 2026): cambia durante el partido con reglas
    // que no miran lo que hacés vos, y pega en NUESTRO ataque según cómo
    // respondemos. Efectos chicos a propósito: responder bien vale unos
    // puntos por cuarto, no un partido. El harness mide con `contraRival`
    // que responder siempre bien no le saque más de 3-4 puntos a la zona.
    rivalDefensa: {
      presionaDesde: 8, // pierde por esto (o más) → presiona, si tiene piernas
      presionaConPiernas: 55,
      zonaDesde: 8, // gana por esto → se mete atrás
      parejo: 4, // con menos que esto de diferencia, vuelve a lo suyo
      chanceCambio: 0.5, // por pelota muerta que cumpla la regla (una vez por cuarto)
      chanceVolver: 0.25,
      // Contra la presión: mover la pelota rinde si hay piernas; sin piernas, regalo.
      presionPiernas: 50,
      presionFundidos: 0.9,
      presionVsEquipo: 1.04,
      presionBase: 0.97,
      presionDesgasteRival: 3, // presionar los gasta (por cuarto)
      presionDesgasteNuestro: 2, // y a los que la sacan también
      // Contra la marca hombre: esperan entre dos a la referencia; correr los rompe.
      hombreVsEstrella: 0.94,
      hombreVsCorrer: 1.04,
      // Contra la zona: la referencia con la mano caliente la castiga; correr no sirve.
      zonaVsEstrellaCaliente: 1.05,
      zonaVsCorrer: 0.97,
      manoCaliente: 1.04, // rendimiento del día sobre el nivel a partir del cual "está caliente"
    },
  },

  rotation: {
    maxPlayers: 5,
    totalMinutes: 200, // 5 puestos × 40 minutos
    minutesPerSub: 12, // minutos aprox. de cada jugador de rotación
    wearPerMinute: 0.34, // desgaste físico por minuto jugado
    overloadThreshold: 32, // por encima de estos minutos, los titulares rinden menos
    overloadPenaltyPerMin: 0.008, // penalización de rendimiento por minuto de sobrecarga
    coachRestLead: 10, // con esta ventaja al entretiempo, el DT "a ganar" también mueve el banco
    // Desde esta lectura de juego (`coach.tactics`) el DT mira la pizarra al
    // cambiar a un fundido: si era el único en su puesto, entra uno del puesto.
    // El profe del barrio (45-60) a veces sí y a veces no; el proyecto (65-80)
    // siempre; el ex federado (55-70) casi siempre. Sin DT, el piloto es tuyo y lee.
    coachReadsGame: 55,
  },

  // Las otras broncas (T4): gatillos semanales para plata y grupo, así el humor
  // del plantel no habla sólo de minutos. Medido con `npm run sim`: el objetivo
  // es que en 60 temporadas sin gestión los motivos dejen de ser 100% 'minutos'.
  broncas: {
    plataRachaDerrotas: 3, // el que paga la cuota y pierde seguido hace cuentas
    plataRachaChance: 0.25,
    plataBecaChance: 0.12, // paga, juega, y ve que a otro lo becan: por semana
    // La afinidad media recibida va de ~48 a ~67 en el plantel inicial: "no
    // encaja" es el que menos cariño recibe del grupo, y por debajo de esto.
    grupoAfinidadPiso: 50,
    grupoChance: 0.12, // por semana, para el que no encaja
    grupoClimaPiso: 35, // clima social por debajo de esto: el 'social' lo sufre
    grupoClimaChance: 0.2,
  },

  weekly: {
    physicalRecovery: 8,
    motivationDecay: 1, // desgaste natural semanal
    lowMotivationThreshold: 30, // debajo de esto un jugador puede molestarse
    leaveThreshold: 18, // debajo de esto un jugador al borde puede irse
    upsetWeeksToAlBorde: 2,
    eventChance: 0.65,
    eventCooldownWeeks: 4, // un evento no se repite hasta pasadas estas semanas
    // Si un evento que mira el historial (la comisión tras tres derrotas, la
    // racha de tres victorias, los finales perdidos) se puede dar, pasa adelante
    // del sorteo común con esta chance (dic 2026; con peso común salían en 0-3
    // de cada 100 temporadas).
    situacionalChance: 0.7,
    // La deriva del clima hacia 55: un punto por semana, y más cuando está
    // muy arriba (el grupo hay que alimentarlo; a 99 no se queda solo).
    climateGravityOver70: 2,
    climateGravityOver85: 3,
  },

  matchEffects: {
    winMotivation: 5,
    lossMotivation: -5,
    // Techo blando del ánimo: ganar seguido ya no clava a todos en 99. El
    // empujón positivo rinde menos cuanto más arriba está la motivación
    // (factor = (100 − motivación) / span, nunca menos que minFactor).
    // Las derrotas pegan completas: la mala racha no tiene amortiguador.
    moraleSoftcapSpan: 45,
    moraleSoftcapMinFactor: 0.5,
    winSportPrestige: 3,
    lossSportPrestige: -2,
    upsetWinBonus: 3, // extra por ganarle a un rival más fuerte
    // El margen y la épica pesan en el ánimo:
    closeWinMotivation: 4, // ganada por 3 o menos: alegría con el corazón en la boca
    blowoutWinMotivation: 7, // paliza a favor (15+): el grupo sale volando
    closeLossMotivation: -3, // perdida por 3 o menos: dolió, pero se compitió
    blowoutLossMotivation: -8, // paliza en contra (15+): golpe de verdad
    blowoutMargin: 15,
    clutchMargin: 3, // definido por esto o menos = "en la hora"
    clutchConfidence: 4, // confianza extra a los que cerraron el partido ganado en la hora
    comebackDeficit: 15, // ir tanto abajo y ganarla = remontada consumada (P0-15, Gabi: "9 abajo no es una remontada")
    shortHandedSquad: 7, // convocados ≤ esto = jugar "con lo justo"
    shortHandedWinMotivation: 9, // la gesta: ganar siendo 7 o menos
    shortHandedLossMotivation: -2, // con 7 nadie puede reprochar nada
    benchedMotivationHit: -6, // protagonistas sin titularidad
    rotationMotivationHit: -3, // esperaban ser titulares y solo rotaron
    subMinutesBoost: 2, // suplentes contentos por sumar minutos
    mvpConfidence: 10,
  },

  actions: {
    maxPerWeek: 2,
    training: {
      cost: 30,
      physical: 4,
      injuryChance: 0.08,
      lowCommitmentThreshold: 45, // debajo de esto pueden faltar
      skipChanceLowCommitment: 0.3,
      skipChanceInformal: 0.35, // talentoso_informal falta aunque tenga compromiso
      youngImproveChance: 0.3, // ≤25 años y compromiso ≥ 50
      primeImproveChance: 0.15, // 26-30 años y compromiso ≥ 70
    },
    asado: {
      cost: 110,
      climate: 12,
      // Techo blando del clima (sep 2026): la mesa llena rinde menos cuanto más
      // alto está el ambiente, como la alegría con el ánimo. Sin esto, un asado
      // por semana clavaba el clima en 90+ en un tercio de las temporadas
      // (medido con `conAsado` en el harness).
      climateSoftcapSpan: 40,
      climateSoftcapMinFactor: 0.25,
      socialPrestige: 4,
      rainChance: 0.15,
      // Umbrales de respuesta a la convocatoria (score 0-1 por jugador).
      rsvpYes: 0.62,
      rsvpMaybe: 0.4,
      // La vida no mira el ánimo: prob. de que a un jugador directamente no le dé el calendario.
      noPuedeChance: 0.13,
    },
    // La rifa con historia: el barrio compra la primera con ganas; otra
    // enseguida rinde menos (fatigaFactor) y una tercera seguida, cansa.
    raffle: { cost: 30, incomeMin: 30, incomeMax: 170, fatigaSemanas: 4, fatigaFactor: 0.6 },
    sponsorSearch: { baseChance: 0.35, prestigeFactor: 0.005 },
    talk: { motivationBoost: 14, failChance: 0.12 },
    // Sentar a los dos que no se bancan (sep 2026, decidido por Gabi): la
    // misma chance que la mediación de la discusión del vestuario (45% más
    // la organización del club, hasta 95%). Si sale bien, lo vivido entre
    // los dos sube hasta que el roce deje de serlo (afinidad por encima del
    // umbral más este margen, con un techo propio por encima del ±12 de la
    // vida del club); si sale mal, baja y alguno se pudre.
    mediate: { baseChance: 0.45, margenSobreRoce: 4, minBonus: 6, capBonus: 30, failPairHit: -3, climateGain: 4, climateHit: -3 },
    collectFees: { motivationHit: -4 },
    scholarship: { motivationBoost: 12, climateHit: -5 },
    jerseys: { cost: 200, socialPrestige: 6, organization: 8, motivation: 3 },
    rest: { physical: 10, motivation: 2 },
    recruit: { cost: 70, failChance: 0.3 },
  },

  prestige: {
    min: 0,
    max: 100,
  },

  // Suspensiones por acumulación de faltas técnicas.
  suspension: {
    techsForSuspension: 3,
    // 2 = se pierde exactamente la próxima fecha (el contador baja al avanzar la semana).
    weeks: 2,
  },

  progression: {
    // Con esta cantidad de entrenamientos en la temporada, la evolución
    // de verano mejora: los jóvenes crecen más y los veteranos casi no caen.
    trainingsToCount: 3,
  },

  // Expansión del club: un segundo equipo inscripto en otra liga (etapa 6).
  expansion: {
    inscriptionFee: 250, // por temporada, se paga al anotarse
    weeklyUpkeep: 70, // cancha y árbitros del segundo equipo
    canteenIncome: 30, // la cantina del partido deja algo
    minPlayers: 8, // fichas mínimas para inscribir el equipo
    playWear: 2, // desgaste físico semanal de los que jugaron
    benchMotivation: 3, // los relegados del primero se enchufan jugando acá
    starterMotivation: 1, // a los titulares del primero les suma poco
    injuryChance: 0.04, // riesgo semanal de que alguien se rompa en ese torneo
    socialPrestigeOnRegister: 3, // el barrio ve al club crecer
    topFinishPrestige: 4, // terminar en el podio suma prestigio deportivo
  },

  // El mundo (planteles rivales persistentes, 3ª pasada).
  world: {
    // Recentra el multiplicador de convocatoria rival (rollRivalMatchday).
    // Los planteles con arquetipos son más parejos que los de la ruleta vieja:
    // perder gente los degrada menos y el mod promedio subió de 0.959 a 0.970
    // — un +1.1% de fuerza rival en TODOS los partidos que bajaba el piso de
    // victorias sin que nadie lo decidiera. Esto lo devuelve a la media con la
    // que se calibró el balance. Medido con scripts en `npm run sim`.
    rivalModRecenter: 0.989,
    // Tanteo de los partidos entre rivales que no se juegan (fechas, copas):
    // ganador entre `winScore` y margen entre `margin`. Calibrado contra los
    // partidos que juega el motor (dic 2026, 256 partidos en 25 temporadas:
    // ganador 69,8 de media, p10 64 y p90 75; margen 7,8). Antes salían de
    // 62-88 (66-92 en las copas) con margen 2-20: ganador 76 y semifinales
    // de 91-84, y la tabla desempata por diferencia y por tantos a favor.
    rivalWinScore: [61, 78] as const,
    rivalMargin: [1, 15] as const,
  },

  preseason: {
    weeks: 4,
    gestionesPerWeek: 3, // contactos/charlas por semana
    minPlayers: 8, // mínimo para inscribir al equipo
    // La lectura del cierre ("el quinteto tiene nivel para pelear arriba"): el
    // promedio visible de los cinco mejores se lee contra la fuerza de los
    // rivales de la divisional, que va en otra escala. Medido (dic 2026, 40
    // temporadas): el plantel de arranque promedia ~73 y rinde como un rival
    // de 62 (termina a mitad de tabla). Ver design/BALANCE.md.
    quintetoVsRival: 11,
    marketSize: 16, // fichables visibles por pretemporada
    weeklyUpkeep: 40, // mantenimiento del club por semana de pretemporada
    eventChance: 0.75,
    emergencyPrestigeHit: 4, // por recurrir a jugadores de emergencia
    bailoutSocialHit: 6, // aporte extraordinario de la comisión
    bailoutSportHit: 3,
    lateInscriptionFee: 60, // recargo por no elegir liga: te anotan a último momento
    lateInscriptionPrestigeHit: 3, // y el barrio se entera de las corridas
    plazaPrestigeHit: 6, // bajarse a la plaza: el prestigio deportivo lo siente
    fiadoSocialHit: 2, // pedir fiado se comenta, pero mucho menos que la gorra de antes
  },

  // Modo Carrera: el club desde cero (T3 del diagnóstico de septiembre). No
  // tenés equipo, tenés amigos: una libreta de contactos en vez de un mercado,
  // y fichar es pedir un favor. Necesitás 8 en 4 semanas o no hay temporada.
  carrera: {
    startingMoney: 200, // lo que se junta entre amigos: no alcanza para la ficha ($300) sin fiado o sin ir a la plaza
    sportPrestige: 25, // nadie te conoce
    socialPrestige: 35,
    contactosMin: 6, // la libreta del arranque
    contactosMax: 8,
    abreMin: 1, // contactos que abre cada firmado (bola de nieve)
    abreMax: 3,
    favorBase: 0.5, // prob. de que un contacto (no íntimo) diga que sí sin nadie más confirmado
    favorPorConfirmado: 0.07, // "¿y quién más va?": cada confirmado suma
    favorAmigoDentro: 0.25, // si el que lo trajo ya firmó
    favorMax: 0.95,
    dudasMax: 2, // a la segunda negativa, no insiste más
    // El galpón del barrio (dic 2026, decidido por delegación de Gabi): en su primera
    // temporada el club recién fundado no alquila la cancha de la liga sino un
    // galpón del barrio, más barato. Con $165 (la de todos) se retiraban por
    // caja el 81% sin gestión y el 10% con rifa y sponsor (sim:carrera); desde
    // la T2, cancha normal. Ver design/BALANCE.md.
    canchaPrimeraTemporada: 120,
  },

  // Fiado de la inscripción: solo tu liga de siempre te lo da (te conocen).
  debt: {
    missPrestigeHit: 2, // prestigio social por semana con la cuota del fiado impaga
    weeksForSanction: 3, // a la 3ª semana impaga seguida, la liga no te habilita la fecha
  },

  // Momentos del mundo: la ciudad también juega (la Selección, el paro, el
  // finde largo). Golpean la convocatoria de LOS DOS equipos sin mirar el
  // compromiso de nadie, y se anuncian al arrancar la semana.
  moments: {
    chance: 0.35, // prob. semanal de que haya un momento (solo fase regular)
    maxExtraOut: 3, // tope de bajas TUYAS extra por el momento (además de las normales)
    rivalMaxExtraOut: 3, // tope de bajas extra del rival: espejo del tuyo, parejo
    // El rival pierde fuerza con CUALQUIER baja de su top-8; vos tapás con el
    // banco. Sin este factor, los momentos te regalaban ~2 puntos de winrate
    // (medido con npm run sim, 120 temporadas).
    rivalChanceFactor: 0.7,
  },

  // Cuándo se larga la lista: 2 días antes (con margen para gestionar, pero
  // el día del partido alguno más se puede caer) o sobre la hora (lo que ves
  // es definitivo y los excuseros no llegan a bajarse, pero sin gestiones).
  callUpTiming: {
    lateDropChance: 0.04, // prob. por confirmado de caerse a último momento (lista temprana)
    lateDropMax: 2,
    lateExcuseRelief: 0.55, // lista sobre la hora: las excusas flojas se achican (×)
  },

  // La previa que se pica: mensajes entre clubes y la apuesta del asado.
  banter: {
    chance: 0.55, // prob. semanal de que la previa se pique
    betChance: 0.16, // prob. de que el delegado rival apueste un asado
    betRivalryBonus: 0.2, // con rivalidad encima, la apuesta aparece mucho más
    betStake: 60, // lo que sale el asado si la apuesta se pierde
  },

  // La Liga de la Plaza: gratis en la caja, cara en todo lo demás.
  plaza: {
    weeklyPrestigeMelt: 1, // prestigio deportivo que se derrite por semana ahí
    meltFloor: 22, // hasta dónde puede caer por este goteo
    meltNewsEvery: 3, // cada tantas semanas, el barrio lo comenta
    ambitionChance: 0.25, // prob. semanal de que un ambicioso se caliente por el nivel
    ambitionMinTech: 58, // técnica desde la que un ambicioso siente que se desperdicia
    figureRep: 60, // reputación deportiva desde la que un fichable "es figura" y no te atiende
  },

  // Tope de fichas del plantel (P0-04 / D-05): lo respetan Reclutar, el
  // mercado de la pretemporada y la libreta de la Carrera (ver plantel.ts).
  topePlantel: 15,
} as const;

/**
 * Acota a un rango y **redondea a entero**.
 *
 * Los atributos 0-100 (físico, motivación, compromiso, moral) son enteros: nadie
 * tiene 77,96 de físico. Pero varias fuentes de cambio son fraccionarias
 * (`rng.range()`, el desgaste por minutos jugados, los multiplicadores de
 * balance), y sin redondear el error se acumula semana a semana hasta que el
 * estado guardado tiene basura de punto flotante: `77.96101502049714`,
 * `90.60000000000001`. Eso salía impreso en la planilla.
 *
 * Se redondea acá, en el único lugar por donde pasan todas las escrituras, y no
 * en la UI: si se arregla solo al mostrar, el estado sigue derivando y el próximo
 * lugar que lea el número sin formatear vuelve a mostrar el desastre.
 */
export function clamp(value: number, min = 0, max = 100): number {
  return Math.round(Math.max(min, Math.min(max, value)));
}

export function clampMoney(value: number): number {
  return Math.round(value);
}
