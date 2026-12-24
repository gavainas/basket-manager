import { test, expect } from '@playwright/test';
import { captura, estado, jugarHasta, nuevaPartida, prepararPagina, sinErrores } from './ayudas';

// La Carrera, el camino largo: fundar el club con nombre, colores y escudo
// propios, armar el plantel en la libreta de la pretemporada (pidiendo favores
// mientras queden gestiones), inscribir la lista, jugar las primeras fechas y
// recargar la página para ver que "Continuar" vuelve al mismo lugar.

test('carrera: fundar el club, armar el plantel, jugar y retomar la partida', async ({ page }) => {
  const errores = await prepararPagina(page);
  await nuevaPartida(page, 'Fundar tu club', 'Medio');

  // La historia de la fundación: se recorre entera una vez. La pantalla baja
  // en su propio chunk (src/ui/diferidas.tsx): antes de contar botones se
  // espera a que esté la historia o el acta, si no el bucle a veces contaba
  // cero con la pantalla todavía cargando y se quedaba esperando el acta.
  for (let i = 0; i < 6; i++) {
    const seguir = page.getByRole('button', { name: /^(Seguir|Fundar el club) →/ });
    await expect(seguir.or(page.getByRole('textbox')).first()).toBeVisible();
    if (!(await seguir.count())) break;
    await captura(page, `carrera-historia-${i + 1}`);
    await seguir.click();
  }

  // El acta: nombre, colores y escudo elegidos a mano.
  await page.getByRole('textbox').fill('Sportivo Los Tilos');
  await page.locator('.cv1-color').nth(3).click();
  await page.locator('.cv1-escudo[role="radio"]').nth(2).click();
  await captura(page, 'carrera-acta');
  await page.getByRole('button', { name: /^Fundar Sportivo Los Tilos/ }).click();

  await expect.poll(async () => (await estado(page))?.clubName).toBe('Sportivo Los Tilos');
  await captura(page, 'carrera-pretemporada');

  // La pretemporada: pedir favores mientras se pueda, cerrar la lista, inscribir.
  await jugarHasta(page, (e) => e?.phase === 'planning' && e.seasonNumber === 1, {
    antesDelNaranja: [/^Pedirle que venga/, /^Insistirle/],
  });
  await captura(page, 'carrera-tablero-t1');

  // La primera fecha jugada. No más: el robot no maneja la caja, y en la
  // Carrera un club que arranca en $0 sin que nadie lo gestione se funde en la
  // semana 3 (es el problema de balance anotado en el plan, no un error de
  // pantalla). Llegar a la semana 2 alcanza para probar el ciclo.
  await jugarHasta(page, (e) => e?.phase === 'matchResult' && e.week === 1);
  await captura(page, 'carrera-informe-f1');
  await jugarHasta(page, (e) => e?.phase === 'planning' && e.week === 2);
  const antes = await estado(page);

  // Recargar y retomar: "Continuar" lleva al mismo punto de la partida.
  await page.reload();
  await page.getByRole('button', { name: /^Continuar/ }).first().click();
  await expect(page.getByText('Sportivo Los Tilos').first()).toBeVisible();
  expect(await estado(page)).toEqual(antes);
  await captura(page, 'carrera-retomada');

  sinErrores(errores);
});
