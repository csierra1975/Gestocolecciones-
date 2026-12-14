const UNIQUE_VIOLATION = '23505';

/**
 * Indica si un error de base de datos es una violación de unicidad (opcionalmente de una
 * restricción concreta). Drizzle envuelve el error de `pg`, así que se recorre `cause`.
 */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth++) {
    const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (candidate.code === UNIQUE_VIOLATION) {
      return constraint === undefined || candidate.constraint === constraint;
    }
    current = candidate.cause;
  }
  return false;
}
