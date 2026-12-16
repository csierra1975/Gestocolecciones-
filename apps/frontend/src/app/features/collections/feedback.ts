import { ApiError } from '../../core/http/api-error';

/** Códigos de error generales de colecciones e ítems con traducción en `errors.*`. */
const ERROR_CODES = new Set([
  'collection_not_found',
  'item_not_found',
  'collection_type_not_found',
  'collection_version_conflict',
  'item_version_conflict',
  'validation_failed',
  'network_error',
  'internal_error',
  'too_many_requests',
  'unexpected_error',
  'import_not_found',
  'import_wrong_status',
  'import_in_progress',
  'import_undo_expired',
  'import_row_invalid',
  'export_not_found',
  'export_not_ready',
]);

export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'unexpected_error');
}

/** Clave de traducción del error general de una pantalla. */
export function errorKey(code: string): string {
  return `errors.${ERROR_CODES.has(code) ? code : 'unexpected_error'}`;
}

/** Un recurso que no existe (o es de otra persona: la API responde 404 igual). */
export const isNotFound = (code: string | null): boolean =>
  code === 'collection_not_found' ||
  code === 'item_not_found' ||
  code === 'import_not_found' ||
  code === 'export_not_found';

/**
 * Errores por campo del Problem Details agrupados por bloque del formulario. `prefix` es la
 * parte de la ruta que se quita (`attributes.` → la clave del campo); sin prefijo, solo las
 * rutas de primer nivel.
 */
export function fieldErrorsAt(
  error: ApiError | null,
  prefix = '',
): Readonly<Record<string, string>> {
  const entries = (error?.problem?.errors ?? []).flatMap((issue) => {
    if (!issue.path.startsWith(prefix)) return [];
    const key = issue.path.slice(prefix.length).split('.')[0] ?? '';
    return key ? [[key, issue.code] as const] : [];
  });
  return Object.fromEntries(entries);
}
