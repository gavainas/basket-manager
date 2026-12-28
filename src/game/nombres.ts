// Cómo se nombra a la gente en corto. Antes cada pantalla y cada relato tenía
// su propia copia de "la última palabra del nombre", y a "Agustín Da Silva"
// todas lo llamaban "Silva" (sep 2026: la pizarra decía "cuando Silva
// descanse a Silva" con el DT Da Silva y nuestro base Facundo Silva).

import type { GameState } from './types';

/**
 * Los nombres que un recluta nuevo no puede repetir: el plantel y el amigo
 * que está a prueba, que entrena con el grupo pero todavía no figura en él
 * (dic 2026: otro recluta sacaba su mismo nombre y, al confirmarlo, el
 * plantel tenía dos "Colo" Ferreira).
 */
export function nombresEnUso(s: GameState): string[] {
  return [
    ...s.players.map((p) => p.name),
    ...(s.trialCandidate ? [s.trialCandidate.player.name] : []),
    // Y los que ya pasaron por el club: la Historia los sigue nombrando.
    ...(s.exNombres ?? []),
  ];
}

/** Partículas que van con el apellido: "Da Silva", "De León", "Del Río". */
const PARTICULAS = new Set(['da', 'de', 'del', 'di', 'dos', 'la', 'le', 'van', 'von']);

/** Sólo el apellido, sin el apodo entre comillas: "Facundo Silva" → "Silva"; "Agustín Da Silva" → "Da Silva". */
export function apellido(nombre: string): string {
  const parts = nombre.replace(/"[^"]*"\s*/g, '').trim().split(/\s+/);
  if (parts.length >= 2 && PARTICULAS.has(parts[parts.length - 2].toLowerCase())) return parts.slice(-2).join(' ');
  return parts[parts.length - 1];
}

/** El apodo si lo tiene ('"Chino" Rodríguez' → "Chino"); si no, el apellido. Es lo que entra en una tira o una ficha chica. */
export function apodoOApellido(nombre: string): string {
  const nick = nombre.match(/"([^"]+)"/);
  if (nick) return nick[1];
  return apellido(nombre);
}

/**
 * El nombre corto de alguien del plantel (apodo o apellido), con la inicial
 * del nombre si otro del mismo plantel se llamaría igual: con dos Ramos
 * fichados, la fila de pie decía "RAMOS" dos veces (nov 2026). "J. Ramos",
 * "R. Ramos"; sin choque, "Ramos" o "Chino" como siempre.
 */
export function cortoEnPlantel(nombre: string, plantel: string[]): string {
  const corto = apodoOApellido(nombre);
  const choca = plantel.some((otro) => otro !== nombre && apodoOApellido(otro) === corto);
  if (!choca) return corto;
  // Dos "Chino": el apodo con su apellido. Dos Ramos: la inicial del nombre.
  if (/"[^"]+"/.test(nombre)) return `${corto} ${apellido(nombre)}`;
  const inicial = nombre.trim().charAt(0);
  return inicial ? `${inicial}. ${corto}` : corto;
}

/**
 * El apellido de alguien del plantel, con la inicial del nombre si otro del
 * plantel tiene el mismo (dic 2026: el asado decía "No fueron Ferreira,
 * Romero, Ledesma y Morales" con Iván y Maxi Romero). Sin choque, el apellido
 * como siempre.
 */
export function apellidoEnPlantel(nombre: string, plantel: string[]): string {
  const ap = apellido(nombre);
  if (!plantel.some((otro) => otro !== nombre && apellido(otro) === ap)) return ap;
  const inicial = nombre.replace(/"[^"]*"\s*/g, '').trim().charAt(0);
  return inicial ? `${inicial}. ${ap}` : ap;
}

/** "Silva", "Silva y Pereyra", "Silva, Fernández y Viera". */
/**
 * ¿El nombre es de una mujer? Para los delegados de los clubes (ene 2027):
 * "Doña Chela (delegado de Autoservice Doña Chela)" y "Doña Esther Píriz
 * (delegado de Sportivo Artigas)" salían en masculino porque sólo se miraba
 * el "la" de "la Colo Fernández".
 */
export function esMujer(nombre: string): boolean {
  return /^(la|doña) /i.test(nombre);
}

export function listaY(nombres: string[]): string {
  if (nombres.length <= 1) return nombres[0] ?? '';
  const ultimo = nombres[nombres.length - 1];
  return `${nombres.slice(0, -1).join(', ')} ${conjuncionY(ultimo)} ${ultimo}`;
}

/**
 * "y" o "e": delante de un sonido "i" va "e" ("Silva e Ignacio Suárez",
 * "Lemos e Iván Píriz"), salvo "hie-"/"hia-" ("y hielo"). Dic 2026: el juego
 * escribía "Facundo Silva y Ignacio Suárez".
 */
export function conjuncionY(siguiente: string): 'y' | 'e' {
  const w = siguiente.replace(/^["'“«(]+/, '').toLowerCase();
  if (/^h?i[aeiouáéíóú]/.test(w) && w.startsWith('h')) return 'y';
  return /^h?[ií]/.test(w) && !/^[iy][aeiouáéó]/.test(w) ? 'e' : 'y';
}

/**
 * El apellido de alguien del mundo, con la inicial del nombre sólo si otro de
 * su mismo equipo se apellida igual: "Píriz" o, si hay dos, "A. Píriz" y
 * "N. Píriz" (nov 2026). El mundo nuevo ya no repite apellidos en un plantel,
 * pero los saves de antes sí, y el que se fue del club puede caer en uno que
 * ya tenía su apellido.
 */
export function apellidoEnEquipo(
  p: { id: string; firstName: string; lastName: string },
  equipo: { id: string; lastName: string }[],
  /**
   * Apellidos del otro equipo que también se nombran en corto (los nuestros):
   * si el rival se apellida igual, lleva la inicial para que "Dos más para
   * Núñez" no se lea como nuestro Núñez.
   */
  ajenos: string[] = []
): string {
  const choca = equipo.some((q) => q.id !== p.id && q.lastName === p.lastName) || ajenos.includes(p.lastName);
  if (!choca) return p.lastName;
  const inicial = p.firstName.replace(/"/g, '').trim().charAt(0);
  return inicial ? `${inicial}. ${p.lastName}` : p.lastName;
}

/** Plata para los textos: "$1.015", y en rojo "−$55" (no "$-55"). La UI usa `formatMoney`, que hace lo mismo. */
export function pesos(n: number): string {
  return n < 0 ? `−$${(-n).toLocaleString('es-AR')}` : `$${n.toLocaleString('es-AR')}`;
}

/**
 * El nombre de una cancha dentro de una frase, con su artículo (dic 2026):
 * "Después del partido en Quincho techado de Los Cardales", "Jugar en La
 * plaza de la Unión", "nos quedamos sin Cancha del fondo". Las que empiezan
 * con una palabra común (cancha, quincho, galpón, plaza, salón, sede) la
 * llevan en minúscula; las institucionales (Gimnasio Ferro, Complejo
 * Halcones) conservan la mayúscula. Con `de`, la contracción: "del Gimnasio
 * Ferro", "de la cancha del fondo".
 */
export function canchaEnFrase(nombre: string, prep: '' | 'de' = ''): string {
  const m = nombre.match(/^(El|La|Los|Las) (.*)$/);
  let articulo: string;
  let resto: string;
  if (m) {
    articulo = m[1].toLowerCase();
    resto = m[2];
  } else {
    const [primera] = nombre.split(' ');
    const femenina = /^(Cancha|Plaza|Sede)$/.test(primera);
    articulo = femenina ? 'la' : 'el';
    resto = /^(Cancha|Quincho|Galpón|Plaza|Salón|Sede)$/.test(primera) ? nombre.charAt(0).toLowerCase() + nombre.slice(1) : nombre;
  }
  if (prep === 'de') return articulo === 'el' ? `del ${resto}` : `de ${articulo} ${resto}`;
  return `${articulo} ${resto}`;
}
