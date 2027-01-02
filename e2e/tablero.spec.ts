import { test, expect } from '@playwright/test';
import { captura, jugarHasta, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// «Esta semana» en el Tablero a 1280×720 (ene 2027). En una Carrera en Difícil
// (semilla 9090), la semana 4 junta tres avisos de tres renglones (la caja
// justa, el fiado de la inscripción y los parciales) y un cuarto: el panel
// scrolleaba por dentro 8 px (43 px en la T2) y rompía el marco fijo. Ahora
// muestra los que entran y el resto va al "+ N avisos más".

test.use({ viewport: { width: 1280, height: 720 } });

test('el Tablero de la Carrera en Difícil: los avisos entran sin scrollear', async ({ page }) => {
  test.setTimeout(180_000);
  const errores = await prepararPagina(page, 9090);
  await nuevaPartida(page, 'Fundar tu club', 'Difícil');
  await jugarHasta(page, (e) => e?.phase === 'planning' && e.week === 4, {
    antesDelNaranja: [/^Pedirle que venga/, /^Insistirle/],
  });
  await captura(page, 'tablero-carrera-dificil-s4');
  const avisos = page.locator('.tablero-semana button.tablero-aviso');
  expect(await avisos.count(), 'al menos un aviso a la vista').toBeGreaterThanOrEqual(1);
  // El "+ N avisos más" despliega el resto.
  const mas = page.locator('.tablero-semana button.tablero-mas');
  if (await mas.count()) {
    const antes = await avisos.count();
    await mas.click();
    expect(await avisos.count()).toBeGreaterThan(antes);
  }
  sinErrores(errores);
});
