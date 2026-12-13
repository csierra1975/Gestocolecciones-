import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    // Los e2e usan fakes (sin red ni BD), así que corren junto a los unitarios y suman cobertura.
    include: ['src/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/**/testing/**', 'src/main.ts', 'src/**/*.module.ts'],
      // RNF-03: dominio y aplicación >= 90 %, global >= 80 %.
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
