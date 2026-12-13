import type { DomainError } from '../../domain/domain-error.js';
import type { Result } from '../../domain/result.js';

/**
 * Transporta un DomainError desde un controlador hasta el filtro de Problem Details.
 * Solo se usa en la capa interface: dominio y aplicación devuelven Result.
 */
export class DomainException extends Error {
  constructor(readonly domainError: DomainError) {
    super(domainError.code);
    this.name = 'DomainException';
  }
}

/** Extrae el valor de un Result o lanza DomainException para que el filtro lo traduzca. */
export function unwrapOrThrow<T>(result: Result<T, DomainError>): T {
  if (result.ok) {
    return result.value;
  }
  throw new DomainException(result.error);
}
