import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { ForbiddenError, UnauthorizedError } from '../../../shared-kernel/domain/domain-error.js';
import {
  getAuthenticatedUser,
  IS_PUBLIC,
  REQUIRED_ROLES,
  setAuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { DomainException } from '../../../shared-kernel/interface/http/domain-exception.js';
import { CheckUserRole } from '../application/check-user-role.use-case.js';
import {
  ACCESS_TOKEN_VERIFIER,
  type AccessTokenVerifier,
} from '../application/ports/access-token.js';

const BEARER = /^Bearer ([A-Za-z0-9_\-.]+)$/;

/** Guard global: exige un token de acceso válido salvo en rutas @Public(). */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ACCESS_TOKEN_VERIFIER) private readonly verifier: AccessTokenVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (isPublic(this.reflector, context)) {
      return true;
    }
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const match = BEARER.exec(request.headers.authorization ?? '');
    const principal = match?.[1] ? await this.verifier.verify(match[1]) : null;
    if (!principal) {
      throw new DomainException(new UnauthorizedError('unauthorized'));
    }
    setAuthenticatedUser(request, principal);
    return true;
  }
}

/**
 * Guard global de roles: solo actúa en rutas con @Roles(...). No se fía del rol del token, que
 * puede tener hasta 15 minutos: relee rol y estado de la cuenta en la base de datos (ADR 055).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(CheckUserRole) private readonly checkRole: CheckUserRole,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<string[] | undefined>(REQUIRED_ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) {
      return true;
    }
    const user = getAuthenticatedUser(context.switchToHttp().getRequest<FastifyRequest>());
    if (!user || !(await this.checkRole.execute({ userId: user.userId, roles }))) {
      throw new DomainException(new ForbiddenError('forbidden'));
    }
    return true;
  }
}

function isPublic(reflector: Reflector, context: ExecutionContext): boolean {
  return (
    reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]) === true
  );
}
