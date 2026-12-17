import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import {
  totpSetupRequestSchema,
  twoFactorCodeRequestSchema,
  type RecoveryCodesResponse,
  type TotpSetupRequest,
  type TotpSetupResponse,
  type TwoFactorCodeRequest,
  type TwoFactorStatus,
} from '@gestocolecciones/contracts';
import type { FastifyRequest } from 'fastify';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { ConfirmTotpEnrollment } from '../application/confirm-totp-enrollment.use-case.js';
import { DisableTotp } from '../application/disable-totp.use-case.js';
import { GetTwoFactorStatus } from '../application/get-two-factor-status.use-case.js';
import { RegenerateRecoveryCodes } from '../application/regenerate-recovery-codes.use-case.js';
import { StartTotpEnrollment } from '../application/start-totp-enrollment.use-case.js';

/** Verificación en dos pasos de la cuenta autenticada (ADR 063). Siempre la del token. */
@Controller('me/two-factor')
export class TwoFactorController {
  constructor(
    @Inject(GetTwoFactorStatus) private readonly getStatus: GetTwoFactorStatus,
    @Inject(StartTotpEnrollment) private readonly startEnrollment: StartTotpEnrollment,
    @Inject(ConfirmTotpEnrollment) private readonly confirmEnrollment: ConfirmTotpEnrollment,
    @Inject(DisableTotp) private readonly disableTotp: DisableTotp,
    @Inject(RegenerateRecoveryCodes) private readonly regenerateCodes: RegenerateRecoveryCodes,
  ) {}

  @Get()
  status(@CurrentUser() user: AuthenticatedUser): Promise<TwoFactorStatus> {
    return this.getStatus.execute({ userId: user.userId });
  }

  @Post('totp/setup')
  @RateLimit({ name: 'totp-setup', limit: 5, windowSeconds: 900 })
  @HttpCode(HttpStatus.OK)
  async setup(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(totpSetupRequestSchema)) body: TotpSetupRequest,
    @Req() request: FastifyRequest,
  ): Promise<TotpSetupResponse> {
    return unwrapOrThrow(
      await this.startEnrollment.execute({
        userId: user.userId,
        password: body.password,
        ip: ipOf(request),
      }),
    );
  }

  @Post('totp/confirm')
  @RateLimit({ name: 'totp-confirm', limit: 10, windowSeconds: 900 })
  @HttpCode(HttpStatus.OK)
  async confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(twoFactorCodeRequestSchema)) body: TwoFactorCodeRequest,
  ): Promise<RecoveryCodesResponse> {
    return unwrapOrThrow(
      await this.confirmEnrollment.execute({ userId: user.userId, code: body.code }),
    );
  }

  @Post('totp/disable')
  @RateLimit({ name: 'totp-disable', limit: 10, windowSeconds: 900 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async disable(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(twoFactorCodeRequestSchema)) body: TwoFactorCodeRequest,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    unwrapOrThrow(
      await this.disableTotp.execute({ userId: user.userId, code: body.code, ip: ipOf(request) }),
    );
  }

  @Post('recovery-codes')
  @RateLimit({ name: 'recovery-codes', limit: 10, windowSeconds: 900 })
  @HttpCode(HttpStatus.OK)
  async regenerate(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(twoFactorCodeRequestSchema)) body: TwoFactorCodeRequest,
    @Req() request: FastifyRequest,
  ): Promise<RecoveryCodesResponse> {
    return unwrapOrThrow(
      await this.regenerateCodes.execute({
        userId: user.userId,
        code: body.code,
        ip: ipOf(request),
      }),
    );
  }
}

const ipOf = (request: FastifyRequest): string | null => request.ip || null;
