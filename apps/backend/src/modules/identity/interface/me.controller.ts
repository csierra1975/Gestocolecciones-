import { Controller, Get, Inject } from '@nestjs/common';
import type { CurrentUser as CurrentUserDto } from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { GetCurrentUser } from '../application/get-current-user.use-case.js';
import { toCurrentUserDto } from './session.mapper.js';

/** La cuenta autenticada. Siempre lee del token, nunca de un id del cliente. */
@Controller('me')
export class MeController {
  constructor(@Inject(GetCurrentUser) private readonly getCurrentUser: GetCurrentUser) {}

  @Get()
  async me(@CurrentUser() user: AuthenticatedUser): Promise<CurrentUserDto> {
    return toCurrentUserDto(unwrapOrThrow(await this.getCurrentUser.execute(user)));
  }
}
