import { test, expect, type Page } from '@playwright/test';
import { captura, estado, jugarHasta, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// "Recargar en cada fase y continuar" (criterio de salida de la V1,
// design/RELEASE_V1_PLAN.md): la semana, la convocatoria, el quinteto, el
// partido (antes del salto, con el reloj en pausa a mitad de cuarto y en el
// descanso), el informe, el cierre de la temporada, la pretemporada y su
// cierre. En cada una: recargar, "Continuar", el guardado no cambió y la
// pantalla tiene su botón naranja para seguir. A 1440×900 y en la notebook
// chica (1280×720), donde la captura de cada fase chequea además el marco
// fijo: es el único recorrido que pasa por todas las pantallas del partido.

/** Lo que tiene que sobrevivir a la recarga: dónde está y el azar. */
async function guardado(page: Page) {
  return page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('basket-manager-save-v1') ?? 'null');
    return s && { phase: s.phase, week: s.week, temporada: s.seasonNumber, seed: s.seed, cuartos: s.live?.quarters?.length ?? null, tramos: s.live?.enCurso?.tramos?.length ?? null };
  });
}

async function recargar(page: Page, donde: string) {
  const antes = await guardado(page);
  await page.reload();
  await page.getByRole('button', { name: /^Continuar/ }).first().click();
  await expect(page.locator('button.primary:visible:not([disabled])').last(), `botón para seguir en ${donde}`).toBeVisible();
  expect(await guardado(page), `el guardado en ${donde}`).toEqual(antes);
  await captura(page, `recarga-${donde}`);
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
]) test.describe(`${viewport.width}×${viewport.height}`, () => {
test.use({ viewport });

test('recargar en cada fase y continuar donde estaba', async ({ page }) => {
  const errores = await prepararPagina(page);
  await nuevaPartida(page, 'Partida directa', 'Medio');
  await expect(page.getByText(/Atlético El Parque/i).first()).toBeVisible();

  await recargar(page, 'semana');
  await page.getByRole('button', { name: /Preparar el partido/ }).click();
  await jugarHasta(page, (e) => e?.phase === 'callUp');
  await recargar(page, 'convocatoria');
  await jugarHasta(page, (e) => e?.phase === 'lineup');
  await recargar(page, 'quinteto');
  await jugarHasta(page, (e) => e?.phase === 'match');
  await recargar(page, 'partido-antes');

  // Con el reloj: corre hasta que el motor jugó un tramo, y se pausa ahí.
  await page.getByRole('button', { name: /^▶ Jugar el 1er cuarto/ }).click();
  await expect.poll(async () => (await guardado(page))?.tramos ?? 0).toBeGreaterThan(1);
  await page.getByRole('button', { name: /Pausar/ }).click();
  await recargar(page, 'partido-pelota-muerta');

  await page.getByRole('button', { name: /^Simular el partido/ }).waitFor();
  const incidencia = page.locator('.vivo-incidencia .vivo-opciones button');
  await page.getByRole('button', { name: /^▶ Seguir el 1er cuarto/ }).click();
  await page.getByRole('button', { name: /Saltar el cuarto/ }).click();
  if (await incidencia.count()) await incidencia.first().click();
  await recargar(page, 'partido-descanso');

  await jugarHasta(page, (e) => e?.phase === 'matchResult');
  await recargar(page, 'informe');

  await jugarHasta(page, (e) => e?.phase === 'seasonEnd');
  await recargar(page, 'cierre');
  await jugarHasta(page, (e) => e?.phase === 'preseason');
  await recargar(page, 'pretemporada');
  await jugarHasta(page, (e) => e?.phase === 'preseasonEnd');
  await recargar(page, 'cierre-pretemporada');
  expect((await estado(page))?.seasonNumber).toBe(2);
  sinErrores(errores);
});
});
