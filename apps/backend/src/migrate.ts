import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { runMigrations } from './infrastructure/database/run-migrations.js';

/**
 * Paso de despliegue independiente de la API: `node dist/migrate.js` (o `npm run migrate`).
 * Solo necesita DATABASE_URL. Se ejecuta antes de arrancar la nueva versión y termina con
 * código 0 si todo fue bien; la API no migra al arrancar para que varias réplicas no compitan.
 */
if (process.env['NODE_ENV'] !== 'production' && existsSync('.env')) {
  process.loadEnvFile('.env');
}

const env = z
  .object({
    DATABASE_URL: z.url().refine((url) => /^postgres(ql)?:\/\//.test(url), {
      error: 'Debe ser una URL postgres://',
    }),
  })
  .safeParse(process.env);

if (!env.success) {
  // Nunca se muestra el valor: solo el nombre de la variable.
  process.stderr.write('Configuración no válida: DATABASE_URL\n');
  process.exitCode = 1;
} else {
  const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));
  await runMigrations(env.data.DATABASE_URL, migrationsFolder);
  process.stdout.write('Migraciones aplicadas\n');
}
