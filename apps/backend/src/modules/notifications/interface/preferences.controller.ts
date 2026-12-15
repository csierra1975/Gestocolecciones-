import { Body, Controller, Get, Inject, Put } from '@nestjs/common';
import {
  updateNotificationPreferencesRequestSchema,
  type NotificationPreferences as PreferencesDto,
  type UpdateNotificationPreferencesRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  GetNotificationPreferences,
  UpdateNotificationPreferences,
} from '../application/preferences-use-cases.js';
import type { NotificationPreferences } from '../domain/notification-preferences.js';

const toDto = (preferences: NotificationPreferences): PreferencesDto => {
  const p = preferences.toProps();
  return { emailNewFollower: p.emailNewFollower, emailNewComment: p.emailNewComment };
};

/** Preferencias de correo de la persona autenticada. */
@Controller('me/notification-preferences')
export class NotificationPreferencesController {
  constructor(
    @Inject(GetNotificationPreferences) private readonly get: GetNotificationPreferences,
    @Inject(UpdateNotificationPreferences) private readonly update: UpdateNotificationPreferences,
  ) {}

  @Get()
  async preferences(@CurrentUser() user: AuthenticatedUser): Promise<PreferencesDto> {
    return toDto(await this.get.execute({ userId: user.userId }));
  }

  @Put()
  async replace(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateNotificationPreferencesRequestSchema))
    body: UpdateNotificationPreferencesRequest,
  ): Promise<PreferencesDto> {
    return toDto(await this.update.execute({ userId: user.userId, ...body }));
  }
}
