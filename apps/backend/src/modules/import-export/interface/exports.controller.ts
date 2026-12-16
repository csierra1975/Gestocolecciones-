import { Body, Controller, Get, HttpCode, Inject, Param, Post, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  startExportSchema,
  type ExportJob as ExportJobDto,
  type StartExportRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { DownloadExport, GetExport, StartExport } from '../application/export.use-cases.js';
import { toExportJobDto } from './export.mapper.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';

const collectionIdPipe = new UuidParamPipe('collection_not_found');
const exportIdPipe = new UuidParamPipe('export_not_found');

/**
 * Exportación de una colección propia (ADR 033): se prepara en segundo plano y se descarga
 * durante 24 horas con la sesión de la persona.
 */
@Controller('collections/:collectionId/exports')
export class ExportsController {
  constructor(
    @Inject(StartExport) private readonly startExport: StartExport,
    @Inject(GetExport) private readonly getExport: GetExport,
    @Inject(DownloadExport) private readonly downloadExport: DownloadExport,
  ) {}

  @Post()
  @RateLimit({ name: 'export-start', by: 'user', limit: 30, windowSeconds: 3600 })
  @HttpCode(202)
  async start(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Body(new ZodValidationPipe(startExportSchema)) body: StartExportRequest,
  ): Promise<ExportJobDto> {
    const job = unwrapOrThrow(
      await this.startExport.execute({ userId: user.userId, collectionId, format: body.format }),
    );
    return toExportJobDto(job);
  }

  @Get(':exportId')
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('exportId', exportIdPipe) exportId: string,
  ): Promise<ExportJobDto> {
    const job = unwrapOrThrow(
      await this.getExport.execute({ userId: user.userId, collectionId, exportId }),
    );
    return toExportJobDto(job);
  }

  @Get(':exportId/file')
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('exportId', exportIdPipe) exportId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Buffer> {
    const file = unwrapOrThrow(
      await this.downloadExport.execute({ userId: user.userId, collectionId, exportId }),
    );
    // El nombre lo genera la API (solo letras, números y guiones), así que va tal cual.
    void reply
      .header('content-type', file.contentType)
      .header('content-disposition', `attachment; filename="${file.fileName}"`)
      .header('cache-control', 'private, no-store');
    return Buffer.from(file.content);
  }
}
