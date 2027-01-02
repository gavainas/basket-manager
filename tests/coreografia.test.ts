import { describe, expect, it } from 'vitest';
import { escenaDeCancha } from '../src/game/coreografia';
import { jugadasDelCuarto, type Jugada } from '../src/game/relato';
import type { GameState } from '../src/game/types';
import { jugarPartidoEntero, partidaNueva, paso, resolverEventos } from './jugar';

// La cancha en movimiento (dic 2026, pedido de Gabi): la coreografía dibuja
// lo que el partido decidió (quién anotó, cuántos puntos, el pase de verdad)
// y nada más. Es sólo presentación.

const nuestros = ['n1', 'n2', 'n3', 'n4', 'n5'];
const rivales = ['r1', 'r2', 'r3', 'r4', 'r5'];

function canasta(t: number, lado: 'nosotros' | 'rival', pts: 1 | 2 | 3, quienId: string, asisteId?: string): Jugada {
  return { minuto: `${Math.floor(t)}'`, t, marcador: '0-0', f: 0, a: 0, lado, pts, quienId, texto: '', asisteId };
}

const escena = (t: number, jugadas: Jugada[]) => escenaDeCancha({ t, inicioCuarto: 0, jugadas, nuestros, rivales });

describe('la cancha en movimiento (dic 2026)', () => {
  it('antes de nuestra canasta atacamos nosotros, hacia el aro de la derecha', () => {
    const e = escena(1.0, [canasta(1.5, 'nosotros', 2, 'n3')]);
    expect(e.atacan).toBe('nosotros');
    const xNuestro = nuestros.reduce((t, id) => t + e.pos[id].x, 0) / 5;
    expect(xNuestro).toBeGreaterThan(55);
  });

  it('antes de la canasta del rival ataca el rival, hacia la izquierda', () => {
    const e = escena(1.0, [canasta(1.5, 'rival', 2, 'r2')]);
    expect(e.atacan).toBe('rival');
    const xRival = rivales.reduce((t, id) => t + e.pos[id].x, 0) / 5;
    expect(xRival).toBeLessThan(45);
  });

  it('el triple se tira desde afuera de la línea, y el doble desde la pintura', () => {
    const triple = escena(1.47, [canasta(1.5, 'nosotros', 3, 'n2')]);
    expect(triple.tirador).toBe('n2');
    expect(triple.momento).toBe('tiro');
    // Afuera del arco de tres dibujado (25 × 44 % con centro en 102,5; 50).
    const p = triple.pos.n2;
    expect(((p.x - 102.5) / 25) ** 2 + ((p.y - 50) / 44) ** 2).toBeGreaterThan(1);
    const doble = escena(1.47, [canasta(1.5, 'nosotros', 2, 'n2')]);
    expect(doble.pos.n2.x).toBeGreaterThan(85);
  });

  it('en el libre: el tirador en la línea, tres defensores y dos de los nuestros en la llave', () => {
    const e = escena(1.4, [canasta(1.5, 'nosotros', 1, 'n1')]);
    expect(e.momento).toBe('libre');
    expect(e.pos.n1).toEqual({ x: 79.5, y: 50 });
    // A los costados de la pintura dibujada (y de 31 a 69), del fondo a la línea de libres (x 79,5).
    const enLaLlave = (id: string) => e.pos[id].x >= 79 && Math.abs(e.pos[id].y - 50) > 19 && Math.abs(e.pos[id].y - 50) < 30;
    expect(rivales.filter(enLaLlave)).toHaveLength(3);
    expect(nuestros.filter((id) => id !== 'n1').filter(enLaLlave)).toHaveLength(2);
  });

  it('con asistencia, la pelota pasa por el que la dio antes del tiro', () => {
    const e = escena(1.15, [canasta(1.5, 'nosotros', 2, 'n5', 'n1')]);
    expect(e.pasador).toBe('n1');
    expect(e.momento).toBe('pase');
  });

  it('recién anotada, la pelota está en el aro', () => {
    const e = escena(1.55, [canasta(1.5, 'nosotros', 3, 'n2')]);
    expect(e.momento).toBe('canasta');
    expect(e.pelota.x).toBeGreaterThan(90);
    expect(e.puntos).toBe(3);
  });

  it('el minuto pedido junta a los cinco en ronda; la técnica lleva un juez al medio', () => {
    const minuto: Jugada = { minuto: "1'", t: 1, marcador: '0-0', f: 0, a: 0, lado: 'nosotros', pts: 0 as never, texto: 'Minuto pedido: el equipo se junta.', tipo: 'nota' };
    expect(escena(1.1, [minuto]).momento).toBe('minuto');
    const tecnica: Jugada = { ...minuto, texto: 'Técnica para Silva por protestar.' };
    const e = escena(1.1, [tecnica]);
    expect(e.momento).toBe('pitazo');
    expect(e.pitazo).toBe(true);
    expect(e.jueces[0].x).toBe(50);
  });

  it('dos jueces siempre en la cancha', () => {
    for (const t of [0.05, 0.6, 1.2, 1.52, 3]) expect(escena(t, [canasta(1.5, 'nosotros', 2, 'n3')]).jueces).toHaveLength(2);
  });
});

describe('las asistencias del relato son las de la planilla (dic 2026)', () => {
  it('jugando partidos, nadie da en el relato más pases de los que la planilla le anotó', () => {
    let s: GameState = partidaNueva(4242);
    let conPases = 0;
    for (let fecha = 0; fecha < 3; fecha++) {
      s = resolverEventos(s);
      s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
      s = paso(s, { type: 'PROCEED_TO_LINEUP' });
      s = paso(s, { type: 'AUTO_LINEUP' });
      s = paso(s, { type: 'START_MATCH' });
      if (s.phase !== 'match') continue;
      s = jugarPartidoEntero(s);
      const live = s.live!;
      const pases: Record<string, number> = {};
      const asist: Record<string, number> = {};
      live.quarters.forEach((q, i) => {
        q.tramos?.forEach((t) => Object.entries(t.ast ?? {}).forEach(([id, n]) => (asist[id] = (asist[id] ?? 0) + n)));
        jugadasDelCuarto(s, live, i).forEach((j) => j.asisteId && (pases[j.asisteId] = (pases[j.asisteId] ?? 0) + 1));
      });
      for (const [id, n] of Object.entries(pases)) expect(n).toBeLessThanOrEqual(asist[id] ?? 0);
      if (Object.keys(pases).length > 0) conPases++;
      s = paso(s, { type: 'FINISH_MATCH' });
      s = paso(s, { type: 'NEXT_WEEK' });
    }
    expect(conPases).toBeGreaterThan(0);
  });
});

describe('el cambio de posesión se ve como un cruce (dic 2026)', () => {
  // Con el reloj de la pantalla (15 s por cuarto, un paso cada 100 ms: 1/15
  // de minuto), los diez saltaban de un aro a la mitad de una vez, y cruzaban
  // la mitad todos juntos, en fila: en la cancha se veía una columna.
  const PASO = 10 / 150;
  const jugadas = [
    canasta(0.6, 'nosotros', 2, 'n3'),
    canasta(1.1, 'rival', 3, 'r2'),
    canasta(1.55, 'nosotros', 2, 'n5', 'n1'),
    canasta(2.0, 'rival', 2, 'r4'),
    canasta(2.7, 'rival', 2, 'r1'),
    canasta(3.2, 'nosotros', 3, 'n2'),
  ];
  const todos = [...nuestros, ...rivales];

  it('de un paso del reloj al siguiente no saltan todos juntos', () => {
    // Antes: en un solo paso, los diez se movían más de media cancha (hasta
    // 77 % del largo). Ahora el cruce dura medio segundo y cada uno arranca a
    // su tiempo: a lo sumo un par da un tranco largo en el mismo paso (con
    // una posesión corta el cruce se aprieta, y el pívot corre fuerte).
    let antes = escena(0, jugadas);
    let peor = 0;
    let masDeUnaVez = 0;
    for (let t = PASO; t < 3.4; t += PASO) {
      const ahora = escena(t, jugadas);
      const saltos = todos.map((id) => Math.abs(ahora.pos[id].x - antes.pos[id].x));
      peor = Math.max(peor, ...saltos);
      masDeUnaVez = Math.max(masDeUnaVez, saltos.filter((d) => d > 30).length);
      antes = ahora;
    }
    expect(peor).toBeLessThan(55);
    expect(masDeUnaVez).toBeLessThanOrEqual(4);
  });

  it('el que anotó y su marca arrancan el cruce desde donde estaban', () => {
    // Recién vista la canasta de n3 a la derecha, el rival sale desde ahí.
    const e = escena(0.6 + 0.121, jugadas);
    expect(e.atacan).toBe('rival');
    const xRival = rivales.reduce((s, id) => s + e.pos[id].x, 0) / 5;
    expect(xRival).toBeGreaterThan(65);
  });
});

describe('la defensa se ve en la cancha (dic 2026)', () => {
  const conDefensa = (t: number, jugadas: Jugada[], defensaRival?: 'hombre' | 'zona' | 'presion') =>
    escenaDeCancha({ t, inicioCuarto: 0, jugadas, nuestros, rivales, defensaRival });
  const jugadas = [canasta(0.6, 'rival', 2, 'r3'), canasta(1.6, 'nosotros', 2, 'n3')];

  it('en zona, los cinco esperan cerca de su aro y se corren hacia la pelota', () => {
    const e = conDefensa(1.2, jugadas, 'zona');
    expect(e.momento).toBe('ataque');
    for (const id of rivales) expect(e.pos[id].x).toBeGreaterThan(74);
    // Al hombre, el que marca al base sale hasta la cabeza de la llave.
    const h = conDefensa(1.2, jugadas, 'hombre');
    expect(Math.min(...rivales.map((id) => h.pos[id].x))).toBeLessThan(74);
  });

  it('en el cruce, la presión va pegada a su marca y al hombre la esperan en su mitad', () => {
    const enElCruce = 0.6 + 0.12 + 0.12;
    const presion = conDefensa(enElCruce, jugadas, 'presion');
    const hombre = conDefensa(enElCruce, jugadas, 'hombre');
    expect(presion.momento).toBe('transicion');
    // Atacamos hacia la derecha: el defensor "adelante" de su marca está más a la derecha.
    const adelante = (e: ReturnType<typeof escenaDeCancha>) => rivales.reduce((s, id, i) => s + e.pos[id].x - e.pos[nuestros[i]].x, 0) / 5;
    expect(adelante(presion)).toBeLessThan(6);
    expect(adelante(hombre)).toBeGreaterThan(adelante(presion) + 5);
    // Al hombre nadie pasa de la mitad para ir a buscar.
    for (const id of rivales) expect(hombre.pos[id].x).toBeGreaterThan(40);
  });

  it('sin dato, defienden al hombre (como antes)', () => {
    const sin = conDefensa(1.2, jugadas);
    const hombre = conDefensa(1.2, jugadas, 'hombre');
    expect(sin.pos).toEqual(hombre.pos);
  });
});

describe('el ataque se ve en la cancha (dic 2026)', () => {
  const jugadas = [canasta(0.6, 'rival', 2, 'r3'), canasta(2.2, 'nosotros', 2, 'n3')];
  const con = (t: number, ataqueNuestro?: 'estrella' | 'equipo' | 'correr') =>
    escenaDeCancha({ t, inicioCuarto: 0, jugadas, nuestros, rivales, ataqueNuestro, referencia: 'n2' });
  /** Quién tiene la pelota: el más cerca de ella entre los nuestros. */
  const conLaPelota = (e: ReturnType<typeof escenaDeCancha>) =>
    nuestros.reduce((a, b) => (Math.hypot(e.pos[a].x - e.pelota.x, e.pos[a].y - e.pelota.y) <= Math.hypot(e.pos[b].x - e.pelota.x, e.pos[b].y - e.pelota.y) ? a : b));

  it('"A la referencia": la pelota pasa sobre todo por ella', () => {
    const veces = (ataque?: 'estrella' | 'equipo') => {
      let n = 0;
      let total = 0;
      for (let t = 1.1; t < 1.9; t += 0.04) {
        const e = con(t, ataque);
        if (e.momento !== 'ataque') continue;
        total++;
        if (conLaPelota(e) === 'n2') n++;
      }
      return n / total;
    };
    expect(veces('estrella')).toBeGreaterThan(0.5);
    expect(veces('equipo')).toBeLessThan(0.4);
  });

  it('"Correr": nuestro cruce llega antes', () => {
    const enElCruce = 0.6 + 0.12 + 0.2;
    expect(con(enElCruce, 'correr').momento).toBe('ataque');
    expect(con(enElCruce, 'equipo').momento).toBe('transicion');
  });
});

describe('sólo el primer cuarto arranca con salto (dic 2026)', () => {
  it('el 2° cuarto (y el suplementario) arranca con la pelota en juego, sin salto', () => {
    const primer = escenaDeCancha({ t: 0.05, inicioCuarto: 0, jugadas: [canasta(1, 'nosotros', 2, 'n3')], nuestros, rivales });
    expect(primer.momento).toBe('salto');
    const segundo = escenaDeCancha({ t: 10.05, inicioCuarto: 10, jugadas: [canasta(11, 'nosotros', 2, 'n3')], nuestros, rivales });
    expect(segundo.momento).toBe('transicion');
    expect(segundo.atacan).toBe('nosotros');
  });
});

describe('las fichas no se tapan (ene 2027)', () => {
  // Con la cara de 36 px en la cancha de la notebook (≈540 × 275 px a
  // 1366×768), una cara ocupa ≈6,7 % del ancho y ≈13 % del alto. Se mide en
  // una elipse apenas más chica: por debajo de 1, una cara se come a la otra.
  // El defensor y su marca pueden ir más pegados (en presión se ve así), pero
  // no encimados. Antes de separarlas, dos caras se encimaban en 222 a 534 de
  // estos 603 cuadros, según la defensa.
  const ANCHO = 6.5;
  const ALTO = 11;
  const cerca = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) / ANCHO, (a.y - b.y) / ALTO);

  function peorEncimada(defensa: 'hombre' | 'zona' | 'presion', ataque: 'equipo' | 'estrella' | 'correr') {
    let s: GameState = partidaNueva(4242);
    s = resolverEventos(s);
    s = paso(s, { type: 'CONFIRM_ACTIONS', timing: 'temprana' });
    s = paso(s, { type: 'PROCEED_TO_LINEUP' });
    s = paso(s, { type: 'AUTO_LINEUP' });
    s = paso(s, { type: 'START_MATCH' });
    s = jugarPartidoEntero(s);
    const live = s.live!;
    let cuadros = 0;
    let tapados = 0;
    let peor = Infinity;
    let nombres = 0;
    for (let q = 0; q < 4; q++) {
      const jugadas = jugadasDelCuarto(s, live, q);
      for (let t = q * 10; t < q * 10 + 10; t += 1 / 15) {
        const e = escenaDeCancha({ t, inicioCuarto: q * 10, jugadas, nuestros, rivales, defensaNuestra: defensa, defensaRival: defensa, ataqueNuestro: ataque, referencia: 'n2' });
        const ids = Object.keys(e.pos);
        let peorDelCuadro = Infinity;
        let pisados = false;
        for (let i = 0; i < ids.length; i++)
          for (let j = i + 1; j < ids.length; j++) {
            const a = ids[i];
            const b = ids[j];
            // El defensor y su marca (mismo puesto, equipos distintos).
            const pareja = a.slice(1) === b.slice(1) && a[0] !== b[0];
            const d = cerca(e.pos[a], e.pos[b]) / (pareja ? 0.7 : 1);
            peorDelCuadro = Math.min(peorDelCuadro, d);
            // Los apellidos (≈60 × 13 px): en el mismo renglón y a menos de su ancho.
            if (Math.abs(e.pos[a].x - e.pos[b].x) < 10 && Math.abs(e.pos[a].y - e.pos[b].y) < 5) pisados = true;
          }
        cuadros++;
        if (peorDelCuadro < 0.97) tapados++;
        if (pisados) nombres++;
        peor = Math.min(peor, peorDelCuadro);
      }
    }
    return { cuadros, tapados, peor, nombres };
  }

  for (const defensa of ['hombre', 'zona', 'presion'] as const)
    for (const ataque of ['equipo', 'estrella', 'correr'] as const)
      it(`defendiendo en ${defensa} y atacando "${ataque}", ninguna cara tapa a otra`, () => {
        const r = peorEncimada(defensa, ataque);
        expect(r.tapados, `${r.tapados} de ${r.cuadros} cuadros con dos caras encimadas (peor ${r.peor.toFixed(2)})`).toBe(0);
        // Con la pelota pasando de uno a otro (los dos quietos) o contra un
        // costado, puede quedar algún cuadro suelto: antes eran cientos.
        expect(r.nombres, `${r.nombres} de ${r.cuadros} cuadros con dos apellidos pisados`).toBeLessThanOrEqual(r.cuadros * 0.01);
      });
});
