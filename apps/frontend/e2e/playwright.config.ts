import { defineConfig, devices } from '@playwright/test';

/**
 * E2E de los flujos críticos (cuenta, colecciones e ítems) contra la API real, con
 * PostgreSQL, Redis y Mailpit levantados (`npm run infra:up` en local, servicios en la CI).
 * Playwright arranca la API compilada y `ng serve`, que redirige /api a la API.
 */
const isCI = Boolean(process.env['CI']);

const backendEnv = {
  ...process.env,
  NODE_ENV: 'development',
  PORT: '3000',
  LOG_LEVEL: 'warn',
  APP_URL: 'http://localhost:4200',
  CORS_ORIGINS: 'http://localhost:4200',
  DATABASE_URL:
    process.env['E2E_DATABASE_URL'] ??
    'postgres://gesto:gesto_dev_password@localhost:5432/gestocolecciones',
  REDIS_URL: process.env['E2E_REDIS_URL'] ?? 'redis://localhost:6379',
  SMTP_URL: process.env['E2E_SMTP_URL'] ?? 'smtp://localhost:1025',
  // Sin llamadas a servicios externos en los e2e.
  HIBP_ENABLED: 'false',
  // Un salto de confianza (el proxy de `ng serve`): permite que una prueba se presente con otra
  // IP y no gaste el cupo de registros de las demás.
  TRUST_PROXY: '1',
};

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: 1,
  // La primera carga de cada pantalla compila en `ng serve` y el registro hashea con Argon2id.
  expect: { timeout: 15_000 },
  outputDir: '../test-results',
  reporter: isCI
    ? [['github'], ['html', { open: 'never', outputFolder: '../playwright-report' }]]
    : 'list',
  use: {
    baseURL: 'http://localhost:4200',
    locale: 'es-ES',
    trace: 'retain-on-failure',
    launchOptions: {
      // En entornos con un Chromium ya instalado (p. ej. contenedores), se puede indicar aquí.
      ...(process.env['E2E_CHROMIUM_PATH']
        ? { executablePath: process.env['E2E_CHROMIUM_PATH'] }
        : {}),
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run start -w @gestocolecciones/backend',
      cwd: '../../..',
      url: 'http://localhost:3000/api/v1/health',
      env: backendEnv,
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
    {
      command: 'npx ng serve --port 4200',
      cwd: '..',
      url: 'http://localhost:4200',
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
  ],
});
