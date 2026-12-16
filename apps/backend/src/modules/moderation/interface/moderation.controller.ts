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
  Query,
} from '@nestjs/common';
import {
  createReportRequestSchema,
  listAuditQuerySchema,
  listReportsQuerySchema,
  profileSummaryPageSchema,
  resolveReportRequestSchema,
  listFollowsQuerySchema,
  type AuditPage,
  type BlockStatus,
  type CreateReportRequest,
  type ProfileSummaryPage,
  type Report as ReportDto,
  type ReportCreated,
  type ReportPage,
  type ResolveReportRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  Roles,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { HandleParamPipe } from '../../../shared-kernel/interface/http/handle-param.pipe.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  BlockUser,
  GetBlockStatus,
  ListAudit,
  ListBlocks,
  UnblockUser,
} from '../application/block-use-cases.js';
import type { PersonRef } from '../application/ports/moderation-sources.js';
import {
  CreateReport,
  GetReport,
  ListReports,
  ResolveReport,
  type ReportView,
} from '../application/report-use-cases.js';
import { decodeCursor, encodeCursor } from './moderation-cursor.js';

const summary = (person: PersonRef | null) =>
  person ? { handle: person.handle, displayName: person.displayName } : null;

const toReportDto = (view: ReportView): ReportDto => {
  const p = view.report.toProps();
  return {
    id: p.id,
    kind: p.kind,
    reason: p.reason,
    details: p.details,
    status: p.status,
    label: p.label,
    context: p.context,
    reporter: summary(view.reporter),
    owner: summary(view.owner),
    createdAt: p.createdAt.toISOString(),
    resolution: p.resolvedAt
      ? { at: p.resolvedAt.toISOString(), by: summary(view.resolver), note: p.resolutionNote }
      : null,
  };
};

const reportPipe = new UuidParamPipe('report_not_found');
const createPipe = new ZodValidationPipe(createReportRequestSchema);
const resolvePipe = new ZodValidationPipe(resolveReportRequestSchema);
const listReportsPipe = new ZodValidationPipe(listReportsQuerySchema);
const listAuditPipe = new ZodValidationPipe(listAuditQuerySchema);
const listBlocksPipe = new ZodValidationPipe(listFollowsQuerySchema);

/** Cualquier persona con sesión puede denunciar. */
@Controller('reports')
export class ReportsController {
  constructor(@Inject(CreateReport) private readonly create: CreateReport) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async report(
    @CurrentUser() user: AuthenticatedUser,
    @Body(createPipe) body: CreateReportRequest,
  ): Promise<ReportCreated> {
    return unwrapOrThrow(
      await this.create.execute({
        userId: user.userId,
        kind: body.kind,
        target: body.target,
        reason: body.reason,
        details: body.details ?? null,
      }),
    );
  }
}

const handlePipe = new HandleParamPipe();

/** La cola de moderación: solo moderadores y administradores, y cada acceso queda auditado. */
@Controller('moderation')
export class ModerationController {
  constructor(
    @Inject(ListReports) private readonly list: ListReports,
    @Inject(GetReport) private readonly get: GetReport,
    @Inject(ResolveReport) private readonly resolve: ResolveReport,
    @Inject(ListAudit) private readonly audit: ListAudit,
  ) {}

  @Roles('moderator', 'admin')
  @Get('reports')
  async reports(
    @CurrentUser() user: AuthenticatedUser,
    @Query(listReportsPipe) query: ReturnType<typeof listReportsQuerySchema.parse>,
  ): Promise<ReportPage> {
    const page = await this.list.execute({
      moderatorId: user.userId,
      status: query.status,
      limit: query.limit,
      ...(query.cursor ? { after: decodeCursor(query.cursor) } : {}),
    });
    return {
      items: page.views.map(toReportDto),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    };
  }

  @Roles('moderator', 'admin')
  @Get('reports/:id')
  async report(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', reportPipe) id: string,
  ): Promise<ReportDto> {
    return toReportDto(
      unwrapOrThrow(await this.get.execute({ moderatorId: user.userId, reportId: id })),
    );
  }

  @Roles('moderator', 'admin')
  @Post('reports/:id/resolve')
  @HttpCode(HttpStatus.OK)
  async close(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', reportPipe) id: string,
    @Body(resolvePipe) body: ResolveReportRequest,
  ): Promise<ReportDto> {
    return toReportDto(
      unwrapOrThrow(
        await this.resolve.execute({
          moderatorId: user.userId,
          role: user.role,
          reportId: id,
          resolution: body.resolution,
          note: body.note ?? null,
        }),
      ),
    );
  }

  @Roles('admin')
  @Get('audit')
  async auditLog(
    @CurrentUser() user: AuthenticatedUser,
    @Query(listAuditPipe) query: ReturnType<typeof listAuditQuerySchema.parse>,
  ): Promise<AuditPage> {
    const page = await this.audit.execute({
      adminId: user.userId,
      limit: query.limit,
      ...(query.cursor ? { after: decodeCursor(query.cursor) } : {}),
    });
    return {
      items: page.entries.map(({ entry, actor }) => ({
        id: entry.id,
        action: entry.action,
        actor: summary(actor),
        reportId: entry.reportId,
        createdAt: entry.createdAt.toISOString(),
      })),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    };
  }
}

/** Bloquear a otras personas. Todo es de quien tiene la sesión. */
@Controller()
export class BlocksController {
  constructor(
    @Inject(BlockUser) private readonly block: BlockUser,
    @Inject(UnblockUser) private readonly unblock: UnblockUser,
    @Inject(GetBlockStatus) private readonly status: GetBlockStatus,
    @Inject(ListBlocks) private readonly listBlocks: ListBlocks,
  ) {}

  @Get('me/blocks')
  async blocked(
    @CurrentUser() user: AuthenticatedUser,
    @Query(listBlocksPipe) query: ReturnType<typeof listFollowsQuerySchema.parse>,
  ): Promise<ProfileSummaryPage> {
    const page = await this.listBlocks.execute({
      userId: user.userId,
      limit: query.limit,
      ...(query.cursor ? { after: decodeCursor(query.cursor) } : {}),
    });
    return profileSummaryPageSchema.parse({
      items: page.people.map((person) => summary(person)),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    });
  }

  @Get('profiles/:handle/block')
  async blockStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('handle', handlePipe) handle: string,
  ): Promise<BlockStatus> {
    return unwrapOrThrow(await this.status.execute({ userId: user.userId, handle }));
  }

  @Put('profiles/:handle/block')
  @HttpCode(HttpStatus.NO_CONTENT)
  async add(
    @CurrentUser() user: AuthenticatedUser,
    @Param('handle', handlePipe) handle: string,
  ): Promise<void> {
    unwrapOrThrow(await this.block.execute({ userId: user.userId, handle }));
  }

  @Delete('profiles/:handle/block')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('handle', handlePipe) handle: string,
  ): Promise<void> {
    unwrapOrThrow(await this.unblock.execute({ userId: user.userId, handle }));
  }
}
