import { test, expect } from '@playwright/test';
import { captura, jugarHasta, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// La Partida directa en las otras dos dificultades, hasta el cierre de la
// temporada (lo que el #72 recorrió a mano el 27/12 y no vigilaba nadie). La
// dificultad mueve las faltas, las lesiones y la caja: en Difícil la caja
// arranca más corta y el informe trae más bajas; en Fácil, al revés. Con la
// semilla fija cada corrida juega la misma partida, así que si un cambio de
// balance la hace quebrar, el recorrido lo dice.
for (const dificultad of ['Difícil', 'Fácil'] as const) {
  test(`partida directa en ${dificultad}: la temporada entera y el cierre`, async ({ page }) => {
    const errores = await prepararPagina(page);
    await nuevaPartida(page, 'Partida directa', dificultad);
    await expect(page.getByText(/Atlético El Parque/i).first()).toBeVisible();
    const etiqueta = dificultad === 'Difícil' ? 'dificil' : 'facil';
    await captura(page, `${etiqueta}-tablero-t1`);

    // La dificultad elegida es la que quedó guardada.
    const guardada = await page.evaluate(() => JSON.parse(localStorage.getItem('basket-manager-save-v1') ?? '{}').absenceDifficulty);
    expect(guardada).toBe(dificultad === 'Difícil' ? 'dificil' : 'facil');

    await jugarHasta(page, (e) => e?.phase === 'matchResult' && e.week === 1);
    await captura(page, `${etiqueta}-informe-f1`);

    await jugarHasta(page, (e) => e?.phase === 'seasonEnd');
    await captura(page, `${etiqueta}-cierre-t1`);
    sinErrores(errores);
  });
}
