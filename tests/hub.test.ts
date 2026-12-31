import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Hub, hubReadiness, sugerenciaTranquila } from '../src/ui/Hub';
import { partidaNueva, paso, resolverEventos } from './jugar';
import { objectiveProgress } from '../src/game/objectives';
import { partirAviso, watchItems } from '../src/ui/watch';
import { jugarFecha } from './jugar';
import type { GameState } from '../src/game/types';

describe('tablero A', () => {
  it('no confunde sanos con confirmados ni arrastra la convocatoria anterior', () => {
    let s = resolverEventos(partidaNueva(11));
    expect(hubReadiness(s).confirmed).toBeNull();
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    expect(hubReadiness(s).confirmed).toBe(s.callUp.filter(p => p.status === 'confirmado').length);
    s.phase = 'matchResult';
    expect(hubReadiness(s).confirmed).toBeNull();
  });
  it('con la lista pasada, "de baja" cuenta a los que no vienen, no sólo a lesionados y suspendidos', () => {
    let s = resolverEventos(partidaNueva(11));
    const plantel = s.players.filter((p) => !p.leftClub).length;
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    // Que haya al menos un ausente para que la cuenta signifique algo.
    const e = s.callUp.find((c) => c.status === 'confirmado')!;
    e.status = 'ausente';
    const r = hubReadiness(s);
    const confirmados = s.callUp.filter((c) => c.status === 'confirmado').length;
    expect(r.confirmed).toBe(confirmados);
    expect(r.unavailable).toBe(plantel - confirmados);
    expect(r.confirmed! + r.unavailable).toBe(plantel);
  });
  it('descuenta bajas y suspensiones de la disponibilidad', () => {
    const s = partidaNueva(11);
    const p = s.players.find(p => !p.leftClub && p.status !== 'lesionado')!;
    const before = hubReadiness(s).available;
    p.suspendedWeeks = 1;
    expect(hubReadiness(s).available).toBe(before - 1);
  });
  it('muestra rival y preparación al debut, y resuelve calendarios sin próximo cruce', () => {
    const s = resolverEventos(partidaNueva(11));
    const html = renderToStaticMarkup(createElement(Hub, { state: s }));
    expect(html).toContain('Preparar el partido');
    expect(html).toContain('disponibles · sin confirmar');
    expect(html).toContain('La historia empieza en la cancha');
    s.schedule = [];
    expect(renderToStaticMarkup(createElement(Hub, { state: s }))).toContain('Sin partido programado');
  });
  it('de la temporada 2 en adelante, sin partidos jugados, cuenta la temporada pasada en vez de "la historia empieza"', () => {
    const s = resolverEventos(partidaNueva(11));
    s.seasonNumber = 2;
    s.lastMatch = null;
    s.pastSeasons = [
      {
        season: 1,
        record: '8-1',
        position: 1,
        outcome: '¡Campeones de la Copa de Oro!',
        money: 1256,
        division: 'Liga Universitaria · Divisional B',
        moved: { kind: 'ascenso', to: 'Divisional A' },
      },
    ];
    const html = renderToStaticMarkup(createElement(Hub, { state: s }));
    expect(html).toContain('La temporada pasada');
    expect(html).toContain('Temporada 1 · Divisional B');
    expect(html).toContain('¡Campeones de la Copa de Oro!');
    expect(html).toContain('Subimos a la Divisional A.');
    expect(html).not.toContain('La historia empieza en la cancha');
    // Un save viejo sin categoría ni movimiento tampoco inventa nada.
    s.pastSeasons = [{ season: 1, record: '4-5', position: 6, outcome: 'Temporada para el olvido', money: 80 }];
    const viejo = renderToStaticMarkup(createElement(Hub, { state: s }));
    expect(viejo).toContain('Temporada 1</span>');
    expect(viejo).not.toContain('Subimos');
    expect(viejo).not.toContain('Bajamos');
  });
});

describe('el que se rompió en el partido no "sigue" en la enfermería (dic 2026)', () => {
  it('después del partido, el recién lesionado sale como tal y el de antes como siempre', () => {
    const base = partidaNueva(11);
    const s: GameState = structuredClone({ ...base, phase: 'matchResult' as const });
    const [hoy, antes] = s.players.filter((p) => !p.leftClub);
    for (const p of [hoy, antes]) {
      p.status = 'lesionado';
      p.injuryWeeks = 2;
      p.injuryReason = 'fisica';
    }
    hoy.timeline.push({ season: s.seasonNumber, week: s.week, kind: 'lesion', text: 'Se lesionó en pleno partido: se dobló el tobillo.' });
    const textos = watchItems(s).map((i) => i.text).join(' | ');
    expect(textos).toContain(`${hoy.name} salió lesionado del partido: 2 semanas afuera.`);
    expect(textos).toContain(`${antes.name} sigue en la enfermería: le faltan 2 semanas.`);
    expect(watchItems({ ...s, phase: 'planning' }).map((i) => i.text).join(' | ')).toContain(`${hoy.name} y ${antes.name} siguen en la enfermería`);
  });

  it('con una semana de baja tampoco "recibe el alta": salió lesionado, como el otro de esa noche', () => {
    const base = partidaNueva(11);
    const s: GameState = structuredClone({ ...base, phase: 'matchResult' as const });
    const [uno, dos] = s.players.filter((p) => !p.leftClub);
    for (const [p, w] of [[uno, 1], [dos, 2]] as const) {
      p.status = 'lesionado';
      p.injuryWeeks = w;
      p.injuryReason = 'fisica';
      p.timeline.push({ season: s.seasonNumber, week: s.week, kind: 'lesion', text: 'Se lesionó en pleno partido: se dobló el tobillo.' });
    }
    const textos = watchItems(s).map((i) => i.text).join(' | ');
    expect(textos).not.toMatch(/alta/);
    expect(textos).toContain(`${uno.name} (una semana) y ${dos.name} (2 semanas) salieron lesionados del partido.`);
    // Solo, con una semana.
    const solo: GameState = structuredClone(s);
    solo.players.find((p) => p.id === dos.id)!.status = 'disponible';
    expect(watchItems(solo).map((i) => i.text).join(' | ')).toContain(`${uno.name} salió lesionado del partido: una semana afuera.`);
  });
});

describe('la semana tranquila sugiere lo que la caja deja hacer (dic 2026)', () => {
  it('no propone el asado si no alcanza, ni nada fuera de la planificación', () => {
    const s = resolverEventos(partidaNueva(11));
    expect(sugerenciaTranquila({ ...s, club: { ...s.club, money: 1000 } })).toMatch(/entrenar o hacer un asado/);
    const justo = sugerenciaTranquila({ ...s, club: { ...s.club, money: 106 } });
    expect(justo).toMatch(/entrenar/);
    expect(justo).not.toMatch(/hacer un asado/);
    expect(sugerenciaTranquila({ ...s, club: { ...s.club, money: 5 } })).toMatch(/sponsor/);
    expect(sugerenciaTranquila({ ...s, phase: 'callUp' })).toBe('');
  });
});

describe('lo que pide la comisión dice cómo va (dic 2026)', () => {
  it('cada encargo tiene su número al lado, sin NaN ni undefined', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = partidaNueva(seed);
      for (const obj of s.objectives) {
        const p = objectiveProgress(s, obj);
        expect(p, obj.id).toBeTruthy();
        expect(p).not.toMatch(/NaN|undefined|\$-/);
      }
    }
  });
});

describe('los avisos del Tablero tienen título corto (dic 2026)', () => {
  it('ningún aviso largo queda entero en negrita: se parte antes del carácter 90', () => {
    // "Así la semana cierra en rojo ($0 en caja, $210 de ingresos contra $245 de
    // gastos) y la comisión te cita: …" no tenía dónde partirse y ocupaba cinco
    // renglones en negrita: el tercer aviso quedaba cortado.
    const largos: string[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      let s = resolverEventos(partidaNueva(seed));
      // Con la caja vacía salen también los avisos de plata.
      if (seed % 3 === 0) s = { ...s, club: { ...s.club, money: 0 } };
      for (let f = 0; f < 9 && s.phase !== 'seasonEnd' && s.phase !== 'gameOver'; f++) {
        for (const i of watchItems(s)) {
          const [titulo, bajada] = partirAviso(i.text);
          if (!bajada && titulo.length > 90) largos.push(titulo);
        }
        s = resolverEventos(jugarFecha(s));
      }
    }
    expect(largos).toEqual([]);
  });
});

describe('la lesión del entrenamiento es de esta semana (dic 2026)', () => {
  it('queda en la ficha y el Tablero no dice que "sigue" en la enfermería', () => {
    let casos = 0;
    for (let seed = 1; seed <= 120 && casos < 3; seed++) {
      let s = resolverEventos(partidaNueva(seed));
      s = paso(s, { type: 'TOGGLE_ACTION', id: 'training' });
      s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      const roto = s.players.find((p) => p.timeline.some((e) => e.text === 'Se resintió en el entrenamiento: una semana afuera.'));
      if (!roto) continue;
      casos++;
      expect(roto.status).toBe('lesionado');
      const textos = watchItems(s).map((w) => w.text);
      expect(textos.some((t) => t.includes(`${roto.name} se resintió en el entrenamiento: se pierde esta fecha`))).toBe(true);
      expect(textos.some((t) => t.includes(roto.name) && /recibe el alta/.test(t))).toBe(false);
      expect(textos.some((t) => t.includes(roto.name) && /sigue[n]? en la enfermería/.test(t))).toBe(false);
    }
    expect(casos).toBeGreaterThan(0);
  });
});

/**
 * Auditoría de los textos que afirman reglas (dic 2026): el aviso de caja
 * justa decía "si alguno no paga la cuota, queda en rojo" con $89 de margen
 * (una cuota son $30), y el Tablero sugería buscar sponsor con uno activo.
 */
describe('el Tablero dice la regla que corre (dic 2026)', () => {
  it('la caja justa dice cuántas cuotas faltantes la dejan en rojo', async () => {
    const { projectedWeekClose } = await import('../src/game/economy');
    const s = resolverEventos(partidaNueva(11));
    const base = projectedWeekClose(s).close;
    s.club.money += 75 - base;
    expect(projectedWeekClose(s).close).toBe(75);
    const aviso = watchItems(s).find((w) => w.kind === 'plata')!;
    expect(aviso.text).toContain('si 3 no pagan la cuota');
    s.club.money -= 60;
    expect(watchItems(s).find((w) => w.kind === 'plata')!.text).toContain('si alguno no paga la cuota');
  });

  it('con un sponsor activo no sugiere buscar otro', () => {
    const s = resolverEventos(partidaNueva(11));
    s.club.money = 0;
    s.sponsor = { name: 'La ferretería de Don Aldo', weekly: 60 } as NonNullable<GameState['sponsor']>;
    s.sponsorWeeks = 3;
    expect(sugerenciaTranquila(s)).not.toMatch(/sponsor/);
  });
});

describe('el aviso de las dos técnicas mira si hay fecha después y si él juega (dic 2026)', () => {
  // Tablero de la final de una T4: "\"Colo\" Ferreira acumula 2 técnicas y
  // dirige Suárez… Una protesta y se pierde la fecha siguiente", con Ferreira
  // lesionado y sin fecha siguiente (en el verano se borran las técnicas).
  const avisoDeTecnicas = (s: GameState) => watchItems(s).filter((i) => /acumula 2 técnicas/.test(i.text));
  const conDos = (s: GameState, id: string, extra: Partial<GameState['players'][number]> = {}): GameState => ({
    ...s,
    players: s.players.map((p) => (p.id === id ? { ...p, seasonTechs: 2, suspendedWeeks: 0, ...extra } : p)),
  });

  it('en fase regular avisa al sano y no al lesionado', () => {
    const s = resolverEventos(partidaNueva(3));
    const [uno, otro] = s.players.filter((p) => !p.leftClub && (p.injuryWeeks ?? 0) === 0);
    expect(avisoDeTecnicas(conDos(s, uno.id))).toHaveLength(1);
    expect(avisoDeTecnicas(conDos(s, otro.id, { injuryWeeks: 1, status: 'lesionado' }))).toHaveLength(0);
  });

  it('antes de la final no avisa: no hay fecha siguiente', async () => {
    const { cruceDelClub } = await import('../src/game/playoffs');
    let vistas = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      let s = partidaNueva(seed);
      s = { ...s, club: { ...s.club, money: 5000 } };
      let guard = 0;
      while (s.phase === 'planning' && ++guard < 20) {
        s = resolverEventos(s);
        if (cruceDelClub(s, s.week)?.round === 'final') break;
        s = jugarFecha(s);
      }
      if (s.phase !== 'planning' || cruceDelClub(s, s.week)?.round !== 'final') continue;
      vistas++;
      const sano = s.players.find((p) => !p.leftClub && (p.injuryWeeks ?? 0) === 0)!;
      expect(avisoDeTecnicas(conDos(s, sano.id))).toHaveLength(0);
    }
    expect(vistas).toBeGreaterThan(0);
  });
});

describe('el que se fue la semana pasada sale en el Tablero (dic 2026)', () => {
  it('lo dice la semana siguiente, con cuántos quedan, y a la otra ya no', () => {
    // Jugando por la interfaz, el becado de la pretemporada abandonó el club en
    // el cierre de la fecha 7 y la noticia quedó sólo en El club y la Historia:
    // el Tablero de la fecha 8 no decía nada.
    let s = resolverEventos(partidaNueva(11));
    s = resolverEventos(jugarFecha(s));
    const p = s.players.find((x) => !x.leftClub && x.status !== 'lesionado')!;
    p.status = 'al_borde';
    p.motivation = 0;
    s = resolverEventos(jugarFecha(s));
    const ido = s.players.find((x) => x.id === p.id)!;
    expect(ido.leftClub).toBe(true);
    const quedan = s.players.filter((x) => !x.leftClub).length;
    const aviso = watchItems(s).find((i) => i.who?.includes(p.id));
    expect(aviso?.text).toBe(`${p.name} dejó el club: se fue con la temporada en juego. Quedan ${quedan} en el plantel.`);
    expect(aviso?.tile).toBe('plantilla');
    s = resolverEventos(jugarFecha(s));
    expect(watchItems(s).some((i) => i.who?.includes(p.id))).toBe(false);
  });
});

describe('la fecha del segundo equipo sale en el Tablero (dic 2026)', () => {
  it('la semana siguiente dice cómo le fue y cómo va, y sin segundo equipo no dice nada', () => {
    // Jugando por la interfaz, el "B" jugó cinco fechas y ninguna pantalla del
    // recorrido de la semana lo nombró: sólo las noticias de El club.
    let s = resolverEventos(partidaNueva(11));
    expect(watchItems(s).some((i) => i.text.includes('"B"'))).toBe(false);
    s = paso(s, { type: 'REGISTER_SECOND_TEAM', leagueId: 'lg_montevideo', playerIds: s.players.map((p) => p.id) });
    s = resolverEventos(jugarFecha(s));
    const st = s.secondTeam!;
    const aviso = watchItems(s).find((i) => i.text.startsWith(st.name));
    expect(aviso).toBeDefined();
    const fila = st.table.find((r) => r.teamId === 'tm_user2')!;
    expect(aviso!.text).toContain(`Va ${fila.wins}-${fila.losses},`);
    expect(aviso!.cls).toBe(fila.wins > 0 ? 'good' : 'warn');
    expect(aviso!.tile).toBe('tabla');
  });
});

describe('el plantel corto se avisa (dic 2026)', () => {
  // En la T2 de una partida quedaron 8 y el Tablero decía "Semana tranquila".
  const conSanos = (n: number): GameState => {
    const s = resolverEventos(partidaNueva(11));
    const activos = s.players.filter((p) => !p.leftClub);
    activos.forEach((p, i) => {
      if (i >= n) {
        p.status = 'lesionado';
        p.injuryWeeks = 2;
      } else {
        p.status = 'disponible';
        p.suspendedWeeks = 0;
      }
    });
    return s;
  };
  const aviso = (s: GameState) => watchItems(s).find((w) => /Plantel corto|Plantel en el límite|No se juntan cinco/.test(w.text));

  it('con 9 sanos no dice nada; con 8, amarillo; con 6, rojo; con 4, que no se juntan cinco', () => {
    expect(aviso(conSanos(9))).toBeUndefined();
    const ocho = aviso(conSanos(8))!;
    expect(ocho.cls).toBe('warn');
    expect(ocho.text).toMatch(/^Plantel corto: 8 sanos para la fecha\. Con 2 bajas se juega con seis/);
    expect(aviso(conSanos(7))!.text).toMatch(/Con 1 baja se juega con seis/);
    const seis = aviso(conSanos(6))!;
    expect(seis.cls).toBe('bad');
    expect(seis.text).toMatch(/Con 2 bajas no se juntan cinco/);
    expect(aviso(conSanos(5))!.text).toMatch(/Con 1 baja no se juntan cinco/);
    expect(aviso(conSanos(4))!.text).toMatch(/^No se juntan cinco: 4 sanos/);
    // El título se parte antes del carácter 90 (como todos los avisos).
    for (const n of [4, 6, 8]) expect(partirAviso(aviso(conSanos(n))!.text)[1]).not.toBe('');
  });

  it('pasada la lista ya no aconseja largarla', () => {
    const s = conSanos(8);
    s.phase = 'callUp';
    expect(aviso(s)).toBeUndefined();
  });

  it('si la asamblea votó la multa con seis, la nombra', () => {
    const s = conSanos(8);
    s.multaConSeis = s.seasonNumber;
    s.multaConSeisDesde = 1;
    expect(aviso(s)!.text).toMatch(/la liga cobra la multa \(\$20\)/);
  });
});

