import {
  createParamDecorator,
  SetMetadata,
  type CustomDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';

/** Usuario autenticado de la petición, puesto por el guard de autenticación. */
export interface AuthenticatedUser {
  readonly userId: string;
  readonly role: string;
}

export const IS_PUBLIC = 'auth:isPublic';
export const REQUIRED_ROLES = 'auth:roles';

/** Todas las rutas exigen token salvo las marcadas con @Public(). */
export const Public = (): CustomDecorator => SetMetadata(IS_PUBLIC, true);

/** Restringe la ruta a ciertos roles (además de estar autenticado). */
export const Roles = (...roles: string[]): CustomDecorator => SetMetadata(REQUIRED_ROLES, roles);

type RequestWithUser = FastifyRequest & { authUser?: AuthenticatedUser };

export function setAuthenticatedUser(request: FastifyRequest, user: AuthenticatedUser): void {
  (request as RequestWithUser).authUser = user;
}

export function getAuthenticatedUser(request: FastifyRequest): AuthenticatedUser | undefined {
  return (request as RequestWithUser).authUser;
}

/** Inyecta el usuario autenticado en un controlador: `@CurrentUser() user`. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthenticatedUser => {
    const user = getAuthenticatedUser(context.switchToHttp().getRequest<FastifyRequest>());
    if (!user) {
      // Solo pasa si se usa en una ruta @Public(): es un error de programación.
      throw new Error('CurrentUser en una ruta sin autenticación');
    }
    return user;
  },
);
