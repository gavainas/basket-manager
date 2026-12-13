// El manifiesto único de arte (P0-18 del plan de la V1.0, §5).
//
// Hasta dic 2026 el mapa de arte estaba repartido en cuatro lugares (`ESCENA`
// en App.tsx, `ARCHIVO` en Avatar.tsx, `ESCENAS` en CareerSetup.tsx y los
// literales de la portada), sin chequeo de existencia ni fallback. Ahora todo
// el arte que se sirve desde `public/` sale de acá: cambiar una escena es soltar
// el archivo y cambiar una línea de esta lista. `tests/arte.test.ts` recorre el
// manifiesto y verifica que cada archivo exista, pese menos que su tope y tenga
// las dimensiones declaradas (los topes de servido son los de §6.1 del plan).
//
// Fallback: una entrada nueva puede declarar `fallback` (el id del provisional
// que reemplaza). Las escenas se sirven con las dos capas de fondo (la nueva
// arriba, la provisional debajo), así que si la nueva falta o no decodifica se
// ve la de antes; los retratos y las ilustraciones usan `onError`.
//
// `vestuario-bg` sigue entrando por `import` (src/assets) y no está acá.

export type TipoArte = 'escena' | 'retrato' | 'ilustracion' | 'portada';

export interface EntradaArte {
  /** Ruta dentro de `public/`, sin barra inicial (se sirve con BASE_URL). */
  archivo: string;
  tipo: TipoArte;
  /** `provisional` hasta que Gabi lo apruebe como definitivo. */
  estado: 'provisional' | 'aprobado';
  /** Dimensiones del archivo (el test las compara con las reales). */
  ancho: number;
  alto: number;
  /** Peso máximo servido, en KB. */
  maxKB: number;
  /** El id que se muestra si este falta o no decodifica. */
  fallback?: IdArte;
}

const escena = (archivo: string, ancho: number, alto: number): EntradaArte => ({
  archivo: `arte/${archivo}`,
  tipo: 'escena',
  estado: 'provisional',
  ancho,
  alto,
  maxKB: 400,
});

const retrato = (archivo: string): EntradaArte => ({
  archivo: `arte/${archivo}`,
  tipo: 'retrato',
  estado: 'provisional',
  ancho: 512,
  alto: 512,
  maxKB: 80,
});

export const ARTE = {
  // Escenas de pantalla (fondos).
  'fondo-gimnasio': escena('fondo-gimnasio.webp', 1920, 1072),
  'fondo-gimnasio-vacio': escena('fondo-gimnasio-vacio.webp', 1360, 768),
  'fondo-cancha': escena('fondo-cancha.webp', 1920, 1072),
  'fondo-hinchada': escena('fondo-hinchada.webp', 1360, 768),
  'fondo-tribuna-festejo': escena('fondo-tribuna-festejo.webp', 1360, 768),
  'fondo-oficina': escena('fondo-oficina.webp', 1360, 768),
  'fondo-fachada': escena('fondo-fachada.webp', 1360, 768),
  'fondo-arbitro': escena('fondo-arbitro.webp', 1672, 941),
  'cab-derrota': escena('cab-derrota.webp', 1280, 714),
  'cab-comision': escena('cab-comision.webp', 1280, 714),
  'cab-bar': escena('cab-bar.webp', 1600, 893),
  'cab-arbitros': escena('cab-arbitros.webp', 1280, 714),
  'cab-partido': escena('cab-partido.webp', 1280, 714),
  'cab-vestuario': escena('cab-vestuario.webp', 1600, 893),

  // Retratos por arquetipo (hasta que lleguen los de capas, P0-20).
  'p-competitivo': retrato('p-competitivo.webp'),
  'p-cumplidor': retrato('p-cumplidor.webp'),
  'p-leal': retrato('p-leal.webp'),
  'p-mercenario': retrato('p-mercenario.webp'),
  'p-protagonista': retrato('p-protagonista.webp'),
  'p-social': retrato('p-social.webp'),
  'p-talentoso': retrato('p-talentoso.webp'),
  'p-veterano': retrato('p-veterano.webp'),

  // La portada: la ilustración del asado y los tres accesos (aprobados por Gabi).
  portada: { archivo: 'portada.webp', tipo: 'portada', estado: 'aprobado', ancho: 2048, alto: 2048, maxKB: 300 },
  'portada-continuar': { archivo: 'arte/portada-menu-central/continuar.webp', tipo: 'ilustracion', estado: 'aprobado', ancho: 640, alto: 640, maxKB: 120 },
  'portada-nueva-partida': { archivo: 'arte/portada-menu-central/nueva-partida.webp', tipo: 'ilustracion', estado: 'aprobado', ancho: 640, alto: 685, maxKB: 120 },
  'portada-gestionar': { archivo: 'arte/portada-menu-central/gestionar.webp', tipo: 'ilustracion', estado: 'aprobado', ancho: 640, alto: 539, maxKB: 120 },
} satisfies Record<string, EntradaArte>;

export type IdArte = keyof typeof ARTE;

const BASE = import.meta.env.BASE_URL;

/** La URL servida de un asset del manifiesto. */
export function urlArte(id: IdArte): string {
  return `${BASE}${ARTE[id].archivo}`;
}

/** La URL del fallback de un asset, o null si no declara. */
export function urlFallback(id: IdArte): string | null {
  const f = (ARTE[id] as EntradaArte).fallback;
  return f ? urlArte(f) : null;
}

/**
 * El `background-image` de una escena: la escena y, debajo, su fallback si
 * tiene. Si la de arriba falta o no decodifica, se ve la de abajo.
 */
export function fondoArte(id: IdArte): string {
  const f = urlFallback(id);
  return f ? `url(${urlArte(id)}), url(${f})` : `url(${urlArte(id)})`;
}
