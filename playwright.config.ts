import { defineConfig, devices } from '@playwright/test';

// Testa o build (dist) servido por HTTP pelo "astro preview". DIST aponta para outra pasta (controles negativos).
const porta = Number(process.env.PORTA || 4322);
const dist = process.env.DIST || 'dist';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 60_000,
  globalTimeout: 15 * 60_000,
  // Com DIST (controles negativos) não sobrescreve o relatório da última execução normal.
  reporter: process.env.DIST ? 'line' : [['line'], ['./ferramentas/relator.ts']],
  use: { baseURL: `http://localhost:${porta}`, trace: 'off' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `node node_modules/astro/bin/astro.mjs preview --port ${porta} --outDir "${dist}"`,
    url: `http://localhost:${porta}`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { ASTRO_TELEMETRY_DISABLED: '1' },
  },
});
