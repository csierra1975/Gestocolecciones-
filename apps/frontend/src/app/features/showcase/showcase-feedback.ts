import { ApiError } from '../../core/http/api-error';

/** Códigos de error genéricos con traducción en `errors.*`. */
const ERROR_CODES = new Set([
  'network_error',
  'internal_error',
  'too_many_requests',
  'unexpected_error',
]);

export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'unexpected_error');
}

/** Lo privado y lo que no existe se explican igual: no se revela si existe. */
const NOT_FOUND_KEYS: Readonly<Partial<Record<string, string>>> = {
  collection_not_found: 'showcase.collectionNotFound',
  item_not_found: 'showcase.itemNotFound',
};

export function showcaseErrorKey(code: string): string {
  return NOT_FOUND_KEYS[code] ?? `errors.${ERROR_CODES.has(code) ? code : 'unexpected_error'}`;
}

export const isNotFound = (code: string | null): boolean =>
  code === 'collection_not_found' || code === 'item_not_found';
