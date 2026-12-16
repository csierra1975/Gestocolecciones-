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
  Put,
} from '@nestjs/common';
import {
  saveSetRequestSchema,
  type SaveSetRequest,
  type SetDetail,
  type SetList,
  type SetSummary,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  CreateSet,
  DeleteSet,
  GetSet,
  ListSets,
  UpdateSet,
  type SetView,
} from '../application/set-use-cases.js';

const toSummary = (view: SetView): SetSummary => {
  const p = view.set.toProps();
  return {
    id: p.id,
    collectionId: p.collectionId,
    name: p.name,
    progress: view.progress,
    createdAt: p.createdAt.toISOString(),
  };
};

const toDetail = (view: SetView): SetDetail => ({
  ...toSummary(view),
  entries: view.entries.map((e) => ({
    title: e.title,
    catalogEntryId: e.catalogEntryId,
    owned: e.owned,
  })),
});

/** Mis sets por completar: siempre son privados. */
@Controller('me/sets')
export class SetsController {
  constructor(
    @Inject(CreateSet) private readonly create_: CreateSet,
    @Inject(UpdateSet) private readonly update_: UpdateSet,
    @Inject(GetSet) private readonly get_: GetSet,
    @Inject(ListSets) private readonly list_: ListSets,
    @Inject(DeleteSet) private readonly delete_: DeleteSet,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser): Promise<SetList> {
    return { items: (await this.list_.execute({ userId: user.userId })).map(toSummary) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(saveSetRequestSchema)) body: SaveSetRequest,
  ): Promise<SetDetail> {
    return toDetail(unwrapOrThrow(await this.create_.execute({ userId: user.userId, ...body })));
  }

  @Get(':id')
  async detail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidParamPipe('set_not_found')) id: string,
  ): Promise<SetDetail> {
    return toDetail(unwrapOrThrow(await this.get_.execute({ userId: user.userId, setId: id })));
  }

  @Put(':id')
  async replace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidParamPipe('set_not_found')) id: string,
    @Body(new ZodValidationPipe(saveSetRequestSchema)) body: SaveSetRequest,
  ): Promise<SetDetail> {
    return toDetail(
      unwrapOrThrow(
        await this.update_.execute({
          userId: user.userId,
          setId: id,
          name: body.name,
          entries: body.entries,
        }),
      ),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidParamPipe('set_not_found')) id: string,
  ): Promise<void> {
    unwrapOrThrow(await this.delete_.execute({ userId: user.userId, setId: id }));
  }
}
