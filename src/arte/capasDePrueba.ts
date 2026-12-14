// Las capas de prueba hechas en código (P0-20): para probar el retrato por
// capas sin arte nuevo. Hoy hay una sola, la camiseta: un torso dibujado en
// SVG sobre el lienzo de 512×512 de los retratos, que se tiñe del color del
// club y se mezcla en modo `color` (toma el tono del club y conserva las
// sombras del dibujo de abajo). No calza perfecto con cada retrato —es un
// polígono, no la camiseta de cada dibujo—: sirve para ver el sistema andando,
// no para jugar.
//
// Están apagadas. Se prenden agregando `?capas=prueba` a la URL del juego
// (por ejemplo, http://localhost:5173/?capas=prueba). Con el arte real, las
// piezas entran en el manifiesto y en `catalogoDeCapas`, y esta capa se va.

import type { Catalogo } from './receta';

/** El torso de prueba, en el lienzo de los retratos (512×512): del pecho para abajo. */
const TORSO = 'M140,398 Q256,430 372,398 L382,512 L130,512 Z';

/** La camiseta de prueba teñida, como data URI de SVG. */
export function camisetaDePrueba(tinte = '#888888'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="${TORSO}" fill="${tinte}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const CATALOGO_DE_PRUEBA: Catalogo = {
  'camiseta-lisa': (tinte) => camisetaDePrueba(tinte),
};

/** Las piezas de capas que hay hoy: ninguna de arte. */
const CATALOGO: Catalogo = {};

let prueba: boolean | null = null;

/** Si la URL pidió las capas de prueba (`?capas=prueba`). Se lee una vez. */
export function capasDePruebaActivas(): boolean {
  if (prueba === null) {
    try {
      prueba = new URLSearchParams(window.location.search).get('capas') === 'prueba';
    } catch {
      prueba = false;
    }
  }
  return prueba;
}

/** Prende las capas de prueba sin el parámetro (la galería de retratos, `/#retratos`). */
export function usarCapasDePrueba(): void {
  prueba = true;
}

/** El catálogo con el que se arman las caras: el de arte, más el de prueba si se pidió. */
export function catalogoDeCapas(): Catalogo {
  return capasDePruebaActivas() ? { ...CATALOGO, ...CATALOGO_DE_PRUEBA } : CATALOGO;
}
