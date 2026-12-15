import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import {
  updateProfileSchema,
  type Profile as ProfileDto,
  type PublicProfile as PublicProfileDto,
  type UpdateProfileRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  Public,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import {
  DomainException,
  unwrapOrThrow,
} from '../../../shared-kernel/interface/http/domain-exception.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { GetMyProfile, GetPublicProfile, SaveMyProfile } from '../application/profile-use-cases.js';
import { HANDLE_MAX } from '../domain/profile.js';
import { toProfileDto, toPublicProfileDto } from './profile.mapper.js';

/** El perfil propio: siempre el de la persona del token. */
@Controller('me/profile')
export class MyProfileController {
  constructor(
    @Inject(GetMyProfile) private readonly getMyProfile: GetMyProfile,
    @Inject(SaveMyProfile) private readonly saveMyProfile: SaveMyProfile,
  ) {}

  @Get()
  async get(@CurrentUser() user: AuthenticatedUser): Promise<ProfileDto> {
    return toProfileDto(unwrapOrThrow(await this.getMyProfile.execute(user)));
  }

  @Put()
  async save(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileRequest,
  ): Promise<ProfileDto> {
    const profile = unwrapOrThrow(
      await this.saveMyProfile.execute({ userId: user.userId, details: body }),
    );
    return toProfileDto(profile);
  }
}

/** Perfiles públicos por alias: sin cuenta y con la vista pública (nunca el email). */
@Public()
@Controller('profiles')
export class PublicProfilesController {
  constructor(@Inject(GetPublicProfile) private readonly getPublicProfile: GetPublicProfile) {}

  @Get(':handle')
  async get(@Param('handle') handle: string): Promise<PublicProfileDto> {
    // Un alias imposible ni se busca.
    if (handle.length > HANDLE_MAX + 1) {
      throw new DomainException(new NotFoundError('profile_not_found'));
    }
    return toPublicProfileDto(unwrapOrThrow(await this.getPublicProfile.execute({ handle })));
  }
}
