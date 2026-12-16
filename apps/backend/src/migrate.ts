import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { ensureAppRole } from './infrastructure/database/app-role.js';
import { runMigrations } from './infrastructure/database/run-migrations.js';

/**
 * Paso de despliegue independiente de la API: `node dist/migrate.js` (o `npm run migrate`).
 * Necesita DATABASE_URL (el rol propietario del esquema). Con APP_DATABASE_USER y
 * APP_DATABASE_PASSWORD crea o actualiza además el rol sin privilegios de la API (ADR 068).
 * Se ejecuta antes de arrancar la nueva versión y termina con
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
    APP_DATABASE_USER: z
      .string()
      .regex(/^[a-z_][a-z0-9_]{0,62}$/)
      .optional(),
    APP_DATABASE_PASSWORD: z.string().min(16).optional(),
  })
  .refine(
    (value) =>
      (value.APP_DATABASE_USER === undefined) === (value.APP_DATABASE_PASSWORD === undefined),
    {
      path: ['APP_DATABASE_PASSWORD'],
      error: 'APP_DATABASE_USER y APP_DATABASE_PASSWORD van juntas',
    },
  )
  .safeParse(process.env);

if (!env.success) {
  // Nunca se muestra el valor: solo el nombre de la variable.
  const names = [...new Set(env.error.issues.map((issue) => issue.path.join('.')))];
  process.stderr.write(`Configuración no válida: ${names.join(', ')}\n`);
  process.exitCode = 1;
} else {
  const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));
  await runMigrations(env.data.DATABASE_URL, migrationsFolder);
  process.stdout.write('Migraciones aplicadas\n');
  const { APP_DATABASE_USER: user, APP_DATABASE_PASSWORD: password } = env.data;
  if (user !== undefined && password !== undefined) {
    await ensureAppRole(env.data.DATABASE_URL, { user, password });
    process.stdout.write(`Rol de la API preparado: ${user}\n`);
  }
}
