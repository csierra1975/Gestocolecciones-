import type { ProblemDetails } from '@gestocolecciones/contracts';
import {
  ValidationError,
  type DomainError,
  type DomainErrorKind,
} from '../../domain/domain-error.js';

const STATUS_BY_KIND: Record<DomainErrorKind, { status: number; title: string }> = {
  validation: { status: 400, title: 'Bad Request' },
  unauthorized: { status: 401, title: 'Unauthorized' },
  not_found: { status: 404, title: 'Not Found' },
  // Los recursos ajenos se responden como 404 en los casos de uso; 403 queda para roles.
  forbidden: { status: 403, title: 'Forbidden' },
  conflict: { status: 409, title: 'Conflict' },
  too_many_requests: { status: 429, title: 'Too Many Requests' },
  external_service_unavailable: { status: 503, title: 'Service Unavailable' },
};

export function problemFromDomainError(error: DomainError, instance?: string): ProblemDetails {
  const { status, title } = STATUS_BY_KIND[error.kind];
  return {
    type: 'about:blank',
    title,
    status,
    code: error.code,
    ...(error.detail ? { detail: error.detail } : {}),
    ...(instance ? { instance } : {}),
    ...(error instanceof ValidationError ? { errors: [...error.issues] } : {}),
  };
}

const CODE_BY_STATUS: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  409: 'conflict',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  429: 'too_many_requests',
};

export function problemFromHttpStatus(
  status: number,
  title: string,
  instance?: string,
): ProblemDetails {
  return {
    type: 'about:blank',
    title,
    status,
    code: CODE_BY_STATUS[status] ?? (status >= 500 ? 'internal_error' : 'http_error'),
    ...(instance ? { instance } : {}),
  };
}

export const INTERNAL_ERROR_PROBLEM: ProblemDetails = {
  type: 'about:blank',
  title: 'Internal Server Error',
  status: 500,
  code: 'internal_error',
};
