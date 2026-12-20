import { describe, expect, it } from 'vitest';
import { appearanceFromSeed, type Appearance } from '../src/game/appearance';
import { fondoDeReceta, piezasDeAppearance, recetaRetrato, type Catalogo } from '../src/arte/receta';
import { CATALOGO_DE_PRUEBA, camisetaDePrueba } from '../src/arte/capasDePrueba';

const base: Appearance = appearanceFromSeed('jugador-1', 28);

describe('el retrato como receta (P0-20, dic 2026)', () => {
  it('la appearance elige las piezas del brief, siempre las mismas para la misma persona', () => {
    for (let i = 0; i < 300; i++) {
      const a = appearanceFromSeed(`p-${i}`, 18 + (i % 25));
      const p = piezasDeAppearance(a);
      expect(piezasDeAppearance(a)).toEqual(p);
      expect(['ovalada', 'redonda', 'cuadrada', 'alargada']).toContain(p.forma);
      expect(['claro', 'medio', 'oscuro']).toContain(p.tono);
      if (a.baldness >= 3) expect(p.pelo).toBe('pelado');
      if (a.facialHair === 0) expect(p.barba).toBeNull();
    }
    expect(piezasDeAppearance({ ...base, baldness: 0, hairColor: 7 }).pelo).toBe('canoso');
    expect(piezasDeAppearance({ ...base, facialHair: 7 }).barba).toBe('bigote');
    expect(piezasDeAppearance({ ...base, skinTone: 0 }).tono).toBe('claro');
    expect(piezasDeAppearance({ ...base, skinTone: 11 }).tono).toBe('oscuro');
  });

  it('sin piezas es el retrato de arquetipo de siempre, con el mismo fondo', () => {
    const r = recetaRetrato('p-leal', base, {}, '#2d5c8a');
    expect(r).toEqual({ base: 'p-leal', capas: [] });
    expect(fondoDeReceta(r, 'url(/arte/p-leal.webp)')).toEqual({ backgroundImage: 'url(/arte/p-leal.webp)' });
  });

  it('con la camiseta de prueba, dos clubes de colores distintos dan bustos distintos', () => {
    const azul = recetaRetrato('p-leal', base, CATALOGO_DE_PRUEBA, '#2d5c8a');
    const bordo = recetaRetrato('p-leal', base, CATALOGO_DE_PRUEBA, '#9d3b3b');
    expect(azul.base).toBe('p-leal');
    expect(azul.capas.map((c) => c.pieza)).toEqual(['camiseta-lisa']);
    expect(azul.capas[0].tenida).toBe(true);
    const fa = fondoDeReceta(azul, 'url(/arte/p-leal.webp)')!;
    const fb = fondoDeReceta(bordo, 'url(/arte/p-leal.webp)')!;
    expect(fa.backgroundImage).not.toBe(fb.backgroundImage);
    expect(fa.backgroundImage).toContain(encodeURIComponent('#2d5c8a'));
    expect(fa.backgroundImage.endsWith('url(/arte/p-leal.webp)')).toBe(true);
    expect(fa.backgroundBlendMode).toBe('color, normal');
    // Sin color no se pone camiseta.
    expect(recetaRetrato('p-leal', base, CATALOGO_DE_PRUEBA).capas).toEqual([]);
    expect(camisetaDePrueba('#123456')).toMatch(/^data:image\/svg\+xml,/);
  });

  it('con una base de capas, reemplaza al arquetipo y lleva encima pelo y barba si existen', () => {
    const a: Appearance = { ...base, faceShape: 0, skinTone: 5, baldness: 0, hairColor: 0, hair: 3, facialHair: 3, expression: 1 };
    const pieza = (n: string) => () => `/capas/${n}.webp`;
    const catalogo: Catalogo = {
      'base-ovalada-medio': pieza('base-ovalada-medio'),
      'pelo-rulos': pieza('pelo-rulos'),
      'barba-completa': pieza('barba-completa'),
      ...CATALOGO_DE_PRUEBA,
    };
    const r = recetaRetrato('p-leal', a, catalogo, '#2d5c8a');
    expect(r.base).toBeNull();
    expect(r.capas.map((c) => c.pieza)).toEqual(['base-ovalada-medio', 'pelo-rulos', 'barba-completa', 'camiseta-lisa']);
    const f = fondoDeReceta(r, null)!;
    // La de más arriba primero; la base de capas al final.
    expect(f.backgroundImage.startsWith('url("data:image/svg+xml')).toBe(true);
    expect(f.backgroundImage.endsWith('url("/capas/base-ovalada-medio.webp")')).toBe(true);
    expect(f.backgroundBlendMode).toBe('color, normal, normal, normal');
    // Sin la base de su forma y tono, el pelo y la barba no van sobre el arquetipo.
    const sinBase = recetaRetrato('p-leal', { ...a, faceShape: 1 }, catalogo);
    expect(sinBase).toEqual({ base: 'p-leal', capas: [] });
  });
});
