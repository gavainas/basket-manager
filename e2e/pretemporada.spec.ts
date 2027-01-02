import { test, expect } from '@playwright/test';
import { captura, estado, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// La pretemporada en la notebook (ene 2027). El héroe (¿dónde jugamos?, las
// tres respuestas y lo que pasó) se repetía entero en las tres pestañas: a
// 1366×768 ocupaba 255 de los 640 px del contenido y el mercado mostraba dos
// fichajes antes de scrollear. En el Plantel y el Mercado, a 900 px de alto o
// menos, se encoge a una franja; en la Inscripción y en pantalla grande sigue
// entero.

for (const [w, h] of [
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
] as const) {
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h } });

    test('la pretemporada deja lugar para el plantel y el mercado', async ({ page }) => {
      const errores = await prepararPagina(page);
      await nuevaPartida(page, 'Armar el plantel en la pretemporada', 'Medio');
      await expect.poll(async () => (await estado(page))?.phase).toBe('preseason');
      const baja = h <= 900;

      // La Inscripción: el héroe entero, con los rótulos de las tres respuestas.
      await page.locator('.ps-secciones button', { hasText: 'Inscripción' }).click();
      await expect(page.locator('.ps-hero')).not.toHaveClass(/compacta/);
      await captura(page, 'pretemporada-inscripcion');

      for (const parte of ['Plantel', 'Mercado']) {
        await page.locator('.ps-secciones button', { hasText: parte }).click();
        if (baja) await expect(page.locator('.ps-hero')).toHaveClass(/compacta/);
        else await expect(page.locator('.ps-hero')).not.toHaveClass(/compacta/);
        await captura(page, `pretemporada-${parte.toLowerCase()}`);
      }

      // En el Mercado, al menos tres fichajes enteros antes del pie.
      const enteros = await page.evaluate(() => {
        const pie = document.querySelector('footer.recursos')!.getBoundingClientRect().top;
        return [...document.querySelectorAll('.ps-fila-mercado:not(.ps-fila-cab)')].filter(
          (f) => f.getBoundingClientRect().bottom <= pie,
        ).length;
      });
      expect(enteros, 'fichajes enteros a la vista en el Mercado').toBeGreaterThanOrEqual(3);
      sinErrores(errores);
    });
  });
}
