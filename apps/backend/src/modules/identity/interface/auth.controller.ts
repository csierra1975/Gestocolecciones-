import { Body, Controller, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import {
  registerRequestSchema,
  resendVerificationRequestSchema,
  verifyEmailRequestSchema,
  type ResendVerificationRequest,
  type VerifyEmailRequest,
} from '@gestocolecciones/contracts';
import type { z } from 'zod';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { RegisterUser } from '../application/register-user.use-case.js';
import { ResendEmailVerification } from '../application/resend-email-verification.use-case.js';
import { VerifyEmail } from '../application/verify-email.use-case.js';

/** Adaptador HTTP de la cuenta: valida la entrada, llama al caso de uso y nada más. */
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(RegisterUser) private readonly registerUser: RegisterUser,
    @Inject(VerifyEmail) private readonly verifyEmail: VerifyEmail,
    @Inject(ResendEmailVerification) private readonly resendVerification: ResendEmailVerification,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  async register(
    @Body(new ZodValidationPipe(registerRequestSchema))
    body: z.output<typeof registerRequestSchema>,
  ): Promise<void> {
    unwrapOrThrow(await this.registerUser.execute(body));
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  async verify(
    @Body(new ZodValidationPipe(verifyEmailRequestSchema)) body: VerifyEmailRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.verifyEmail.execute(body));
  }

  @Post('verify-email/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  async resend(
    @Body(new ZodValidationPipe(resendVerificationRequestSchema)) body: ResendVerificationRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.resendVerification.execute(body));
  }
}
