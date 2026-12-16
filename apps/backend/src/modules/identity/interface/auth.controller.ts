import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common';
import {
  forgotPasswordRequestSchema,
  loginRequestSchema,
  mfaLoginRequestSchema,
  passkeyLoginFinishSchema,
  resetPasswordRequestSchema,
  registerRequestSchema,
  resendVerificationRequestSchema,
  verifyEmailRequestSchema,
  type ForgotPasswordRequest,
  type LoginRequest,
  type LoginResponse,
  type MfaLoginRequest,
  type PasskeyCeremony,
  type PasskeyLoginFinish,
  type ResetPasswordRequest,
  type ResendVerificationRequest,
  type SessionResponse,
  type VerifyEmailRequest,
} from '@gestocolecciones/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { Public } from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { CompleteMfaLogin } from '../application/complete-mfa-login.use-case.js';
import { FinishPasskeyLogin } from '../application/finish-passkey-login.use-case.js';
import { LogIn } from '../application/log-in.use-case.js';
import { StartPasskeyLogin } from '../application/start-passkey-login.use-case.js';
import { LogOut } from '../application/log-out.use-case.js';
import { RefreshUserSession } from '../application/refresh-session.use-case.js';
import { RegisterUser } from '../application/register-user.use-case.js';
import { RequestPasswordReset } from '../application/request-password-reset.use-case.js';
import { ResetPassword } from '../application/reset-password.use-case.js';
import { ResendEmailVerification } from '../application/resend-email-verification.use-case.js';
import { VerifyEmail } from '../application/verify-email.use-case.js';
import type { SessionClient } from '../domain/refresh-session.js';
import { toMfaChallengeResponse, toSessionResponse } from './session.mapper.js';
import {
  assertCsrf,
  clearSessionCookies,
  readRefreshCookie,
  setSessionCookies,
  type CookieSettings,
} from './session-cookies.js';

export const COOKIE_SETTINGS = Symbol('CookieSettings');

/** Adaptador HTTP de la cuenta: valida la entrada, llama al caso de uso y nada más. */
@Public()
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(RegisterUser) private readonly registerUser: RegisterUser,
    @Inject(VerifyEmail) private readonly verifyEmail: VerifyEmail,
    @Inject(ResendEmailVerification) private readonly resendVerification: ResendEmailVerification,
    @Inject(LogIn) private readonly logIn: LogIn,
    @Inject(CompleteMfaLogin) private readonly completeMfaLogin: CompleteMfaLogin,
    @Inject(StartPasskeyLogin) private readonly startPasskeyLogin: StartPasskeyLogin,
    @Inject(FinishPasskeyLogin) private readonly finishPasskeyLogin: FinishPasskeyLogin,
    @Inject(RefreshUserSession) private readonly refreshSession: RefreshUserSession,
    @Inject(LogOut) private readonly logOut: LogOut,
    @Inject(RequestPasswordReset) private readonly requestPasswordReset: RequestPasswordReset,
    @Inject(ResetPassword) private readonly resetPassword: ResetPassword,
    @Inject(COOKIE_SETTINGS) private readonly cookies: CookieSettings,
  ) {}

  @Post('register')
  @RateLimit(
    { name: 'register', limit: 5, windowSeconds: 900 },
    { name: 'register', by: 'email', limit: 3, windowSeconds: 3600 },
  )
  @HttpCode(HttpStatus.ACCEPTED)
  async register(
    @Body(new ZodValidationPipe(registerRequestSchema))
    body: z.output<typeof registerRequestSchema>,
  ): Promise<void> {
    unwrapOrThrow(await this.registerUser.execute(body));
  }

  @Post('verify-email')
  @RateLimit({ name: 'verify-email', limit: 10, windowSeconds: 900 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async verify(
    @Body(new ZodValidationPipe(verifyEmailRequestSchema)) body: VerifyEmailRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.verifyEmail.execute(body));
  }

  @Post('verify-email/resend')
  @RateLimit(
    { name: 'resend-verification', limit: 5, windowSeconds: 900 },
    { name: 'resend-verification', by: 'email', limit: 3, windowSeconds: 3600 },
  )
  @HttpCode(HttpStatus.ACCEPTED)
  async resend(
    @Body(new ZodValidationPipe(resendVerificationRequestSchema)) body: ResendVerificationRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.resendVerification.execute(body));
  }

  @Post('password/forgot')
  @RateLimit(
    { name: 'forgot-password', limit: 5, windowSeconds: 900 },
    { name: 'forgot-password', by: 'email', limit: 3, windowSeconds: 3600 },
  )
  @HttpCode(HttpStatus.ACCEPTED)
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordRequestSchema)) body: ForgotPasswordRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.requestPasswordReset.execute(body));
  }

  @Post('password/reset')
  @RateLimit({ name: 'reset-password', limit: 10, windowSeconds: 900 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async reset(
    @Body(new ZodValidationPipe(resetPasswordRequestSchema)) body: ResetPasswordRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.resetPassword.execute(body));
  }

  @Post('login')
  @RateLimit({ name: 'login', limit: 10, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponse> {
    const outcome = unwrapOrThrow(await this.logIn.execute({ ...body, client: client(request) }));
    if (outcome.kind === 'mfa_required') {
      return toMfaChallengeResponse(outcome.challenge);
    }
    const { tokens } = outcome;
    setSessionCookies(reply, tokens.refreshToken, tokens.refreshTokenExpiresAt, this.cookies);
    return toSessionResponse(tokens);
  }

  @Post('login/mfa')
  @RateLimit({ name: 'login-mfa', limit: 10, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async loginMfa(
    @Body(new ZodValidationPipe(mfaLoginRequestSchema)) body: MfaLoginRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionResponse> {
    const tokens = unwrapOrThrow(
      await this.completeMfaLogin.execute({ ...body, client: client(request) }),
    );
    setSessionCookies(reply, tokens.refreshToken, tokens.refreshTokenExpiresAt, this.cookies);
    return toSessionResponse(tokens);
  }

  @Post('passkey/options')
  @RateLimit({ name: 'passkey-login', limit: 20, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  passkeyOptions(): Promise<PasskeyCeremony> {
    return this.startPasskeyLogin.execute();
  }

  @Post('passkey/verify')
  @RateLimit({ name: 'passkey-login-verify', limit: 10, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async passkeyVerify(
    @Body(new ZodValidationPipe(passkeyLoginFinishSchema)) body: PasskeyLoginFinish,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionResponse> {
    const tokens = unwrapOrThrow(
      await this.finishPasskeyLogin.execute({
        challengeId: body.challengeId,
        credentialId: body.credential.id,
        credential: body.credential,
        client: client(request),
      }),
    );
    setSessionCookies(reply, tokens.refreshToken, tokens.refreshTokenExpiresAt, this.cookies);
    return toSessionResponse(tokens);
  }

  @Post('refresh')
  @RateLimit({ name: 'refresh', limit: 30, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionResponse> {
    assertCsrf(request);
    const result = await this.refreshSession.execute({
      refreshToken: readRefreshCookie(request) ?? '',
      client: client(request),
    });
    if (!result.ok) {
      clearSessionCookies(reply, this.cookies);
    }
    const tokens = unwrapOrThrow(result);
    setSessionCookies(reply, tokens.refreshToken, tokens.refreshTokenExpiresAt, this.cookies);
    return toSessionResponse(tokens);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    assertCsrf(request);
    await this.logOut.execute({ refreshToken: readRefreshCookie(request) });
    clearSessionCookies(reply, this.cookies);
  }
}

const MAX_USER_AGENT = 512;

function client(request: FastifyRequest): SessionClient {
  const userAgent = request.headers['user-agent'];
  return {
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, MAX_USER_AGENT) : null,
    ip: request.ip || null,
  };
}
