import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

export const SEARCH_TEXT_MIN_LENGTH = 2;
export const SEARCH_TEXT_MAX_LENGTH = 100;
export const SEARCH_DEFAULT_LIMIT = 10;
export const SEARCH_MAX_LIMIT = 60;

export interface SearchTextInput {
  readonly text: string;
  readonly limit?: number | undefined;
}

/**
 * Texto y límite de una búsqueda en un proveedor, sea de lo que sea. El texto se normaliza
 * (espacios) y se acota para no lanzar consultas vacías o desmesuradas contra servicios con
 * cuota.
 */
export function searchText(
  input: SearchTextInput,
): Result<{ readonly text: string; readonly limit: number }, ValidationError> {
  const text = input.text.replace(/\s+/g, ' ').trim();
  if (text.length < SEARCH_TEXT_MIN_LENGTH || text.length > SEARCH_TEXT_MAX_LENGTH) {
    return err(new ValidationError([{ path: 'text', code: 'metadata.query_length' }]));
  }
  const limit = input.limit ?? SEARCH_DEFAULT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > SEARCH_MAX_LIMIT) {
    return err(new ValidationError([{ path: 'limit', code: 'metadata.query_limit' }]));
  }
  return ok({ text, limit });
}
