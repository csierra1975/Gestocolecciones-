import { HttpException, Logger, NotFoundException, type ArgumentsHost } from '@nestjs/common';
import { problemDetailsSchema } from '@gestocolecciones/contracts';
import { z } from 'zod';
import {
  ConflictError,
  ExternalServiceUnavailableError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
  ValidationError,
} from '../../domain/domain-error.js';
import { err, ok } from '../../domain/result.js';
import { DomainException, unwrapOrThrow } from './domain-exception.js';
import { ProblemDetailsFilter } from './problem-details.filter.js';
import { problemFromDomainError } from './problem-details.mapper.js';
import { ZodValidationPipe } from './zod-validation.pipe.js';

function fakeHost() {
  const reply = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    header(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
    send(body: unknown) {
      this.body = body;
      return this;
    },
  };
  const request = { url: '/api/v1/things/1', id: 'corr-1' };
  const host = {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => reply }),
  } as unknown as ArgumentsHost;
  return { host, reply };
}

describe('problemFromDomainError', () => {
  it.each([
    [new NotFoundError(), 404, 'not_found'],
    [new UnauthorizedError('invalid_credentials'), 401, 'invalid_credentials'],
    [new ForbiddenError(), 403, 'forbidden'],
    [new ConflictError('version_mismatch', 'otra versión'), 409, 'version_mismatch'],
    [new ExternalServiceUnavailableError('igdb'), 503, 'external_service_unavailable'],
  ])('traduce %o a %i', (error, status, code) => {
    const problem = problemFromDomainError(error, '/x');
    expect(problem.status).toBe(status);
    expect(problem.code).toBe(code);
    expect(problemDetailsSchema.safeParse(problem).success).toBe(true);
  });

  it('incluye los campos de una ValidationError', () => {
    const problem = problemFromDomainError(
      new ValidationError([{ path: 'title', code: 'too_small' }]),
    );
    expect(problem).toMatchObject({ status: 400, errors: [{ path: 'title', code: 'too_small' }] });
  });
});

describe('ProblemDetailsFilter', () => {
  const filter = new ProblemDetailsFilter();

  beforeAll(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('responde un DomainError como Problem Details con id de correlación', () => {
    const { host, reply } = fakeHost();
    filter.catch(new DomainException(new NotFoundError('collection_not_found')), host);

    expect(reply.statusCode).toBe(404);
    expect(reply.headers['content-type']).toBe('application/problem+json');
    expect(reply.body).toMatchObject({
      status: 404,
      code: 'collection_not_found',
      instance: '/api/v1/things/1',
      correlationId: 'corr-1',
    });
  });

  it('añade Retry-After a los 429', () => {
    const { host, reply } = fakeHost();
    filter.catch(new DomainException(new TooManyRequestsError(42, 'login_locked')), host);
    expect(reply.statusCode).toBe(429);
    expect(reply.headers['retry-after']).toBe('42');
    expect(reply.body).toMatchObject({ code: 'login_locked' });
  });

  it('traduce las HttpException de NestJS', () => {
    const { host, reply } = fakeHost();
    filter.catch(new NotFoundException(), host);
    expect(reply.body).toMatchObject({ status: 404, code: 'not_found' });
  });

  it('respeta el statusCode de los errores de Fastify', () => {
    const { host, reply } = fakeHost();
    filter.catch(Object.assign(new Error('too large'), { statusCode: 413 }), host);
    expect(reply.body).toMatchObject({ status: 413, code: 'payload_too_large' });
  });

  it('oculta los detalles de un error inesperado', () => {
    const { host, reply } = fakeHost();
    filter.catch(new Error('secreto interno'), host);
    expect(reply.statusCode).toBe(500);
    expect(JSON.stringify(reply.body)).not.toContain('secreto');
    expect(reply.body).toMatchObject({ code: 'internal_error', correlationId: 'corr-1' });
  });

  it('oculta también las HttpException 5xx', () => {
    const { host, reply } = fakeHost();
    filter.catch(new HttpException('fallo con detalle', 502), host);
    expect(reply.body).toMatchObject({ status: 500, code: 'internal_error' });
  });
});

describe('unwrapOrThrow', () => {
  it('devuelve el valor o lanza DomainException', () => {
    expect(unwrapOrThrow(ok(1))).toBe(1);
    expect(() => unwrapOrThrow(err(new NotFoundError()))).toThrow(DomainException);
  });
});

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(z.strictObject({ name: z.string().min(1) }));

  it('devuelve los datos validados', () => {
    expect(pipe.transform({ name: 'Zelda' })).toEqual({ name: 'Zelda' });
  });

  it('rechaza propiedades desconocidas con un error de validación', () => {
    try {
      pipe.transform({ name: 'Zelda', ownerId: 'otro' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(DomainException);
      const domainError = (error as DomainException).domainError as ValidationError;
      expect(domainError.kind).toBe('validation');
      expect(domainError.issues[0]?.code).toBe('unrecognized_keys');
    }
  });
});
