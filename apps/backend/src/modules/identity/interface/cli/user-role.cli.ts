import { existsSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { z } from 'zod';
import * as schema from '../../../../infrastructure/database/schema/index.js';
import { SystemClock } from '../../../../shared-kernel/infrastructure/system-clock.js';
import { UuidV7IdGenerator } from '../../../../shared-kernel/infrastructure/uuid-v7-id-generator.js';
import { ChangeUserRole } from '../../application/change-user-role.use-case.js';
import { RecordAdminAction } from '../../application/record-admin-action.use-case.js';
import { DrizzleAdminActionRepository } from '../../infrastructure/persistence/drizzle-admin-action-repository.js';
import { USER_ROLES } from '../../domain/user.js';
import { DrizzleRefreshSessionRepository } from '../../infrastructure/persistence/drizzle-refresh-session-repository.js';
import { DrizzleUserRepository } from '../../infrastructure/persistence/drizzle-user-repository.js';

/**
 * Comando de administración: `node dist/modules/identity/interface/cli/user-role.cli.js
 * <email> <user|moderator|admin|superadmin>` (o `npm run user:role -- <email> <rol>`). Solo necesita
 * DATABASE_URL, así que se ejecuta con acceso al servidor y no hay ningún endpoint público
 * para nombrar al súper administrador: solo puede haber uno (ADR 038 y 090). El rol viaja en el token de acceso: aplica al renovarlo.
 */
if (process.env['NODE_ENV'] !== 'production' && existsSync('.env')) {
  process.loadEnvFile('.env');
}

const env = z.object({ DATABASE_URL: z.url() }).safeParse(process.env);
const [email, role] = process.argv.slice(2);
const parsedRole = z.enum(USER_ROLES).safeParse(role);

if (!env.success) {
  process.stderr.write('Configuración no válida: DATABASE_URL\n');
  process.exitCode = 1;
} else if (!email || !parsedRole.success) {
  process.stderr.write(`Uso: user:role <email> <${USER_ROLES.join('|')}>\n`);
  process.exitCode = 1;
} else {
  const pool = new pg.Pool({ connectionString: env.data.DATABASE_URL, max: 1 });
  try {
    const db = drizzle(pool, { schema });
    const change = new ChangeUserRole(
      new DrizzleUserRepository(db),
      new DrizzleRefreshSessionRepository(db),
      new SystemClock(),
      new RecordAdminAction(
        new DrizzleAdminActionRepository(db),
        new UuidV7IdGenerator(),
        new SystemClock(),
      ),
    );
    const result = await change.execute({ email, role: parsedRole.data, actorId: null });
    if (result.ok) {
      // No se escribe el email: solo el cambio.
      process.stdout.write(`Rol cambiado: ${result.value.previous} -> ${result.value.role}\n`);
    } else {
      process.stderr.write(`No se pudo cambiar el rol: ${result.error.code}\n`);
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}
