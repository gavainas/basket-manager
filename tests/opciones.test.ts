import { beforeEach, describe, expect, it } from 'vitest';
import { createNewGame } from '../src/game/week';
import { clearSave, loadGame, saveGame } from '../src/persistence/storage';
import { alternarPantallaCompleta, escapeQuedaEnElJuego, guardarOpciones, leerOpciones, menosMovimiento } from '../src/ui/opciones';

/** Un localStorage de mentira: los tests corren en Node. */
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  get length() {
    return store.size;
  },
};

const KEY = 'basket-manager-opciones-v1';

describe('las opciones (P0-22)', () => {
  beforeEach(() => store.clear());

  it('sin nada guardado, "menos movimiento" sigue al sistema', () => {
    expect(leerOpciones()).toEqual({ menosMovimiento: null });
    // En Node no hay matchMedia: el sistema no pide nada.
    expect(menosMovimiento()).toBe(false);
  });

  it('lo elegido se guarda y gana sobre el sistema', () => {
    guardarOpciones({ menosMovimiento: true });
    expect(leerOpciones().menosMovimiento).toBe(true);
    expect(menosMovimiento()).toBe(true);
    guardarOpciones({ menosMovimiento: false });
    expect(menosMovimiento()).toBe(false);
  });

  it('un valor roto o de otro tipo vuelve al de por defecto sin romper', () => {
    store.set(KEY, '{no es json');
    expect(leerOpciones()).toEqual({ menosMovimiento: null });
    store.set(KEY, JSON.stringify({ menosMovimiento: 'sí' }));
    expect(leerOpciones()).toEqual({ menosMovimiento: null });
    store.set(KEY, 'null');
    expect(leerOpciones()).toEqual({ menosMovimiento: null });
  });

  it('son de la máquina: borrar o empezar otra partida no las toca, y no viajan en el guardado', () => {
    guardarOpciones({ menosMovimiento: true });
    saveGame(createNewGame(7, 'medio'));
    expect(JSON.stringify(loadGame())).not.toContain('menosMovimiento');
    clearSave();
    expect(leerOpciones().menosMovimiento).toBe(true);
  });
});

describe('Esc sigue siendo del juego en pantalla completa (dic 2026)', () => {
  it('al entrar se reserva Escape con la Keyboard Lock API, si el navegador la tiene', async () => {
    const pedidos: (string[] | undefined)[] = [];
    const g = globalThis as Record<string, unknown>;
    const antes = { document: g.document, navigator: g.navigator };
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { fullscreenEnabled: true, fullscreenElement: null, documentElement: { requestFullscreen: () => Promise.resolve() } },
    });
    try {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
      expect(escapeQuedaEnElJuego()).toBe(false);
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { keyboard: { lock: (teclas?: string[]) => (pedidos.push(teclas), Promise.resolve()) } },
      });
      expect(escapeQuedaEnElJuego()).toBe(true);
      alternarPantallaCompleta();
      await new Promise((r) => setTimeout(r, 0));
      expect(pedidos).toEqual([['Escape']]);
    } finally {
      Object.defineProperty(globalThis, 'document', { configurable: true, value: antes.document });
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: antes.navigator });
    }
  });
});
