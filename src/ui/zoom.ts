/**
 * El zoom de la UI (dic 2026): en pantallas de 2400 px o más la raíz lleva
 * `zoom: 1.3333` (ver styles.css). `getBoundingClientRect` mide en píxeles de
 * la pantalla, pero `scrollTop`, `scrollBy` y los `style.height` que se
 * escriben en px van en píxeles CSS, que el zoom agranda: una distancia medida
 * con rects se divide por el zoom antes de usarla para scrollear o medir.
 */
export function zoomDe(el: Element | null | undefined): number {
  const z = (el as (Element & { currentCSSZoom?: number }) | null | undefined)?.currentCSSZoom;
  return typeof z === 'number' && z > 0 ? z : 1;
}
