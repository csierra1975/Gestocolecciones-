import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { problemDetailsSchema } from '@gestocolecciones/contracts';
import { catchError, from, mergeMap, throwError, type Observable } from 'rxjs';
import { ApiError } from './api-error';

/** Traduce cualquier error HTTP a ApiError, leyendo Problem Details (RFC 9457) si viene. */
export const problemDetailsInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(catchError((error: unknown) => rethrow(error)));

/**
 * Las descargas de ficheros piden la respuesta como Blob, y entonces el cuerpo del error
 * también llega como Blob: se lee antes de traducirlo.
 */
function rethrow(error: unknown): Observable<never> {
  if (error instanceof HttpErrorResponse && error.error instanceof Blob) {
    const blob = error.error;
    return from(blob.text()).pipe(
      catchError(() => from([''])),
      mergeMap((text) =>
        throwError(() =>
          toApiError(
            new HttpErrorResponse({
              error: text,
              headers: error.headers,
              status: error.status,
              url: error.url ?? undefined,
            }),
          ),
        ),
      ),
    );
  }
  return throwError(() => toApiError(error));
}

export function toApiError(error: unknown): ApiError {
  if (!(error instanceof HttpErrorResponse)) {
    return new ApiError(0, 'unexpected_error');
  }
  if (error.status === 0) {
    return new ApiError(0, 'network_error');
  }
  const parsed = problemDetailsSchema.safeParse(parseBody(error.error));
  if (parsed.success) {
    return new ApiError(
      parsed.data.status,
      parsed.data.code,
      parsed.data.correlationId,
      parsed.data,
    );
  }
  return new ApiError(error.status, error.status >= 500 ? 'internal_error' : 'http_error');
}

/**
 * Las operaciones sin cuerpo de respuesta se piden como texto, y entonces el cuerpo del error
 * llega sin parsear.
 */
function parseBody(body: unknown): unknown {
  if (typeof body !== 'string') return body;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return body;
  }
}
