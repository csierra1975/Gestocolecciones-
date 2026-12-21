import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  oauthLinkRequestSchema,
  type OAuthIdentityList,
  type OAuthLinkRequest,
  type OAuthStartResponse,
} from '@gestocolecciones/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { ListOAuthIdentities } from '../application/list-oauth-identities.use-case.js';
import { StartOAuthLink } from '../application/start-oauth-link.use-case.js';
import { UnlinkOAuthIdentity } from '../application/unlink-oauth-identity.use-case.js';
import { COOKIE_SETTINGS } from './auth.controller.js';
import { setOAuthBindingCookie } from './oauth-cookies.js';
import type { CookieSettings } from './session-cookies.js';

/** Proveedores de login social de la cuenta autenticada (ADR 076). */
@Controller('me/oauth')
export class OAuthIdentitiesController {
  constructor(
    @Inject(ListOAuthIdentities) private readonly listIdentities: ListOAuthIdentities,
    @Inject(StartOAuthLink) private readonly startLink: StartOAuthLink,
    @Inject(UnlinkOAuthIdentity) private readonly unlink: UnlinkOAuthIdentity,
    @Inject(COOKIE_SETTINGS) private readonly cookies: CookieSettings,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser): Promise<OAuthIdentityList> {
    const identities = await this.listIdentities.execute({ userId: user.userId });
    return {
      items: identities.map((identity) => ({
        provider: identity.provider,
        email: identity.email,
        linkedAt: identity.linkedAt.toISOString(),
      })),
    };
  }

  @Post(':provider/link')
  @RateLimit({ name: 'oauth-link', limit: 10, windowSeconds: 900 })
  @HttpCode(HttpStatus.OK)
  async link(
    @CurrentUser() user: AuthenticatedUser,
    @Param('provider') provider: string,
    @Body(new ZodValidationPipe(oauthLinkRequestSchema)) body: OAuthLinkRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<OAuthStartResponse> {
    const flow = unwrapOrThrow(
      await this.startLink.execute({
        userId: user.userId,
        provider,
        password: body.password,
        code: body.code,
        ip: request.ip || null,
      }),
    );
    setOAuthBindingCookie(reply, flow.browserBinding, this.cookies);
    return { authorizationUrl: flow.authorizationUrl };
  }

  @Delete(':provider')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('provider') provider: string,
  ): Promise<void> {
    unwrapOrThrow(await this.unlink.execute({ userId: user.userId, provider }));
  }
}
