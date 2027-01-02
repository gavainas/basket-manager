import { test, expect } from '@playwright/test';
import { captura, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// La semana en la notebook (ene 2027). Las once acciones del club con su
// explicación medían ~830 px: a 1366×768 y 1280×720 las últimas tres o cuatro
// quedaban abajo del pliegue (la página scrolleaba 227 y 322 px). Con la
// pantalla baja, la explicación sale del renglón y se lee en el pie de la
// planilla, la de la acción que tiene el mouse o el foco.

for (const [w, h] of [
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
] as const) {
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h } });

    test('las acciones de la semana entran enteras, con su explicación a mano', async ({ page }) => {
      const errores = await prepararPagina(page, 777);
      await nuevaPartida(page, 'Partida directa', 'Medio');
      await page.getByRole('button', { name: /Preparar el partido/ }).click();
      await expect(page.locator('.sem-acciones')).toBeVisible();
      await captura(page, 'semana-acciones');

      // La página no scrollea: la última acción y el botón naranja, a la vista.
      const sobra = await page.evaluate(() => {
        const s = document.querySelector('.app-shell') as HTMLElement;
        return s.scrollHeight - s.clientHeight;
      });
      expect(sobra, 'La semana no scrollea').toBeLessThanOrEqual(0);
      await expect(page.locator('button.sem-accion').last()).toBeInViewport({ ratio: 1 });

      const asado = page.locator('button.sem-accion', { hasText: 'Organizar asado' });
      if (h <= 900) {
        // La explicación, en el pie de la planilla.
        const ayuda = page.locator('.sem-accion-ayuda');
        await expect(ayuda).toBeVisible();
        await asado.hover();
        await expect(ayuda).toContainText('Organizar asado.');
        await expect(ayuda).toContainText(/confirma/);
        await page.mouse.move(5, 5);
        await expect(ayuda).toContainText('Pasá el mouse');
        // Con el teclado también.
        await asado.focus();
        await expect(ayuda).toContainText('Organizar asado.');
        // Y la bloqueada también se explica (el botón deshabilitado no recibe
        // el mouse: lo escucha el renglón).
        const bloqueada = page.locator('.sem-accion-fila', { has: page.locator('button.sem-accion:disabled') }).first();
        if (await bloqueada.count()) {
          const nombre = ((await bloqueada.locator('.sem-accion-nombre').textContent()) ?? '').trim();
          await bloqueada.hover();
          await expect(ayuda).toContainText(`${nombre}.`);
        }
      } else {
        // En pantalla alta, cada renglón con su explicación, como antes.
        await expect(asado.locator('.sem-accion-desc')).toBeVisible();
        await expect(page.locator('.sem-accion-ayuda')).toBeHidden();
      }
      sinErrores(errores);
    });
  });
}
