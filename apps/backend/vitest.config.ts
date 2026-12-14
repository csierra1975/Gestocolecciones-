import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          // Los e2e usan fakes (sin red ni BD), así que corren junto a los unitarios.
          include: ['src/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          // PostgreSQL real con Testcontainers (o TEST_DATABASE_URL). Comparten base de
          // datos, así que los ficheros corren en serie.
          include: ['src/**/*.int-spec.ts', 'test/**/*.int-spec.ts'],
          globalSetup: ['./test/support/integration.global-setup.ts'],
          fileParallelism: false,
          hookTimeout: 120_000,
          testTimeout: 20_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.spec.ts',
        'src/**/*.int-spec.ts',
        'src/**/testing/**',
        'src/main.ts',
        // Punto de entrada del paso de migraciones: lo prueba la integración (runMigrations).
        'src/migrate.ts',
        // Punto de entrada con efectos (--import): se prueba arrancando la API, no en unitarios.
        'src/telemetry/register.ts',
        'src/**/*.module.ts',
      ],
      // RNF-03: dominio y aplicación >= 90 %, global >= 80 %. La cobertura se mide con
      // unitarios e integración juntos (npm run test:cov necesita Docker o TEST_DATABASE_URL).
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
        'src/**/domain/**': { lines: 90, functions: 90, branches: 90, statements: 90 },
        'src/**/application/**': { lines: 90, functions: 90, branches: 90, statements: 90 },
      },
    },
  },
});
