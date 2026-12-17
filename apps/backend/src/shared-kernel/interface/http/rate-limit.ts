import { createHash } from 'node:crypto';
import {
  Inject,
  Injectable,
  SetMetadata,
  type CallHandler,
  type CanActivate,
  type CustomDecorator,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { RATE_LIMITER, type RateLimiter } from '../../application/ports/rate-limiter.js';
import { TooManyRequestsError } from '../../domain/domain-error.js';
import { getAuthenticatedUser } from './auth-context.js';
import { DomainException } from './domain-exception.js';

export interface RateLimitRule {
  /** Nombre estable del límite (forma parte de la clave en Redis). */
  readonly name: string;
  readonly limit: number;
  readonly windowSeconds: number;
  /**
   * Qué se cuenta: la IP del cliente (por defecto), el email del cuerpo, que frena el envío
   * masivo de emails a una misma víctima desde muchas IP, o la persona autenticada, que frena
   * el spam y el abuso de cuotas de una cuenta aunque cambie de IP.
   */
  readonly by?: 'ip' | 'email' | 'user';
}

export interface GlobalRateLimit {
  readonly limit: number;
  readonly windowSeconds: number;
}

export const RATE_LIMIT_RULES = 'rateLimit:rules';
export const GLOBAL_RATE_LIMIT = Symbol('GlobalRateLimit');

/** Límites propios de una ruta, además del global por IP. */
export const RateLimit = (...rules: RateLimitRule[]): CustomDecorator =>
  SetMetadata(RATE_LIMIT_RULES, rules);

/**
 * Guard global de rate limiting: aplica el límite global por IP a todas las rutas y los
 * de @RateLimit() a las que los declaran. Responde 429 con Retry-After.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RATE_LIMITER) private readonly limiter: RateLimiter,
    @Inject(GLOBAL_RATE_LIMIT) private readonly global: GlobalRateLimit,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const rules: RateLimitRule[] = [
      { name: 'global', ...this.global },
      // Los límites por persona los aplica UserRateLimitInterceptor, ya con la sesión validada.
      ...routeRules(this.reflector, context).filter((rule) => rule.by !== 'user'),
    ];

    for (const rule of rules) {
      const subject = subjectOf(request, rule);
      if (subject !== undefined) {
        await hit(this.limiter, rule, subject);
      }
    }
    return true;
  }
}

/**
 * Límites `by: 'user'`. Es un interceptor porque corre después de todos los guards: el de
 * rate limiting va antes que el de autenticación y aún no sabe quién llama. En rutas públicas
 * sin sesión no aplica (ahí cuentan los límites por IP).
 */
@Injectable()
export class UserRateLimitInterceptor implements NestInterceptor {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RATE_LIMITER) private readonly limiter: RateLimiter,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<ReturnType<CallHandler['handle']>> {
    const rules = routeRules(this.reflector, context).filter((rule) => rule.by === 'user');
    if (rules.length > 0) {
      const user = getAuthenticatedUser(context.switchToHttp().getRequest<FastifyRequest>());
      if (user) {
        for (const rule of rules) {
          await hit(this.limiter, rule, user.userId);
        }
      }
    }
    return next.handle();
  }
}

function routeRules(reflector: Reflector, context: ExecutionContext): RateLimitRule[] {
  return (
    reflector.getAllAndOverride<RateLimitRule[] | undefined>(RATE_LIMIT_RULES, [
      context.getHandler(),
      context.getClass(),
    ]) ?? []
  );
}

async function hit(limiter: RateLimiter, rule: RateLimitRule, subject: string): Promise<void> {
  const decision = await limiter.hit(
    `${rule.name}:${rule.by ?? 'ip'}:${subject}`,
    rule.limit,
    rule.windowSeconds * 1000,
  );
  if (!decision.allowed) {
    throw new DomainException(
      new TooManyRequestsError(Math.max(1, Math.ceil(decision.retryAfterMs / 1000))),
    );
  }
}

/** Valor que se cuenta. El email se guarda como hash: no queremos emails en Redis. */
function subjectOf(request: FastifyRequest, rule: RateLimitRule): string | undefined {
  if (rule.by === 'user') {
    return undefined;
  }
  if (rule.by !== 'email') {
    return request.ip;
  }
  const body = request.body as { email?: unknown } | undefined;
  if (typeof body?.email !== 'string') {
    return undefined;
  }
  return createHash('sha256').update(body.email.trim().toLowerCase()).digest('hex');
}
