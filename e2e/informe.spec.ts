import { test, expect } from '@playwright/test';
import { captura, jugarHasta, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// Las voces del vestuario en el informe (ene 2027). Iban debajo de la fila de
// pie, y el pie fijo las cortaba a mitad de frase a 1366×768 y 1440×900 y las
// tapaba enteras a 1280×720. Hasta 900 px de alto van antes que la fila: lo
// que dicen los jugadores se lee entero sin scrollear. La semilla 777 da en la
// fecha 2 una voz de tres renglones.

for (const [w, h] of [
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
] as const) {
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h } });

    test('las voces del vestuario se leen enteras, arriba del pie', async ({ page }) => {
      test.setTimeout(120_000);
      const errores = await prepararPagina(page, 777);
      await nuevaPartida(page, 'Partida directa', 'Medio');
      for (let fecha = 1; fecha <= 2; fecha++) {
        await jugarHasta(page, (e) => e?.phase === 'matchResult' && e.week === fecha);
        await captura(page, `informe-f${fecha}`);
        const r = await page.evaluate(() => ({
          voces: document.querySelector('.inf-voces')!.getBoundingClientRect().bottom,
          pie: document.querySelector('.informe-pantalla > .pie-fijo')!.getBoundingClientRect().top,
        }));
        expect(r.voces, `fecha ${fecha}: las voces terminan antes del pie`).toBeLessThanOrEqual(r.pie);
        if (fecha === 1) await jugarHasta(page, (e) => e?.phase === 'planning' && e.week === 2);
      }
      sinErrores(errores);
    });
  });
}
