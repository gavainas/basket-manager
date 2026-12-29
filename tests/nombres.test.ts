import { describe, expect, it } from 'vitest';
import { apellido, apellidoEnEquipo, apodoOApellido, cortoEnPlantel, esMujer, listaY } from '../src/game/nombres';
import { CLUB_LORE } from '../src/data/clubLore';
import { createRecruit, RECRUIT_NAMES } from '../src/data/recruits';
import { Rng } from '../src/game/rng';

describe('cómo se nombra a la gente en corto (sep 2026)', () => {
  it('el apellido compuesto va entero: "Da Silva", no "Silva"', () => {
    // La pizarra decía "cuando Silva descanse a Silva" con el DT Agustín Da
    // Silva y nuestro base Facundo Silva.
    expect(apellido('Agustín Da Silva')).toBe('Da Silva');
    expect(apellido('Facundo Silva')).toBe('Silva');
    expect(apellido('"Chino" Rodríguez')).toBe('Rodríguez');
    expect(apellido('"Tato" Da Silva')).toBe('Da Silva');
    expect(apellido('Martín De León')).toBe('De León');
    // Un nombre de una sola palabra no rompe nada.
    expect(apellido('Cacho')).toBe('Cacho');
  });

  it('el apodo manda en la tira; sin apodo, el apellido', () => {
    expect(apodoOApellido('"Chino" Rodríguez')).toBe('Chino');
    expect(apodoOApellido('Agustín Da Silva')).toBe('Da Silva');
  });

  it('la lista lleva "y" antes del último', () => {
    expect(listaY([])).toBe('');
    expect(listaY(['Silva'])).toBe('Silva');
    expect(listaY(['Silva', 'Pereyra'])).toBe('Silva y Pereyra');
    expect(listaY(['Silva', 'Fernández', 'Viera'])).toBe('Silva, Fernández y Viera');
  });

  it('dos del mismo equipo con el mismo apellido llevan la inicial (nov 2026)', () => {
    const alejo = { id: 'a', firstName: 'Alejo', lastName: 'Píriz' };
    const nestor = { id: 'n', firstName: 'Néstor', lastName: 'Píriz' };
    const tomas = { id: 't', firstName: 'Tomás', lastName: 'Duarte' };
    expect(apellidoEnEquipo(alejo, [alejo, nestor, tomas])).toBe('A. Píriz');
    expect(apellidoEnEquipo(nestor, [alejo, nestor, tomas])).toBe('N. Píriz');
    expect(apellidoEnEquipo(tomas, [alejo, nestor, tomas])).toBe('Duarte');
    // Solo, o sin compañero que choque, el apellido alcanza.
    expect(apellidoEnEquipo(alejo, [alejo, tomas])).toBe('Píriz');
    // Si uno de los nuestros se apellida igual, el rival también lleva la inicial.
    const nestorNunez = { id: 'nn', firstName: 'Néstor', lastName: 'Núñez' };
    expect(apellidoEnEquipo(nestorNunez, [nestorNunez, tomas], ['Silva', 'Núñez'])).toBe('N. Núñez');
    expect(apellidoEnEquipo(tomas, [nestorNunez, tomas], ['Silva', 'Núñez'])).toBe('Duarte');
  });
});

describe('los DT que se ofrecen no se apellidan como el plantel (nov 2026)', () => {
  it('en ninguna semilla, y sin repetir apellido entre los tres', async () => {
    const { partidaNueva } = await import('./jugar');
    for (const seed of [1, 2, 3, 4, 5, 11, 21, 4000]) {
      const s = partidaNueva(seed);
      const nuestros = new Set(s.players.map((p) => apellido(p.name)));
      const dts = s.coachMarket.map((c) => apellido(c.name));
      expect(dts.filter((a) => nuestros.has(a)), `semilla ${seed}`).toEqual([]);
      expect(new Set(dts).size, `semilla ${seed}`).toBe(dts.length);
    }
  });
});

describe('dos del plantel con el mismo nombre corto (nov 2026)', () => {
  it('llevan la inicial del nombre; los demás, como siempre', () => {
    const plantel = ['Julián Ramos', 'Richard Ramos', '"Chino" Rodríguez', 'Facundo Silva'];
    expect(cortoEnPlantel('Julián Ramos', plantel)).toBe('J. Ramos');
    expect(cortoEnPlantel('Richard Ramos', plantel)).toBe('R. Ramos');
    expect(cortoEnPlantel('"Chino" Rodríguez', plantel)).toBe('Chino');
    expect(cortoEnPlantel('Facundo Silva', plantel)).toBe('Silva');
    // Dos con el mismo apodo: el apodo con su apellido.
    expect(cortoEnPlantel('"Chino" Rodríguez', [...plantel, '"Chino" Méndez'])).toBe('Chino Rodríguez');
  });
});

describe('el que llega no tiene un apellido a una letra de uno del plantel (dic 2026)', () => {
  it('con Martín Techera en el club no llega un "Techeira"', async () => {
    const { createRecruit, RECRUIT_NAMES } = await import('../src/data/recruits');
    const { Rng } = await import('../src/game/rng');
    const techeira = RECRUIT_NAMES.find((n) => /Techeira/.test(n));
    if (!techeira) return; // el pool cambió: nada que probar
    for (let seed = 1; seed <= 200; seed++) {
      const r = createRecruit(new Rng(seed), { taken: ['Martín Techera'] });
      expect(r.name).not.toMatch(/Techeira|Techera/);
    }
  });
});

describe('los reclutas no repiten nombre aunque se gaste la lista (P0-10, dic 2026)', () => {
  it('treinta reclutas seguidos en el mismo club tienen treinta nombres distintos', () => {
    const rng = new Rng(77);
    const taken: string[] = ['Martín Techera', 'Facundo Silva'];
    for (let i = 0; i < 30; i++) {
      const r = createRecruit(rng, { taken });
      expect(taken, `recluta ${i + 1}: ${r.name}`).not.toContain(r.name);
      taken.push(r.name);
    }
    // Los de la lista se usaron (menos Techeira, a una letra de Techera) y
    // después se armaron nombres nuevos.
    for (const n of RECRUIT_NAMES) {
      if (n === 'Pablo Techeira') expect(taken).not.toContain(n);
      else expect(taken).toContain(n);
    }
  });
});

describe('el que llega no se llama como uno que ya pasó por el club (dic 2026)', () => {
  // Jugando la T4: "Joaco Píriz dejó el club. Se mudó por trabajo" (T3) y
  // "Llegó Joaco Píriz (Base) a prueba por unas semanas" (T4), otra persona,
  // los dos en la Historia. Cada verano los que se fueron salen de `players`
  // y su nombre quedaba libre para el próximo recluta.
  it('el verano guarda el nombre de los que se fueron y el recluta no lo repite', async () => {
    const { partidaNueva, jugarTemporada } = await import('./jugar');
    const { startPreseason } = await import('../src/game/preseason');
    const { nombresEnUso } = await import('../src/game/nombres');
    let s = jugarTemporada(partidaNueva(4321));
    const ido = s.players.find((p) => !p.leftClub)!;
    s = { ...s, players: s.players.map((p) => (p.id === ido.id ? { ...p, leftClub: true } : p)) };
    const verano = startPreseason(s);
    expect(verano.players.some((p) => p.name === ido.name)).toBe(false);
    expect(verano.exNombres).toContain(ido.name);
    expect(nombresEnUso(verano)).toContain(ido.name);
    // Con todos los de la lista ya pasados por el club, el que llega es otro.
    const rng = new Rng(5);
    for (let i = 0; i < 20; i++) {
      const r = createRecruit(rng, { taken: nombresEnUso({ ...verano, exNombres: [...RECRUIT_NAMES] }) });
      expect(RECRUIT_NAMES).not.toContain(r.name);
    }
  });

  it('el mercado del verano no ofrece como desconocido a uno del pool que ya jugó con nosotros', async () => {
    const { buildMarket } = await import('../src/data/market');
    const base = buildMarket(new Rng(9), {});
    const ex = base.map((m) => m.name);
    for (let seed = 1; seed <= 20; seed++) {
      const market = buildMarket(new Rng(seed), { exNombres: ex.slice(0, 4) });
      for (const n of ex.slice(0, 4)) expect(market.map((m) => m.name)).not.toContain(n);
    }
  });
});

describe('la ficha no llama "club" a lo que no es un club (dic 2026)', () => {
  it('"El torneo de la oficina" va como "Antes de llegar"; "Deportivo La Curva", como club', async () => {
    const { esUnClub, PREVIOUS_TEAMS } = await import('../src/data/backgrounds');
    const { ORIGIN_SITUATIONS } = await import('../src/data/market');
    for (const t of ['El torneo de la oficina', 'Sin club conocido', 'Los picados del parque', 'Liga federada regional', 'Sin club', 'Histórico del club: vuelve del retiro', 'Canchas del parque']) {
      expect(esUnClub(t, ORIGIN_SITUATIONS), t).toBe(false);
    }
    for (const t of ['Deportivo La Curva', 'Unión Vecinal', 'Ferro del Norte', 'Juveniles de Ferro del Norte']) {
      expect(esUnClub(t, ORIGIN_SITUATIONS), t).toBe(true);
    }
    expect(PREVIOUS_TEAMS.filter((t) => !esUnClub(t, ORIGIN_SITUATIONS)).length).toBeGreaterThan(0);
  });
});

describe('el apellido con la inicial cuando dos lo comparten (dic 2026)', () => {
  it('"No fueron Ferreira, Romero…" con dos Romero en el plantel', async () => {
    const { apellidoEnPlantel } = await import('../src/game/nombres');
    const plantel = ['Iván Romero', 'Maxi Romero', 'Santiago Ferreira', '"Pela" Domínguez', 'Gabriel Da Silva'];
    expect(apellidoEnPlantel('Iván Romero', plantel)).toBe('I. Romero');
    expect(apellidoEnPlantel('Maxi Romero', plantel)).toBe('M. Romero');
    expect(apellidoEnPlantel('Santiago Ferreira', plantel)).toBe('Ferreira');
    expect(apellidoEnPlantel('"Pela" Domínguez', plantel)).toBe('Domínguez');
    // El DT, que no es del plantel, también se distingue si choca.
    expect(apellidoEnPlantel('Agustín Da Silva', plantel)).toBe('A. Da Silva');
  });
});

describe('las delegadas son delegadas, también las doñas (ene 2027)', () => {
  it('"Doña Chela" y "la Colo Fernández" son mujeres; "Don Aldo", "el Profe Núñez" y "Cacho Silveira", no', () => {
    expect(esMujer('Doña Chela')).toBe(true);
    expect(esMujer('Doña Esther Píriz')).toBe(true);
    expect(esMujer('la Colo Fernández')).toBe(true);
    expect(esMujer('Don Aldo')).toBe(false);
    expect(esMujer('el Profe Núñez')).toBe(false);
    expect(esMujer('Cacho Silveira')).toBe(false);
    expect(esMujer('el de la Mesa 5')).toBe(false);
  });

  it('cada delegado del lore con "Doña" o "la" adelante cuenta como mujer', () => {
    const delegados = Object.values(CLUB_LORE).map((l) => l.delegado).filter((d): d is string => !!d);
    const doñas = delegados.filter((d) => /^(Doña|la) /.test(d));
    expect(doñas.length).toBeGreaterThan(5);
    for (const d of doñas) expect(esMujer(d), d).toBe(true);
  });
});
