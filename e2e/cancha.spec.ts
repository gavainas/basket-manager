import { test, expect, type Page } from '@playwright/test';
import { captura, jugarHasta, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// El partido en vivo en un solo pantallazo (dic 2026, pedido de Gabi: "la
// cancha, los relatos y los cambios, que no haya que scrollear"):
// - con el reloj corriendo, las fichas cambian de lugar, la pelota viaja y
//   están los dos jueces (`game/coreografia.ts`);
// - la página no scrollea: todo entra en la pantalla, con la barra de cambio
//   abierta también;
// - la cancha no es una tira: al menos un tercio de alta que de ancha.

/** Lo que la página se pasa de la pantalla (0 si entra entera). */
const sobra = (page: Page) =>
  page.evaluate(() => {
    const shell = document.querySelector<HTMLElement>('.app-shell');
    return shell ? shell.scrollHeight - shell.clientHeight : 0;
  });

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]) test.describe(`${viewport.width}×${viewport.height}`, () => {
  test.use({ viewport });

  test('la cancha se mueve con el reloj y todo entra en la pantalla', async ({ page }) => {
    const errores = await prepararPagina(page);
    await nuevaPartida(page, 'Partida directa', 'Medio');
    await page.getByRole('button', { name: /Preparar el partido/ }).click();
    await jugarHasta(page, (e) => e?.phase === 'match');
    // Antes del salto, la previa del primer partido (lo de esta noche y cómo
    // se juega) entra entera: con la cancha más grande, a 1280×720 se cortaba
    // a mitad de renglón (dic 2026).
    const previa = page.locator('.vivo-previa .vivo-relato-cuerpo');
    await expect(previa).toBeVisible();
    expect(await previa.evaluate((c) => c.scrollHeight - c.clientHeight), 'la previa entra sin scrollear').toBeLessThanOrEqual(2);
    await page.getByRole('button', { name: /^▶ Jugar el 1er cuarto/ }).click();

    const cancha = page.locator('.vivo-cancha');
    await expect(cancha.locator('.vivo-pelota')).toBeVisible();
    await expect(cancha.locator('.vivo-juez')).toHaveCount(2);
    const caja = (await cancha.boundingBox())!;
    expect(caja.height / caja.width, 'la cancha no es una tira').toBeGreaterThan(0.33);

    const lugares = () => cancha.locator('.vivo-ficha').evaluateAll((fs) => fs.map((f) => `${(f as HTMLElement).style.left}|${(f as HTMLElement).style.top}`).join(';'));
    // Ninguna cara tapa a otra (ene 2027, `separar` en game/coreografia.ts):
    // con el destino de cada ficha (no su caja a mitad de la transición) y el
    // tamaño real de la cara en esta pantalla, cuánto de una cara queda
    // debajo de otra. Antes de separarlas, dos caras se encimaban en casi
    // todos los cuadros.
    const peorEncime = () =>
      cancha.evaluate((c) => {
        const W = c.clientWidth;
        const H = c.clientHeight;
        const css = getComputedStyle(c);
        const mx = parseFloat(css.getPropertyValue('--ficha-mx')) || 36;
        const my = parseFloat(css.getPropertyValue('--ficha-my')) || 24;
        // El lugar es `clamp(margen, x%, 100% - margen)`: el porcentaje de adentro, con el mismo tope.
        const pct = (v: string) => parseFloat(/([\d.]+)%,/.exec(v)?.[1] ?? v);
        const caras = [...c.querySelectorAll<HTMLElement>('.vivo-ficha')].map((f) => {
          const cara = f.querySelector<HTMLElement>('.vivo-ficha-cara')!;
          const cx = Math.max(mx, Math.min(W - mx, (pct(f.style.left) / 100) * W));
          const cy = Math.max(my, Math.min(H - my, (pct(f.style.top) / 100) * H)) - f.offsetHeight / 2 + cara.offsetHeight / 2;
          return { cx, cy, w: cara.offsetWidth, h: cara.offsetHeight };
        });
        let peor = 0;
        for (let i = 0; i < caras.length; i++)
          for (let j = i + 1; j < caras.length; j++) {
            const a = caras[i];
            const b = caras[j];
            const ix = Math.max(0, (a.w + b.w) / 2 - Math.abs(a.cx - b.cx));
            const iy = Math.max(0, (a.h + b.h) / 2 - Math.abs(a.cy - b.cy));
            peor = Math.max(peor, (ix * iy) / (a.w * a.h));
          }
        return peor;
      });
    const vistos = new Set<string>();
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(450);
      vistos.add(await lugares());
      expect(await peorEncime(), 'ninguna cara queda debajo de otra').toBeLessThanOrEqual(0.15);
      expect(await sobra(page), 'la página no scrollea con el reloj corriendo').toBeLessThanOrEqual(1);
      if (i % 2 === 0) await captura(page, `cancha-${i}`);
    }
    expect(vistos.size, 'las fichas cambian de lugar mientras corre el reloj').toBeGreaterThan(3);

    // En la pelota muerta, con un cambio a medio hacer: la barra de cambio abierta también entra.
    await page.getByRole('button', { name: /Pausar/ }).click();
    await page.locator('.vivo-lado button.vivo-j-swap').first().click();
    await expect(page.locator('.vivo-cambio')).toBeVisible();
    expect(await sobra(page), 'la página no scrollea con la barra de cambio abierta').toBeLessThanOrEqual(1);
    await captura(page, 'cancha-cambio');

    sinErrores(errores);
  });

  // Con una incidencia en el descanso, la cancha se achica con su proporción
  // (31/12: bajaba sólo de alto y se aplastaba: el círculo quedaba óvalo y las
  // caras se pisaban), y las opciones entran sin scrollear. Con la semilla 777
  // la primera fecha trae una en el entretiempo.
  test('con una incidencia, la cancha se achica entera y todo entra', async ({ page }) => {
    const errores = await prepararPagina(page, 777);
    await nuevaPartida(page, 'Partida directa', 'Medio');
    await jugarHasta(page, (e) => e?.phase === 'match');
    const incidencia = page.locator('.vivo-incidencia');
    for (let q = 0; q < 3 && !(await incidencia.isVisible()); q++) {
      const jugar = page.getByRole('button', { name: /Jugar el/ });
      if (await jugar.isVisible()) await jugar.click();
      await page.getByRole('button', { name: /Saltar el cuarto/ }).click();
      await page.waitForTimeout(400);
    }
    await expect(incidencia, 'una incidencia en algún descanso (semilla 777)').toBeVisible();
    await page.waitForTimeout(400);
    const caja = (await page.locator('.vivo-cancha').boundingBox())!;
    expect(Math.abs(caja.height / caja.width - 340 / 600), 'la cancha de la incidencia guarda su proporción').toBeLessThan(0.04);
    expect(await sobra(page), 'la página no scrollea con la incidencia').toBeLessThanOrEqual(1);
    await page.screenshot({ path: `e2e/.resultados/capturas/${viewport.width}x${viewport.height}-cancha-incidencia.png`, animations: 'disabled' });
    sinErrores(errores);
  });
});
