import { test, expect } from '@playwright/test';
import { captura, jugarHasta, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// El ciclo entero del club en marcha: una temporada con sus playoffs, el
// cierre, la pretemporada siguiente y la temporada 2. Con la semilla fija la
// partida es siempre la misma; si un cambio de balance la hace quebrar, el
// recorrido lo dice (y se puede cambiar la semilla en prepararPagina).
test('partida directa: una temporada entera, el cierre y la temporada 2', async ({ page }) => {
  const errores = await prepararPagina(page);
  await nuevaPartida(page, 'Partida directa', 'Medio');
  await expect(page.getByText(/Atlético El Parque/i).first()).toBeVisible();
  await captura(page, 'directa-tablero-t1');

  // El primer partido con el teclado: elegir la defensa con el mouse deja el
  // foco en ese botón, y Espacio igual juega y pausa (dic 2026: antes se lo
  // comía el botón y la pantalla decía "Espacio pausa").
  await jugarHasta(page, (e) => e?.phase === 'match');
  await page.locator('.vivo-pizarra').getByRole('button', { name: 'Hombre' }).click();
  await page.keyboard.press('Space');
  await expect(page.locator('.vivo-reloj')).toContainText(/1er cuarto ·/i);
  await page.keyboard.press('Space');
  await expect(page.locator('.vivo-reloj')).toContainText(/pausado/i);
  await page.getByRole('button', { name: /Saltar el cuarto/ }).click();

  await jugarHasta(page, (e) => e?.phase === 'seasonEnd');
  await captura(page, 'directa-cierre-t1');

  await jugarHasta(page, (e) => e?.seasonNumber === 2 && e.phase === 'planning');
  await captura(page, 'directa-tablero-t2');

  // La temporada 2 juega su primera fecha.
  await jugarHasta(page, (e) => e?.seasonNumber === 2 && e.phase === 'matchResult');
  await captura(page, 'directa-informe-t2');
  sinErrores(errores);
});
