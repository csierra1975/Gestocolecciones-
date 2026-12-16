import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import {
  achievementCodeSchema,
  achievementVisibilityRequestSchema,
  type AchievementCode,
  type AchievementVisibilityRequest,
  type MyAchievement,
  type MyAchievementList,
  type PublicAchievementList,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  Public,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import {
  DomainException,
  unwrapOrThrow,
} from '../../../shared-kernel/interface/http/domain-exception.js';
import { HandleParamPipe } from '../../../shared-kernel/interface/http/handle-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import {
  ListMyAchievements,
  ListPublicAchievements,
  SetAchievementVisibility,
  type MyAchievementView,
} from '../application/achievement-use-cases.js';

const toDto = (view: MyAchievementView): MyAchievement => ({
  code: view.code,
  earnedAt: view.earnedAt?.toISOString() ?? null,
  hidden: view.hidden,
});

/** Un código de logro desconocido es como uno no conseguido: 404. */
const codePipe = {
  transform(value: unknown): AchievementCode {
    const parsed = achievementCodeSchema.safeParse(value);
    if (!parsed.success) throw new DomainException(new NotFoundError('achievement_not_found'));
    return parsed.data;
  },
};

/** Mis logros: los veo todos y decido cuáles enseño. */
@Controller('me/achievements')
export class MyAchievementsController {
  constructor(
    @Inject(ListMyAchievements) private readonly list: ListMyAchievements,
    @Inject(SetAchievementVisibility) private readonly visibility: SetAchievementVisibility,
  ) {}

  @Get()
  async mine(@CurrentUser() user: AuthenticatedUser): Promise<MyAchievementList> {
    return { items: (await this.list.execute({ userId: user.userId })).map(toDto) };
  }

  @Put(':code')
  async setVisibility(
    @CurrentUser() user: AuthenticatedUser,
    @Param('code', codePipe) code: AchievementCode,
    @Body(new ZodValidationPipe(achievementVisibilityRequestSchema))
    body: AchievementVisibilityRequest,
  ): Promise<MyAchievement> {
    return toDto(
      unwrapOrThrow(
        await this.visibility.execute({ userId: user.userId, code, hidden: body.hidden }),
      ),
    );
  }
}

/** Los logros que enseña un perfil público. */
@Controller('profiles')
export class PublicAchievementsController {
  constructor(@Inject(ListPublicAchievements) private readonly list: ListPublicAchievements) {}

  @Public()
  @Get(':handle/achievements')
  async achievements(
    @Param('handle', new HandleParamPipe()) handle: string,
  ): Promise<PublicAchievementList> {
    const views = unwrapOrThrow(await this.list.execute({ handle }));
    return { items: views.map((v) => ({ code: v.code, earnedAt: v.earnedAt.toISOString() })) };
  }
}
