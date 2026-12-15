import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import {
  listFollowsQuerySchema,
  updateProfileSchema,
  type FollowStatus,
  type ProfileSummaryPage,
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
import {
  FollowProfile,
  GetFollowCounts,
  GetFollowStatus,
  ListFollows,
  UnfollowProfile,
} from '../application/follow-use-cases.js';
import { GetMyProfile, GetPublicProfile, SaveMyProfile } from '../application/profile-use-cases.js';
import { HANDLE_MAX } from '../domain/profile.js';
import { decodeFollowCursor, encodeFollowCursor } from './follow-cursor.js';
import { toProfileDto, toProfileSummaryDto, toPublicProfileDto } from './profile.mapper.js';

/** Un alias imposible ni se busca. */
function assertPossibleHandle(handle: string): void {
  if (handle.length > HANDLE_MAX + 1) {
    throw new DomainException(new NotFoundError('profile_not_found'));
  }
}

const listQueryPipe = new ZodValidationPipe(listFollowsQuerySchema);

/** El perfil propio: siempre el de la persona del token. */
@Controller('me/profile')
export class MyProfileController {
  constructor(
    @Inject(GetMyProfile) private readonly getMyProfile: GetMyProfile,
    @Inject(SaveMyProfile) private readonly saveMyProfile: SaveMyProfile,
    @Inject(GetFollowCounts) private readonly getCounts: GetFollowCounts,
  ) {}

  @Get()
  async get(@CurrentUser() user: AuthenticatedUser): Promise<ProfileDto> {
    const profile = unwrapOrThrow(await this.getMyProfile.execute(user));
    return toProfileDto(profile, await this.getCounts.execute({ userId: profile.userId }));
  }

  @Put()
  async save(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileRequest,
  ): Promise<ProfileDto> {
    const profile = unwrapOrThrow(
      await this.saveMyProfile.execute({ userId: user.userId, details: body }),
    );
    return toProfileDto(profile, await this.getCounts.execute({ userId: profile.userId }));
  }
}

/** Perfiles públicos por alias: sin cuenta y con la vista pública (nunca el email). */
@Public()
@Controller('profiles')
export class PublicProfilesController {
  constructor(
    @Inject(GetPublicProfile) private readonly getPublicProfile: GetPublicProfile,
    @Inject(GetFollowCounts) private readonly getCounts: GetFollowCounts,
    @Inject(ListFollows) private readonly listFollows: ListFollows,
  ) {}

  @Get(':handle')
  async get(@Param('handle') handle: string): Promise<PublicProfileDto> {
    assertPossibleHandle(handle);
    const profile = unwrapOrThrow(await this.getPublicProfile.execute({ handle }));
    return toPublicProfileDto(profile, await this.getCounts.execute({ userId: profile.userId }));
  }

  @Get(':handle/followers')
  followers(
    @Param('handle') handle: string,
    @Query(listQueryPipe) query: ReturnType<typeof listFollowsQuerySchema.parse>,
  ): Promise<ProfileSummaryPage> {
    return this.list(handle, 'followers', query);
  }

  @Get(':handle/following')
  following(
    @Param('handle') handle: string,
    @Query(listQueryPipe) query: ReturnType<typeof listFollowsQuerySchema.parse>,
  ): Promise<ProfileSummaryPage> {
    return this.list(handle, 'following', query);
  }

  private async list(
    handle: string,
    direction: 'followers' | 'following',
    query: ReturnType<typeof listFollowsQuerySchema.parse>,
  ): Promise<ProfileSummaryPage> {
    assertPossibleHandle(handle);
    const page = unwrapOrThrow(
      await this.listFollows.execute({
        handle,
        direction,
        limit: query.limit,
        ...(query.cursor ? { after: decodeFollowCursor(query.cursor) } : {}),
      }),
    );
    return {
      items: page.profiles.map(toProfileSummaryDto),
      nextCursor: page.next ? encodeFollowCursor(page.next) : null,
    };
  }
}

/** Seguir y dejar de seguir: siempre como la persona del token. */
@Controller('profiles/:handle/follow')
export class FollowsController {
  constructor(
    @Inject(FollowProfile) private readonly followProfile: FollowProfile,
    @Inject(UnfollowProfile) private readonly unfollowProfile: UnfollowProfile,
    @Inject(GetFollowStatus) private readonly getStatus: GetFollowStatus,
  ) {}

  @Get()
  async status(
    @CurrentUser() user: AuthenticatedUser,
    @Param('handle') handle: string,
  ): Promise<FollowStatus> {
    assertPossibleHandle(handle);
    return unwrapOrThrow(await this.getStatus.execute({ userId: user.userId, handle }));
  }

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  async follow(
    @CurrentUser() user: AuthenticatedUser,
    @Param('handle') handle: string,
  ): Promise<void> {
    assertPossibleHandle(handle);
    unwrapOrThrow(await this.followProfile.execute({ userId: user.userId, handle }));
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async unfollow(
    @CurrentUser() user: AuthenticatedUser,
    @Param('handle') handle: string,
  ): Promise<void> {
    assertPossibleHandle(handle);
    unwrapOrThrow(await this.unfollowProfile.execute({ userId: user.userId, handle }));
  }
}
