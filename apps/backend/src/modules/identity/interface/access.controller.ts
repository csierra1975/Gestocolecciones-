import { Body, Controller, Get, Inject, Put, Req } from '@nestjs/common';
import {
  grantRoleRequestSchema,
  type AccessMember,
  type AccessOverview,
  type GrantRoleRequest,
} from '@gestocolecciones/contracts';
import type { FastifyRequest } from 'fastify';
import {
  CurrentUser,
  Roles,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { GetAccessOverview } from '../application/get-access-overview.use-case.js';
import { GrantRole } from '../application/grant-role.use-case.js';

/** Permisos de la aplicación: solo el súper administrador (ADR 090). */
@Roles('superadmin')
@Controller('admin/access')
export class AccessController {
  constructor(
    @Inject(GetAccessOverview) private readonly overview: GetAccessOverview,
    @Inject(GrantRole) private readonly grantRole: GrantRole,
  ) {}

  @Get()
  async access(): Promise<AccessOverview> {
    const { members, history } = await this.overview.execute();
    return {
      members: [...members],
      history: history.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    };
  }

  @Put('roles')
  @RateLimit({ name: 'grant-role', by: 'user', limit: 20, windowSeconds: 900 })
  async grant(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(grantRoleRequestSchema)) body: GrantRoleRequest,
    @Req() request: FastifyRequest,
  ): Promise<AccessMember> {
    return unwrapOrThrow(
      await this.grantRole.execute({
        actorId: user.userId,
        email: body.email,
        role: body.role,
        code: body.code,
        ip: request.ip || null,
      }),
    );
  }
}
