import { test, expect } from '@playwright/test';
import { captura, jugarHasta, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// La cancha en movimiento (dic 2026, `game/coreografia.ts`): con el reloj
// corriendo, las fichas cambian de lugar, la pelota viaja y están los dos
// jueces. Mira que la cancha no quede quieta y saca fotos a mitad de jugada.
test.use({ viewport: { width: 1280, height: 720 } });

test('la cancha se mueve con el reloj', async ({ page }) => {
  const errores = await prepararPagina(page);
  await nuevaPartida(page, 'Partida directa', 'Medio');
  await page.getByRole('button', { name: /Preparar el partido/ }).click();
  await jugarHasta(page, (e) => e?.phase === 'match');
  await page.getByRole('button', { name: /^▶ Jugar el 1er cuarto/ }).click();

  const cancha = page.locator('.vivo-cancha');
  await expect(cancha.locator('.vivo-pelota')).toBeVisible();
  await expect(cancha.locator('.vivo-juez')).toHaveCount(2);

  const lugares = () => cancha.locator('.vivo-ficha').evaluateAll((fs) => fs.map((f) => `${(f as HTMLElement).style.left}|${(f as HTMLElement).style.top}`).join(';'));
  const vistos = new Set<string>();
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(450);
    vistos.add(await lugares());
    await captura(page, `cancha-${i}`);
  }
  expect(vistos.size, 'las fichas cambian de lugar mientras corre el reloj').toBeGreaterThan(3);
  sinErrores(errores);
});
