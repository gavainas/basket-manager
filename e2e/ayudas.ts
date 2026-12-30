import { expect, type Page } from '@playwright/test';

// Las piezas que comparten los recorridos. La idea es jugar como juega una
// persona apurada: el botón naranja de cada pantalla, la primera opción de
// cada evento, y "Simular el partido". Lo que se prueba es que las pantallas
// lleven de una a la otra sin errores, no el balance (eso lo miden las sims).

/**
 * La semilla fija: el juego saca la semilla de la partida (y el nombre que
 * sugiere al fundar) de `Math.random`. Con un generador fijo, cada corrida
 * juega la misma partida y un fallo se puede reproducir.
 */
export async function prepararPagina(page: Page, semilla = 20261220): Promise<string[]> {
  await page.addInitScript((s: number) => {
    let a = s >>> 0;
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, semilla);
  const errores: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errores.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => errores.push(`[pageerror] ${e.message}`));
  return errores;
}

/** Ningún error ni aviso en la consola en todo el recorrido. */
export function sinErrores(errores: string[]) {
  expect(errores, 'errores o avisos en la consola').toEqual([]);
}

/** Ninguna pantalla se sale de ancho (no hay scroll horizontal). */
export async function sinDesbordeHorizontal(page: Page, donde: string) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra, `scroll horizontal en ${donde}`).toBeLessThanOrEqual(0);
}

/**
 * La regla del marco fijo (design/PLAN_MARCO_FIJO.md): las dos barras y el
 * botón de seguir quedan quietos y el contenido scrollea como un solo bloque
 * (`.app-shell`, o `.cierre-scroll` en los cierres). Ningún panel scrollea
 * por dentro, salvo el relato del partido; los modales (fichas, eventos,
 * Opciones) tienen su propio scroll y no cuentan. Y el botón naranja del pie
 * (`.pie-fijo` de la semana y el partido, o la barra de abajo) está entero a
 * la vista. Devuelve lo que no cumple, para que el test diga dónde.
 */
export async function faltasDelMarco(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const faltas: string[] = [];
    const permitidos = '.app-shell, .cierre-scroll, .vivo-relato-cuerpo';
    const nombre = (el: Element) => {
      const h = el as HTMLElement;
      const clases = typeof h.className === 'string' ? h.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
      return `${h.tagName.toLowerCase()}${clases ? '.' + clases : ''}`;
    };
    for (const el of document.querySelectorAll('body *')) {
      const h = el as HTMLElement;
      if (h.closest('.modal-backdrop, .modal')) continue;
      if (h.offsetParent === null) continue;
      const oy = getComputedStyle(h).overflowY;
      if (oy !== 'auto' && oy !== 'scroll') continue;
      if (h.scrollHeight <= h.clientHeight + 1) continue;
      if (h.matches(permitidos)) continue;
      faltas.push(`scrollea por dentro: ${nombre(h)} (${h.scrollHeight - h.clientHeight} px)`);
    }
    if (!document.querySelector('.modal-backdrop')) {
      const vh = window.innerHeight;
      const vw = window.innerWidth;
      for (const b of document.querySelectorAll('.pie-fijo button.primary, footer.recursos button.primary, footer.cierre-pie button.primary')) {
        const h = b as HTMLElement;
        if (h.offsetParent === null) continue;
        const r = h.getBoundingClientRect();
        if (r.top < 0 || r.left < 0 || r.bottom > vh + 0.5 || r.right > vw + 0.5) {
          faltas.push(`botón del pie cortado: "${(h.textContent ?? '').trim().slice(0, 40)}" (${Math.round(r.top)}–${Math.round(r.bottom)} de ${vh})`);
        }
      }
    }
    return faltas;
  });
}

/** El marco fijo se cumple en esta pantalla. */
export async function marcoFijo(page: Page, donde: string) {
  expect(await faltasDelMarco(page), `marco fijo en ${donde}`).toEqual([]);
}

/**
 * Una captura para revisar a ojo (quedan en e2e/.resultados/capturas y, en el
 * CI, como artefacto descargable), y de paso el chequeo de ancho y el del
 * marco fijo.
 */
export async function captura(page: Page, nombre: string) {
  const v = page.viewportSize();
  // Con el contenido ya entero: al retomar una partida el Tablero entra con
  // un fundido, y la captura de "recarga-semana" salía vacía (sólo el fondo
  // del gimnasio), con el chequeo del marco fijo pasando sobre nada (dic 2026).
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const botones = [...document.querySelectorAll<HTMLElement>('button.primary')].filter((b) => b.offsetParent !== null);
          return Math.min(
            1,
            ...botones.map((b) => {
              let op = 1;
              for (let el: HTMLElement | null = b; el; el = el.parentElement) op *= Number(getComputedStyle(el).opacity);
              return op;
            }),
          );
        }),
      { message: `la pantalla terminó de aparecer (${nombre})`, timeout: 3000 },
    )
    .toBeGreaterThan(0.99);
  await sinDesbordeHorizontal(page, nombre);
  await marcoFijo(page, nombre);
  // Con las animaciones terminadas: el Tablero de la T2 salía a medio fundido
  // (lavado, con la pestaña de la pantalla anterior todavía marcada).
  await page.screenshot({ path: `e2e/.resultados/capturas/${v?.width}x${v?.height}-${nombre}.png`, animations: 'disabled' });
}

export type Modalidad = 'Fundar tu club' | 'Armar el plantel en la pretemporada' | 'Partida directa';

/** Portada → Nueva partida → modalidad y dificultad → Comenzar. */
export async function nuevaPartida(page: Page, modalidad: Modalidad, dificultad: 'Fácil' | 'Medio' | 'Difícil') {
  await page.goto('./');
  await page.getByRole('button', { name: /Nueva partida/ }).click();
  await page.locator('label.np-modo', { hasText: modalidad }).click();
  await page.locator('.np-dif-opciones label', { hasText: dificultad }).click();
  await page.getByRole('button', { name: /Comenzar partida/ }).click();
}

export interface Estado {
  phase: string;
  week: number;
  seasonNumber: number;
  clubName: string;
}

/** Dónde está la partida, leído del guardado (el juego guarda en cada cambio). */
export async function estado(page: Page): Promise<Estado | null> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('basket-manager-save-v1');
    if (!raw) return null;
    const s = JSON.parse(raw);
    return { phase: s.phase, week: s.week, seasonNumber: s.seasonNumber, clubName: s.club?.name ?? '' };
  });
}

/** Lo que hay en pantalla, para que el bucle sepa qué hacer. */
async function pantalla(page: Page) {
  return page.evaluate(() => {
    const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).offsetParent !== null;
    const boton = (re: RegExp) =>
      [...document.querySelectorAll('button')].find((b) => b.offsetParent !== null && !b.disabled && re.test(b.textContent ?? ''));
    return {
      evento: visible(document.querySelector('.modal.evento')),
      negociacion: visible(document.querySelector('.modal.negociacion')),
      confirmar: visible(document.querySelector('.modal.confirmar')),
      otroModal: visible(document.querySelector('.modal-backdrop')),
      simular: !!boton(/^Simular el partido/),
      informe: !!boton(/^Ver el informe del partido/),
      incidencia: visible(document.querySelector('.vivo-incidencia')),
    };
  });
}

/**
 * Juega desde donde esté hasta que `listo` dé verdadero. En cada paso resuelve
 * lo que tenga adelante: un evento (la primera opción, o "Continuar" en el
 * desenlace), una confirmación (la acepta), el partido (lo simula y va al
 * informe) o, si no hay nada de eso, el botón naranja de la pantalla.
 */
export async function jugarHasta(
  page: Page,
  listo: (e: Estado | null) => boolean,
  { maxPasos = 400, antesDelNaranja = [] as RegExp[] } = {},
) {
  const pasos: string[] = [];
  for (let i = 0; i < maxPasos; i++) {
    const e = await estado(page);
    const p = await pantalla(page);
    // Llegó cuando el guardado está donde se pidió y no queda nada pendiente
    // en pantalla (un evento abierto se come las teclas y los clics).
    if (listo(e) && !p.evento && !p.negociacion && !p.confirmar) return pasos;
    if (e?.phase === 'gameOver') throw new Error(`La partida terminó (gameOver). Los últimos pasos: ${pasos.slice(-15).join(' · ')}`);
    if (p.evento) {
      const modal = page.locator('.modal.evento');
      const continuar = modal.locator('button.primary');
      if (await continuar.count()) {
        pasos.push('desenlace');
        await continuar.first().click();
      } else {
        pasos.push('evento');
        await modal.locator('.options button').first().click();
      }
    } else if (p.confirmar) {
      pasos.push('confirmar');
      await page.locator('.modal.confirmar button.primary, .modal.confirmar button.danger').last().click();
    } else if (p.negociacion) {
      pasos.push('negociación');
      await page.locator('.modal.negociacion .options button').first().click();
    } else if (p.otroModal) {
      pasos.push('cerrar ficha');
      await page.keyboard.press('Escape');
    } else if (p.incidencia) {
      pasos.push('incidencia');
      await page.locator('.vivo-incidencia .vivo-opciones button').first().click();
    } else if (p.informe) {
      pasos.push('informe');
      await page.getByRole('button', { name: /^Ver el informe del partido/ }).click();
    } else if (p.simular) {
      pasos.push('simular');
      await page.getByRole('button', { name: /^Simular el partido/ }).click();
      // Simula cuarto a cuarto; para en una incidencia o al final.
      await page.waitForFunction(
        () =>
          ![...document.querySelectorAll('button')].some((b) => /^Simulando/.test(b.textContent ?? '')),
        null,
        { timeout: 30_000 },
      );
    } else {
      // Un botón que se prefiere antes que avanzar (en la libreta: pedir favores).
      let preferido = false;
      for (const re of antesDelNaranja) {
        const b = page.getByRole('button', { name: re }).and(page.locator(':not([disabled])'));
        if (await b.count()) {
          pasos.push(`antes: ${re.source}`);
          await b.first().click();
          preferido = true;
          break;
        }
      }
      if (preferido) {
        await page.waitForTimeout(80);
        continue;
      }
      const naranja = page.locator('button.primary:visible:not([disabled])').last();
      if (await naranja.count()) {
        pasos.push(`naranja: ${((await naranja.textContent()) ?? '').trim().slice(0, 40)}`);
        await naranja.click();
      } else {
        pasos.push('espacio');
        await page.keyboard.press('Space');
      }
    }
    await page.waitForTimeout(80);
  }
  const e = await estado(page);
  throw new Error(
    `No llegó en ${maxPasos} pasos (fase ${e?.phase}, temporada ${e?.seasonNumber}, semana ${e?.week}). Los últimos: ${pasos.slice(-15).join(' · ')}`,
  );
}
