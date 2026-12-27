import { test, expect } from '@playwright/test';
import { estado, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// El teclado en el ancho más chico que apunta el juego (1280×720), donde las
// pantallas largas scrollean por dentro del marco.

test.use({ viewport: { width: 1280, height: 720 } });

/** Cuánto bajó cada contenedor con scroll (suma de scrollTop). */
const bajado = (page: import('@playwright/test').Page) =>
  page.evaluate(() => [...document.querySelectorAll('*')].reduce((s, el) => s + el.scrollTop, 0));

test('Espacio sin acción no baja la página (pretemporada con gestiones sin usar)', async ({ page }) => {
  const errores = await prepararPagina(page);
  await nuevaPartida(page, 'Armar el plantel en la pretemporada', 'Medio');
  await expect.poll(async () => (await estado(page))?.phase).toBe('preseason');

  // Un clic en el texto de la pantalla deja el foco adentro del marco que
  // scrollea: ahí el navegador usaba el Espacio para bajar hasta el fondo.
  await page.locator('.app-shell p, .app-shell h2, .app-shell h1').first().click();
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);

  expect(await bajado(page), 'Espacio no baja la página').toBe(0);
  // Y no pasa de semana: con gestiones sin usar, eso se elige con el mouse.
  expect((await estado(page))?.week).toBe(1);
  sinErrores(errores);
});
