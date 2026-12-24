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

  await jugarHasta(page, (e) => e?.phase === 'seasonEnd');
  await captura(page, 'directa-cierre-t1');

  await jugarHasta(page, (e) => e?.seasonNumber === 2 && e.phase === 'planning');
  await captura(page, 'directa-tablero-t2');

  // La temporada 2 juega su primera fecha.
  await jugarHasta(page, (e) => e?.seasonNumber === 2 && e.phase === 'matchResult');
  await captura(page, 'directa-informe-t2');
  sinErrores(errores);
});
