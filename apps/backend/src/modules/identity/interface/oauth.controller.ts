import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Redirect,
  Req,
  Res,
} from '@nestjs/common';
import {
  OAUTH_RESULT_PATH,
  oauthCompleteRequestSchema,
  oauthStartRequestSchema,
  type LoginResponse,
  type OAuthCompleteRequest,
  type OAuthProvidersResponse,
  type OAuthStartResponse,
} from '@gestocolecciones/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { Public } from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { CompleteOAuthLogin } from '../application/complete-oauth-login.use-case.js';
import {
  HandleOAuthCallback,
  type OAuthCallbackOutcome,
} from '../application/handle-oauth-callback.use-case.js';
import { ListOAuthProviders } from '../application/list-oauth-providers.use-case.js';
import { StartOAuthLogin } from '../application/start-oauth-login.use-case.js';
import { COOKIE_SETTINGS } from './auth.controller.js';
import { setOAuthBindingCookie, takeOAuthBindingCookie } from './oauth-cookies.js';
import { sessionClientOf } from './session-client.js';
import { setSessionCookies, type CookieSettings } from './session-cookies.js';
import { toMfaChallengeResponse, toSessionResponse } from './session.mapper.js';

export const OAUTH_APP_URL = Symbol('OAuthAppUrl');

/** Parámetros de la vuelta: lo que manda el proveedor, acotado (no son de fiar). */
const single = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 && value.length <= 2048 ? value : undefined;

/**
 * Login social (ADR 078). La ida y el canje del ticket son JSON; la vuelta del proveedor es
 * una navegación del navegador, así que responde con una redirección a la web y el resultado
 * en el fragmento.
 */
@Public()
@Controller('auth/oauth')
export class OAuthController {
  constructor(
    @Inject(ListOAuthProviders) private readonly listProviders: ListOAuthProviders,
    @Inject(StartOAuthLogin) private readonly startLogin: StartOAuthLogin,
    @Inject(HandleOAuthCallback) private readonly handleCallback: HandleOAuthCallback,
    @Inject(CompleteOAuthLogin) private readonly completeLogin: CompleteOAuthLogin,
    @Inject(COOKIE_SETTINGS) private readonly cookies: CookieSettings,
    @Inject(OAUTH_APP_URL) private readonly appUrl: string,
  ) {}

  @Get('providers')
  providers(): OAuthProvidersResponse {
    return { providers: this.listProviders.execute() };
  }

  @Post(':provider/start')
  @RateLimit({ name: 'oauth-start', limit: 20, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async start(
    @Param('provider') provider: string,
    @Body(new ZodValidationPipe(oauthStartRequestSchema))
    body: z.output<typeof oauthStartRequestSchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<OAuthStartResponse> {
    const flow = unwrapOrThrow(await this.startLogin.execute({ provider, locale: body.locale }));
    setOAuthBindingCookie(reply, flow.browserBinding, this.cookies);
    return { authorizationUrl: flow.authorizationUrl };
  }

  @Get(':provider/callback')
  @RateLimit({ name: 'oauth-callback', limit: 20, windowSeconds: 60 })
  @Redirect()
  async callback(
    @Param('provider') provider: string,
    @Query() query: Record<string, unknown>,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ url: string; statusCode: number }> {
    const outcome = await this.handleCallback.execute({
      provider,
      state: single(query['state']),
      code: single(query['code']),
      error: single(query['error']),
      browserBinding: takeOAuthBindingCookie(request, reply, this.cookies),
    });
    void reply.header('cache-control', 'no-store');
    return { url: this.resultUrl(outcome), statusCode: HttpStatus.FOUND };
  }

  @Post('complete')
  @RateLimit({ name: 'oauth-complete', limit: 10, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async complete(
    @Body(new ZodValidationPipe(oauthCompleteRequestSchema)) body: OAuthCompleteRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponse> {
    const outcome = unwrapOrThrow(
      await this.completeLogin.execute({ ticket: body.ticket, client: sessionClientOf(request) }),
    );
    if (outcome.kind === 'mfa_required') {
      return toMfaChallengeResponse(outcome.challenge);
    }
    const { tokens } = outcome;
    setSessionCookies(reply, tokens.refreshToken, tokens.refreshTokenExpiresAt, this.cookies);
    return toSessionResponse(tokens);
  }

  private resultUrl(outcome: OAuthCallbackOutcome): string {
    const fragment: Record<string, string> =
      outcome.kind === 'login'
        ? { ticket: outcome.ticket }
        : outcome.kind === 'linked'
          ? { linked: outcome.provider }
          : { error: outcome.code, intent: outcome.intent };
    return `${this.appUrl.replace(/\/+$/, '')}${OAUTH_RESULT_PATH}#${new URLSearchParams(fragment).toString()}`;
  }
}
