// Las opciones del jugador (P0-22 del plan de la V1.0, dic 2026): lo que se
// elige una vez y vale para cualquier partida —pantalla completa, menos
// movimiento—. No viajan en el guardado: son de la máquina, no del club, así
// que tienen su propia clave y sobreviven a borrar o empezar otra partida.
//
// La base para el audio (D-11) entra acá cuando haya sonido: un campo más en
// `Opciones` con su valor por defecto en `POR_DEFECTO`, y nada más cambia.

import { useEffect, useState } from 'react';

export interface Opciones {
  /**
   * Menos movimiento: el marcador salta, los bustos no entran con paso y el
   * cuarto aparece jugado en vez de correr el reloj. `null` es "lo que diga el
   * sistema" (`prefers-reduced-motion`), que era el único interruptor antes.
   */
  menosMovimiento: boolean | null;
}

const KEY = 'basket-manager-opciones-v1';
const POR_DEFECTO: Opciones = { menosMovimiento: null };

/** Lo guardado, con lo que falte (o venga roto) en su valor por defecto. */
export function leerOpciones(): Opciones {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...POR_DEFECTO };
    const o = JSON.parse(raw) as Partial<Opciones> | null;
    const mm = o && typeof o === 'object' ? o.menosMovimiento : null;
    return { menosMovimiento: typeof mm === 'boolean' ? mm : null };
  } catch {
    return { ...POR_DEFECTO };
  }
}

const oyentes = new Set<() => void>();

/** Guarda un cambio y avisa a quien esté mirando (la clase del `<html>`, el modal). */
export function guardarOpciones(cambio: Partial<Opciones>): Opciones {
  const nuevas = { ...leerOpciones(), ...cambio };
  try {
    localStorage.setItem(KEY, JSON.stringify(nuevas));
  } catch {
    // Storage bloqueado: la opción vale hasta recargar, que es lo mejor posible.
    enMemoria = nuevas;
  }
  aplicarOpciones(nuevas);
  oyentes.forEach((f) => f());
  return nuevas;
}

/** Si el storage no deja guardar, lo último elegido vive acá. */
let enMemoria: Opciones | null = null;

function vigentes(): Opciones {
  return enMemoria ?? leerOpciones();
}

/** ¿El sistema operativo pide menos movimiento? */
function sistemaPideMenos(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * ¿Menos movimiento ahora? Lo que eligió el jugador y, si no eligió, lo que
 * diga el sistema. Es la única pregunta que hacen el marcador y el reloj.
 */
export function menosMovimiento(): boolean {
  const o = vigentes().menosMovimiento;
  return o ?? sistemaPideMenos();
}

/**
 * Lleva las opciones al documento: el CSS no puede leer el storage, así que
 * "menos movimiento" es una clase en el `<html>` que apaga animaciones y
 * transiciones igual que el bloque de `prefers-reduced-motion` (y "más
 * movimiento" es otra, que lo deja pasar aunque el sistema pida menos).
 */
export function aplicarOpciones(o: Opciones = vigentes()) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.classList.toggle('menos-movimiento', o.menosMovimiento === true);
  html.classList.toggle('mas-movimiento', o.menosMovimiento === false);
}

/** Las opciones vigentes, re-renderizando cuando cambian. */
export function useOpciones(): Opciones {
  const [o, setO] = useState(vigentes);
  useEffect(() => {
    const f = () => setO(vigentes());
    oyentes.add(f);
    return () => {
      oyentes.delete(f);
    };
  }, []);
  return o;
}

/* ---------- Pantalla completa ---------- */

/** ¿El navegador deja pedir pantalla completa? (en iPhone, por ejemplo, no). */
export function pantallaCompletaDisponible(): boolean {
  return typeof document !== 'undefined' && !!document.documentElement.requestFullscreen && document.fullscreenEnabled !== false;
}

export function enPantallaCompleta(): boolean {
  return typeof document !== 'undefined' && !!document.fullscreenElement;
}

/** La Keyboard Lock API (Chrome, Edge): no está en los tipos de TypeScript. */
interface TecladoDelNavegador {
  lock?: (teclas?: string[]) => Promise<void>;
  unlock?: () => void;
}

function teclado(): TecladoDelNavegador | undefined {
  return typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { keyboard?: TecladoDelNavegador }).keyboard;
}

/**
 * ¿Esc sigue siendo del juego en pantalla completa? En los navegadores con
 * Keyboard Lock sí: se sale manteniéndola apretada (el navegador lo avisa).
 * En los demás, Esc deja la pantalla completa.
 */
export function escapeQuedaEnElJuego(): boolean {
  return typeof teclado()?.lock === 'function';
}

/**
 * Entra o sale de pantalla completa. Tiene que llamarse desde un click o una
 * tecla (el navegador no deja pedirla sola); si la niega, no pasa nada.
 *
 * Al entrar, se reserva Escape para el juego (dic 2026, "Para seguir" del
 * ROADMAP): sin eso, la misma tecla cerraba la ficha o volvía al Tablero y
 * además sacaba de la pantalla completa. El lock se suelta solo al salir.
 */
export function alternarPantallaCompleta() {
  if (enPantallaCompleta()) {
    document.exitFullscreen?.().catch(() => {});
  } else if (pantallaCompletaDisponible()) {
    document.documentElement
      .requestFullscreen()
      .then(() => teclado()?.lock?.(['Escape']))
      .catch(() => {});
  }
}

/**
 * Si está en pantalla completa, re-renderizando al entrar o salir (también al
 * salir con Escape). La F11 del navegador es otra cosa: no pasa por esta API.
 */
export function usePantallaCompleta(): boolean {
  const [on, setOn] = useState(enPantallaCompleta);
  useEffect(() => {
    const f = () => setOn(enPantallaCompleta());
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  return on;
}
