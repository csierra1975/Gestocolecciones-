import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from './schema/index.js';

/** Base de datos Drizzle con el esquema completo. Solo se usa en `infrastructure`. */
export type Database = NodePgDatabase<typeof schema>;
