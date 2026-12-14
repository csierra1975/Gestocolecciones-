import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { ProblemDetails } from '@gestocolecciones/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { TooManyRequestsError } from '../../domain/domain-error.js';
import { DomainException } from './domain-exception.js';
import {
  INTERNAL_ERROR_PROBLEM,
  problemFromDomainError,
  problemFromHttpStatus,
} from './problem-details.mapper.js';

/**
 * Único punto donde los errores se convierten en respuestas HTTP (RFC 9457).
 * Los errores inesperados se registran con su id de correlación y se devuelven como 500 genérico.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    const instance = request.url;

    const problem = this.toProblem(exception, instance);
    const body: ProblemDetails = { ...problem, correlationId: request.id };
    const retryAfter = retryAfterSeconds(exception);
    if (retryAfter !== undefined) {
      void reply.header('retry-after', String(retryAfter));
    }

    void reply.status(body.status).header('content-type', 'application/problem+json').send(body);
  }

  private toProblem(exception: unknown, instance: string): ProblemDetails {
    if (exception instanceof DomainException) {
      return problemFromDomainError(exception.domainError, instance);
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status >= 500) {
        this.logger.error(exception);
        return { ...INTERNAL_ERROR_PROBLEM, instance };
      }
      return problemFromHttpStatus(status, exception.message, instance);
    }
    const status = readFastifyStatus(exception);
    if (status !== undefined && status < 500) {
      return problemFromHttpStatus(status, 'Request Error', instance);
    }
    this.logger.error(exception);
    return { ...INTERNAL_ERROR_PROBLEM, instance };
  }
}

function retryAfterSeconds(exception: unknown): number | undefined {
  if (
    exception instanceof DomainException &&
    exception.domainError instanceof TooManyRequestsError
  ) {
    return exception.domainError.retryAfterSeconds;
  }
  return undefined;
}

/** Errores propios de Fastify (cuerpo demasiado grande, JSON mal formado...) traen statusCode. */
function readFastifyStatus(exception: unknown): number | undefined {
  if (typeof exception === 'object' && exception !== null && 'statusCode' in exception) {
    const code = exception.statusCode;
    return typeof code === 'number' ? code : undefined;
  }
  return undefined;
}
