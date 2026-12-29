import { describe, expect, it } from 'vitest';
import { EVENTS, getEvent } from '../src/game/events';
import { refereeOfWeek } from '../src/game/leagueLife';
import { Rng } from '../src/game/rng';
import type { GameState, MatchResult } from '../src/game/types';
import { jugarFecha, partidaNueva, paso } from './jugar';
import { watchItems } from '../src/ui/watch';
import { userGameDay } from '../src/game/moments';
import { userFixtureOfWeek, weekDayOfDate } from '../src/game/world';
import { ofrecerSponsor } from '../src/game/sponsors';

/** Un partido terminado, con lo justo para el historial. */
function partido(week: number, won: boolean): MatchResult {
  return {
    week,
    rivalId: 'r1',
    rivalName: 'Unión Vecinal',
    scoreFor: won ? 70 : 60,
    scoreAgainst: won ? 60 : 70,
    quarters: [],
    highlights: [],
    won,
    forfeit: false,
    mvpId: null,
    mvpName: null,
    summary: '',
    reasons: [],
    lockerRoom: [],
    effects: [],
    box: [],
  };
}

/** Una partida en curso con el historial que le pongas. */
function conHistorial(resultados: boolean[], week = resultados.length + 1): GameState {
  const s = partidaNueva(4);
  return { ...s, week, history: resultados.map((won, i) => partido(i + 1, won)) };
}

const comision = getEvent('comision_aprieta');

describe('la comisión pide explicaciones (sep 2026)', () => {
  it('aparece recién con tres derrotas seguidas, y no antes', () => {
    expect(comision.canFire(conHistorial([]))).toBe(false);
    expect(comision.canFire(conHistorial([false, false]))).toBe(false);
    expect(comision.canFire(conHistorial([false, false, false]))).toBe(true);
    // Una victoria en el medio corta la racha.
    expect(comision.canFire(conHistorial([false, true, false, false]))).toBe(false);
    // Y la última ganada también.
    expect(comision.canFire(conHistorial([false, false, false, true]))).toBe(false);
  });

  it('en playoffs no aparece: ahí se habla de otra cosa', () => {
    const s = conHistorial([false, false, false]);
    expect(comision.canFire({ ...s, week: s.seasonLength + 1 })).toBe(false);
  });

  it('el texto les pone los marcadores de las tres fechas en la cara', () => {
    const s = conHistorial([true, false, false, false]);
    const texto = comision.text(s, { defId: 'comision_aprieta' });
    expect(texto).toContain('60-70');
    expect(texto).not.toContain('70-60'); // la ganada no cuenta
  });

  it('dar la cara ordena el club; bancar al plantel lo levanta y cuesta crédito', () => {
    const base = conHistorial([false, false, false]);
    const rng = new Rng(1);

    const plan = structuredClone(base);
    comision.resolve(plan, { defId: 'comision_aprieta' }, 0, rng);
    expect(plan.club.organization).toBeGreaterThan(base.club.organization);

    const banca = structuredClone(base);
    const moralAntes = banca.players.filter((p) => !p.leftClub).map((p) => p.motivation);
    comision.resolve(banca, { defId: 'comision_aprieta' }, 1, rng);
    const moralDespues = banca.players.filter((p) => !p.leftClub).map((p) => p.motivation);
    expect(moralDespues.some((m, i) => m > moralAntes[i])).toBe(true);
    expect(banca.club.socialClimate).toBeGreaterThan(base.club.socialClimate);
    expect(banca.club.sportPrestige).toBeLessThan(base.club.sportPrestige);
  });

  it('cargarle el muerto al plantel se paga en el vestuario, y queda escrito', () => {
    const s = conHistorial([false, false, false]);
    const antes = s.club.socialClimate;
    const leales = s.players.filter((p) => !p.leftClub && (p.personality === 'leal' || p.personality === 'cumplidor'));
    const moralAntes = leales.map((p) => p.motivation);

    comision.resolve(s, { defId: 'comision_aprieta' }, 2, new Rng(1));

    expect(s.club.socialClimate).toBeLessThan(antes);
    const moralDespues = s.players
      .filter((p) => !p.leftClub && (p.personality === 'leal' || p.personality === 'cumplidor'))
      .map((p) => p.motivation);
    expect(moralDespues.every((m, i) => m <= moralAntes[i])).toBe(true);
    // Se entera el barrio (noticia) y queda en la historia del club.
    expect(s.news[0].text).toContain('no está a la altura');
    expect(s.clubTimeline.some((e) => e.text.includes('le cargó la racha al plantel'))).toBe(true);
  });
});

const racha = getEvent('racha_barrio');
const factura = getEvent('racha_factura');
const ev = (defId: string) => ({ defId });

describe('el barrio se enteró de la racha (sep 2026, el segundo evento que mira el historial)', () => {
  it('aparece con tres victorias seguidas, una sola vez por racha', () => {
    expect(racha.canFire(conHistorial([]))).toBe(false);
    expect(racha.canFire(conHistorial([true, true]))).toBe(false);
    expect(racha.canFire(conHistorial([true, true, true]))).toBe(true);
    expect(racha.canFire(conHistorial([false, true, true, true]))).toBe(true);
    // La cuarta seguida no lo vuelve a disparar: la racha ya se contó.
    expect(racha.canFire(conHistorial([true, true, true, true]))).toBe(false);
    // Una derrota en el medio la corta.
    expect(racha.canFire(conHistorial([true, false, true, true]))).toBe(false);
  });

  it('en playoffs no aparece, ni con una promesa todavía abierta', () => {
    const s = conHistorial([true, true, true]);
    expect(racha.canFire({ ...s, week: s.seasonLength + 1 })).toBe(false);
    expect(racha.canFire({ ...s, scheduledEvents: [{ defId: 'racha_factura', season: s.seasonNumber, week: s.week + 2 }] })).toBe(false);
  });

  it('el texto trae los tres marcadores', () => {
    const s = conHistorial([false, true, true, true]);
    const texto = racha.text(s, ev('racha_barrio'));
    expect(texto).toContain('70-60, 70-60, 70-60');
    expect(texto).not.toContain('60-70');
  });

  it('abrir la cancha deja plata en el libro y prestigio social, y desordena; bajar la espuma ordena', () => {
    const base = conHistorial([true, true, true]);
    const rng = new Rng(1);

    const cancha = structuredClone(base);
    racha.resolve(cancha, ev('racha_barrio'), 0, rng);
    expect(cancha.club.money).toBeGreaterThan(base.club.money);
    expect(cancha.ledger[cancha.ledger.length - 1].amount).toBe(cancha.club.money - base.club.money);
    expect(cancha.club.socialPrestige).toBeGreaterThan(base.club.socialPrestige);
    expect(cancha.club.organization).toBeLessThan(base.club.organization);
    expect(cancha.scheduledEvents ?? []).toHaveLength(0);

    const espuma = structuredClone(base);
    racha.resolve(espuma, ev('racha_barrio'), 1, rng);
    expect(espuma.club.organization).toBeGreaterThan(base.club.organization);
    expect(espuma.club.money).toBe(base.club.money);
  });

  it('agrandarse levanta al plantel y deja la promesa agendada para tres semanas después', () => {
    const s = conHistorial([true, true, true]);
    const moralAntes = s.players.filter((p) => !p.leftClub).map((p) => p.motivation);
    racha.resolve(s, ev('racha_barrio'), 2, new Rng(1));
    const moralDespues = s.players.filter((p) => !p.leftClub).map((p) => p.motivation);
    expect(moralDespues.some((m, i) => m > moralAntes[i])).toBe(true);
    expect(s.scheduledEvents).toEqual([{ defId: 'racha_factura', season: s.seasonNumber, week: s.week + 3, fromWeek: s.week }]);
    expect(s.news[0].text).toContain('pelea arriba');
  });

  it('cerca del cierre, la factura cae a más tardar en las semifinales', () => {
    // Racha en la semana 8 de 9: el barrio cobra en la semana 10 (semis), con dos fechas jugadas.
    const s = conHistorial([false, false, false, false, false, true, true, true], 8);
    expect(s.seasonLength).toBe(9);
    racha.resolve(s, ev('racha_barrio'), 2, new Rng(1));
    expect(s.scheduledEvents).toEqual([{ defId: 'racha_factura', season: s.seasonNumber, week: 10, fromWeek: 8 }]);
  });

  it('el barrio cobra la promesa mirando las fechas que siguieron a la nota, no las de la racha', () => {
    const cobra = { defId: 'racha_factura', fromWeek: 4 };
    // Cumplida: dos de tres desde la nota (semanas 4, 5 y 6). Agradecer cierra la cadena con prestigio social.
    const bien = conHistorial([true, true, true, true, false, true], 7);
    expect(factura.options(bien, cobra)[0].label).toContain('agradecer');
    expect(factura.text(bien, cobra)).toContain('2 de 3');
    const antes = bien.club.socialPrestige;
    factura.resolve(bien, cobra, 0, new Rng(1));
    expect(bien.club.socialPrestige).toBeGreaterThan(antes);
    expect(bien.scheduledEvents ?? []).toHaveLength(0);

    // Cumplida y redoblada: la cadena sigue tres semanas más, contando desde hoy.
    const redobla = conHistorial([true, true, true, true, false, true], 7);
    factura.resolve(redobla, cobra, 1, new Rng(1));
    expect(redobla.scheduledEvents).toEqual([{ defId: 'racha_factura', season: redobla.seasonNumber, week: 10, fromWeek: 7 }]);

    // Incumplida: una de tres desde la nota (la racha de antes no cuenta). Hacerse el distraído se paga en imagen y en el vestuario.
    const mal = conHistorial([true, true, true, false, false, true], 7);
    expect(factura.options(mal, cobra)[0].label).toContain('Dar la cara');
    expect(factura.text(mal, cobra)).toContain('1 de 3');
    const social = mal.club.socialPrestige;
    const clima = mal.club.socialClimate;
    factura.resolve(mal, cobra, 1, new Rng(1));
    expect(mal.club.socialPrestige).toBeLessThan(social);
    expect(mal.club.socialClimate).toBeLessThan(clima);
    expect(mal.news[0].tone).toBe('bad');

    // Dar la cara cuesta menos imagen que esconderse.
    const cara = conHistorial([true, true, true, false, false, true], 7);
    factura.resolve(cara, cobra, 0, new Rng(1));
    expect(cara.club.socialPrestige).toBeGreaterThan(mal.club.socialPrestige);

    // En las semifinales ya no hay dónde cobrar otra: no se ofrece redoblar.
    const semis = conHistorial([true, true, true, true, true, true, true, true, true], 10);
    expect(factura.options(semis, { defId: 'racha_factura', fromWeek: 8 }).map((o) => o.label)).toEqual(['Pasar por el almacén a agradecer']);
  });

  it('el radar recuerda la promesa abierta: cuándo se cobra y cómo viene la cuenta', () => {
    const s = conHistorial([true, true, true, false], 5);
    const sin = watchItems(s).filter((i) => i.text.includes('peleamos arriba'));
    expect(sin).toHaveLength(0);
    const con = { ...s, scheduledEvents: [{ defId: 'racha_factura', season: s.seasonNumber, week: 7, fromWeek: 4 }] };
    const items = watchItems(con).filter((i) => i.text.includes('peleamos arriba'));
    expect(items).toHaveLength(1);
    expect(items[0].text).toContain('en 2 fechas');
    expect(items[0].text).toContain('vas 0-1');
    expect(items[0].cls).toBe('warn');
    expect(items[0].tile).toBe('noticias');
    // Ganando desde la nota, el aviso es bueno y dice "esta semana" cuando llega el día.
    const bien = { ...conHistorial([false, true, true, true], 7), scheduledEvents: [{ defId: 'racha_factura', season: s.seasonNumber, week: 7, fromWeek: 2 }] };
    const item = watchItems(bien).find((i) => i.text.includes('peleamos arriba'))!;
    expect(item.cls).toBe('good');
    expect(item.text).toContain('esta semana');
    expect(item.text).toContain('vas 3-0');
  });
});

describe('la cena del club (sep 2026): tres eslabones, una decisión distinta en cada uno', () => {
  const propuesta = getEvent('cena_propuesta');
  const tarjetas = getEvent('cena_tarjetas');
  const noche = getEvent('cena_noche');
  /** Una partida en la semana 3 con la caja corta: el tesorero trae la idea. */
  const conCajaCorta = (money = 150): GameState => {
    const s = partidaNueva(4);
    return { ...s, week: 3, club: { ...s.club, money }, pendingEvent: null, scheduledEvents: [] };
  };

  it('el tesorero la propone con la caja corta, a tiempo para que entren los tres eslabones, y una sola vez por temporada', () => {
    const s = conCajaCorta();
    expect(propuesta.canFire(s)).toBe(true);
    expect(propuesta.canFire({ ...s, club: { ...s.club, money: 900 } })).toBe(false);
    expect(propuesta.canFire({ ...s, week: 1 })).toBe(false);
    // Con menos de cuatro semanas por delante no llega la noche.
    expect(propuesta.canFire({ ...s, week: s.seasonLength - 3 })).toBe(false);
    expect(propuesta.canFire({ ...s, week: s.seasonLength - 4 })).toBe(true);
    // Con una cena en marcha, o una ya hecha (o dejada pasar) esta temporada, no vuelve.
    expect(propuesta.canFire({ ...s, scheduledEvents: [{ defId: 'cena_tarjetas', season: s.seasonNumber, week: 5 }] })).toBe(false);
    const hecha = { ...s, clubTimeline: [...s.clubTimeline, { season: s.seasonNumber, week: 2, kind: 'hito' as const, text: 'La cena show del club: 40 personas y $200 para la caja.' }] };
    expect(propuesta.canFire(hecha)).toBe(false);
    const otraTemporada = { ...hecha, seasonNumber: s.seasonNumber + 1 };
    expect(propuesta.canFire(otraTemporada)).toBe(true);
    // El organizador natural es el más social del plantel.
    const t = propuesta.pickTargets!(s, new Rng(1))!;
    const org = s.players.find((p) => p.id === t.playerId)!;
    expect(org.personality === 'social' || s.players.every((p) => p.leftClub || p.social <= org.social)).toBe(true);
  });

  it('eslabón 1: llevarla vos o dársela al más social agenda las tarjetas en dos semanas con quién la lleva; dejarla pasar no gasta y queda en la historia', () => {
    const base = conCajaCorta();
    const org = propuesta.pickTargets!(base, new Rng(1))!.playerId!;
    const activo = { defId: 'cena_propuesta', playerId: org };

    const vos: GameState = structuredClone(base);
    propuesta.resolve(vos, activo, 0, new Rng(1));
    expect(vos.club.money).toBe(150 - 50);
    expect(vos.scheduledEvents).toEqual([{ defId: 'cena_tarjetas', season: vos.seasonNumber, week: 5, fromWeek: 3, payload: { manager: 1 } }]);
    expect(vos.club.organization).toBe(base.club.organization + 3);

    const social: GameState = structuredClone(base);
    propuesta.resolve(social, activo, 1, new Rng(1));
    expect(social.club.money).toBe(150 - 50);
    expect(social.scheduledEvents).toEqual([{ defId: 'cena_tarjetas', season: social.seasonNumber, week: 5, playerId: org, fromWeek: 3, payload: { manager: 0 } }]);
    expect(social.players.find((p) => p.id === org)!.timeline.at(-1)!.text).toMatch(/cena show/);

    const no: GameState = structuredClone(base);
    propuesta.resolve(no, activo, 2, new Rng(1));
    expect(no.club.money).toBe(150);
    expect(no.scheduledEvents).toEqual([]);
    expect(no.clubTimeline.at(-1)!.text).toMatch(/cena show/);
    expect(propuesta.canFire(no)).toBe(false);
  });

  it('eslabón 2: cada salida deja otras tarjetas y otro precio en el payload, y agenda la noche en dos semanas', () => {
    const base = { ...conCajaCorta(), week: 5 };
    const org = propuesta.pickTargets!(base, new Rng(1))!.playerId!;
    const texto = tarjetas.text(base, { defId: 'cena_tarjetas', playerId: org, fromWeek: 3, payload: { manager: 0 } });
    expect(texto).toMatch(/van \d+ tarjetas vendidas/);
    expect(texto).toContain(base.players.find((p) => p.id === org)!.name);
    expect(tarjetas.text(base, { defId: 'cena_tarjetas', fromWeek: 3, payload: { manager: 1 } })).toMatch(/Las vendiste vos/);

    const resultados = [0, 1, 2].map((opt) => {
      const s: GameState = structuredClone(base);
      tarjetas.resolve(s, { defId: 'cena_tarjetas', playerId: org, fromWeek: 3, payload: { manager: 0 } }, opt, new Rng(1));
      expect(s.scheduledEvents).toHaveLength(1);
      const e = s.scheduledEvents![0];
      expect(e.defId).toBe('cena_noche');
      expect(e.week).toBe(7);
      expect(e.playerId).toBe(org);
      expect(e.payload!.manager).toBe(0);
      return { s, vendidas: e.payload!.vendidas, precio: e.payload!.precio };
    });
    // Bajar la tarjeta: más vendidas y menos precio. El club de enfrente: más vendidas al mismo precio, y el ambiente lo paga.
    expect(resultados[0].vendidas).toBeGreaterThan(resultados[2].vendidas);
    expect(resultados[0].precio).toBeLessThan(resultados[2].precio);
    expect(resultados[1].vendidas).toBeGreaterThan(resultados[2].vendidas);
    expect(resultados[1].precio).toBe(resultados[2].precio);
    expect(resultados[1].s.club.socialClimate).toBe(base.club.socialClimate - 3);
    expect(resultados[2].s.club.organization).toBe(base.club.organization + 2);
  });

  it('eslabón 3: la noche deja plata en la caja según lo decidido antes, y cada cierre cuesta distinto', () => {
    const base = { ...conCajaCorta(), week: 7, club: { ...conCajaCorta().club, organization: 60, socialClimate: 70 } };
    const org = propuesta.pickTargets!(base, new Rng(1))!.playerId!;
    // Setenta tarjetas (la venta al club de enfrente con buen cartel): el salón se llena.
    const activo = { defId: 'cena_noche', playerId: org, fromWeek: 3, payload: { manager: 0, vendidas: 70, precio: 8 } };
    expect(noche.text(base, activo)).toMatch(/de las 70 tarjetas sentadas a \$8/);
    expect(noche.text(base, activo)).toMatch(/El salón, lleno/);
    const cierres = [0, 1, 2].map((opt) => {
      const s: GameState = structuredClone(base);
      const r = noche.resolve(s, activo, opt, new Rng(3));
      const entrada = s.ledger.at(-1)!;
      expect(entrada.concept).toMatch(/Cena show del club \(\d+ personas\)/);
      expect(s.club.money).toBe(base.club.money + entrada.amount);
      expect(s.clubTimeline.at(-1)!.text).toMatch(/cena show del club/i);
      expect(s.scheduledEvents).toEqual([]);
      return { s, neto: entrada.amount, r };
    });
    // Con 70 tarjetas a $8 y el club ordenado, la noche deja plata de verdad.
    expect(cierres[0].neto).toBeGreaterThan(300);
    // La última ronda cuesta $30 y deja el ambiente y un momento memorable; la gorra junta más y el grupo lo nota.
    expect(cierres[1].neto).toBe(cierres[0].neto - 30);
    expect(cierres[1].s.club.socialClimate).toBe(base.club.socialClimate + 6);
    expect(cierres[1].s.memorableMoments.some((m) => /cena show/.test(m))).toBe(true);
    expect(cierres[2].neto).toBeGreaterThan(cierres[0].neto);
    expect(cierres[2].s.club.socialClimate).toBe(base.club.socialClimate - 3);
    // Sin papelón (el ambiente está bien), el organizador se lleva su parte.
    expect(cierres[0].s.players.find((p) => p.id === org)!.motivation).toBe(base.players.find((p) => p.id === org)!.motivation + 4);
    // Y después de la noche, el tesorero no la vuelve a proponer esta temporada.
    expect(propuesta.canFire({ ...cierres[0].s, week: 4, club: { ...cierres[0].s.club, money: 100 } })).toBe(false);
  });

  it('eslabón 3: con el grupo espeso, la noche del organizador puede terminar en papelón (en alguna semilla), y con buen clima nunca', () => {
    const base = { ...conCajaCorta(), week: 7 };
    const org = propuesta.pickTargets!(base, new Rng(1))!.playerId!;
    const activo = { defId: 'cena_noche', playerId: org, fromWeek: 3, payload: { manager: 0, vendidas: 50, precio: 8 } };
    let papelones = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s: GameState = structuredClone({ ...base, club: { ...base.club, socialClimate: 40 } });
      const r = noche.resolve(s, activo, 0, new Rng(seed));
      if (/se apagó la parrilla/.test(r)) {
        papelones += 1;
        expect(s.players.find((p) => p.id === org)!.grievance?.cause).toBe('grupo');
        expect(s.news[0].tone).toBe('bad');
      }
    }
    expect(papelones).toBeGreaterThan(0);
    expect(papelones).toBeLessThan(30);
    for (let seed = 1; seed <= 10; seed++) {
      const s: GameState = structuredClone({ ...base, club: { ...base.club, socialClimate: 70 } });
      expect(noche.resolve(s, activo, 0, new Rng(seed))).not.toMatch(/se apagó la parrilla/);
    }
  });

  it('por el reducer: la cadena entera viaja con su payload de una semana a la otra', () => {
    let s = conCajaCorta();
    const org = propuesta.pickTargets!(s, new Rng(1))!.playerId!;
    s = { ...s, pendingEvent: { defId: 'cena_propuesta', playerId: org } };
    s = paso(s, { type: 'RESOLVE_EVENT', optionIndex: 1 });
    s = paso(s, { type: 'DISMISS_EVENT_OUTCOME' });
    expect(s.scheduledEvents![0].defId).toBe('cena_tarjetas');
    // Dos fechas después llega el segundo eslabón, con el organizador y lo decidido.
    s = jugarFecha(s);
    s = jugarFecha({ ...s, pendingEvent: null });
    expect(s.pendingEvent?.defId).toBe('cena_tarjetas');
    expect(s.pendingEvent?.playerId).toBe(org);
    expect(s.pendingEvent?.payload).toEqual({ manager: 0 });
    s = paso(s, { type: 'RESOLVE_EVENT', optionIndex: 0 });
    s = paso(s, { type: 'DISMISS_EVENT_OUTCOME' });
    expect(s.scheduledEvents![0].defId).toBe('cena_noche');
    expect(s.scheduledEvents![0].payload!.vendidas).toBeGreaterThan(0);
    s = jugarFecha(s);
    s = jugarFecha({ ...s, pendingEvent: null });
    expect(s.pendingEvent?.defId).toBe('cena_noche');
    const caja = s.club.money;
    s = paso(s, { type: 'RESOLVE_EVENT', optionIndex: 0 });
    expect(s.club.money).toBeGreaterThan(caja);
    expect(s.clubTimeline.at(-1)!.text).toMatch(/cena show del club/i);
  });
});

describe('el radar recuerda la cena del club en marcha (sep 2026)', () => {
  it('dice cuál es el próximo eslabón, cuándo cae, quién la lleva y lo vendido', () => {
    const s = partidaNueva(4);
    const org = s.players.find((p) => !p.leftClub)!;
    expect(watchItems({ ...s, week: 4 }).some((i) => /cena show/.test(i.text))).toBe(false);
    const tarjetas = { ...s, week: 4, scheduledEvents: [{ defId: 'cena_tarjetas', season: s.seasonNumber, week: 5, playerId: org.id, fromWeek: 3, payload: { manager: 0 } }] };
    const a = watchItems(tarjetas).find((i) => /cena show/.test(i.text))!;
    expect(a.text).toContain(`la lleva ${org.name}`);
    expect(a.text).toContain('la fecha que viene');
    expect(a.tile).toBe('noticias');
    const noche = { ...s, week: 5, scheduledEvents: [{ defId: 'cena_noche', season: s.seasonNumber, week: 7, fromWeek: 3, payload: { manager: 1, vendidas: 41, precio: 8 } }] };
    const b = watchItems(noche).find((i) => /cena show/.test(i.text))!;
    expect(b.text).toContain('en 2 fechas');
    expect(b.text).toContain('la llevás vos');
    expect(b.text).toContain('41 tarjetas vendidas');
    // De otra temporada, no cuenta.
    expect(watchItems({ ...noche, seasonNumber: s.seasonNumber + 1 }).some((i) => /cena show/.test(i.text))).toBe(false);
  });
});

describe('el juez que viene se nombra bien (nov 2026)', () => {
  const juez = getEvent('arbitro_de_la_fecha');
  it('sin dos dos-puntos seguidos, con "la" para la Colo Ramírez y sin mayúscula a mitad de frase', () => {
    const base = partidaNueva(4);
    const vistos = new Set<string>();
    for (let season = 1; season <= 6; season++) {
      for (let week = 1; week <= base.seasonLength; week++) {
        const s: GameState = { ...base, seasonNumber: season, week };
        const ref = refereeOfWeek(s);
        if (ref.style !== 'estricto' && ref.style !== 'protagonista') continue;
        const calenton = s.players.find((p) => p.personality === 'competitivo' || p.personality === 'protagonista');
        if (!calenton) continue;
        vistos.add(ref.name);
        const texto = juez.text(s, { defId: 'arbitro_de_la_fecha', playerId: calenton.id });
        expect(texto).not.toMatch(/:[^.]*:/);
        expect(texto).toMatch(ref.name.startsWith('la ') ? /la tiene atravesada/ : /lo tiene atravesado/);
        const opciones = juez.options(s, { defId: 'arbitro_de_la_fecha', playerId: calenton.id }).map((o) => o.label).join(' ');
        expect(opciones).not.toMatch(/ a (La|El) /);
        for (let opt = 0; opt < 3; opt++) {
          for (const seed of [1, 2]) {
            const c: GameState = structuredClone(s);
            const out = juez.resolve(c, { defId: 'arbitro_de_la_fecha', playerId: calenton.id }, opt, new Rng(seed));
            expect(out + ' ' + c.news.map((n) => n.text).join(' ')).not.toMatch(/ (a|con) (La|El) /);
          }
        }
      }
    }
    expect(vistos.has('la Colo Ramírez')).toBe(true);
  });
});

describe('las opciones que cuestan plata lo dicen antes de elegir (nov 2026)', () => {
  it('el costo que avisa el modal es el mismo "$N" que lee el jugador', () => {
    const s = partidaNueva(4);
    let conCosto = 0;
    for (const def of EVENTS) {
      let targets: ReturnType<NonNullable<typeof def.pickTargets>> = {};
      try {
        targets = def.pickTargets ? def.pickTargets(s, new Rng(1)) : {};
      } catch {
        continue; // necesita un estado que esta partida no tiene
      }
      if (targets === null) continue;
      let opciones: ReturnType<typeof def.options>;
      try {
        opciones = def.options(s, { defId: def.id, ...targets });
      } catch {
        continue;
      }
      for (const o of opciones) {
        if (o.cost === undefined) continue;
        conCosto += 1;
        expect(`${o.label} ${o.hint ?? ''}`).toContain('$' + o.cost);
      }
    }
    expect(conCosto).toBeGreaterThanOrEqual(10);
  });

  it('si la caja no alcanza y la elegís igual, no se cobra a medias con el efecto entero (dic 2026)', () => {
    // Con un partido jugado, para los eventos que miran el último resultado.
    const base = jugarFecha(partidaNueva(4));
    let probadas = 0;
    // Desde la revisión del 20/12 también la multa duplicada y la cena show:
    // sin caja, la liga anota al club entre los deudores y la cena no arranca.
    for (const def of EVENTS) {
      let targets: ReturnType<NonNullable<typeof def.pickTargets>> = {};
      try {
        targets = def.pickTargets ? def.pickTargets(base, new Rng(1)) : {};
      } catch {
        continue;
      }
      if (targets === null) continue;
      const ev = { defId: def.id, ...targets };
      let opciones: ReturnType<typeof def.options>;
      try {
        opciones = def.options(base, ev);
      } catch {
        continue;
      }
      opciones.forEach((o, i) => {
        if (o.cost === undefined || o.cost <= 0) return;
        for (const caja of [0, o.cost - 1]) {
          const s: GameState = structuredClone(base);
          s.club.money = caja;
          let desenlace: string;
          try {
            desenlace = def.resolve(s, structuredClone(ev), i, new Rng(7));
          } catch {
            return;
          }
          probadas += 1;
          // La caja queda como estaba: ni a medias ni en rojo.
          expect(s.club.money, `${def.id} · ${o.label} · caja ${caja}: ${desenlace}`).toBe(caja);
        }
      });
    }
    expect(probadas).toBeGreaterThanOrEqual(16);
  });
});

describe('la donación en un club recién fundado (nov 2026)', () => {
  it('en la primera temporada de la Carrera no la trae "un exjugador del club"', () => {
    const ev = getEvent('donacion')!;
    const activo = { id: 'donacion' } as Parameters<typeof ev.text>[1];
    const enMarcha = partidaNueva(2);
    expect(ev.text(enMarcha, activo)).toContain('exjugador del club');
    const carrera: GameState = { ...enMarcha, mode: 'carrera', seasonNumber: 1 };
    expect(ev.text(carrera, activo)).not.toContain('exjugador');
    expect(ev.text({ ...carrera, seasonNumber: 2 }, activo)).toContain('exjugador del club');
  });
});

describe('las peleas de entrenamiento son entre los que entrenan (dic 2026)', () => {
  it('ni "una marca mal hecha", ni "en pleno entrenamiento", ni el reclamo de minutos le tocan a un lesionado', () => {
    for (const id of ['discusion', 'bronca_fuerte', 'minutos']) {
      const ev = getEvent(id)!;
      for (let seed = 1; seed <= 40; seed++) {
        const s = structuredClone(partidaNueva(seed));
        s.club.socialClimate = 40;
        // Media plantilla lesionada, incluida la pareja con peor roce.
        const plantel = s.players.filter((p) => !p.leftClub);
        plantel.forEach((p, i) => {
          // Todos con semanas de banco y ganas de jugar: el reclamo puede tocarle a cualquiera.
          p.weeksBenched = 2;
          p.personality = i % 4 < 2 ? 'competitivo' : p.personality;
          if (i % 2 === 0) {
            p.status = 'lesionado';
            p.injuryWeeks = 1;
          }
        });
        const t = ev.pickTargets!(s, new Rng(seed));
        if (!t) continue;
        for (const pid of [t.playerId, t.playerId2].filter(Boolean)) {
          expect(s.players.find((p) => p.id === pid)!.status, `${id}, semilla ${seed}`).not.toBe('lesionado');
        }
      }
    }
  });
});

describe('lo que se encadena no queda colgado al cierre (dic 2026)', () => {
  it('la prueba de un jugador y el préstamo de la moto no salen si su desenlace cae después de la fase regular', () => {
    const s = structuredClone(partidaNueva(8));
    s.club.money = 500;
    for (const id of ['prueba_jugador', 'prestamo_club']) {
      const ev = getEvent(id)!;
      s.week = 2;
      expect(ev.canFire(s), `${id} en la fecha 2`).toBe(true);
      s.week = s.seasonLength;
      expect(ev.canFire(s), `${id} en la última fecha`).toBe(false);
    }
  });
});

describe('"la cara nueva" es nueva de verdad (dic 2026)', () => {
  it('en la T1 el protagonista del choque de galones no es "la cara nueva"; en la T2, el que llegó ese año sí', () => {
    const ev = getEvent('veterano_protagonista')!;
    const s = structuredClone(partidaNueva(6));
    const [vet, star] = s.players.filter((p) => !p.leftClub);
    vet.personality = 'veterano';
    star.personality = 'protagonista';
    const activo = { defId: 'veterano_protagonista', playerId: vet.id, playerId2: star.id };
    expect(ev.text(s, activo)).not.toMatch(/cara nueva/);
    s.seasonNumber = 2;
    star.joinedSeason = 2;
    expect(ev.text(s, activo)).toMatch(/cara nueva/);
  });
});

describe('firmarle el cambio de día al delegado mueve el partido (dic 2026)', () => {
  const ev = getEvent('cambio_de_dia');
  it('el fixture y el día de la tira pasan al día que pidió; si no firmás, queda como estaba', () => {
    let probados = 0;
    for (let seed = 1; seed <= 30 && probados < 4; seed++) {
      const base = partidaNueva(seed);
      for (let week = 1; week <= base.seasonLength; week++) {
        const s: GameState = { ...base, week };
        if (!ev.canFire(s)) continue;
        const antes = userGameDay(s);
        const firmado: GameState = structuredClone(s);
        ev.resolve(firmado, { defId: 'cambio_de_dia' }, 0, new Rng(1));
        const despues = userGameDay(firmado);
        expect(despues).not.toBe(antes);
        expect(weekDayOfDate(userFixtureOfWeek(firmado.world, week)!.date)).toBe(despues);
        expect(ev.text(s, { defId: 'cambio_de_dia' })).toContain(`¿Jugamos el ${despues}?`);
        const plantado: GameState = structuredClone(s);
        ev.resolve(plantado, { defId: 'cambio_de_dia' }, 1, new Rng(1));
        expect(userGameDay(plantado)).toBe(antes);
        // La fecha de la semana siguiente no se toca.
        if (week < base.seasonLength) expect(userGameDay({ ...firmado, week: week + 1 })).toBe(antes);
        probados++;
        break;
      }
    }
    expect(probados).toBeGreaterThan(0);
  });
});

describe('la apelación rechazada sin caja (revisión del 20/12)', () => {
  it('no deja la caja en rojo: la multa queda impaga y vuelve el segundo mail', () => {
    const def = getEvent('multa_liga');
    const base = jugarFecha(partidaNueva(4));
    let probadas = 0;
    for (let seed = 1; seed <= 20 && probadas < 2; seed++) {
      const s: GameState = structuredClone(base);
      s.club.money = 5;
      s.scheduledEvents = [];
      const texto = def.resolve(s, { defId: 'multa_liga' }, 1, new Rng(seed));
      if (!/rechazada/.test(texto)) continue;
      expect(s.club.money, texto).toBe(5);
      expect(texto).toMatch(/no llegaste a los \$20/);
      expect((s.scheduledEvents ?? []).some((e) => e.defId === 'multa_duplicada')).toBe(true);
      probadas++;
    }
    expect(probadas).toBeGreaterThan(0);
  });
});

describe('la asamblea que adelanta el horario lo adelanta de verdad (dic 2026)', () => {
  const ev = getEvent('asamblea_liga');
  it('si sale la moción del horario, lo que queda de la temporada se juega una hora antes; lo jugado no se toca', () => {
    let probados = 0;
    for (let seed = 1; seed <= 40 && probados < 3; seed++) {
      const base = partidaNueva(seed);
      const s: GameState = { ...base, week: 4 };
      if (!ev.canFire(s)) continue;
      const votado: GameState = structuredClone(s);
      const texto = ev.resolve(votado, { defId: 'asamblea_liga' }, 0, new Rng(1));
      const salio = /Se adelanta el horario/.test(texto);
      for (let w = 1; w <= base.seasonLength; w++) {
        const antes = userFixtureOfWeek(s.world, w)!.time;
        const despues = userFixtureOfWeek(votado.world, w)!.time;
        const hAntes = Number(antes.slice(0, 2));
        if (salio && w >= 4) expect(Number(despues.slice(0, 2))).toBe(hAntes - 1);
        else expect(despues).toBe(antes);
      }
      if (!salio) continue;
      expect(texto).toContain(`jugamos a las ${userFixtureOfWeek(votado.world, 4)!.time}`);
      // El que sólo llega a los de 22:00 ya no tiene partido a las 22:00.
      expect([...Array(base.seasonLength - 3)].some((_, i) => userFixtureOfWeek(votado.world, 4 + i)!.time === '22:00')).toBe(false);
      probados++;
    }
    expect(probados).toBeGreaterThan(0);
  });

  it('la multa al que juega con seis la aplaude un club de esta liga, no uno inventado', () => {
    let vistos = 0;
    // Los votos salen de un hash del club, la moción y la temporada: se
    // prueban varias temporadas para que alguna vez salga la multa.
    const base = partidaNueva(1);
    for (let temporada = 1; temporada <= 30; temporada++) {
      const s: GameState = { ...base, week: 4, seasonNumber: temporada };
      if (!ev.canFire(s)) continue;
      const texto = ev.resolve(structuredClone(s), { defId: 'asamblea_liga' }, 2, new Rng(1));
      const m = texto.match(/aplaudió; era de ([^.]+)\./);
      if (!m) continue;
      expect(s.rivals.map((r) => r.name)).toContain(m[1]);
      // "Desde la fecha que viene": la de esta semana no se multa (revisión del 20/12).
      const votado = structuredClone(s);
      ev.resolve(votado, { defId: 'asamblea_liga' }, 2, new Rng(1));
      expect(votado.multaConSeisDesde).toBe(s.week + 1);
      vistos++;
    }
    expect(vistos).toBeGreaterThan(0);
  });
});

describe('la fecha que se muda de cancha se muda en el fixture (dic 2026)', () => {
  /** La primera fecha en que el evento puede salir, con su partida. */
  function primera(id: string): GameState | null {
    const ev = getEvent(id);
    for (let seed = 1; seed <= 60; seed++) {
      const base = partidaNueva(seed);
      for (let week = 1; week < base.seasonLength; week++) {
        const s: GameState = { ...base, week };
        if (ev.canFire(s)) return s;
      }
    }
    return null;
  }

  it('el acto escolar: en la cancha de ellos, en un gimnasio alquilado o en la plaza; nunca en la nuestra', () => {
    const s = primera('cancha_tomada');
    expect(s).not.toBeNull();
    const ev = getEvent('cancha_tomada');
    // El aviso dice el día de la fecha y por qué un acto de escuela pisa un
    // partido de la noche (dic 2026).
    expect(ev.text(s!, { defId: 'cancha_tomada' })).toMatch(/el (lunes|martes|miércoles|jueves|viernes|sábado|domingo) hay acto escolar en el gimnasio, y el escenario y las sillas quedan armados/);
    const rivalId = userFixtureOfWeek(s!.world, s!.week)!.awayTeamId;
    const canchas = [0, 1, 2].map((opt) => {
      const r: GameState = structuredClone(s!);
      r.club.money = 500;
      ev.resolve(r, { defId: 'cancha_tomada' }, opt, new Rng(1));
      return userFixtureOfWeek(r.world, r.week)!.venueId;
    });
    const teamVenue = s!.world.teams.find((t) => t.id === rivalId)!.venueId;
    expect(canchas[0]).toBe(teamVenue);
    for (const c of canchas) expect(c).not.toBe('vn_user');
    for (const c of canchas) expect(s!.world.venues.some((v) => v.id === c) || c === 'vn_alquilado' || c === 'vn_plaza_barrio').toBe(true);
    // La fecha siguiente sigue donde estaba.
    const r: GameState = structuredClone(s!);
    ev.resolve(r, { defId: 'cancha_tomada' }, 0, new Rng(1));
    expect(userFixtureOfWeek(r.world, s!.week + 1)!.venueId).toBe(userFixtureOfWeek(s!.world, s!.week + 1)!.venueId);
  });

  it('el rival inundado que juega en nuestra cancha juega en nuestra cancha', () => {
    const ev = getEvent('gimnasio_rival_inundado');
    const s = primera('gimnasio_rival_inundado');
    expect(s).not.toBeNull();
    if (!s) return;
    expect(userFixtureOfWeek(s.world, s.week)!.venueId).not.toBe('vn_user');
    for (const opt of [0, 1]) {
      const r: GameState = structuredClone(s);
      ev.resolve(r, { defId: 'gimnasio_rival_inundado' }, opt, new Rng(1));
      expect(userFixtureOfWeek(r.world, r.week)!.venueId).toBe('vn_user');
    }
  });
});

describe('el préstamo al que se le da más tiempo vuelve (dic 2026)', () => {
  it('"Darle más tiempo" agenda el sobre, y el sobre trae los $70', () => {
    const s: GameState = { ...partidaNueva(3), week: 5 };
    const p = s.players.find((x) => !x.leftClub)!;
    p.commitment = 30; // corto de plata: no puede devolver todavía
    getEvent('prestamo_saldado').resolve(s, { defId: 'prestamo_saldado', playerId: p.id }, 0, new Rng(1));
    const agendado = (s.scheduledEvents ?? []).find((e) => e.defId === 'prestamo_tarde');
    expect(agendado?.playerId).toBe(p.id);
    const antes = s.club.money;
    getEvent('prestamo_tarde').resolve(s, { defId: 'prestamo_tarde', playerId: p.id }, 0, new Rng(1));
    expect(s.club.money).toBe(antes + 70);
  });
});

describe('los finales que se escapan (dic 2026)', () => {
  const finales = getEvent('finales_ajustados');
  /** Historial con marcadores a mano: [nuestros, de ellos]. */
  const conMarcadores = (marcadores: [number, number][]): GameState => {
    const s = partidaNueva(4);
    return {
      ...s,
      week: marcadores.length + 1,
      history: marcadores.map(([f, a], i) => ({ ...partido(i + 1, f > a), scoreFor: f, scoreAgainst: a })),
    };
  };

  it('aparece con dos de las últimas tres perdidas por tres o menos, la última incluida', () => {
    expect(finales.canFire(conMarcadores([[62, 63], [64, 65]]))).toBe(true);
    expect(finales.canFire(conMarcadores([[62, 63], [70, 60], [61, 64]]))).toBe(true);
    // Una paliza no es un final que se escapa.
    expect(finales.canFire(conMarcadores([[62, 63], [50, 65]]))).toBe(false);
    // Si la última se ganó, ya pasó.
    expect(finales.canFire(conMarcadores([[62, 63], [64, 65], [70, 60]]))).toBe(false);
    // En playoffs, no.
    const s = conMarcadores([[62, 63], [64, 65]]);
    expect(finales.canFire({ ...s, week: s.seasonLength + 1 })).toBe(false);
  });

  it('una vez por temporada', () => {
    const s = conMarcadores([[62, 63], [64, 65]]);
    const yaSalio = { ...s, eventLog: [{ id: 'finales_ajustados', season: s.seasonNumber, week: 2 }] };
    expect(finales.canFire(yaSalio)).toBe(false);
    const elAnio = { ...s, eventLog: [{ id: 'finales_ajustados', season: s.seasonNumber - 1, week: 2 }] };
    expect(finales.canFire(elAnio)).toBe(true);
  });

  it('el texto nombra los marcadores y al que lo plantea; cada salida toca la confianza', () => {
    const s = conMarcadores([[70, 60], [62, 63], [64, 65]]);
    const ev = { defId: 'finales_ajustados', ...finales.pickTargets!(s, new Rng(1)) };
    const texto = finales.text(s, ev);
    expect(texto).toContain('62-63');
    expect(texto).toContain('64-65');
    expect(texto).not.toContain('70-60');
    expect(texto).toContain(s.players.find((p) => p.id === ev.playerId)!.name);

    const ensayo = structuredClone(s);
    finales.resolve(ensayo, ev, 0, new Rng(1));
    const sano = (st: GameState) => st.players.filter((p) => !p.leftClub && p.status !== 'lesionado');
    expect(sano(ensayo).every((p, i) => p.confidence >= sano(s)[i].confidence)).toBe(true);
    expect(sano(ensayo).some((p, i) => p.physical < sano(s)[i].physical)).toBe(true);

    const cerrador = structuredClone(s);
    finales.resolve(cerrador, ev, 2, new Rng(1));
    const figura = [...sano(s)].sort((a, b) => b.technique - a.technique)[0];
    expect(cerrador.players.find((p) => p.id === figura.id)!.confidence).toBeGreaterThan(figura.confidence);
  });
});

describe('pasar el partido de día esquiva el momento del mundo (dic 2026)', () => {
  const ev = getEvent('cambio_de_dia');
  it('el recital del lunes deja de pisar el partido del miércoles; la semana de parciales, no', () => {
    let probados = 0;
    for (let seed = 1; seed <= 30 && probados < 2; seed++) {
      const base = partidaNueva(seed);
      for (let week = 1; week <= base.seasonLength; week++) {
        const s0: GameState = { ...base, week };
        if (!ev.canFire(s0)) continue;
        const dia = userGameDay(s0);
        const conRecital: GameState = { ...s0, weekMoment: { id: 'recital', title: 'Recital en el parque', text: 'x', day: dia } };
        const opcion = ev.options(conRecital, { defId: 'cambio_de_dia' })[0];
        expect(opcion.hint).toMatch(/esquiva el recital en el parque del/);
        const firmado = structuredClone(conRecital);
        const desenlace = ev.resolve(firmado, { defId: 'cambio_de_dia' }, 0, new Rng(1));
        expect(firmado.weekMoment).toBeNull();
        expect(desenlace).toMatch(/De rebote, el partido esquiva el recital/);
        // Sin firmar, el recital sigue.
        const plantado = structuredClone(conRecital);
        ev.resolve(plantado, { defId: 'cambio_de_dia' }, 1, new Rng(1));
        expect(plantado.weekMoment?.id).toBe('recital');
        // Los parciales duran toda la semana.
        const conParciales: GameState = { ...s0, weekMoment: { id: 'parciales', title: 'Semana de parciales', text: 'x', day: dia } };
        const p2 = structuredClone(conParciales);
        ev.resolve(p2, { defId: 'cambio_de_dia' }, 0, new Rng(1));
        expect(p2.weekMoment?.id).toBe('parciales');
        probados++;
        break;
      }
    }
    expect(probados).toBeGreaterThan(0);
  });
});

describe('el reclamo de minutos vuelve a salir (dic 2026)', () => {
  const ev = getEvent('minutos');
  it('lo encara el que viene masticando bronca por los minutos, aunque haya jugado un rato', () => {
    const s = partidaNueva(4);
    for (const p of s.players) { p.weeksBenched = 0; p.grievance = null; }
    expect(ev.canFire(s)).toBe(false);
    const chino = s.players.find((p) => !p.leftClub && p.status !== 'lesionado')!;
    chino.grievance = { cause: 'minutos', level: 1, hits: 1, season: s.seasonNumber, sinceWeek: 1, lastHitWeek: 1 };
    expect(ev.canFire(s)).toBe(true);
    const t = ev.pickTargets!(s, new Rng(1));
    expect(t?.playerId).toBe(chino.id);
    // Prometerle protagonismo baja la bronca: la promesa pasa a ser lo que está en juego.
    const prometido = structuredClone(s);
    ev.resolve(prometido, { defId: 'minutos', playerId: chino.id }, 0, new Rng(1));
    expect(prometido.players.find((p) => p.id === chino.id)!.grievance).toBeNull();
  });
});

describe('los eventos del historial pasan adelante (dic 2026)', () => {
  it('con tres derrotas al hilo, la comisión es el evento de la semana casi la mitad de las veces', async () => {
    const { rollEvent } = await import('../src/game/events');
    const s = conHistorial([true, false, false, false]);
    // La semana del clásico del barrio también pasa adelante (dic 2026): con el
    // fixture de cada partida, la fecha 5 de esta puede ser contra el vecino.
    // Acá se mide la comisión sola: si toca el clásico, la fecha es contra otro.
    if (getEvent('clasico_barrio').canFire(s)) {
      const otra = s.schedule.findIndex((id, i) => i !== s.week - 1 && !getEvent('clasico_barrio').canFire({ ...s, schedule: s.schedule.map((x, j) => (j === s.week - 1 ? id : j === i ? s.schedule[s.week - 1] : x)) }));
      s.schedule = s.schedule.map((x, j) => (j === s.week - 1 ? s.schedule[otra] : j === otra ? s.schedule[s.week - 1] : x));
    }
    expect(getEvent('clasico_barrio').canFire(s)).toBe(false);
    let comision = 0;
    const N = 300;
    for (let seed = 1; seed <= N; seed++) {
      const ev = rollEvent(structuredClone(s), new Rng(seed));
      if (ev?.defId === 'comision_aprieta') comision++;
    }
    // Antes, con su peso entre cuarenta eventos, salía una de cada treinta.
    expect(comision / N).toBeGreaterThan(0.35);
  });
});

describe('la bronca con el arbitraje es por un partido que se definió en el cierre (dic 2026)', () => {
  const ev = getEvent('arbitro_polemico');
  const conUltimo = (scoreFor: number, scoreAgainst: number): GameState => ({
    ...partidaNueva(4),
    week: 3,
    lastMatch: { ...partido(2, scoreFor > scoreAgainst), scoreFor, scoreAgainst },
  });

  it('sale con una derrota ajustada, no con una paliza ni con una victoria', () => {
    expect(ev.canFire(conUltimo(66, 70))).toBe(true);
    expect(ev.canFire(conUltimo(64, 70))).toBe(true);
    expect(ev.canFire(conUltimo(55, 78))).toBe(false);
    expect(ev.canFire(conUltimo(70, 66))).toBe(false);
  });

  it('nombra el partido del reclamo', () => {
    expect(ev.text(conUltimo(66, 70), { defId: 'arbitro_polemico' })).toContain('66-70 con Unión Vecinal');
  });
});

describe('después de la paliza (dic 2026)', () => {
  const ev = getEvent('paliza_recibida');
  const tras = (scoreFor: number, scoreAgainst: number, extra: Partial<GameState> = {}): GameState => {
    const s = partidaNueva(4);
    return { ...s, week: 4, history: [{ ...partido(3, scoreFor > scoreAgainst), scoreFor, scoreAgainst }], ...extra };
  };

  it('sale la semana siguiente a perder por quince o más, y no con una derrota corta', () => {
    expect(ev.canFire(tras(52, 74))).toBe(true);
    expect(ev.canFire(tras(60, 75))).toBe(true);
    expect(ev.canFire(tras(60, 74))).toBe(false);
    expect(ev.canFire(tras(80, 60))).toBe(false);
    // La paliza de hace dos fechas ya no es tema.
    expect(ev.canFire(tras(52, 74, { week: 5 }))).toBe(false);
  });

  it('una vez por temporada y nunca en playoffs', () => {
    const s = tras(52, 74);
    expect(ev.canFire({ ...s, eventLog: [{ id: 'paliza_recibida', season: s.seasonNumber, week: 2 }] })).toBe(false);
    expect(ev.canFire({ ...s, week: s.seasonLength + 1, history: [{ ...s.history[0], week: s.seasonLength }] })).toBe(false);
  });

  it('el que habla cita el marcador y la diferencia, y cada salida cobra algo', () => {
    const s = tras(52, 74);
    const targets = ev.pickTargets!(s, new Rng(1))!;
    const texto = ev.text(s, { defId: 'paliza_recibida', ...targets });
    expect(texto).toContain('52-74 con Unión Vecinal');
    expect(texto).toContain('Por 22');
    // Doble turno: piernas para todos los que entrenan.
    const antes = s.players.filter((p) => !p.leftClub && p.status !== 'lesionado').map((p) => p.physical);
    const d = structuredClone(s);
    ev.resolve(d, { defId: 'paliza_recibida', ...targets }, 1, new Rng(1));
    const despues = d.players.filter((p) => !p.leftClub && p.status !== 'lesionado').map((p) => p.physical);
    expect(despues.every((v, i) => v <= antes[i])).toBe(true);
    // Pizza: cuesta plata.
    const z = structuredClone(s);
    ev.resolve(z, { defId: 'paliza_recibida', ...targets }, 2, new Rng(1));
    expect(z.club.money).toBe(s.club.money - 25);
  });
});

describe('la figura del momento (dic 2026)', () => {
  const ev = getEvent('figura_tres_fechas');
  const con = (mvps: (string | null)[], extra: Partial<GameState> = {}, ganados = [true, true, true]): GameState => {
    const s = partidaNueva(4);
    const history = mvps.map((id, i) => {
      const name = s.players.find((p) => p.id === id)?.name ?? null;
      return { ...partido(2 + i, ganados[i]), mvpId: id, mvpName: name };
    });
    return { ...s, week: 2 + mvps.length, history, ...extra };
  };

  it('sale cuando el mismo fue figura del último y de tres de los últimos cuatro', () => {
    const s = partidaNueva(4);
    const [a, b] = s.players.filter((p) => !p.leftClub);
    expect(ev.canFire(con([a.id, a.id, a.id]))).toBe(true);
    expect(ev.canFire(con([a.id, b.id, a.id, a.id]))).toBe(true);
    expect(ev.canFire(con([b.id, a.id, a.id]))).toBe(false);
    expect(ev.canFire(con([a.id, a.id, a.id, b.id]))).toBe(false);
    expect(ev.canFire(con([a.id, a.id, null]))).toBe(false);
    expect(ev.canFire(con([a.id, a.id]))).toBe(false);
    // La racha de hace dos fechas ya no es tema.
    expect(ev.canFire(con([a.id, a.id, a.id], { week: 6 }))).toBe(false);
  });

  it('una vez por temporada, nunca en playoffs, y no si la figura se fue del club', () => {
    const s0 = partidaNueva(4);
    const a = s0.players[0];
    const s = con([a.id, a.id, a.id]);
    expect(ev.canFire({ ...s, eventLog: [{ id: 'figura_tres_fechas', season: s.seasonNumber, week: 3 }] })).toBe(false);
    expect(ev.canFire({ ...s, week: s.seasonLength + 1, history: s.history.map((m, i) => ({ ...m, week: s.seasonLength - 2 + i })) })).toBe(false);
    expect(ev.canFire({ ...s, players: s.players.map((p) => (p.id === a.id ? { ...p, leftClub: true } : p)) })).toBe(false);
  });

  it('nombra a la figura y cómo le fue al equipo; felicitarlo le pega al celoso', () => {
    const s0 = partidaNueva(4);
    const a = s0.players.find((p) => p.personality !== 'protagonista' && p.personality !== 'competitivo')!;
    const celoso = s0.players.find((p) => p.id !== a.id && p.personality === 'protagonista');
    const s = con([a.id, a.id, a.id], {}, [true, false, true]);
    const targets = ev.pickTargets!(s, new Rng(1))!;
    expect(targets.playerId).toBe(a.id);
    const texto = ev.text(s, { defId: 'figura_tres_fechas', ...targets });
    expect(texto).toContain(a.name);
    expect(texto).toContain('Tres fechas seguidas figura del partido');
    expect(texto).toContain('El equipo ganó dos de esos tres');
    const d = structuredClone(s);
    ev.resolve(d, { defId: 'figura_tres_fechas', ...targets }, 0, new Rng(1));
    const figDespues = d.players.find((p) => p.id === a.id)!;
    expect(figDespues.confidence).toBeGreaterThanOrEqual(a.confidence);
    if (celoso && targets.playerId2 === celoso.id) {
      expect(d.players.find((p) => p.id === celoso.id)!.motivation).toBeLessThan(celoso.motivation);
    }
    // La foto con todos: el club gana nombre en el barrio.
    const f = structuredClone(s);
    ev.resolve(f, { defId: 'figura_tres_fechas', ...targets }, 2, new Rng(1));
    expect(f.club.socialPrestige).toBeGreaterThan(s.club.socialPrestige);
  });

  it('"nos viene salvando" sólo si el equipo ganó la mayoría de esos partidos', () => {
    const s0 = partidaNueva(4);
    const a = s0.players.find((p) => !p.leftClub)!;
    const aplauso = (ganados: boolean[]) => {
      const s = con([a.id, a.id, a.id], {}, ganados);
      const targets = ev.pickTargets!(s, new Rng(1))!;
      return ev.resolve(structuredClone(s), { defId: 'figura_tres_fechas', ...targets }, 0, new Rng(1));
    };
    expect(aplauso([true, false, true])).toContain('que nos viene salvando');
    expect(aplauso([false, false, true])).not.toContain('salvando');
    expect(aplauso([false, false, false])).toContain('aunque no se nos dé');
  });
});

describe('el que falta seguido (dic 2026)', () => {
  const ev = getEvent('falta_seguido');
  /** Una partida en la fecha 4 donde `faltador` tiene esas últimas convocatorias y el resto vino siempre. */
  const con = (ultimas: ('p' | 'a' | 'f')[], extra: Partial<GameState> = {}) => {
    const s = partidaNueva(6);
    const activos = s.players.filter((p) => !p.leftClub);
    for (const p of activos) {
      p.status = 'disponible';
      p.record = { convocado: 3, presente: 3, avisoATiempo: 0, faltoSinAvisar: 0, cuotaEnFecha: 0, cuotaTarde: 0, asadosInvitado: 0, asadosFue: 0, ultimas: ['p', 'p', 'p'] };
    }
    const faltador = activos.find((p) => p.personality !== 'cumplidor' && p.personality !== 'veterano' && p.personality !== 'leal' && p.personality !== 'competitivo')!;
    faltador.record!.ultimas = ultimas;
    const voz = activos.find((p) => p.personality === 'cumplidor' || p.personality === 'veterano' || p.personality === 'leal' || p.personality === 'competitivo')!;
    const st: GameState = { ...s, week: 4, history: [partido(1, true), partido(2, false), partido(3, true)], ...extra };
    return { s: st, faltador, voz };
  };

  it('sale si faltó sin avisar a la última y a otra de las tres últimas, y lo dice uno de los que vinieron', () => {
    const { s, faltador } = con(['p', 'f', 'f']);
    expect(ev.canFire(s)).toBe(true);
    const t = ev.pickTargets!(s, new Rng(1))!;
    expect(t.playerId).toBe(faltador.id);
    const voz = s.players.find((p) => p.id === t.playerId2)!;
    expect(['cumplidor', 'veterano', 'leal', 'competitivo']).toContain(voz.personality);
    const texto = ev.text(s, { defId: 'falta_seguido', ...t });
    expect(texto).toContain(faltador.name);
    expect(texto).toContain('dos de las tres últimas fechas');
    expect(ev.canFire(con(['f', 'f', 'f']).s)).toBe(true);
  });

  it('no sale si la última vino, si avisó, en playoffs, ni dos veces en la temporada', () => {
    expect(ev.canFire(con(['f', 'f', 'p']).s)).toBe(false);
    expect(ev.canFire(con(['f', 'p', 'a']).s)).toBe(false);
    expect(ev.canFire(con(['a', 'a', 'f']).s)).toBe(false);
    const { s } = con(['p', 'f', 'f']);
    expect(ev.canFire({ ...s, week: s.seasonLength + 1, history: [partido(s.seasonLength, true)] })).toBe(false);
    expect(ev.canFire({ ...s, eventLog: [{ id: 'falta_seguido', season: s.seasonNumber, week: 2 }] })).toBe(false);
    // La falta es de la fecha de la semana pasada, no de hace un mes.
    expect(ev.canFire({ ...s, week: 6 })).toBe(false);
  });

  it('exigirle delante de todos les levanta el ánimo a los que vienen siempre; dejarlo pasar se los baja', () => {
    const { s, faltador } = con(['p', 'f', 'f']);
    const t = ev.pickTargets!(s, new Rng(1))!;
    const voz = s.players.find((p) => p.id === t.playerId2)!;
    const exigir = structuredClone(s);
    ev.resolve(exigir, { defId: 'falta_seguido', ...t }, 1, new Rng(1));
    expect(exigir.players.find((p) => p.id === voz.id)!.motivation).toBeGreaterThan(voz.motivation);
    expect(exigir.players.find((p) => p.id === faltador.id)!.motivation).toBeLessThan(faltador.motivation);
    const pasar = structuredClone(s);
    ev.resolve(pasar, { defId: 'falta_seguido', ...t }, 2, new Rng(1));
    expect(pasar.players.find((p) => p.id === voz.id)!.motivation).toBeLessThan(voz.motivation);
    expect(pasar.club.socialClimate).toBeLessThan(s.club.socialClimate);
  });
});

describe('las opciones que no convenían nunca (dic 2026)', () => {
  it('"pasarle el dato y esperar" a veces trae a la figura rival, y sin gastar', () => {
    const ev = getEvent('figura_rival_libre');
    const base = partidaNueva(4);
    const wp = base.world.players.find((p) => p.clubName)!;
    let vinieron = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = structuredClone(base);
      const antes = s.players.length;
      ev.resolve(s, { defId: 'figura_rival_libre', contactId: wp.id }, 1, new Rng(seed));
      if (s.players.length > antes) {
        vinieron++;
        expect(s.club.money).toBe(base.club.money);
      }
    }
    expect(vinieron).toBeGreaterThan(0);
    expect(vinieron).toBeLessThan(30);
  });

  it('rechazar la foto del almacén cuida la imagen, y aceptarla tiene su costo', () => {
    const ev = getEvent('sponsor_local');
    const a = partidaNueva(4);
    const b = structuredClone(a);
    ev.resolve(a, { defId: 'sponsor_local' }, 0, new Rng(1));
    ev.resolve(b, { defId: 'sponsor_local' }, 1, new Rng(1));
    expect(b.club.sportPrestige).toBeGreaterThan(a.club.sportPrestige);
    expect(a.club.money).toBeGreaterThan(b.club.money);
  });
});

describe('el que llega con la temporada empezada queda en la historia del club (dic 2026)', () => {
  function enLaFecha3(): GameState {
    let s = partidaNueva(3);
    s = jugarFecha(s);
    s = jugarFecha({ ...s, pendingEvent: null });
    return { ...s, pendingEvent: null };
  }
  const nuevos = (antes: GameState, despues: GameState) =>
    despues.players.filter((p) => !antes.players.some((a) => a.id === p.id));

  for (const [defId, conSponsor] of [['sobrino_socio', false], ['prueba_jugador', false], ['sponsor_hijo', true]] as const) {
    it(`${defId}: la llegada se anota en el club y la ficha la fecha en la semana de hoy`, () => {
      let s = enLaFecha3();
      if (conSponsor) s = { ...s, sponsor: ofrecerSponsor(s, new Rng(1)) };
      const antes = s;
      s = paso({ ...s, pendingEvent: { defId } }, { type: 'RESOLVE_EVENT', optionIndex: 0 });
      const [nuevo] = nuevos(antes, s);
      expect(nuevo).toBeDefined();
      const llegada = s.clubTimeline.filter((e) => e.kind === 'llegada' && e.text.includes(nuevo.name));
      expect(llegada).toHaveLength(1);
      expect(llegada[0].week).toBe(s.week);
      for (const e of nuevo.timeline.filter((x) => x.kind === 'llegada')) expect(e.week).toBe(s.week);
    });
  }

  it('el que no pasa la prueba también se anota al irse', () => {
    let s = enLaFecha3();
    const antes = s;
    s = paso({ ...s, pendingEvent: { defId: 'prueba_jugador' } }, { type: 'RESOLVE_EVENT', optionIndex: 0 });
    const [nuevo] = nuevos(antes, s);
    s = paso({ ...s, pendingEvent: { defId: 'prueba_veredicto', playerId: nuevo.id } }, { type: 'RESOLVE_EVENT', optionIndex: 1 });
    expect(s.players.find((p) => p.id === nuevo.id)!.leftClub).toBe(true);
    expect(s.clubTimeline.some((e) => e.kind === 'salida' && e.text.includes(nuevo.name))).toBe(true);
  });

  it('el veredicto dice cómo fue la prueba y la pista mira la nota media (dic 2026)', () => {
    // Jugando la T4: "Se cumplió el período de prueba de Joaco Píriz. ¿se
    // queda o no?" sin un dato, con dos fechas jugadas y la cuota sin pagar.
    let s = enLaFecha3();
    const antes = s;
    s = paso({ ...s, pendingEvent: { defId: 'prueba_jugador' } }, { type: 'RESOLVE_EVENT', optionIndex: 0 });
    const [nuevo] = nuevos(antes, s);
    const veredicto = getEvent('prueba_veredicto');
    const ev = { defId: 'prueba_veredicto', playerId: nuevo.id };
    const conPrueba = (cambios: Partial<GameState['players'][number]>): GameState => ({
      ...s,
      players: s.players.map((p) => (p.id === nuevo.id ? { ...p, ...cambios } : p)),
    });
    const partido = (rating: number) => ({ season: s.seasonNumber, week: s.week, rivalName: 'X', minutes: 20, rating, mvp: false, won: true, points: 4, rebounds: 2, assists: 1 });

    const sinJugar = conPrueba({ matchLog: [] });
    expect(veredicto.text(sinJugar, ev)).toContain('No llegó a jugar ningún partido');
    expect(veredicto.options(sinJugar, ev)[0].hint).toBe('Casi no lo viste jugar: es una apuesta');

    // Rindió en general aunque el último partido haya sido flojo.
    const jugo = conPrueba({
      matchLog: [partido(8), partido(5)],
      lastRating: 5,
      feeStatus: 'pendiente',
      weeksUnpaid: 2,
      record: { ...(nuevo.record ?? ({} as NonNullable<typeof nuevo.record>)), convocado: 3, presente: 2 },
    });
    const texto = veredicto.text(jugo, ev);
    expect(texto).toContain('Jugó 2 partidos (nota media 6,5)');
    expect(texto).toContain('vino a 2 de 3 convocatorias');
    expect(texto).toContain('la cuota la debe hace 2 semanas');
    expect(veredicto.options(jugo, ev)[0].hint).toBe('Rindió: buena incorporación');

    const flojo = conPrueba({ matchLog: [partido(5)], lastRating: 5, feeStatus: 'pagada', weeksUnpaid: 0 });
    expect(veredicto.text(flojo, ev)).toContain('Jugó un partido (nota 5); la cuota, al día.');
    expect(veredicto.options(flojo, ev)[0].hint).toBe('Apostás a que levante');
  });
});

/**
 * Tres eventos y la previa decidían la localía por la paridad de la fecha
 * (impar = local). En la fase regular coincide, pero en las copas es local
 * el mejor ubicado: después de una semifinal en casa, "El tercer tiempo de
 * ellos" abría la cantina del rival (dic 2026).
 */
describe('la localía sale del fixture, no de la paridad (dic 2026)', () => {
  it('después de la semifinal, la cantina del rival sólo si fuimos visitantes', async () => {
    const { somosLocales } = await import('../src/game/world');
    const cantina = getEvent('cantina_rival');
    let probados = 0;
    for (let seed = 1; seed <= 30 && probados < 2; seed++) {
      let s = partidaNueva(seed);
      let guard = 0;
      while (s.phase === 'planning' && s.week <= s.seasonLength + 1 && guard++ < 20) s = jugarFecha(s);
      if (s.phase !== 'planning' || s.week !== s.seasonLength + 2 || s.lastMatch?.week !== s.seasonLength + 1) continue;
      const local = somosLocales(s.world, s.lastMatch.week);
      const fx = userFixtureOfWeek(s.world, s.lastMatch.week)!;
      expect(local).toBe(fx.homeTeamId === 'tm_user');
      // Un rival con cantina, para que sólo decida la localía.
      s.lastMatch = { ...s.lastMatch, rivalName: 'Sportivo Artigas', forfeit: false };
      expect(cantina.canFire(s)).toBe(!local);
      probados++;
    }
    expect(probados).toBeGreaterThan(0);
  });
});

/**
 * Promesas de los eventos que el motor no cumplía (dic 2026, auditoría de
 * events.ts): la multa y el préstamo que se esfumaban en el verano, el
 * aporte que "subía" estando en el tope y el que "se fue a enfrente" y en el
 * verano iba a parar a cualquier club.
 */
describe('lo que los eventos prometen, pasa (dic 2026)', () => {
  it('la multa impaga no sale tan tarde que el segundo mail caiga después del cierre', () => {
    const s = partidaNueva(3);
    s.club.organization = 20;
    s.lastMatch = { ...(s.history[0] ?? ({} as MatchResult)), forfeit: false, rivalName: 'Unión Vecinal' } as MatchResult;
    const multa = getEvent('multa_liga');
    s.week = s.seasonLength - 2;
    expect(multa.canFire(s)).toBe(true);
    s.week = s.seasonLength - 1;
    expect(multa.canFire(s)).toBe(false);
  });

  it('"Darle más tiempo" al préstamo vence antes del cierre', () => {
    const prestamo = getEvent('prestamo_club');
    const s = partidaNueva(3);
    s.club.money = 500;
    s.week = s.seasonLength - 4;
    expect(prestamo.canFire(s)).toBe(false);
    // El que debe y pide más tiempo en la última fecha posible (la 8).
    const t = partidaNueva(3);
    const p = t.players.find((x) => !x.leftClub)!;
    p.commitment = 40;
    t.week = t.seasonLength - 1;
    getEvent('prestamo_saldado').resolve(t, { defId: 'prestamo_saldado', playerId: p.id }, 0, new Rng(1));
    const tarde = (t.scheduledEvents ?? []).find((e) => e.defId === 'prestamo_tarde')!;
    expect(tarde.week).toBeLessThanOrEqual(t.seasonLength);
  });

  it('el hijo del sponsor no "sube el aporte" si ya está en el tope', async () => {
    const { BALANCE } = await import('../src/game/balance');
    const s = partidaNueva(3);
    s.sponsor = { ...(s.sponsor ?? ({} as NonNullable<GameState['sponsor']>)), name: 'La ferretería de Don Aldo', weekly: BALANCE.economy.sponsorMaxWeekly } as NonNullable<GameState['sponsor']>;
    const ev = getEvent('sponsor_hijo');
    expect(ev.options(s, { defId: 'sponsor_hijo' })[0].hint).toMatch(/tope/);
    const texto = ev.resolve(s, { defId: 'sponsor_hijo' }, 0, new Rng(1));
    expect(texto).not.toMatch(/sube a/);
    expect(s.news[0].text).not.toMatch(/subió el aporte/);
  });

  it('el que se fue al club del DT que lo tentó juega ahí la temporada que viene', async () => {
    const { evolveWorldOffseason } = await import('../src/game/world');
    const s = partidaNueva(3);
    const club = s.rivals[2].name;
    const p = s.players.find((x) => !x.leftClub && x.age < 30)!;
    p.leftClub = true;
    p.seFueA = club;
    for (let seed = 1; seed <= 5; seed++) {
      const r = evolveWorldOffseason(structuredClone(s), new Rng(seed));
      expect(r.players.find((w) => w.id === `wp_x_${p.id}`)?.clubName).toBe(club);
    }
  });
});

/**
 * El amigo a prueba entrena con el grupo pero no está en `players`: otro
 * recluta podía sacar su mismo nombre y, al confirmarlo, el plantel tenía
 * dos "Colo" Ferreira (lo encontró el fuzz, dic 2026).
 */
describe('el que está a prueba ya tiene nombre (dic 2026)', () => {
  it('un recluta nuevo no se llama como el amigo a prueba', async () => {
    const { RECRUIT_NAMES } = await import('../src/data/recruits');
    const { getAction } = await import('../src/game/actions');
    for (const nombre of RECRUIT_NAMES) {
      for (let seed = 1; seed <= 6; seed++) {
        const s = partidaNueva(3);
        s.club.money = 1000;
        s.trialCandidate = {
          player: { ...s.players[0], id: 'prueba', name: nombre },
          inviterId: s.players[1].id,
          inviterName: s.players[1].name,
          arrivedWeek: s.week,
          practiceRating: null,
          practiceNote: '',
        };
        getAction('recruit').apply(s, new Rng(seed));
        const activos = s.players.filter((p) => !p.leftClub).map((p) => p.name);
        expect(activos).not.toContain(nombre);
      }
    }
  });
});

describe('el cambio de día habla de la cancha sólo si es la de ellos (dic 2026)', () => {
  it('de locales el motivo no es "nos quedamos sin gimnasio", y el "no" no cuenta el partido en pasado', async () => {
    const { somosLocales } = await import('../src/game/world');
    const ev = getEvent('cambio_de_dia');
    const vistos = { local: 0, visita: 0 };
    for (let seed = 1; seed <= 30; seed++) {
      const base = partidaNueva(seed);
      for (let week = 1; week <= base.seasonLength; week++) {
        const s: GameState = { ...base, week };
        if (!ev.canFire(s)) continue;
        const texto = ev.text(s, { defId: 'cambio_de_dia' });
        if (somosLocales(s.world, week)) {
          vistos.local++;
          expect(texto).not.toMatch(/nos quedamos sin/);
        } else {
          vistos.visita++;
          expect(texto).toMatch(/nos quedamos sin/);
        }
        const plantado: GameState = structuredClone(s);
        expect(ev.resolve(plantado, { defId: 'cambio_de_dia' }, 1, new Rng(1))).not.toMatch(/Jugaron/);
      }
    }
    expect(vistos.local).toBeGreaterThan(0);
    expect(vistos.visita).toBeGreaterThan(0);
  });
});

describe('los eventos dicen el día de partido de la liga, no "el lunes" (dic 2026)', () => {
  it('con la fecha un martes, "el martes"; con la fecha un domingo, el torneo relámpago es el sábado', () => {
    const base = partidaNueva(4);
    const conFecha = (fecha: string): GameState => {
      const t: GameState = structuredClone(base);
      userFixtureOfWeek(t.world, t.week)!.date = fecha;
      return t;
    };
    const martes = conFecha('2026-04-07');
    expect(userGameDay(martes)).toBe('martes');
    // La racha: el almacenero cuenta que el barrio va a la cancha el día de la fecha.
    const racha = getEvent('racha_barrio');
    const conHistoria: GameState = {
      ...martes,
      history: [1, 2, 3].map((w) => ({ week: w, won: true, scoreFor: 70, scoreAgainst: 60, forfeit: false }) as unknown as MatchResult),
    };
    expect(racha.text(conHistoria, { defId: 'racha_barrio' })).toMatch(/El martes va medio barrio/);
    // Los finales ajustados: "Las piernas, el martes, van a pasar factura".
    const finales = getEvent('finales_ajustados');
    const r: GameState = structuredClone(martes);
    const voz = r.players.find((p) => !p.leftClub)!;
    expect(finales.resolve(r, { defId: 'finales_ajustados', playerId: voz.id }, 0, new Rng(1))).toMatch(/el martes, van a pasar factura/);
    // El torneo relámpago no cae el mismo domingo del partido.
    const torneo = getEvent('torneo_relampago');
    expect(torneo.text(conFecha('2026-04-12'), { defId: 'torneo_relampago' })).toMatch(/torneo relámpago el sábado/);
    expect(torneo.text(martes, { defId: 'torneo_relampago' })).toMatch(/torneo relámpago el domingo/);
  });
});

describe('la cita y la llamada no caen el día del partido (ene 2027)', () => {
  it('en la liga de los martes, la comisión cita y el delegado llama otro día; en la del lunes, el martes', () => {
    const base = partidaNueva(4);
    const conFecha = (fecha: string): GameState => {
      const t: GameState = structuredClone(base);
      userFixtureOfWeek(t.world, t.week)!.date = fecha;
      return t;
    };
    const lunes = conFecha('2026-04-06');
    const martes = conFecha('2026-04-07');
    expect(userGameDay(lunes)).toBe('lunes');
    expect(userGameDay(martes)).toBe('martes');
    const comision = getEvent('comision_aprieta');
    const conDerrotas = (t: GameState): GameState => ({
      ...t,
      history: [1, 2, 3].map((w) => ({ week: w, won: false, scoreFor: 60, scoreAgainst: 70, forfeit: false }) as unknown as MatchResult),
    });
    expect(comision.text(conDerrotas(lunes), { defId: 'comision_aprieta' })).toMatch(/^Te citan un martes a las nueve/);
    expect(comision.text(conDerrotas(martes), { defId: 'comision_aprieta' })).toMatch(/^Te citan un miércoles a las nueve/);
    const cambio = getEvent('cambio_de_dia');
    expect(cambio.text(lunes, { defId: 'cambio_de_dia' })).toMatch(/te llama un martes a la noche: "El lunes/);
    expect(cambio.text(martes, { defId: 'cambio_de_dia' })).toMatch(/te llama un miércoles a la noche: "El martes/);
  });
});
