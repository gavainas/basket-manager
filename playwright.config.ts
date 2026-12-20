import { defineConfig, devices } from '@playwright/test';

// El recorrido en navegador (P0-09 de design/RELEASE_V1_PLAN.md, D-02 aprobado
// por Gabi el 20/12/2026): juega el juego por la interfaz, como una persona,
// sobre el build de producción. Los tests del motor (Vitest, tests/) prueban
// las reglas por el reducer; esto prueba que las pantallas lleven de una a la
// otra sin errores. Corre con `npm run e2e` y en el CI.
//
// El navegador: en el CI lo baja `npx playwright install chromium`. En una
// máquina que ya tiene un Chromium (la nube de Claude trae uno en
// /opt/pw-browsers), PW_CHROMIUM apunta a ese binario y no se baja nada.
const chromium = process.env.PW_CHROMIUM;
const PUERTO = 4173;

export default defineConfig({
  testDir: 'e2e',
  // Una temporada entera por la interfaz tarda un par de minutos.
  timeout: 6 * 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'e2e/.informe' }]] : 'list',
  outputDir: 'e2e/.resultados',
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: chromium ? { executablePath: chromium } : {},
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PUERTO} --strictPort`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
