import { createHash } from 'node:crypto';
import {
  Inject,
  Injectable,
  SetMetadata,
  type CanActivate,
  type CustomDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { RATE_LIMITER, type RateLimiter } from '../../application/ports/rate-limiter.js';
import { TooManyRequestsError } from '../../domain/domain-error.js';
import { DomainException } from './domain-exception.js';

export interface RateLimitRule {
  /** Nombre estable del límite (forma parte de la clave en Redis). */
  readonly name: string;
  readonly limit: number;
  readonly windowSeconds: number;
  /**
   * Qué se cuenta: la IP del cliente (por defecto) o el email del cuerpo, que frena el envío
   * masivo de emails a una misma víctima desde muchas IP.
   */
  readonly by?: 'ip' | 'email';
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
      ...(this.reflector.getAllAndOverride<RateLimitRule[] | undefined>(RATE_LIMIT_RULES, [
        context.getHandler(),
        context.getClass(),
      ]) ?? []),
    ];

    for (const rule of rules) {
      const subject = subjectOf(request, rule);
      if (subject === undefined) {
        continue;
      }
      const decision = await this.limiter.hit(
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
    return true;
  }
}

/** Valor que se cuenta. El email se guarda como hash: no queremos emails en Redis. */
function subjectOf(request: FastifyRequest, rule: RateLimitRule): string | undefined {
  if (rule.by !== 'email') {
    return request.ip;
  }
  const body = request.body as { email?: unknown } | undefined;
  if (typeof body?.email !== 'string') {
    return undefined;
  }
  return createHash('sha256').update(body.email.trim().toLowerCase()).digest('hex');
}
