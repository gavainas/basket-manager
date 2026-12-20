// Las notas del partido con su tipo de línea (P1-12 del plan de la V1.0, dic
// 2026). Hasta acá, la lesión, la expulsión, el que llegó tarde, la pizarra,
// la defensa del rival y la revancha viajaban con un emoji adelante (🚑 🟥 🕘
// 📋 🛡 🔥) y el relato y la UI lo detectaban para ordenarlas y dibujar su
// ícono. Ahora esas notas son `{ texto, tipo }` y el resto sigue siendo texto
// suelto: el que lee una nota pregunta su tipo, no mira el primer carácter.

import type { Nota, TipoNota } from './types';

/** Una nota con tipo. */
export function nota(tipo: TipoNota, texto: string): Nota {
  return { texto, tipo };
}

/** El texto de una nota, tenga tipo o no. */
export function textoNota(n: Nota): string {
  return typeof n === 'string' ? n : n.texto;
}

/** El tipo de una nota; las de texto suelto no tienen. */
export function tipoNota(n: Nota): TipoNota | undefined {
  return typeof n === 'string' ? undefined : n.tipo;
}

/** Una clave para comparar notas en un Set (las de texto suelto, su texto). */
export function claveNota(n: Nota): string {
  return typeof n === 'string' ? n : `${n.tipo}|${n.texto}`;
}

/** La misma nota con otro texto (conserva el tipo): para anteponerle el cuarto, por ejemplo. */
export function conTexto(n: Nota, texto: string): Nota {
  return typeof n === 'string' ? texto : { texto, tipo: n.tipo };
}

/**
 * Para la migración de los guardados de antes de v26: la nota que empezaba con
 * uno de los emojis de línea pasa a tener tipo. El ⏱ del minuto no tenía
 * ícono: se le saca y queda como texto suelto.
 */
const TIPO_POR_EMOJI: Record<string, TipoNota | null> = {
  '🚑': 'lesion',
  '🟥': 'roja',
  '🕘': 'llegada',
  '📋': 'pizarra',
  '🛡': 'defensa',
  '🔥': 'rivalidad',
  '⏱': null,
};

export function notaDeTextoViejo(t: string): Nota {
  if (typeof t !== 'string') return t;
  const m = t.match(/^(\p{Extended_Pictographic})️?\s*/u);
  if (!m || !(m[1] in TIPO_POR_EMOJI)) return t;
  const tipo = TIPO_POR_EMOJI[m[1]];
  const texto = t.slice(m[0].length);
  return tipo ? { texto, tipo } : texto;
}

/**
 * Lo mismo para un momento clave del informe ("3er cuarto: 🚑 X salió…"): el
 * emoji venía después de la etiqueta.
 */
export function momentoDeTextoViejo(t: string): Nota {
  if (typeof t !== 'string') return t;
  const m = t.match(/^([^:]{1,40}): (.*)$/s);
  if (!m) return notaDeTextoViejo(t);
  const n = notaDeTextoViejo(m[2]);
  return conTexto(n, `${m[1]}: ${textoNota(n)}`);
}
