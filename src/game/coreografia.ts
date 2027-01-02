// La cancha del partido en vivo, en movimiento (dic 2026, pedido de Gabi:
// "que parezca que se mueven y que coincida con lo que pasa en el partido").
//
// El motor no sabe dónde está parado cada jugador ni los pases: sabe, jugada
// por jugada, quién anotó, cuántos puntos, en qué minuto, de qué equipo, y
// las asistencias de la planilla. Esta coreografía dibuja eso y deja que el
// resto "se lo imagine" el que mira:
//
// - entre dos canastas ataca el equipo que va a anotar la próxima (es un
//   hecho: el relato ya la tiene), y el otro defiende;
// - la posesión arranca cruzando la mitad, se arma en ataque con la pelota
//   yendo de mano en mano, y termina en el tiro de quien anotó: el triple
//   desde afuera de la línea, el doble entrando a la pintura y el libre con
//   la llave armada (el tirador en la línea, tres defensores y dos atacantes
//   en los costados de la llave, los demás atrás);
// - si la canasta fue una asistencia de verdad, la pelota pasa antes por el
//   que la dio;
// - la defensa es la de la pizarra: al hombre (cada uno con su marca y, en el
//   cruce, esperándola en su mitad), en zona (un 2-3 cerca del aro que se
//   corre hacia la pelota) o en presión (pegados a su marca desde el fondo);
// - nuestro ataque también: con "A la referencia" la pelota pasa sobre todo
//   por ella, y con "Correr" el cruce es una contra (la mitad de tiempo);
// - en el minuto pedido los cinco se juntan en ronda al costado; con una
//   técnica, una roja o la quinta falta, un juez va al medio y marca;
// - dos jueces acompañan la jugada: uno abajo del aro de los que atacan y el
//   otro atrás, del lado contrario.
//
// Coordenadas en % de la cancha (x: 0 izquierda → 100 derecha; y: 0 arriba →
// 100 abajo). Los nuestros atacan el aro de la derecha. Es sólo cómo se
// muestra: no cambia ningún resultado.

import type { Jugada } from './relato';
import type { AttackTactic, DefenseTactic } from './types';

export interface Punto {
  x: number;
  y: number;
}

export interface EntradaCancha {
  /** El minuto del reloj (minutos del partido, con decimales). */
  t: number;
  /** Cuándo arrancó el cuarto que se está jugando. */
  inicioCuarto: number;
  /** Todas las jugadas del cuarto, en el orden del reloj (también las que el reloj todavía no mostró). */
  jugadas: Jugada[];
  /** Los nuestros en cancha, en el orden de los puestos (base, escolta, alero, ala-pívot, pívot). */
  nuestros: string[];
  /** Los del rival en cancha, en el mismo orden. */
  rivales: string[];
  /** Cómo defendemos ahora (la pizarra del tramo que se juega). Sin dato, al hombre. */
  defensaNuestra?: DefenseTactic;
  /** Cómo defiende el rival, la que ya se vio (la que dice el panel del rival). Sin dato, al hombre. */
  defensaRival?: DefenseTactic;
  /** Cómo atacamos ahora (la pizarra del tramo que se juega). */
  ataqueNuestro?: AttackTactic;
  /** Nuestra referencia: con "A la referencia", la pelota pasa sobre todo por ella. */
  referencia?: string;
}

export type Momento = 'salto' | 'transicion' | 'ataque' | 'pase' | 'tiro' | 'libre' | 'canasta' | 'minuto' | 'pitazo' | 'pelota-muerta';

export interface EscenaCancha {
  /** Dónde está cada uno de los diez. */
  pos: Record<string, Punto>;
  pelota: Punto & { enAire: boolean };
  jueces: [Punto, Punto];
  /** El juez que marca (técnica, roja, quinta falta) va al medio. */
  pitazo: boolean;
  atacan: 'nosotros' | 'rival' | null;
  momento: Momento;
  /** El que va a tirar (o tiró): la canasta que viene. */
  tirador?: string;
  /** El que dio el pase de la canasta, si fue asistencia. */
  pasador?: string;
  /** Lo que se está jugando, para el título de la cancha. */
  puntos?: number;
}

/** El aro de los que atacan hacia la derecha. */
const ARO: Punto = { x: 94.5, y: 50 };

/** Los cinco en ataque, hacia la derecha, por puesto. */
const ATAQUE: Punto[] = [
  // Abiertos, para que con el apellido de los diez no se pisen.
  { x: 64, y: 50 }, // Base
  { x: 72, y: 15 }, // Escolta
  { x: 72, y: 85 }, // Alero
  { x: 86, y: 27 }, // Ala-pívot
  { x: 86, y: 73 }, // Pívot
];

/** Cruzando la mitad: los mismos, un cuarto de cancha más atrás. */
const CRUZANDO: Punto[] = ATAQUE.map((p) => ({ x: p.x - 24, y: p.y }));

/** El centro del arco de la línea de tres dibujada (cae afuera de la cancha). */
const LINEA_DE_TRES: Punto = { x: 102.5, y: 50 };

/**
 * El libre, tirando hacia la derecha: el tirador atrás de la línea (la
 * pintura dibujada va de x 81 a 99,5 y de y 31 a 69), y la llave como se
 * forma: a cada costado de la pintura, el defensor más cerca del aro, después
 * uno de los que tiran, y el tercer defensor más afuera.
 */
const LINEA_DE_LIBRES: Punto = { x: 79.5, y: 50 };
// A lo largo de la pintura, del fondo a la línea, una cara de distancia
// entre cada uno (ene 2027: a 4 % se tapaban entre los tres del mismo
// costado; más al fondo que 93 % la pantalla no deja ir a la ficha).
const LLAVE_DEFENSA: Punto[] = [
  { x: 93, y: 27 },
  { x: 93, y: 73 },
  { x: 79.5, y: 27 },
];
const LLAVE_ATAQUE: Punto[] = [
  { x: 86, y: 27 },
  { x: 86, y: 73 },
];
/** Los que no entran en la llave esperan atrás de la línea de tres. */
const ATRAS_ATAQUE: Point2 = [
  { x: 66, y: 26 },
  { x: 66, y: 74 },
];
const ATRAS_DEFENSA: Point2 = [
  { x: 70, y: 18 },
  { x: 70, y: 82 },
];
type Point2 = [Punto, Punto];

/**
 * La zona 2-3 (hacia la derecha): los dos de arriba en la cabeza de la llave,
 * los tres de abajo cerca del aro (ene 2027: en 88,22 y 88,78 caían casi
 * encima del ala-pívot y el pívot que atacan, en 86,27 y 86,73, y las fichas
 * se empujaban todo el tiempo). Los dos alas de la zona contra el fondo (93 %,
 * lo más atrás que la pantalla deja ir una ficha) y el pívot un paso adelante,
 * en el medio de nuestros dos grandes.
 */
const ZONA: Punto[] = [
  { x: 76, y: 38 }, // Base
  { x: 76, y: 62 }, // Escolta
  { x: 93, y: 34 }, // Alero
  { x: 93, y: 66 }, // Ala-pívot
  { x: 86, y: 50 }, // Pívot
];
/** Al hombre, en el cruce, los defensores esperan de la mitad para atrás. */
const ESPERA_EN_SU_MITAD = 58;

/** Los diez antes del salto inicial, alrededor del círculo del medio. */
const SALTO_NUESTRO: Punto[] = [
  { x: 44, y: 50 },
  { x: 40, y: 24 },
  { x: 40, y: 76 },
  { x: 33, y: 38 },
  { x: 33, y: 62 },
];

/** Cuánto dura cada parte de la posesión (fracción del tiempo hasta la canasta). */
/**
 * El cruce de la cancha entera, después de una canasta, dura un tiempo fijo
 * (minutos del partido; a 15 s por cuarto, medio segundo) y no una fracción
 * de la posesión: con canastas seguidas duraba un paso del reloj y los diez
 * se teletransportaban. Nunca más que esta parte de la posesión.
 */
const DURA_EL_CRUCE = 0.35;
const CRUCE_MAX_DE_LA_POSESION = 0.62;
/**
 * En el cruce, cuándo arranca cada uno (fracción del cruce, por puesto): los
 * aleros y escoltas salen primero por los costados, el base sube la pelota y
 * los grandes llegan al final. Así no cruzan los diez en fila por la mitad.
 */
const DEMORA_POR_PUESTO = [0.08, 0, 0.04, 0.14, 0.22];
const DEMORA_DEL_CRUCE = 0.22;
/** Lo que dura el salto inicial (minutos del partido). */
const DURA_EL_SALTO = 0.12;
const ARRANCA_LIBRE = 0.35;
const ARRANCA_PASE = 0.7;
const ARRANCA_TIRO = 0.84;
const SALE_LA_PELOTA = 0.9;
/** Lo que la canasta queda a la vista (minutos del partido): la pelota en el aro. */
const QUEDA_LA_CANASTA = 0.12;
/** Lo que dura la ronda del minuto pedido o el pitazo (minutos del partido). */
const DURA_LA_PELOTA_MUERTA = 0.45;

const espejo = (p: Punto): Punto => ({ x: 100 - p.x, y: p.y });
const lerp = (a: Punto, b: Punto, k: number): Punto => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const suave = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

/** Un número estable de 0 a 1 a partir de un texto (para elegir sin azar). */
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** El defensor se para entre su marca y el aro, un poco más cerca de su marca. */
function marcando(atacante: Punto, aro: Punto, paso = 5.5): Punto {
  // Un paso fijo hacia el aro (no una fracción: cerca del aro se le subía
  // encima). La cancha es el doble de ancha que de alta, así que en "y" el
  // mismo paso vale casi el doble de %.
  const dx = aro.x - atacante.x;
  const dy = (aro.y - atacante.y) * 0.53;
  const largo = Math.hypot(dx, dy) || 1;
  return { x: atacante.x + (dx / largo) * paso, y: atacante.y + (dy / largo / 0.53) * paso };
}

/** Un lugar de la línea de tres (hacia la derecha), del lado en que está el tirador. */
function enLaLineaDeTres(desde: Punto): Punto {
  // La línea dibujada en la cancha (`CanchaLineas`): un arco de 25 % de
  // ancho por 44 % de alto con centro en (102,5; 50). El tirador se para un
  // paso afuera, a la altura de donde estaba (sin irse a la esquina).
  const seno = Math.max(-0.8, Math.min(0.8, (desde.y - 50) / 44));
  const coseno = Math.sqrt(1 - seno * seno);
  return { x: LINEA_DE_TRES.x - 25 * coseno - 3, y: 50 + 44 * seno };
}

/** Entrando a la pintura, del lado del tirador. */
function enLaPintura(desde: Punto): Punto {
  return { x: 89, y: desde.y < 50 ? 43 : 57 };
}

/**
 * Lo que ocupa una ficha en la cancha más chica (la de 1280×720 y 1366×768,
 * ≈540 × 275 px): de ancho, la cara de 36 px (≈7 %); de alto, la cara y el
 * apellido abajo, ≈50 px (≈18 %). Dos fichas más cerca que esto se tapan
 * (ene 2027: en un partido, dos caras encimadas en el 37 % al 88 % de los
 * cuadros, según la defensa; el apellido de una quedaba abajo de la otra).
 */
const CARA_ANCHO = 7;
const CARA_ALTO = 18;
/**
 * El apellido (hasta ≈60 px de ancho y ≈13 px de alto) es más ancho que la
 * cara: dos fichas lado a lado, a la misma altura, se pisaban el nombre
 * ("SILVA" sobre "B. BATISTA") aunque las caras se vieran.
 */
const NOMBRE_ANCHO = 11;
const NOMBRE_ALTO = 5.5;
/** De dónde a dónde puede ir el centro de una ficha en alto (ver `separar`). */
const Y_MIN = 10;
const X_MIN = 7;
const Y_MAX = 85;
/** El defensor y su marca pueden ir más pegados (la presión se ve así), pero sin encimarse. */
const PEGADO_A_SU_MARCA = 0.75;

/**
 * Corre a los que quedan encimados hasta que las caras se vean, moviendo lo
 * menos posible: el que tiene la pelota (y el que tira o da el pase) no se
 * mueve, el que defiende se corre más que el que ataca. Empuja en la línea
 * que los une, así el que estaba a la izquierda sigue a la izquierda y de un
 * cuadro al siguiente nadie salta. Devuelve copias: los lugares fijos de
 * arriba (ATAQUE, ZONA…) no se tocan.
 */
function separar(
  pos: Record<string, Punto>,
  { quietos = [], defienden = [], parejas = [] }: { quietos?: (string | undefined)[]; defienden?: string[]; parejas?: [string, string][] } = {},
): Record<string, Punto> {
  const out: Record<string, Punto> = {};
  for (const [id, p] of Object.entries(pos)) out[id] = { x: p.x, y: p.y };
  const ids = Object.keys(out);
  const peso = (id: string) => (quietos.includes(id) ? 0 : defienden.includes(id) ? 2 : 1);
  const esPareja = (a: string, b: string) => parejas.some(([d, m]) => (d === a && m === b) || (d === b && m === a));
  for (let pasada = 0; pasada < 40; pasada++) {
    let todoBien = true;
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const a = out[ids[i]];
        const b = out[ids[j]];
        const lejos = esPareja(ids[i], ids[j]) ? PEGADO_A_SU_MARCA : 1;
        const nx = (b.x - a.x) / CARA_ANCHO;
        const ny = (b.y - a.y) / CARA_ALTO;
        // La ficha es casi un rectángulo (la cara arriba, el apellido abajo):
        // en diagonal una elipse dejaba el apellido de uno sobre la cara del
        // otro. Se mide con una superelipse, más cuadrada.
        const d = Math.sqrt(Math.sqrt(nx ** 4 + ny ** 4));
        const wa = peso(ids[i]);
        const wb = peso(ids[j]);
        if (wa + wb === 0) continue;
        if (d >= lejos) {
          // Las caras se ven; ¿y los apellidos? Si quedan en el mismo renglón,
          // uno sube y el otro baja lo justo. Con su marca también: el
          // defensor sigue pegado, medio paso arriba o abajo.
          const dx = Math.abs(b.x - a.x);
          const dy = b.y - a.y;
          if (dx >= NOMBRE_ANCHO || Math.abs(dy) >= NOMBRE_ALTO) continue;
          todoBien = false;
          const signo = Math.abs(dy) > 1e-6 ? Math.sign(dy) : hash01(ids[i] + ids[j]) < 0.5 ? -1 : 1;
          const falta = NOMBRE_ALTO - Math.abs(dy) + 0.01;
          // Contra el borde no hay lugar para subir o bajar, y si ya están
          // casi al costado es más corto abrirse: se corren de costado.
          const seSale = (y: number) => y < Y_MIN || y > Y_MAX;
          const deCostado = (NOMBRE_ANCHO - dx) * (CARA_ALTO / CARA_ANCHO) < falta;
          if (deCostado || seSale(a.y - signo * falta * (wa / (wa + wb))) || seSale(b.y + signo * falta * (wb / (wa + wb)))) {
            const lado = b.x - a.x > 1e-6 ? 1 : b.x - a.x < -1e-6 ? -1 : hash01(ids[j] + ids[i]) < 0.5 ? -1 : 1;
            const fx = NOMBRE_ANCHO - dx + 0.01;
            a.x -= lado * fx * (wa / (wa + wb));
            b.x += lado * fx * (wb / (wa + wb));
            continue;
          }
          a.y -= signo * falta * (wa / (wa + wb));
          b.y += signo * falta * (wb / (wa + wb));
          continue;
        }
        todoBien = false;
        // Justo encima: hacia arriba o abajo, según el nombre (siempre igual).
        // Se empuja por el camino más corto para salir (el gradiente de la
        // superelipse): el que está abajo baja, el que está al lado se abre.
        const gx = nx ** 3;
        const gy = ny ** 3;
        const g = Math.hypot(gx, gy);
        const [ux, uy] = g > 1e-9 ? [gx / g, gy / g] : [0, hash01(ids[i] + ids[j]) < 0.5 ? -1 : 1];
        const falta = lejos - d + 0.01;
        const ka = wa / (wa + wb);
        const kb = wb / (wa + wb);
        // Contra la pared del fondo (o del medio de la otra punta) no hay
        // lugar en x: lo que no entra se convierte en paso arriba o abajo.
        const verticalDe = uy !== 0 ? Math.sign(uy) : hash01(ids[i] + ids[j]) < 0.5 ? -1 : 1;
        const mover = (p: Punto, mx: number, my: number, hacia: number) => {
          const x = p.x + mx;
          const sobra = x < X_MIN ? X_MIN - x : x > 100 - X_MIN ? x - (100 - X_MIN) : 0;
          p.x = Math.max(X_MIN, Math.min(100 - X_MIN, x));
          p.y += my + hacia * sobra * (CARA_ALTO / CARA_ANCHO);
        };
        mover(a, -ux * falta * CARA_ANCHO * ka, -uy * falta * CARA_ALTO * ka, -verticalDe);
        mover(b, ux * falta * CARA_ANCHO * kb, uy * falta * CARA_ALTO * kb, verticalDe);
      }
    // Adentro de la cancha, con la ficha entera a la vista: la cara sube
    // ≈25 px del centro y el apellido baja otro tanto, y abajo va la leyenda
    // (en y 93 % el apellido quedaba cortado por el borde).
    for (const p of Object.values(out)) {
      // En x, el mismo límite que pone la pantalla (`--ficha-mx`, 36 px: ≈7 %
      // de la cancha chica): si no, dos fichas que acá quedaban en 3,5 y 8
      // terminaban las dos en 36 px, una encima de la otra.
      p.x = Math.max(X_MIN, Math.min(100 - X_MIN, p.x));
      p.y = Math.max(Y_MIN, Math.min(Y_MAX, p.y));
    }
    if (todoBien) break;
  }
  return out;
}

const esMinuto = (texto: string) => /Minuto pedido|pide minuto/i.test(texto);
const esPitazo = (texto: string) => /técnica|expulsad|roja|quinta falta|cinco faltas/i.test(texto);

/** Ubica a cinco en sus lugares (por puesto), hacia el lado que corresponde. */
function ubicar(ids: string[], lugares: Punto[], haciaLaDerecha: boolean, pos: Record<string, Punto>): void {
  ids.forEach((id, i) => {
    const p = lugares[i % lugares.length];
    pos[id] = haciaLaDerecha ? p : espejo(p);
  });
}

/**
 * La cancha en un instante. Si no hay jugadas (el cuarto todavía no tiene
 * planilla) o el reloj no corre, devuelve a los diez en su media cancha.
 */
export function escenaDeCancha(e: EntradaCancha): EscenaCancha {
  const pos: Record<string, Punto> = {};
  const canastas = e.jugadas.filter((j) => !j.tipo).sort((a, b) => a.t - b.t);
  const muertas = e.jugadas.filter((j) => j.tipo === 'nota' || j.tipo === 'cambio');
  const jueces = (haciaLaDerecha: boolean): [Punto, Punto] =>
    haciaLaDerecha ? [{ x: 97, y: 93 }, { x: 52, y: 5 }] : [{ x: 3, y: 7 }, { x: 48, y: 95 }];

  // La pelota muerta: el minuto pedido (los dos equipos a sus bancos, en ronda)
  // o el pitazo (un juez al medio). Mientras dura, la jugada espera.
  const muerta = muertas.filter((j) => j.t <= e.t && e.t - j.t < DURA_LA_PELOTA_MUERTA && (esMinuto(j.texto) || esPitazo(j.texto))).pop();
  if (muerta) {
    const ronda = esMinuto(muerta.texto);
    const centroNuestro = ronda ? { x: 30, y: 84 } : { x: 30, y: 50 };
    const centroRival = ronda ? { x: 70, y: 84 } : { x: 70, y: 50 };
    const enRonda = (ids: string[], c: Punto) =>
      ids.forEach((id, i) => {
        const a = (i / Math.max(1, ids.length)) * Math.PI * 2;
        pos[id] = { x: c.x + Math.cos(a) * 4.5, y: c.y + Math.sin(a) * 9 };
      });
    if (ronda) {
      enRonda(e.nuestros, centroNuestro);
      enRonda(e.rivales, centroRival);
    } else {
      ubicar(e.nuestros, CRUZANDO, true, pos);
      ubicar(e.rivales, CRUZANDO, false, pos);
    }
    return {
      pos: separar(pos),
      pelota: { x: 50, y: ronda ? 50 : 45, enAire: false },
      jueces: ronda ? [{ x: 50, y: 50 }, { x: 50, y: 5 }] : [{ x: 50, y: 40 }, { x: 50, y: 95 }],
      pitazo: !ronda,
      atacan: null,
      momento: ronda ? 'minuto' : 'pitazo',
    };
  }

  const previa = [...canastas].reverse().find((j) => j.t <= e.t);
  const proxima = canastas.find((j) => j.t > e.t);

  // Recién anotó: la pelota en el aro, el que la metió todavía ahí.
  if (previa && e.t - previa.t < QUEDA_LA_CANASTA) {
    const derecha = previa.lado === 'nosotros';
    const { pos: enLaCanasta, tirador } = lugaresDeLaCanasta(previa, e);
    const aro = derecha ? ARO : espejo(ARO);
    return { pos: enLaCanasta, pelota: { ...aro, enAire: false }, jueces: jueces(derecha), pitazo: false, atacan: previa.lado, momento: 'canasta', tirador, puntos: previa.pts };
  }

  // El salto inicial: el cuarto arranca y todavía no pasó nada.
  const desde = previa ? previa.t : e.inicioCuarto;
  // Sólo el primer cuarto arranca con salto entre dos; los otros (y el
  // suplementario) arrancan con un saque, ya con la pelota en juego.
  const conSalto = e.inicioCuarto <= 0;
  if (!previa && conSalto && e.t - e.inicioCuarto < DURA_EL_SALTO) {
    return { pos: lugaresDelSalto(e), pelota: { x: 50, y: 50, enAire: true }, jueces: [{ x: 50, y: 30 }, { x: 50, y: 95 }], pitazo: false, atacan: null, momento: 'salto' };
  }

  // Sin canasta por delante (el final del cuarto, o el tramo que el motor
  // todavía no jugó): ataca el que no anotó la última, sin tiro.
  const atacan: 'nosotros' | 'rival' = proxima ? proxima.lado : previa?.lado === 'nosotros' ? 'rival' : 'nosotros';
  const derecha = atacan === 'nosotros';
  const ataque = derecha ? e.nuestros : e.rivales;
  const defensa = derecha ? e.rivales : e.nuestros;
  const hasta = proxima ? proxima.t : desde + 1;
  // La posesión arranca cuando la canasta de antes deja de verse (o al
  // terminar el salto): si no, con dos canastas seguidas el cruce ya había
  // "terminado" mientras se mostraba la anterior, y los diez saltaban de un
  // aro al otro de golpe, todos juntos por la mitad (dic 2026).
  const inicio = previa ? previa.t + QUEDA_LA_CANASTA : conSalto ? Math.min(desde + DURA_EL_SALTO, hasta) : desde;
  const k = Math.max(0, Math.min(1, (e.t - inicio) / Math.max(0.05, hasta - inicio)));
  // De dónde arranca cada uno el cruce: de donde quedó en la canasta de antes
  // o en el salto. El que entró después (un cambio) arranca desde la mitad.
  // (Después del saque, los que atacan salen de la mitad y la defensa ya está parada.)
  const origen = previa ? lugaresDeLaCanasta(previa, e).pos : conSalto ? lugaresDelSalto(e) : {};
  // Con "Correr", nuestro cruce es una contra: llega en la mitad de tiempo.
  const correr = derecha && e.ataqueNuestro === 'correr';
  const durCruce = Math.max(0.03, Math.min(DURA_EL_CRUCE * (correr ? 0.5 : 1), (hasta - inicio) * CRUCE_MAX_DE_LA_POSESION));
  const kCruce = Math.max(0, (e.t - inicio) / durCruce);
  const cruzando = kCruce < 1;
  const aroDerecha = ARO;
  const ver = (p: Punto) => (derecha ? p : espejo(p));

  const tirador = proxima ? autorEnCancha(proxima, ataque) : undefined;
  const pasador = proxima?.asisteId && ataque.includes(proxima.asisteId) && proxima.asisteId !== tirador ? proxima.asisteId : undefined;
  const esLibre = proxima?.pts === 1;

  // El libre: la llave armada.
  if (esLibre && k >= ARRANCA_LIBRE && tirador) {
    pos[tirador] = ver(LINEA_DE_LIBRES);
    const companeros = ataque.filter((id) => id !== tirador);
    companeros.forEach((id, i) => (pos[id] = ver(i < 2 ? LLAVE_ATAQUE[i] : ATRAS_ATAQUE[(i - 2) % 2])));
    defensa.forEach((id, i) => (pos[id] = ver(i < 3 ? LLAVE_DEFENSA[i] : ATRAS_DEFENSA[(i - 3) % 2])));
    const vuela = k >= SALE_LA_PELOTA;
    const linea = ver(LINEA_DE_LIBRES);
    const pelota = vuela ? lerp(linea, ver(aroDerecha), suave((k - SALE_LA_PELOTA) / (1 - SALE_LA_PELOTA))) : { x: linea.x + (derecha ? 1.6 : -1.6), y: linea.y };
    return { pos: separar(pos, { quietos: [tirador], defienden: defensa }), pelota: { ...pelota, enAire: vuela }, jueces: jueces(derecha), pitazo: false, atacan, momento: 'libre', tirador, puntos: 1 };
  }

  // La posesión: cruza la mitad, se arma, y termina en el tiro.
  // En el cruce cada uno arranca cuando le toca (unos antes, otros después),
  // así no cruzan los diez en fila por la mitad.
  const enElCruce = (id: string, i: number): Punto => {
    const desdeAhi = origen[id] ? ver(origen[id]) : CRUZANDO[i % 5];
    const demora = DEMORA_POR_PUESTO[i % 5];
    // A paso parejo, como quien corre la cancha (con una curva suave, en la
    // mitad iba al doble de velocidad y se veía como un salto).
    const avance = Math.max(0, Math.min(1, (kCruce - demora) / (1 - DEMORA_DEL_CRUCE)));
    return lerp(desdeAhi, ATAQUE[i % 5], (avance + suave(avance)) / 2);
  };
  const base = cruzando ? ataque.map(enElCruce) : ATAQUE;
  ataque.forEach((id, i) => (pos[id] = ver(base[i % 5])));
  // Un poco de vida: cada uno se mueve en su lugar, sin salirse de él.
  if (!cruzando) {
    ataque.forEach((id, i) => {
      const fase = e.t * 3.1 + hash01(id) * 6.28;
      const p = base[i % 5];
      pos[id] = ver({ x: p.x + Math.sin(fase) * 1.6, y: p.y + Math.cos(fase * 0.8) * 4 });
    });
  }
  let momento: Momento = cruzando ? 'transicion' : 'ataque';
  if (tirador && k >= ARRANCA_TIRO && proxima) {
    const desdeAca = base[ataque.indexOf(tirador) % 5];
    pos[tirador] = ver(lerp(desdeAca, tiroDe(proxima, desdeAca), suave((k - ARRANCA_TIRO) / (SALE_LA_PELOTA - ARRANCA_TIRO))));
    momento = 'tiro';
  }
  // La pelota: en las manos del base al cruzar; después de mano en mano; con
  // el pase de la asistencia, del pasador al tirador; y al final, al aro.
  let pelota: Punto;
  let enAire = false;
  // El que tira y el que da el pase no se corren al separar las fichas (la
  // pelota viaja entre ellos). El que sólo la tiene se corre como cualquiera
  // y la pelota va con él: si quedaba quieto, cada vez que la pelota cambiaba
  // de manos el reparto del empujón saltaba y las fichas daban un tranco.
  const conLaPelota: (string | undefined)[] = [];
  let laTieneEnLaMano: string | undefined;
  // La altura que sigue la zona: la de la pelota, salvo de mano en mano (ver abajo).
  let alturaParaLaZona: number | undefined;
  const manos = (id: string | undefined) => (id && pos[id] ? { x: pos[id].x + (derecha ? 1.4 : -1.4), y: pos[id].y + 3 } : ver({ x: 60, y: 50 }));
  if (cruzando || ataque.length === 0) {
    pelota = manos(ataque[0]);
    laTieneEnLaMano = ataque[0];
  } else if (tirador && k >= SALE_LA_PELOTA) {
    conLaPelota.push(tirador);
    pelota = lerp(manos(tirador), ver(aroDerecha), suave((k - SALE_LA_PELOTA) / (1 - SALE_LA_PELOTA)));
    enAire = true;
  } else if (pasador && tirador && k >= ARRANCA_PASE) {
    const viaje = suave((k - ARRANCA_PASE) / (ARRANCA_TIRO - ARRANCA_PASE));
    pelota = lerp(manos(pasador), manos(tirador), viaje);
    conLaPelota.push(pasador, tirador);
    enAire = viaje > 0 && viaje < 1;
    momento = viaje < 1 ? 'pase' : momento;
  } else if (tirador && k >= ARRANCA_TIRO) {
    pelota = manos(tirador);
    conLaPelota.push(tirador);
  } else {
    // De mano en mano: cada tanto la tiene otro (sin contar como pase de verdad).
    const enTurnos = (e.t - desde) / 0.16;
    const turno = Math.floor(enTurnos);
    const quienEn = (n: number) => {
      const azar = hash01(`${desde}:${n}`);
      // "A la referencia": dos de cada tres veces la tiene ella.
      const aLaRef = derecha && e.ataqueNuestro === 'estrella' && !!e.referencia && ataque.includes(e.referencia) && azar < 0.65;
      return aLaRef ? e.referencia : ataque[Math.floor(azar * ataque.length)];
    };
    const quien = quienEn(turno);
    const laTiene = pasador && k >= ARRANCA_PASE - 0.12 ? pasador : quien;
    pelota = manos(laTiene);
    laTieneEnLaMano = laTiene;
    // La zona se corre hacia la pelota deslizándose del que la tenía al que
    // la tiene, en todo el turno (ene 2027: la pelota cambia de manos cada
    // ~0,25 s y la zona entera saltaba de un costado al otro con ella).
    if (laTiene === quien && turno > 0) {
      const antes = manos(quienEn(turno - 1)).y;
      alturaParaLaZona = antes + (pelota.y - antes) * suave(enTurnos - turno);
    }
  }

  // La defensa, como la eligió el que defiende (dic 2026: que se vea la
  // pizarra). Al hombre: cada uno con su marca, entre ella y el aro, y en el
  // cruce esperan en su mitad. En zona: un 2-3 cerca del aro que se corre
  // hacia el lado de la pelota. En presión: agarran a su marca desde el fondo
  // y más pegados. En el cruce, cada uno viene corriendo desde donde estaba.
  const tactica: DefenseTactic = (derecha ? e.defensaRival : e.defensaNuestra) ?? 'hombre';
  const pelotaEnFrame = ver(pelota);
  defensa.forEach((id, i) => {
    const marca = ataque[i % Math.max(1, ataque.length)];
    const suMarca = marca && pos[marca] ? ver(pos[marca]) : ATAQUE[i % 5];
    let destino: Punto;
    if (tactica === 'zona') {
      const z = ZONA[i % 5];
      destino = { x: z.x, y: z.y + ((alturaParaLaZona ?? pelotaEnFrame.y) - 50) * 0.2 };
    } else if (tactica === 'presion') {
      destino = marcando(suMarca, aroDerecha, 3.4);
    } else {
      destino = marcando(suMarca, aroDerecha);
      if (cruzando) destino = { x: Math.max(destino.x, ESPERA_EN_SU_MITAD), y: destino.y };
    }
    if (cruzando && origen[id]) {
      // La presión agarra enseguida; los otros vuelven corriendo a su lugar,
      // todos a la vez y sin esperar a nadie: llegan antes que los que atacan.
      const avance = Math.max(0, kCruce);
      const ritmo = Math.min(1, avance * 2.5);
      destino = lerp(ver(origen[id]), destino, ritmo);
    }
    pos[id] = ver(destino);
  });

  // Que ninguna cara tape a otra (ene 2027).
  const parejas = defensa.flatMap((id, i): [string, string][] => (ataque.length > 0 ? [[id, ataque[i % ataque.length]]] : []));
  const separados = separar(pos, { quietos: [...conLaPelota, momento === 'tiro' ? tirador : undefined], defienden: defensa, parejas });
  if (laTieneEnLaMano && pos[laTieneEnLaMano] && separados[laTieneEnLaMano]) {
    pelota = {
      x: pelota.x + separados[laTieneEnLaMano].x - pos[laTieneEnLaMano].x,
      y: pelota.y + separados[laTieneEnLaMano].y - pos[laTieneEnLaMano].y,
    };
  }
  return {
    pos: separados,
    pelota: { ...pelota, enAire },
    jueces: jueces(derecha),
    pitazo: false,
    atacan,
    momento,
    tirador,
    pasador,
    puntos: proxima?.pts,
  };
}

/** Dónde quedan los diez recién anotada una canasta: los que la metieron en ataque (el que tiró, donde tiró) y los otros marcándolos. */
function lugaresDeLaCanasta(previa: Jugada, e: EntradaCancha): { pos: Record<string, Punto>; tirador?: string } {
  const pos: Record<string, Punto> = {};
  const derecha = previa.lado === 'nosotros';
  const suyos = derecha ? e.nuestros : e.rivales;
  const otros = derecha ? e.rivales : e.nuestros;
  ubicar(suyos, ATAQUE, derecha, pos);
  otros.forEach((id, i) => (pos[id] = derecha ? marcando(ATAQUE[i % 5], ARO) : espejo(marcando(ATAQUE[i % 5], ARO))));
  const tirador = autorEnCancha(previa, suyos);
  if (tirador) pos[tirador] = derecha ? tiroDe(previa, ATAQUE[suyos.indexOf(tirador) % 5]) : espejo(tiroDe(previa, ATAQUE[suyos.indexOf(tirador) % 5]));
  const parejas = otros.flatMap((id, i): [string, string][] => (suyos.length > 0 ? [[id, suyos[i % suyos.length]]] : []));
  return { pos: separar(pos, { quietos: [tirador], defienden: otros, parejas }), tirador };
}

/** Los diez alrededor del círculo del medio, para el salto inicial. */
function lugaresDelSalto(e: EntradaCancha): Record<string, Punto> {
  const pos: Record<string, Punto> = {};
  ubicar(e.nuestros, SALTO_NUESTRO, true, pos);
  ubicar(e.rivales, SALTO_NUESTRO.map(espejo), true, pos);
  return separar(pos);
}

/** Quién anotó, si está en cancha; si el rival no tiene plantel conocido, uno de los cinco (siempre el mismo para esa canasta). */
function autorEnCancha(j: Jugada, enCancha: string[]): string | undefined {
  if (j.quienId && enCancha.includes(j.quienId)) return j.quienId;
  if (enCancha.length === 0) return undefined;
  return enCancha[Math.floor(hash01(`${j.t}:${j.marcador}`) * enCancha.length)];
}

/** Desde dónde se tira esa canasta (hacia la derecha): el triple afuera de la línea, el doble en la pintura, el libre en la línea. */
function tiroDe(j: Jugada, desde: Punto): Punto {
  if (j.pts === 3) return enLaLineaDeTres(desde);
  if (j.pts === 1) return LINEA_DE_LIBRES;
  return enLaPintura(desde);
}
