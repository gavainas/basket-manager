import { test, expect, type Page } from '@playwright/test';
import { captura, jugarHasta, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// Todas las secciones de la barra de arriba, con sus pestañas, la ficha de un
// jugador, la de un club rival y las Opciones. En los anchos de PC que pide el
// plan (el monitor común, 1920×1080, y 1440×900, 1366×768 y la notebook chica,
// 1280×720): cada pantalla sin
// errores en la consola, sin scroll horizontal, con el marco fijo (ningún
// panel scrollea por dentro y el botón del pie se ve entero) y con su captura
// para revisar a ojo.

/** Espera a que terminen las animaciones (los modales entran con una). */
async function quieta(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
}

/**
 * Abre la primera ficha (de jugador o de club) cuyo link no sea el de nuestro
 * club, la captura con sus pestañas y la cierra.
 */
async function abrirFicha(page: Page, nombre: string, club: string, conPestanas: boolean) {
  const link = page.locator('.plink:visible', { hasNotText: club }).first();
  await expect(link, `un link a una ficha en ${nombre}`).toBeVisible();
  await link.click();
  await expect(page.locator('.modal-backdrop')).toBeVisible();
  await quieta(page);
  await captura(page, nombre);
  const pestanas = page.locator('.ficha-pestanas [role="tab"]');
  if (conPestanas) await expect(pestanas.first(), `la ficha de ${nombre} tiene pestañas`).toBeVisible();
  for (let i = 1; i < (await pestanas.count()); i++) {
    await pestanas.nth(i).click();
    await captura(page, `${nombre}-pestana-${i + 1}`);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.modal-backdrop')).toHaveCount(0);
}

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1280, height: 720 },
]) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test('las siete secciones, sus pestañas, las fichas y las Opciones', async ({ page }) => {
      const errores = await prepararPagina(page);
      await nuevaPartida(page, 'Partida directa', 'Medio');
      // Una fecha jugada, para que haya tabla, informe e historia que mostrar.
      await jugarHasta(page, (e) => e?.phase === 'planning' && e.week === 2);

      const secciones = page.locator('nav.secciones:not(.ps-secciones) button.seccion');
      await expect(secciones).toHaveCount(7);
      for (let i = 0; i < 7; i++) {
        // Con la tecla, como en el menú de Opciones: 1 a 7.
        await page.keyboard.press(String(i + 1));
        await expect(secciones.nth(i)).toHaveClass(/\bon\b/);
        const nombre = `seccion-${i + 1}-${((await secciones.nth(i).locator('.seccion-label').textContent()) ?? '').trim().toLowerCase()}`;
        await captura(page, nombre);

        const pestanas = page.locator('.plantel-pestanas button, .lg-tabs button');
        for (let j = 1; j < (await pestanas.count()); j++) {
          await pestanas.nth(j).click();
          await captura(page, `${nombre}-pestana-${j + 1}`);
        }
        if (await pestanas.count()) await pestanas.first().click();

        if (nombre.endsWith('plantel')) await abrirFicha(page, 'ficha-jugador', 'Atlético El Parque', true);
        if (nombre.endsWith('liga')) await abrirFicha(page, 'ficha-club', 'Atlético El Parque', false);
      }

      await page.getByRole('button', { name: /Opciones/ }).click();
      await expect(page.locator('.modal-backdrop')).toBeVisible();
      await quieta(page);
      await captura(page, 'opciones');
      await page.keyboard.press('Escape');

      sinErrores(errores);
    });
  });
}
