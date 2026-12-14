import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { ARTE, fondoArte, urlArte, type EntradaArte, type IdArte } from '../src/arte/manifiesto';

const ROOT = join(__dirname, '..');
const PUBLIC = join(ROOT, 'public');

/** Ancho y alto de un WebP (VP8, VP8L o VP8X), leyendo sólo la cabecera. */
function dimensionesWebp(buf: Buffer): { ancho: number; alto: number } | null {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { ancho: 1 + buf.readUIntLE(24, 3), alto: 1 + buf.readUIntLE(27, 3) };
  if (chunk === 'VP8 ') return { ancho: buf.readUInt16LE(26) & 0x3fff, alto: buf.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const v = buf.readUInt32LE(21);
    return { ancho: (v & 0x3fff) + 1, alto: ((v >> 14) & 0x3fff) + 1 };
  }
  return null;
}

describe('el manifiesto de arte (P0-18, dic 2026)', () => {
  const entradas = Object.entries(ARTE) as [IdArte, EntradaArte][];

  it('cada archivo existe, es un WebP que decodifica la cabecera, pesa menos que su tope y mide lo declarado', () => {
    for (const [id, e] of entradas) {
      const ruta = join(PUBLIC, e.archivo);
      const buf = readFileSync(ruta);
      const kb = statSync(ruta).size / 1024;
      expect(kb, `${id} pesa ${Math.round(kb)} KB (tope ${e.maxKB})`).toBeLessThanOrEqual(e.maxKB);
      const d = dimensionesWebp(buf);
      expect(d, `${id} no es un WebP legible`).not.toBeNull();
      expect(d, `${id}`).toEqual({ ancho: e.ancho, alto: e.alto });
    }
  });

  it('los fallbacks apuntan a entradas que existen y no se encadenan en círculo', () => {
    for (const [id, e] of entradas) {
      if (!e.fallback) continue;
      expect(ARTE[e.fallback], `${id} → ${e.fallback}`).toBeDefined();
      expect(e.fallback).not.toBe(id);
    }
  });

  it('las URLs salen de BASE_URL y el fondo de una escena sin fallback es una sola capa', () => {
    expect(urlArte('fondo-gimnasio').endsWith('arte/fondo-gimnasio.webp')).toBe(true);
    expect(fondoArte('fondo-gimnasio')).toBe(`url(${urlArte('fondo-gimnasio')})`);
  });

  it('ningún archivo de src/ arma rutas de arte por fuera del manifiesto', () => {
    const malos: string[] = [];
    const recorrer = (dir: string) => {
      for (const nombre of readdirSync(dir)) {
        const ruta = join(dir, nombre);
        if (statSync(ruta).isDirectory()) recorrer(ruta);
        else if (/\.(ts|tsx)$/.test(nombre) && !ruta.endsWith(join('arte', 'manifiesto.ts'))) {
          const texto = readFileSync(ruta, 'utf8');
          // Rutas servidas desde public/: `arte/...webp` o `portada.webp` en el código (no en comentarios).
          const codigo = texto
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/\/\/.*$/gm, '')
            .replace(/from\s+['"][^'"]+['"]/g, '');
          if (/['"`][^'"`\n]*\barte\/|['"`][^'"`\n]*portada\.webp/.test(codigo)) malos.push(ruta.replace(ROOT, ''));
        }
      }
    };
    recorrer(join(ROOT, 'src'));
    expect(malos).toEqual([]);
  });
});

describe('una sola cara redonda (P0-19, dic 2026)', () => {
  it('fuera de Busto.tsx nadie envuelve un <Busto> en un círculo propio: todas pasan por <Cara>', () => {
    // Las clases de las caras redondas de cada pantalla. Antes eran seis
    // componentes y tres <span> sueltos; con los retratos nuevos (P0-20)
    // tienen que cambiar en un solo lugar.
    const CLASES = /className=\{?[`'"][^`'"]*\b(sem-cara|bd-cara|pl-cara|ficha-carita|tablero-cara|inf-cara|vivo-ficha-cara|ct-cara)\b(?![-\w])/;
    const malos: string[] = [];
    const recorrer = (dir: string) => {
      for (const nombre of readdirSync(dir)) {
        const ruta = join(dir, nombre);
        if (statSync(ruta).isDirectory()) recorrer(ruta);
        else if (nombre.endsWith('.tsx') && nombre !== 'Busto.tsx' && CLASES.test(readFileSync(ruta, 'utf8'))) {
          malos.push(ruta.replace(ROOT, ''));
        }
      }
    };
    recorrer(join(ROOT, 'src'));
    expect(malos).toEqual([]);
  });
});
