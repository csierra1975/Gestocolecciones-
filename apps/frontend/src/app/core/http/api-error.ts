import type { ProblemDetails } from '@gestocolecciones/contracts';

/**
 * Error de API normalizado. `code` es una clave estable que se traduce con Transloco
 * (`errors.<code>`); la API nunca envía textos de interfaz.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly correlationId?: string,
    readonly problem?: ProblemDetails,
  ) {
    super(code);
    this.name = 'ApiError';
  }

  get translationKey(): string {
    return `errors.${this.code}`;
  }
}
