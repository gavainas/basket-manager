import { describe, expect, it } from 'vitest';
import { getAction } from '../src/game/actions';
import { BALANCE } from '../src/game/balance';
import { applyWeeklyEconomy, projectedWeekClose, textoMorosoPaga, weeklyEstimate } from '../src/game/economy';
import { computeSeasonEvaluation } from '../src/game/evaluation';
import { hireCoach } from '../src/game/coach';
import { multaConSeisDeLaFecha, presentesEnLaPlanilla } from '../src/game/match';
import { watchItems } from '../src/ui/watch';
import { cajaAlFinDeLaFase, cajaNetaAlFinDeLaFase, objectiveProgress, objectiveStatus } from '../src/game/objectives';
import { closingRisks } from '../src/ui/PreseasonView';
import { Rng } from '../src/game/rng';
import { condicionCumplida, loQuePideParaRenovar, renovacionAlAlcance, SPONSORS } from '../src/game/sponsors';
import { createNewGame } from '../src/game/week';
import type { GameState, SponsorContract } from '../src/game/types';
import { jugarFecha, jugarTemporada, partidaNueva, paso, resolverEventos } from './jugar';

/** Busca sponsor hasta conseguirlo (el azar dice que sí en alguna semana). */
function conSponsor(seed: number): GameState {
  let s = partidaNueva(seed);
  for (let i = 0; i < 6 && !s.sponsor; i++) {
    s = resolverEventos(s);
    s = paso(s, { type: 'TOGGLE_ACTION', id: 'sponsor' });
    s = jugarFecha(s);
  }
  return s;
}

describe('el aviso de la caja mira cómo cierra la semana, no la caja contra los gastos fijos', () => {
  const base = partidaNueva(11);
  const conCaja = (money: number, extra: Partial<GameState> = {}): GameState => ({ ...base, ...extra, club: { ...base.club, money } });
  const becados = (s: GameState): GameState => ({ ...s, players: s.players.map((p) => ({ ...p, feeStatus: 'beca_total' as const })) });
  // El aviso lleva a La semana (tile 'lista'), donde están la rifa, el sponsor y la gorra.
  const avisoCaja = (s: GameState) => watchItems(s).find((i) => i.kind === 'plata' && i.tile === 'lista');

  it('la cuenta del cierre es la de Finanzas sumada a la caja, y cuenta el sueldo del DT', () => {
    const s = conCaja(200);
    const est = weeklyEstimate(s);
    const neto = est.income.reduce((t, i) => t + i.amount, 0) + est.expenses.reduce((t, e) => t + e.amount, 0);
    expect(projectedWeekClose(s).close).toBe(200 + neto);
    const pago = s.coachMarket.find((c) => c.weeklyWage > 0)!;
    const conDT = hireCoach(conCaja(500), pago.id);
    expect(conDT.coach?.id).toBe(pago.id);
    expect(weeklyEstimate(conDT).expenses.some((e) => e.concept.startsWith('Sueldo del DT'))).toBe(true);
    expect(projectedWeekClose(conDT).close).toBe(projectedWeekClose({ ...conDT, coach: null }).close - pago.weeklyWage);
  });

  it('con la caja por debajo de los gastos fijos pero las cuotas cubriendo, no hay aviso', () => {
    // El caso de la partida jugada: $200 en caja, $255 de cuotas, $245 de gastos.
    const s = conCaja(200);
    expect(s.club.money).toBeLessThan(BALANCE.economy.courtRentWeekly + BALANCE.economy.refereeWeekly);
    expect(projectedWeekClose(s).close).toBeGreaterThanOrEqual(BALANCE.economy.mishapMax);
    expect(avisoCaja(s)).toBeUndefined();
  });

  it('avisa en rojo si la semana cierra en rojo, y en amarillo si cierra tan justa que un imprevisto la hunde', () => {
    const gastos = BALANCE.economy.courtRentWeekly + BALANCE.economy.refereeWeekly;
    const rojo = becados(conCaja(gastos - 10));
    expect(projectedWeekClose(rojo).close).toBe(-10);
    expect(avisoCaja(rojo)?.cls).toBe('bad');
    expect(avisoCaja(rojo)?.text).toContain('cierra en rojo');
    const justa = becados(conCaja(gastos + 30));
    expect(avisoCaja(justa)?.cls).toBe('warn');
    expect(avisoCaja(justa)?.text).toContain('$30');
    const holgada = becados(conCaja(gastos + BALANCE.economy.mishapMax + 50));
    expect(avisoCaja(holgada)).toBeUndefined();
  });
});

describe('la economía con arco (sep 2026)', () => {
  it('buscar sponsor firma un contrato con condiciones, que paga por semana y se ve en la estimación', () => {
    const s = conSponsor(11);
    expect(s.sponsor).toBeTruthy();
    const c = s.sponsor!;
    expect(SPONSORS.some((d) => d.id === c.id)).toBe(true);
    expect(c.weekly).toBeGreaterThan(0);
    expect(s.sponsorWeeks).toBe(c.weeksLeft);
    expect(s.ledger.some((e) => e.concept.startsWith('Aporte de ') && e.amount === c.weekly)).toBe(true);
    expect(s.news.some((n) => /auspicia al club/.test(n.text) && /Pide /.test(n.text))).toBe(true);
    // No se puede buscar otro mientras hay uno.
    expect(getAction('sponsor').available(s).ok).toBe(false);
  });

  it('el contrato renueva si cumplís y sube el aporte; si no cumplís, se va y lo dice', () => {
    const base = partidaNueva(11);
    const contrato = (extra: Partial<SponsorContract>): SponsorContract => ({
      id: 'gimnasio',
      name: 'El gimnasio de la avenida',
      weekly: 60,
      weeksLeft: 1,
      weeksTotal: 6,
      condicion: 'ganar',
      meta: 3,
      progreso: 3,
      renovaciones: 0,
      ...extra,
    });
    const cumple: GameState = structuredClone({ ...base, sponsor: contrato({}), sponsorWeeks: 1, lastMatch: null });
    applyWeeklyEconomy(cumple, new Rng(1));
    expect(cumple.sponsor!.renovaciones).toBe(1);
    expect(cumple.sponsor!.weekly).toBe(60 + BALANCE.economy.sponsorRenewBonus);
    expect(cumple.sponsor!.weeksLeft).toBe(6);
    expect(cumple.sponsorWeeks).toBe(6);
    expect(cumple.news.some((n) => /renovó/.test(n.text))).toBe(true);

    const falla: GameState = structuredClone({ ...base, sponsor: contrato({ progreso: 1 }), sponsorWeeks: 1, lastMatch: null });
    applyWeeklyEconomy(falla, new Rng(1));
    expect(falla.sponsor).toBeNull();
    expect(falla.sponsorWeeks).toBe(0);
    expect(falla.news.some((n) => /no renovó: pedía ganar 3/.test(n.text))).toBe(true);
  });

  it('una paliza corta en el acto el contrato del que no quiere papelones', () => {
    const base = partidaNueva(11);
    const s: GameState = structuredClone({
      ...base,
      sponsor: { id: 'ferreteria', name: 'La ferretería de Don Aldo', weekly: 80, weeksLeft: 4, weeksTotal: 5, condicion: 'sin_papelon' as const, meta: 20, progreso: 0, renovaciones: 0 },
      sponsorWeeks: 4,
      lastMatch: { ...base.history[0], week: 1, rivalId: 'r1', rivalName: 'X', scoreFor: 40, scoreAgainst: 70, won: false, forfeit: false } as GameState['lastMatch'],
    });
    applyWeeklyEconomy(s, new Rng(1));
    expect(s.sponsor).toBeNull();
    expect(s.news.some((n) => /cortó el contrato después de la paliza/.test(n.text))).toBe(true);
  });

  it('las condiciones se miden con lo que el club es hoy', () => {
    const s = partidaNueva(11);
    const c = (condicion: SponsorContract['condicion'], meta: number, progreso = 0): SponsorContract => ({
      id: 'x', name: 'x', weekly: 1, weeksLeft: 1, weeksTotal: 1, condicion, meta, progreso, renovaciones: 0,
    });
    expect(condicionCumplida(s, c('ganar', 2, 1))).toBe(false);
    expect(condicionCumplida(s, c('ganar', 2, 2))).toBe(true);
    expect(condicionCumplida(s, c('publico', s.club.socialPrestige))).toBe(true);
    expect(condicionCumplida(s, c('publico', s.club.socialPrestige + 1))).toBe(false);
    expect(condicionCumplida(s, c('cuotas', 0))).toBe(true);
    expect(condicionCumplida(s, c('cuotas', 101))).toBe(false);
  });

  it('la rifa rinde menos si le vendés otra al barrio enseguida', () => {
    let rindioMenos = 0;
    for (let seed = 1; seed <= 8; seed++) {
      let s = resolverEventos(partidaNueva(seed));
      s = { ...s, club: { ...s.club, organization: 80, money: 800 } };
      s = paso(s, { type: 'TOGGLE_ACTION', id: 'raffle' });
      s = jugarFecha(s);
      const rifas1 = s.ledger.filter((e) => /Recaudación de la rifa/.test(e.concept));
      expect(rifas1).toHaveLength(1);
      expect(s.ultimaRifa).toBe(1);
      s = resolverEventos(s);
      s = { ...s, club: { ...s.club, organization: 80, money: 800 } };
      s = paso(s, { type: 'TOGGLE_ACTION', id: 'raffle' });
      s = jugarFecha(s);
      const rifas2 = s.ledger.filter((e) => /Recaudación de la rifa/.test(e.concept));
      expect(rifas2).toHaveLength(2);
      if (rifas2[1].amount < rifas2[0].amount) rindioMenos += 1;
    }
    // Con el factor de fatiga (0,6) la segunda rinde menos casi siempre; el azar del monto puede ganarle alguna vez.
    expect(rindioMenos).toBeGreaterThanOrEqual(5);
  });

  it('el moroso se pone al día solo a veces, y el imprevisto sin caja se arregla con alambre', () => {
    const base = partidaNueva(11);
    const moroso = base.players.find((p) => !p.leftClub && p.feeStatus === 'pagada')!;
    let pago = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s: GameState = structuredClone(base);
      const p = s.players.find((x) => x.id === moroso.id)!;
      p.feeStatus = 'pendiente';
      p.weeksUnpaid = 3;
      applyWeeklyEconomy(s, new Rng(seed));
      const pagoEl = s.ledger.find((e) => e.concept.startsWith(p.name) && e.amount > 0);
      if (pagoEl) {
        pago += 1;
        // Dic 2026 (decidido por delegación de Gabi): lo que no paga lo sigue debiendo. Pone
        // una de las atrasadas y la de la semana; le quedan dos.
        expect(pagoEl.amount).toBe(BALANCE.economy.feeWeekly * (BALANCE.economy.morosoPagaMaxSemanas + 1));
        expect(pagoEl.concept).toBe(`${p.name} empezó a ponerse al día: pagó la cuota de la semana y una de las 3 que debía (le quedan 2)`);
        const despues = s.players.find((x) => x.id === moroso.id)!;
        expect(despues.feeStatus).toBe('pendiente');
        expect(despues.weeksUnpaid).toBe(2);
      }
    }
    expect(pago).toBeGreaterThan(0);
    expect(pago).toBeLessThan(60);
    // El que debía una sola semana sí se pone al día de verdad.
    expect(textoMorosoPaga('Juan', 1, 1)).toBe('Juan se puso al día con la cuota');
    expect(textoMorosoPaga('Juan', 1, 2, true)).toBe('Juan sigue poniéndose al día: pagó la cuota de la semana y una de las 2 que debía (le queda una)');

    // Sin caja, el imprevisto no quiebra al club: cuesta organización.
    let alambres = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s: GameState = structuredClone(base);
      s.club.money = 20;
      const org = s.club.organization;
      applyWeeklyEconomy(s, new Rng(seed));
      if (s.news.some((n) => /se arregló con alambre/.test(n.text))) {
        alambres += 1;
        expect(s.club.organization).toBeLessThan(org);
        // El imprevisto no pasó por la caja: ningún gasto que no sea de los fijos.
        const fijos = /Alquiler|Árbitros|Sueldo|Cuota del fiado/;
        const nuevos = s.ledger.slice(base.ledger.length);
        expect(nuevos.filter((e) => e.amount < 0 && !fijos.test(e.concept))).toHaveLength(0);
      }
    }
    expect(alambres).toBeGreaterThan(0);
  });

  it('la dificultad también es de caja: Fácil arranca con colchón, Difícil más corto', () => {
    const facil = createNewGame(3, 'facil');
    const medio = createNewGame(3, 'medio');
    const dificil = createNewGame(3, 'dificil');
    expect(facil.club.money).toBe(medio.club.money + BALANCE.absenceDifficulty.facil.cajaExtra);
    expect(dificil.club.money).toBe(medio.club.money + BALANCE.absenceDifficulty.dificil.cajaExtra);
    expect(facil.startingMoney).toBe(facil.club.money);
  });
});

describe('la quiebra en dos pasos (sep 2026, decidido por Gabi): el primer rojo es un aviso de la comisión', () => {
  const gastos = BALANCE.economy.courtRentWeekly + BALANCE.economy.refereeWeekly;
  /** Una partida en la planificación con el plantel becado (sin cuotas), sin sponsor y con la caja dada: la semana cierra en caja − gastos. */
  const conCaja = (s: GameState, money: number): GameState => ({
    ...s,
    club: { ...s.club, money },
    players: s.players.map((p) => ({ ...p, feeStatus: 'beca_total' as const })),
    sponsor: null,
    sponsorWeeks: 0,
    inscriptionDebt: null,
    pendingEvent: null,
  });

  it('el primer cierre en rojo no termina la partida: la comisión avisa y la semana sigue', () => {
    const s = conCaja(partidaNueva(21), 0);
    expect(projectedWeekClose(s).close).toBe(-gastos);
    const tras1 = jugarFecha(s);
    expect(tras1.phase).toBe('planning');
    expect(tras1.club.money).toBeLessThan(0);
    expect(tras1.semanasEnRojo).toBe(1);
    expect(tras1.gameOverReason).toBeNull();
    expect(tras1.news.some((n) => n.tone === 'bad' && /la comisión te citó/.test(n.text))).toBe(true);
    expect(tras1.clubTimeline.some((e) => /La comisión avisó/.test(e.text))).toBe(true);
  });

  it('el segundo rojo seguido sí es la quiebra, con el aviso en el motivo', () => {
    const tras1 = jugarFecha(conCaja(partidaNueva(21), 0));
    const tras2 = jugarFecha(conCaja(tras1, tras1.club.money));
    expect(tras2.phase).toBe('gameOver');
    expect(tras2.semanasEnRojo).toBe(2);
    expect(tras2.gameOverReason).toMatch(/dos semanas seguidas en rojo/);
    expect(tras2.gameOverReason).toMatch(/ya había avisado/);
    expect(tras2.clubTimeline.some((e) => e.kind === 'salida' && /después del aviso/.test(e.text))).toBe(true);
  });

  it('el cierre de una temporada cortada no dice que el resultado deportivo fue excelente', () => {
    // Antes: quebrar en la fecha 2 ganando las dos leía "Resultado deportivo:
    // Excelente (2 ganados, 0 perdidos. Posición final: 1° de 10)".
    const tras1 = jugarFecha(conCaja(partidaNueva(21), 0));
    const tras2 = jugarFecha(conCaja(tras1, tras1.club.money));
    expect(tras2.phase).toBe('gameOver');
    // Lo peor que puede pasar en la tabla no cambia el veredicto: se fuerza el 2-0.
    const invicto: GameState = {
      ...tras2,
      standings: tras2.standings.map((r) => (r.teamId === 'club' ? { ...r, wins: 2, losses: 0 } : r)),
    };
    const ev = computeSeasonEvaluation(invicto);
    const deportivo = ev.dimensions.find((d) => d.key === 'sport')!;
    expect(deportivo.grade).toBe('Mala');
    expect(deportivo.detail).toMatch(/^El club se retiró de la liga después de 2 partidos: 2 ganados, 0 perdidos, e iba \d+° de \d+\.$/);
    expect(deportivo.detail).not.toMatch(/Posición final/);
    expect(ev.outcomeTitle).toBe('Fracaso financiero');
  });

  it('una semana en positivo borra el aviso: hay que cerrar dos seguidas en rojo, no dos en total', () => {
    const tras1 = jugarFecha(conCaja(partidaNueva(21), 0));
    // Entró plata (una rifa, un sponsor): la semana cierra holgada.
    const tras2 = jugarFecha(conCaja(tras1, 1000));
    expect(tras2.phase).toBe('planning');
    expect(tras2.semanasEnRojo).toBe(0);
    expect(tras2.news.some((n) => n.tone === 'good' && /volvió al positivo/.test(n.text))).toBe(true);
    // Y otro rojo después vuelve a ser el primero: aviso, no quiebra.
    const tras3 = jugarFecha(conCaja(tras2, 0));
    expect(tras3.phase).toBe('planning');
    expect(tras3.semanasEnRojo).toBe(1);
  });

  it('el aviso y la quiebra se anotan en la semana que cerró, la misma que sus movimientos en Finanzas', () => {
    // La semana 1 cierra en rojo: el aviso es de la semana 1 (antes decía 2:
    // se anotaba con la semana ya avanzada), igual que la cancha de esa semana.
    const tras1 = jugarFecha(conCaja(partidaNueva(21), 0));
    const aviso = tras1.clubTimeline.find((e) => /La comisión avisó/.test(e.text));
    expect(aviso?.week).toBe(1);
    expect(tras1.news.find((n) => /la comisión te citó/.test(n.text))?.week).toBe(1);
    expect(tras1.ledger.filter((e) => e.concept === 'Alquiler de cancha').at(-1)?.week).toBe(1);
    const tras2 = jugarFecha(conCaja(tras1, tras1.club.money));
    expect(tras2.phase).toBe('gameOver');
    expect(tras2.clubTimeline.find((e) => e.kind === 'salida')?.week).toBe(2);
  });

  it('el rojo de las semifinales se anota en las semifinales, no en la última fecha de la liga', () => {
    // La primera semilla en la que el club juega la fase regular entera y clasifica a las semis.
    let s = partidaNueva(1);
    for (let seed = 1; seed <= 40; seed++) {
      s = partidaNueva(seed);
      while (s.phase === 'planning' && s.week <= s.seasonLength) s = jugarFecha(s);
      if (s.phase === 'planning' && s.playoffs?.qualified) break;
    }
    expect(s.phase).toBe('planning');
    expect(s.week).toBe(s.seasonLength + 1);
    const tras = jugarFecha(conCaja(s, 0));
    // El último aviso (puede haber uno anterior de la fase regular).
    const aviso = tras.clubTimeline.filter((e) => /La comisión avisó/.test(e.text)).at(-1);
    // Antes se clampeaba a la fase regular ("Sem 9") y quedaba delante del
    // resultado de la semifinal en la historia.
    expect(aviso?.week).toBe(s.seasonLength + 1);
    expect(tras.news.find((n) => /la comisión te citó/.test(n.text))?.week).toBe(s.seasonLength + 1);
  });

  it('las partidas guardadas antes de la regla arrancan sin aviso', () => {
    const s = conCaja(partidaNueva(21), 0);
    delete (s as Partial<GameState>).semanasEnRojo;
    expect(jugarFecha(s).phase).toBe('planning');
  });

  it('el radar distingue el primer rojo (la comisión cita) del segundo (el club se retira)', () => {
    const aviso = (s: GameState) => watchItems(s).find((i) => i.kind === 'plata' && i.tile === 'lista');
    const primero = conCaja(partidaNueva(21), 0);
    expect(aviso(primero)?.cls).toBe('bad');
    expect(aviso(primero)?.text).toMatch(/la comisión te cita/);
    expect(aviso(primero)?.text).not.toMatch(/ya avisó/);
    const avisada: GameState = { ...primero, semanasEnRojo: 1 };
    expect(aviso(avisada)?.cls).toBe('bad');
    expect(aviso(avisada)?.text).toMatch(/La comisión ya avisó/);
    expect(aviso(avisada)?.text).toMatch(/sí o sí/);
    // Con el aviso dado pero la semana cerrando holgada: queda en amarillo y dice que el aviso se olvida.
    const despejada: GameState = { ...conCaja(partidaNueva(21), gastos + 500), semanasEnRojo: 1 };
    expect(aviso(despejada)?.cls).toBe('warn');
    expect(aviso(despejada)?.text).toMatch(/queda en el olvido/);
    // Justa después del aviso: un imprevisto la hunde, y ahí sí es la quiebra.
    const justa: GameState = { ...conCaja(partidaNueva(21), gastos + 20), semanasEnRojo: 1 };
    expect(aviso(justa)?.cls).toBe('bad');
    expect(aviso(justa)?.text).toMatch(/otra vez en rojo/);
  });
});

describe('la proyección de la caja cuenta el segundo equipo (sep 2026, de inscribirlo por la interfaz)', () => {
  it('Finanzas y el radar descuentan lo que el segundo equipo cuesta por semana, igual que el motor', () => {
    // Antes Finanzas decía "+$100" con el equipo costando $40 por semana, y el
    // radar calculaba el rojo con la misma cuenta corta.
    const base = partidaNueva(21);
    const sin: GameState = { ...base, club: { ...base.club, money: 1000 } };
    const con = paso(sin, { type: 'REGISTER_SECOND_TEAM', leagueId: 'lg_montevideo', playerIds: sin.players.map((p) => p.id) });
    expect(con.secondTeam).toBeTruthy();
    const E = BALANCE.expansion;
    const neto = E.weeklyUpkeep - E.canteenIncome;
    expect(weeklyEstimate(con).expenses.some((e) => e.concept.startsWith('Segundo equipo'))).toBe(true);
    expect(projectedWeekClose(con).close).toBe(projectedWeekClose(sin).close - E.inscriptionFee - neto);
    // Y el cobro real de la semana coincide con la proyección (sin imprevistos: la caja sobra).
    const proyectado = projectedWeekClose(con).close;
    const real = jugarFecha(con);
    const cobrado = real.ledger.filter((e) => e.week === con.week && /Segundo equipo: cancha/.test(e.concept));
    expect(cobrado).toHaveLength(1);
    expect(cobrado[0].amount).toBe(-neto);
    // Con el torneo terminado no se cobra más, y la estimación tampoco lo cuenta.
    const terminado: GameState = { ...con, secondTeam: { ...con.secondTeam!, finished: true } };
    expect(weeklyEstimate(terminado).expenses.some((e) => e.concept.startsWith('Segundo equipo'))).toBe(false);
    expect(proyectado).toBeLessThan(projectedWeekClose(terminado).close);
  });
});

describe('el fiado chico no se devuelve "en cuotas de $80" (dic 2026)', () => {
  it('lo fiado por debajo de una cuota se devuelve entero; por encima, en cuotas', async () => {
    const { textoDelFiado } = await import('../src/game/preseason');
    const { BALANCE } = await import('../src/game/balance');
    const cuota = BALANCE.economy.debtInstallment;
    expect(textoDelFiado(2)).toMatch(/te fió \$2: .*Se devuelve entero con la primera semana/);
    expect(textoDelFiado(2)).not.toMatch(/cuotas de/);
    expect(textoDelFiado(cuota)).toMatch(/Se devuelve entero/);
    expect(textoDelFiado(cuota + 1)).toMatch(new RegExp(`cuotas de \\$${cuota} por semana`));
  });
});

describe('la proyección de la caja sigue la regla del fiado (sep 2026, de jugar una Carrera por la interfaz)', () => {
  it('la cuota del fiado entra en la cuenta sólo si la caja llega después de los gastos fijos, como en el cobro', () => {
    const base = partidaNueva(21);
    const fijos = BALANCE.economy.courtRentWeekly + BALANCE.economy.refereeWeekly;
    const conFiado = (money: number): GameState => ({
      ...base,
      club: { ...base.club, money },
      players: base.players.map((p) => ({ ...p, feeStatus: 'beca_total' as const })),
      sponsor: null,
      sponsorWeeks: 0,
      inscriptionDebt: { total: 300, remaining: 200, leagueName: 'Liga Universitaria', missedWeeks: 0 },
    });
    // Con $270 en caja y sin cuotas, quedan $25 después de la cancha: el fiado ($80) no se cobra.
    const justa = conFiado(fijos + 25);
    expect(projectedWeekClose(justa).close).toBe(25);
    expect(projectedWeekClose(justa).expenses).toBe(fijos);
    const real: GameState = structuredClone(justa);
    real.seed = 1;
    applyWeeklyEconomy(real, new Rng(1));
    // El cobro real coincide (salvo un imprevisto, que con $25 se arregla con alambre).
    expect(real.club.money).toBe(25);
    expect(real.inscriptionDebt!.missedWeeks).toBe(1);
    // Con caja para el fiado, se descuenta entero.
    const holgada = conFiado(fijos + 100);
    expect(projectedWeekClose(holgada).close).toBe(100 - BALANCE.economy.debtInstallment);
    expect(projectedWeekClose(holgada).expenses).toBe(fijos + BALANCE.economy.debtInstallment);
  });
});

describe('las acciones hacen lo que dicen (dic 2026)', () => {
  it('pasar la gorra cobra hasta tres semanas y lo que falta sigue anotado', () => {
    let parciales = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s: GameState = { ...partidaNueva(5), week: 6 };
      const p = s.players.find((x) => !x.leftClub)!;
      for (const x of s.players) if (x.id !== p.id) x.feeStatus = 'pagada';
      p.feeStatus = 'pendiente';
      p.weeksUnpaid = 6;
      p.commitment = 100; // paga casi seguro
      const caja = s.club.money;
      const texto = getAction('collect').apply(s, new Rng(seed));
      if (s.club.money === caja) continue;
      expect(s.club.money - caja).toBe(BALANCE.economy.feeWeekly * 3);
      expect(p.weeksUnpaid).toBe(3);
      expect(p.feeStatus).toBe('pendiente');
      expect(texto).toContain('todavía debe 3 semanas');
      parciales++;
    }
    expect(parciales).toBeGreaterThan(0);
  });

  it('entrenar y descansar la misma semana no se puede', () => {
    const s: GameState = { ...partidaNueva(5), actionsChosen: ['training'] };
    expect(getAction('rest').available(s).ok).toBe(false);
    expect(getAction('training').available({ ...s, actionsChosen: ['rest'] }).ok).toBe(false);
    expect(getAction('rest').available({ ...s, actionsChosen: [] }).ok).toBe(true);
  });
});

describe('el radar y Finanzas cuentan el fiado como lo cobra el motor (dic 2026)', () => {
  const conSancion = (week: number): GameState => {
    const s = partidaNueva(5);
    return {
      ...s,
      week,
      club: { ...s.club, money: 240 },
      inscriptionDebt: { total: 300, leagueName: 'Liga Universitaria', remaining: 300, missedWeeks: 3, sanctioned: false, sanctionPending: true },
    };
  };

  it('con la sanción encima, la proyección descuenta lo atrasado que la liga cobra antes del partido', () => {
    const s = conSancion(4);
    const sin = projectedWeekClose({ ...s, inscriptionDebt: { ...s.inscriptionDebt!, sanctionPending: false } });
    const con = projectedWeekClose(s);
    expect(con.close).toBeLessThanOrEqual(sin.close - 240 + BALANCE.economy.debtInstallment);
  });

  it('en playoffs no hay sanción del fiado, y el radar no la anuncia', () => {
    const s = conSancion(s0().seasonLength + 1);
    expect(watchItems(s).some((w) => /no te habilita la fecha por el fiado/.test(w.text))).toBe(false);
    expect(watchItems(conSancion(4)).some((w) => /no te habilita la fecha por el fiado/.test(w.text))).toBe(true);
  });
});

function s0(): GameState {
  return partidaNueva(5);
}

describe('el encargo de caja mira hacia dónde va la caja (dic 2026)', () => {
  it('no viene flojo si a este ritmo se llega, y sí si la caja se va achicando', async () => {
    const { objectiveStatus, objectiveProgress, cajaAlFinDeLaFase } = await import('../src/game/objectives');
    const s = partidaNueva(4);
    s.week = 3;
    s.inscriptionDebt = null as unknown as GameState['inscriptionDebt'];
    const neto = projectedWeekClose(s).close - s.club.money;
    const obj = { id: 'money', label: 'caja', target: 0 };
    // Con lo de hoy por debajo de la meta, pero alcanzándola a este ritmo.
    s.club.money = 300;
    const proy = cajaAlFinDeLaFase(s)!;
    expect(proy).toBe(300 + neto * (s.seasonLength - 2));
    expect(neto).toBeGreaterThan(0);
    obj.target = 300 + neto;
    expect(objectiveStatus(s, obj, false)).toBe('en_curso');
    expect(objectiveProgress(s, obj)).toContain('a este ritmo');
    // Con la meta pasada hoy pero cayendo cada semana, avisa.
    s.club.money = 1000;
    s.players.forEach((p) => (p.leftClub = p.leftClub || false));
    const conGasto: GameState = { ...s, coach: { ...(s.coach ?? ({} as GameState['coach'])), weeklyWage: 400 } as GameState['coach'] };
    obj.target = 900;
    expect(objectiveStatus(conGasto, obj, false)).toBe('en_riesgo');
    // Al cierre manda la caja real.
    expect(objectiveStatus(s, { ...obj, target: 900 }, true)).toBe('cumplido');
  });
});

describe('La semana descuenta lo ya elegido (dic 2026)', () => {
  it('la segunda acción que no entra con lo que queda no se puede elegir', () => {
    const casos: Array<[string, string, number]> = [
      ['training', 'asado', 120],
      ['asado', 'raffle', 115],
      ['jerseys', 'training', 210],
    ];
    for (const [a, b, caja] of casos) {
      let s = resolverEventos(partidaNueva(3));
      s.club.money = caja;
      s = paso(s, { type: 'TOGGLE_ACTION', id: a });
      s = paso(s, { type: 'TOGGLE_ACTION', id: b });
      expect(s.actionsChosen).toEqual([a]);
      s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      expect(s.actionsLog.some((l) => l.includes('ya no se pudo realizar'))).toBe(false);
      expect(s.club.money).toBe(caja - getAction(a).cost!);
    }
  });

  it('si las dos entran, se eligen las dos; las gratis no miran la caja', () => {
    let s = resolverEventos(partidaNueva(3));
    s.club.money = 140;
    s = paso(s, { type: 'TOGGLE_ACTION', id: 'training' });
    s = paso(s, { type: 'TOGGLE_ACTION', id: 'asado' });
    expect(s.actionsChosen).toEqual(['training', 'asado']);
    let t = resolverEventos(partidaNueva(3));
    t.club.money = 0;
    t = paso(t, { type: 'TOGGLE_ACTION', id: 'rest' });
    expect(t.actionsChosen).toEqual(['rest']);
  });
});

describe('la cuenta de la semana cuenta lo ya elegido (dic 2026)', () => {
  it('con el asado tildado, el cierre previsto baja $110 y coincide con la caja después de pasar lista', () => {
    let s = resolverEventos(partidaNueva(3));
    const sin = projectedWeekClose(s).close;
    s = paso(s, { type: 'TOGGLE_ACTION', id: 'asado' });
    const con = projectedWeekClose(s);
    expect(con.close).toBe(sin - getAction('asado').cost!);
    expect(weeklyEstimate(s).expenses.some((e) => e.concept.startsWith('Organizar asado'))).toBe(true);
    // Después de pasar lista el asado ya salió de la caja: no se cuenta dos veces.
    const despues = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    expect(weeklyEstimate(despues).expenses.some((e) => e.concept.startsWith('Organizar asado'))).toBe(false);
    expect(projectedWeekClose(despues).close).toBe(con.close);
  });
});

describe('el asado de la apuesta y la proyección del encargo (dic 2026, revisión del PR #57)', () => {
  it('el asado ganado en una apuesta no se bloquea por caja ni figura como gasto', () => {
    let s = resolverEventos(partidaNueva(3));
    s.club.money = 20;
    s.asadoBetPrize = { rivalName: 'Unión Vecinal' };
    s = paso(s, { type: 'TOGGLE_ACTION', id: 'asado' });
    expect(s.actionsChosen).toEqual(['asado']);
    expect(weeklyEstimate(s).expenses.some((e) => e.concept.startsWith('Organizar asado'))).toBe(false);
    // Con el asado gratis elegido, el entrenamiento de $30 no entra con $20, pero sí con $30.
    s = paso(s, { type: 'TOGGLE_ACTION', id: 'training' });
    expect(s.actionsChosen).toEqual(['asado']);
    s.club.money = 30;
    s = paso(s, { type: 'TOGGLE_ACTION', id: 'training' });
    expect(s.actionsChosen).toEqual(['asado', 'training']);
    const antes = s.club.money;
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    expect(s.actionsLog.some((l) => l.includes('ya no se pudo realizar'))).toBe(false);
    expect(s.actionsLog.some((l) => l.includes('Lo pagó Unión Vecinal'))).toBe(true);
    expect(s.club.money).toBe(antes - getAction('training').cost!);
  });

  it('una acción tildada se resta una vez de la caja al fin de la fase, no por cada semana que queda', async () => {
    const { cajaAlFinDeLaFase } = await import('../src/game/objectives');
    let s = resolverEventos(partidaNueva(3));
    s.club.money = 500;
    const sin = cajaAlFinDeLaFase(s)!;
    s = paso(s, { type: 'TOGGLE_ACTION', id: 'asado' });
    expect(s.seasonLength - s.week + 1).toBeGreaterThan(1);
    expect(cajaAlFinDeLaFase(s)).toBe(sin - getAction('asado').cost!);
  });
});

/**
 * "Becar a un jugador importante" elige a la figura aunque ya tenga media
 * beca: la acción decía "Sería para Seba Cardozo" mientras Finanzas lo
 * mostraba con "Beca parcial", como si se le ofreciera lo que ya tiene.
 */
describe('becar al que ya tiene media beca (dic 2026)', () => {
  it('la acción dice que pasa de media beca a beca total, y lo hace', () => {
    const s = partidaNueva(7);
    const accion = getAction('scholarship');
    const elegido = accion.objetivo!(s)!;
    const star = s.players.find((p) => !p.leftClub && elegido.includes(p.name))!;
    star.feeStatus = 'beca_parcial';
    expect(accion.objetivo!(s)).toBe(`Sería para ${star.name}: de media beca a beca total`);
    const texto = accion.apply(s, new Rng(1));
    expect(star.feeStatus).toBe('beca_total');
    expect(texto).toContain('pasa de media beca a beca total');
  });
});

describe('becar al que debe cuotas dice que se le perdonan (dic 2026)', () => {
  it('"Sería para Tato (debe 3 semanas: se le perdonan)", y el resultado lo repite', () => {
    const s = partidaNueva(7);
    const accion = getAction('scholarship');
    const elegido = accion.objetivo!(s)!;
    const star = s.players.find((p) => !p.leftClub && elegido.includes(p.name))!;
    star.feeStatus = 'pendiente';
    star.weeksUnpaid = 3;
    expect(accion.objetivo!(s)).toBe(`Sería para ${star.name} (debe 3 semanas: se le perdonan)`);
    const texto = accion.apply(s, new Rng(1));
    expect(star.weeksUnpaid).toBe(0);
    // Dic 2026: la beca dura la temporada (decidido por delegación de Gabi), y el texto lo dice.
    expect(texto).toContain('no paga cuota por esta temporada y se le perdonan las 3 semanas que debía, y está');
  });

  it('con una sola semana, en singular: "debe una semana: se le perdona"', () => {
    const s = partidaNueva(7);
    const accion = getAction('scholarship');
    const elegido = accion.objetivo!(s)!;
    const star = s.players.find((p) => !p.leftClub && elegido.includes(p.name))!;
    star.feeStatus = 'pendiente';
    star.weeksUnpaid = 1;
    expect(accion.objetivo!(s)).toBe(`Sería para ${star.name} (debe una semana: se le perdona)`);
  });
});

/**
 * La asamblea de delegados decía "Desde la fecha que viene, planilla con seis
 * es multa" y nunca se cobraba nada (dic 2026).
 */
describe('la multa por la planilla con seis (dic 2026)', () => {
  function conSeis(aprobada: boolean): GameState {
    let s = resolverEventos(partidaNueva(4));
    if (aprobada) s = { ...s, multaConSeis: s.seasonNumber };
    const activos = s.players.filter((p) => !p.leftClub);
    for (const p of activos.slice(6)) {
      p.status = 'lesionado';
      p.injuryWeeks = 3;
    }
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    s = paso(s, { type: 'AUTO_LINEUP' });
    return paso(s, { type: 'START_MATCH' });
  }
  it('si la asamblea la votó, jugar con seis o menos la cobra; si no, no', () => {
    const con = conSeis(true);
    const sin = conSeis(false);
    expect(con.phase).toBe('match');
    const multa = con.ledger.filter((l) => l.concept.startsWith('Multa de la liga: planilla con'));
    expect(multa).toHaveLength(1);
    expect(multa[0].amount).toBe(-BALANCE.economy.multaConSeis);
    expect(sin.ledger.some((l) => l.concept.startsWith('Multa de la liga: planilla con'))).toBe(false);
    expect(con.club.money).toBe(sin.club.money - BALANCE.economy.multaConSeis);
  });

  // Revisión del 20/12: se cobraba la misma fecha en que se votaba ("desde la
  // fecha que viene", decía el texto), y ni la proyección de la caja ni el
  // aviso de caja justa la veían venir.
  function conSeisEnPlanificacion(desde?: number): GameState {
    const s = structuredClone(resolverEventos(partidaNueva(4)));
    s.multaConSeis = s.seasonNumber;
    if (desde !== undefined) s.multaConSeisDesde = desde;
    for (const p of s.players.filter((x) => !x.leftClub).slice(6)) {
      p.status = 'lesionado';
      p.injuryWeeks = 3;
    }
    return s;
  }

  it('votada esta semana, no corre hasta la fecha que viene', () => {
    const s = conSeisEnPlanificacion();
    expect(multaConSeisDeLaFecha(s)).toBe(BALANCE.economy.multaConSeis);
    expect(multaConSeisDeLaFecha({ ...s, multaConSeisDesde: s.week + 1 })).toBe(0);
    expect(multaConSeisDeLaFecha({ ...s, multaConSeisDesde: s.week })).toBe(BALANCE.economy.multaConSeis);
  });

  it('la proyección de la caja la descuenta antes del partido', () => {
    const con = conSeisEnPlanificacion();
    const sin = conSeisEnPlanificacion(con.week + 1);
    expect(con.phase).toBe('planning');
    expect(weeklyEstimate(con).expenses.some((e) => /planilla con seis/.test(e.concept))).toBe(true);
    expect(projectedWeekClose(con).close).toBe(projectedWeekClose(sin).close - BALANCE.economy.multaConSeis);
  });

  it('cuenta los que figuran en la planilla, como el partido: con siete no hay multa', () => {
    const s = conSeisEnPlanificacion();
    const sano = s.players.find((p) => !p.leftClub && p.status === 'lesionado')!;
    sano.status = 'disponible';
    sano.injuryWeeks = 0;
    expect(presentesEnLaPlanilla(s)).toBe(7);
    expect(multaConSeisDeLaFecha(s)).toBe(0);
  });
});

describe('el sponsor que ya no llega a renovar lo dice (dic 2026, Carrera T2 por la interfaz)', () => {
  const gimnasio: SponsorContract = { id: 'gimnasio', name: 'El gimnasio de la avenida', weekly: 60, weeksLeft: 1, weeksTotal: 6, condicion: 'ganar', meta: 3, progreso: 0, renovaciones: 0 };

  it('con 1 semana y 0 de 3 ganados ya no llega; con 3 semanas y 0, todavía sí', () => {
    expect(renovacionAlAlcance(gimnasio)).toBe(false);
    expect(loQuePideParaRenovar(gimnasio)).toMatch(/^ya no llega a renovar: pedía ganar 3 de los 6/);
    expect(renovacionAlAlcance({ ...gimnasio, weeksLeft: 3 })).toBe(true);
    expect(loQuePideParaRenovar({ ...gimnasio, weeksLeft: 3 })).toMatch(/^para renovar pide ganar 3 de los 6/);
    // Las otras condiciones se miran al final: siempre están al alcance.
    expect(renovacionAlAlcance({ ...gimnasio, condicion: 'publico', meta: 55 })).toBe(true);
  });

  it('la noticia del verano no le pide al que sigue lo que ya no puede cumplir', () => {
    const fin = structuredClone(jugarTemporada(partidaNueva(21)));
    expect(fin.phase).toBe('seasonEnd');
    fin.sponsor = gimnasio;
    fin.sponsorWeeks = 1;
    const verano = paso(fin, { type: 'NEW_SEASON' });
    const n = verano.news.find((x) => x.text.startsWith('El gimnasio de la avenida sigue con el club'))!;
    expect(n.text).toMatch(/Ya no llega a renovar: pedía ganar 3 de los 6 partidos del contrato \(van 0\)\./);
    expect(n.text).not.toMatch(/Para renovar pide/);
  });
});

describe('el forfeit por el fiado dice lo que el Tablero pedía juntar (dic 2026)', () => {
  it('el aviso pide lo atrasado; el informe nombra lo atrasado y el total', () => {
    const base = resolverEventos(partidaNueva(5));
    const s: GameState = {
      ...base,
      club: { ...base.club, money: 30 },
      inscriptionDebt: { total: 360, leagueName: 'Liga Universitaria', remaining: 280, missedWeeks: 3, sanctioned: false, sanctionPending: true },
    };
    const aviso = watchItems(s).find((w) => /no te habilita la fecha por el fiado/.test(w.text))!;
    expect(aviso.text).toContain('juntá $240');
    let t = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    t = paso(t, { type: 'PROCEED_TO_LINEUP' });
    t = paso(t, { type: 'AUTO_LINEUP' });
    t = paso(t, { type: 'START_MATCH' });
    const m = t.lastMatch!;
    expect(m.forfeit).toBe(true);
    expect(m.reasons[0]).toContain('$240 de cuotas atrasadas');
    expect(m.reasons[0]).toContain('$280 en total');
  });
});

describe('el asado cuenta a los invitados, no al que se sumó esa semana (dic 2026)', () => {
  it('con "Reclutar" y "Organizar asado" juntos, "Fueron N de M" suma a los que fueron y a los que no', () => {
    let vistas = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const base = resolverEventos(partidaNueva(seed));
      let s = paso({ ...base, club: { ...base.club, money: 1000 } }, { type: 'TOGGLE_ACTION', id: 'recruit' });
      s = paso(s, { type: 'TOGGLE_ACTION', id: 'asado' });
      if (!s.actionsChosen.includes('recruit') || !s.actionsChosen.includes('asado')) continue;
      const antes = s.players.filter((p) => !p.leftClub).length;
      const lista = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      const despues = lista.players.filter((p) => !p.leftClub).length;
      if (despues <= antes) continue;
      const linea = lista.actionsLog.find((l) => l.startsWith('Organizar asado: '))!;
      const m = linea.match(/Fueron (\d+) de (\d+)/)!;
      const r = lista.lastAsado!;
      expect(Number(m[1])).toBe(r.attended.length);
      expect(Number(m[2])).toBe(r.attended.length + r.missed.length);
      expect(Number(m[2])).toBeLessThan(despues);
      vistas++;
    }
    expect(vistas).toBeGreaterThan(0);
  });
});

describe('lo último del fiado no se cobra "por semana" (dic 2026)', () => {
  it('con $23 pendientes el Tablero dice que es lo último; con $103, la cuota semanal', () => {
    const s = partidaNueva(5);
    const conDeuda = (remaining: number): GameState => ({
      ...s,
      inscriptionDebt: { total: 263, leagueName: 'Liga Universitaria', remaining, missedWeeks: 0, sanctioned: false, sanctionPending: false },
    });
    const aviso = (st: GameState) => watchItems(st).find((w) => /del fiado de la inscripción/.test(w.text))!.text;
    expect(aviso(conDeuda(23))).toContain('es lo último');
    expect(aviso(conDeuda(23))).not.toMatch(/por semana/);
    expect(aviso(conDeuda(103))).toContain(`descuenta $${BALANCE.economy.debtInstallment} por semana`);
  });
});

describe('la quiebra en el cierre (P0-03, D-04 decidido por delegación de Gabi: un aporte por temporada, y el segundo rojo seguido quiebra también en el cierre)', () => {
  /** Sin cuotas, sin sponsor y con la caja dada: la semana cierra en caja − gastos. */
  const conCaja = (s: GameState, money: number): GameState => ({
    ...s,
    club: { ...s.club, money },
    players: s.players.map((p) => ({ ...p, feeStatus: 'beca_total' as const })),
    sponsor: null,
    sponsorWeeks: 0,
    inscriptionDebt: null,
    pendingEvent: null,
  });
  /** La planificación de la última fecha de la fase regular. */
  const ultimaFecha = (seed: number): GameState => {
    let s = partidaNueva(seed);
    while (s.phase === 'planning' && s.week < s.seasonLength) s = jugarFecha(s);
    expect(s.week).toBe(s.seasonLength);
    return s;
  };
  /** El cierre de la temporada con la caja dada y el aviso (o no). */
  const cierre = (money: number, semanasEnRojo: number): GameState => {
    const fin = jugarTemporada(partidaNueva(21));
    expect(fin.phase).toBe('seasonEnd');
    return { ...fin, club: { ...fin.club, money }, semanasEnRojo, inscriptionDebt: null };
  };
  const aportes = (s: GameState) => s.ledger.filter((e) => /^Aporte extraordinario/.test(e.concept));
  const closingRiskTexts = (s: GameState) => closingRisks(s).map((r) => r.long);

  it('el segundo rojo seguido en la última fecha es la quiebra: no se pasa al cierre de la temporada', () => {
    const s = ultimaFecha(21);
    const tras = jugarFecha({ ...conCaja(s, 0), semanasEnRojo: 1 });
    expect(tras.phase).toBe('gameOver');
    expect(tras.gameOverReason).toMatch(/dos semanas seguidas en rojo/);
  });

  it('el primer rojo en la última fecha avisa que el próximo cierre es el de la lista', () => {
    // La última semana de la temporada (la final, la semi o la última fecha).
    // Con la caja tocada el partido puede salir distinto (una semi ganada pasa
    // a la final): se busca una semilla donde esa semana siga siendo la última.
    let tras: GameState | null = null;
    for (let seed = 21; seed <= 40 && !tras; seed++) {
      let s = partidaNueva(seed);
      let ultima = s;
      while (s.phase === 'planning') {
        ultima = s;
        s = jugarFecha(s);
      }
      if (s.phase !== 'seasonEnd') continue;
      const t = jugarFecha(conCaja(ultima, 0));
      if (t.phase === 'seasonEnd') tras = t;
    }
    if (!tras) throw new Error('ninguna semilla cerró la temporada en la misma semana');
    expect(tras.semanasEnRojo).toBe(1);
    expect(tras.news.some((n) => n.tone === 'bad' && /si al cerrar la lista de la pretemporada la caja sigue en rojo, el club no se inscribe/.test(n.text))).toBe(true);
  });

  it('el aviso cruza el verano: si la lista se cierra en rojo, no hay aporte ni inscripción', () => {
    const verano = paso(cierre(-100, 1), { type: 'NEW_SEASON' });
    expect(verano.phase).toBe('preseason');
    expect(verano.semanasEnRojo).toBe(1);
    expect(verano.news.some((n) => /si al cerrar la lista la caja sigue en rojo/.test(n.text))).toBe(true);
    expect(closingRiskTexts(verano).some((t) => /segundo rojo seguido/.test(t))).toBe(true);
    const cerrado = paso(verano, { type: 'PS_CLOSE' });
    expect(cerrado.phase).toBe('gameOver');
    expect(cerrado.preseason!.summary!.sinTemporada).toBe('quiebra');
    expect(cerrado.gameOverReason).toMatch(/llegó en rojo al cierre de la lista/);
    expect(cerrado.gameOverReason).toMatch(/La comisión ya había avisado/);
    expect(aportes(cerrado)).toHaveLength(0);
    expect(cerrado.club.money).toBeLessThan(0);
    expect(computeSeasonEvaluation(cerrado).outcomeTitle).toBe('Fracaso financiero');
  });

  it('sin aviso, la comisión tapa el rojo del verano una sola vez: un aporte en la temporada', () => {
    const verano = paso(cierre(-100, 0), { type: 'NEW_SEASON' });
    expect(verano.semanasEnRojo ?? 0).toBe(0);
    const cerrado = paso(verano, { type: 'PS_CLOSE' });
    expect(cerrado.phase).toBe('preseasonEnd');
    expect(cerrado.club.money).toBeGreaterThanOrEqual(0);
    expect(aportes(cerrado)).toHaveLength(1);
    // Y en la temporada no hay otro: el primer rojo es el aviso (sin plata), el segundo la quiebra.
    let s = paso(cerrado, { type: 'START_SEASON' });
    s = jugarFecha(conCaja(s, 0));
    expect(s.semanasEnRojo).toBe(1);
    s = jugarFecha(conCaja(s, s.club.money));
    expect(s.phase).toBe('gameOver');
    expect(aportes(s)).toHaveLength(1);
  });

  it('si en el verano la caja sale del rojo, el aviso queda en el olvido', () => {
    const verano = paso(cierre(-20, 1), { type: 'NEW_SEASON' });
    expect(verano.semanasEnRojo).toBe(1);
    const conPlata: GameState = { ...verano, club: { ...verano.club, money: 600 } };
    const cerrado = paso(conPlata, { type: 'PS_CLOSE' });
    expect(cerrado.phase).toBe('preseasonEnd');
    expect(cerrado.semanasEnRojo).toBe(0);
    expect(cerrado.preseason!.summary!.consequences.some((c) => /queda en el olvido/.test(c))).toBe(true);
  });

  it('la temporada que cierra en positivo no deja aviso para el verano', () => {
    const verano = paso(cierre(300, 1), { type: 'NEW_SEASON' });
    expect(verano.semanasEnRojo).toBeUndefined();
  });
});

describe('el moroso que paga sigue debiendo lo que falta (dic 2026, decidido por delegación de Gabi)', () => {
  it('desde que arranca, paga la cuota y una atrasada por semana hasta quedar al día; la cuenta lo ve venir', () => {
    const base = partidaNueva(11);
    const id = base.players.find((p) => !p.leftClub && p.feeStatus === 'pagada')!.id;
    // Una semilla en la que se pone a pagar en la primera semana.
    let s: GameState | null = null;
    for (let seed = 1; seed <= 200 && !s; seed++) {
      const t: GameState = structuredClone(base);
      const p = t.players.find((x) => x.id === id)!;
      p.feeStatus = 'pendiente';
      p.weeksUnpaid = 4;
      applyWeeklyEconomy(t, new Rng(seed));
      if (t.players.find((x) => x.id === id)!.saldandoCuotas) s = t;
    }
    expect(s).not.toBeNull();
    let t = s!;
    const nombre = t.players.find((x) => x.id === id)!.name;
    expect(t.players.find((x) => x.id === id)!.weeksUnpaid).toBe(3);
    const fee = BALANCE.economy.feeWeekly;
    for (const quedan of [2, 1]) {
      const p = t.players.find((x) => x.id === id)!;
      // La cuenta de la semana lo anota como un ingreso seguro.
      expect(weeklyEstimate(t).income.find((l) => l.concept.startsWith(nombre))?.amount).toBe(2 * fee);
      t = structuredClone(t);
      t.ledger = [];
      applyWeeklyEconomy(t, new Rng(1000 + quedan));
      const q = t.players.find((x) => x.id === id)!;
      if (q.feeStatus !== 'pendiente' || p.feeStatus !== 'pendiente') break;
      expect(q.weeksUnpaid).toBe(quedan);
      const renglon = t.ledger.find((e) => e.concept.startsWith(nombre))!;
      expect(renglon.amount).toBe(2 * fee);
      expect(renglon.concept).toMatch(/sigue poniéndose al día/);
    }
    // La última atrasada: queda al día, y esa semana paga como todos.
    t = structuredClone(t);
    t.ledger = [];
    applyWeeklyEconomy(t, new Rng(7));
    const fin = t.players.find((x) => x.id === id)!;
    expect(fin.feeStatus).toBe('pagada');
    expect(fin.weeksUnpaid).toBe(0);
    expect(fin.saldandoCuotas).toBeUndefined();
    expect(t.ledger.find((e) => e.concept.startsWith(nombre))!.concept).toBe(`${nombre} se puso al día con la cuota`);
  });
});

describe('el cierre de la temporada mira el fiado (dic 2026)', () => {
  const cierreCon = (money: number, debe: number): GameState => {
    const fin = jugarTemporada(partidaNueva(21));
    expect(fin.phase).toBe('seasonEnd');
    return {
      ...fin,
      club: { ...fin.club, money },
      objectives: [{ id: 'money', label: 'Cerrar la temporada con al menos $300 en caja', target: 300 }],
      inscriptionDebt: debe > 0 ? { total: 300, remaining: debe, leagueName: 'Liga del Oeste', missedWeeks: 0 } : null,
    };
  };

  it('"Cerrar con al menos $X" y la salud financiera cuentan la caja menos lo que falta de la ficha', () => {
    const conDeuda = cierreCon(400, 160);
    const sinDeuda = cierreCon(400, 0);
    expect(objectiveStatus(sinDeuda, sinDeuda.objectives[0], true)).toBe('cumplido');
    // $400 en caja con $160 fiados son $240: no llega a $300.
    expect(objectiveStatus(conDeuda, conDeuda.objectives[0], true)).toBe('fallado');
    const evCon = computeSeasonEvaluation(conDeuda);
    const evSin = computeSeasonEvaluation(sinDeuda);
    const fin = (ev: typeof evCon) => ev.dimensions.find((d) => d.key === 'finance')!;
    expect(fin(evCon).score).toBeLessThan(fin(evSin).score);
    expect(fin(evCon).score).toBe(computeSeasonEvaluation(cierreCon(240, 0)).dimensions.find((d) => d.key === 'finance')!.score);
    expect(fin(evCon).detail).toMatch(/^Caja final: \$400 en caja, \$240 después de saldar la ficha/);
    expect(fin(evSin).detail).toMatch(/^Caja final: \$400 \(/);
  });

  it('en plena temporada, el encargo de caja dice cuánto queda sin la ficha', () => {
    let s = partidaNueva(21);
    s = jugarFecha(s);
    s = { ...s, club: { ...s.club, money: 400 }, inscriptionDebt: { total: 300, remaining: 160, leagueName: 'Liga del Oeste', missedWeeks: 0 } };
    const texto = objectiveProgress(s, { id: 'money', label: '', target: 300 });
    expect(texto).toContain('hoy $400 ($240 después de saldar la ficha)');
    expect(texto).toMatch(/a este ritmo, \$-?\d+ sin deudas/);
    // La proyección neta no depende de cuánto del fiado se devuelva en el camino.
    const neta = cajaNetaAlFinDeLaFase(s)!;
    const sinFiado = cajaAlFinDeLaFase({ ...s, inscriptionDebt: null })!;
    expect(neta).toBe(sinFiado - 160);
  });
});

describe('la quiebra antes del cierre no cumple lo que pedía terminar la temporada (ene 2027)', () => {
  it('"Terminar entre los N" y "Terminar con un plantel" quedan incumplidos; lo que ya se tenía, no', () => {
    let s = partidaNueva(5);
    for (let i = 0; i < 3; i++) s = jugarFecha(s);
    const objetivos = [
      { id: 'position', label: 'Terminar entre los 10 primeros', target: 10 },
      { id: 'climate', label: 'Mantener el ambiente social en 0 o más', target: 0 },
      { id: 'roster', label: 'Terminar con un plantel de 1+ jugadores', target: 1 },
      { id: 'retention', label: 'Que no se vayan más de 20 jugadores', target: 20 },
      { id: 'wins', label: 'Ganar al menos 0 partidos', target: 0 },
    ];
    // Con la temporada cerrada de verdad, todos se cumplen (los umbrales son regalados)…
    for (const o of objetivos) expect(objectiveStatus(s, o, true), o.id).toBe('cumplido');
    // …y con el club retirado en la fecha 3, los que piden terminar la temporada no.
    const quebrado: GameState = { ...s, phase: 'gameOver', objectives: objetivos };
    const alCierre = ['position', 'roster'];
    for (const o of objetivos) expect(objectiveStatus(quebrado, o, true), o.id).toBe(alCierre.includes(o.id) ? 'fallado' : 'cumplido');
    const ev = computeSeasonEvaluation(quebrado);
    expect(ev.dimensions.find((d) => d.key === 'objectives')!.detail).toMatch(/^3 de 5 /);
  });
});
