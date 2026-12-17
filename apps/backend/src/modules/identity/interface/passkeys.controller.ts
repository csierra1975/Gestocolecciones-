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
} from '@nestjs/common';
import {
  passkeyRegistrationFinishSchema,
  passkeyRegistrationStartSchema,
  type Passkey as PasskeyDto,
  type PasskeyCeremony,
  type PasskeyList,
  type PasskeyRegistrationStart,
} from '@gestocolecciones/contracts';
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { DeletePasskey } from '../application/delete-passkey.use-case.js';
import { FinishPasskeyRegistration } from '../application/finish-passkey-registration.use-case.js';
import { ListPasskeys } from '../application/list-passkeys.use-case.js';
import type { PasskeySummary } from '../application/passkey-summary.js';
import { StartPasskeyRegistration } from '../application/start-passkey-registration.use-case.js';

export const toPasskeyDto = (passkey: PasskeySummary): PasskeyDto => ({
  id: passkey.id,
  name: passkey.name,
  deviceType: passkey.deviceType,
  backedUp: passkey.backedUp,
  createdAt: passkey.createdAt.toISOString(),
  lastUsedAt: passkey.lastUsedAt?.toISOString() ?? null,
});

/** Passkeys de la cuenta autenticada (ADR 064). Siempre las de la persona del token. */
@Controller('me/passkeys')
export class PasskeysController {
  constructor(
    @Inject(ListPasskeys) private readonly listPasskeys: ListPasskeys,
    @Inject(StartPasskeyRegistration) private readonly startRegistration: StartPasskeyRegistration,
    @Inject(FinishPasskeyRegistration)
    private readonly finishRegistration: FinishPasskeyRegistration,
    @Inject(DeletePasskey) private readonly deletePasskey: DeletePasskey,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser): Promise<PasskeyList> {
    return { items: (await this.listPasskeys.execute({ userId: user.userId })).map(toPasskeyDto) };
  }

  @Post('registration/options')
  @RateLimit({ name: 'passkey-registration', limit: 10, windowSeconds: 900 })
  @HttpCode(HttpStatus.OK)
  async registrationOptions(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(passkeyRegistrationStartSchema)) body: PasskeyRegistrationStart,
    @Req() request: FastifyRequest,
  ): Promise<PasskeyCeremony> {
    return unwrapOrThrow(
      await this.startRegistration.execute({
        userId: user.userId,
        password: body.password,
        code: body.code,
        ip: request.ip || null,
      }),
    );
  }

  @Post('registration/verify')
  @RateLimit({ name: 'passkey-registration-verify', limit: 10, windowSeconds: 900 })
  @HttpCode(HttpStatus.CREATED)
  async verifyRegistration(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(passkeyRegistrationFinishSchema))
    body: z.output<typeof passkeyRegistrationFinishSchema>,
  ): Promise<PasskeyDto> {
    return toPasskeyDto(
      unwrapOrThrow(
        await this.finishRegistration.execute({
          userId: user.userId,
          challengeId: body.challengeId,
          name: body.name,
          credential: body.credential,
        }),
      ),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidParamPipe('passkey_not_found')) id: string,
  ): Promise<void> {
    unwrapOrThrow(await this.deletePasskey.execute({ userId: user.userId, passkeyId: id }));
  }
}
