/**
 * Errores de negocio tipados. Cada uno lleva un `code` estable que el frontend traduce.
 * La capa HTTP los convierte en Problem Details (RFC 9457) en un único sitio.
 */
export type DomainErrorKind =
  | 'validation'
  | 'unauthorized'
  | 'not_found'
  | 'forbidden'
  | 'conflict'
  | 'too_many_requests'
  | 'external_service_unavailable';

export interface FieldIssue {
  readonly path: string;
  readonly code: string;
  readonly message?: string;
}

export abstract class DomainError {
  abstract readonly kind: DomainErrorKind;

  protected constructor(
    readonly code: string,
    readonly detail?: string,
  ) {}
}

export class ValidationError extends DomainError {
  readonly kind = 'validation' as const;

  constructor(
    readonly issues: readonly FieldIssue[],
    code = 'validation_failed',
  ) {
    super(code);
  }
}

/** Falta autenticación o no es válida (credenciales, sesión caducada...). */
export class UnauthorizedError extends DomainError {
  readonly kind = 'unauthorized' as const;

  constructor(code = 'unauthorized', detail?: string) {
    super(code, detail);
  }
}

export class NotFoundError extends DomainError {
  readonly kind = 'not_found' as const;

  constructor(code = 'not_found', detail?: string) {
    super(code, detail);
  }
}

export class ForbiddenError extends DomainError {
  readonly kind = 'forbidden' as const;

  constructor(code = 'forbidden', detail?: string) {
    super(code, detail);
  }
}

export class ConflictError extends DomainError {
  readonly kind = 'conflict' as const;

  constructor(code = 'conflict', detail?: string) {
    super(code, detail);
  }
}

/** Límite de peticiones o bloqueo temporal. Indica cuándo se puede reintentar. */
export class TooManyRequestsError extends DomainError {
  readonly kind = 'too_many_requests' as const;

  constructor(
    readonly retryAfterSeconds: number,
    code = 'too_many_requests',
  ) {
    super(code);
  }
}

export class ExternalServiceUnavailableError extends DomainError {
  readonly kind = 'external_service_unavailable' as const;

  constructor(
    readonly service: string,
    code = 'external_service_unavailable',
  ) {
    super(code);
  }
}
