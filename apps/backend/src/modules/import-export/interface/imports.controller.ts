import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { stringify } from 'csv-stringify/sync';
import {
  confirmImportSchema,
  selectImportRowSchema,
  type ConfirmImportRequest,
  type ImportJob as ImportJobDto,
  type ImportRow as ImportRowDto,
  type SelectImportRowRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import {
  DomainException,
  unwrapOrThrow,
} from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { GetImportTemplate } from '../application/get-import-template.use-case.js';
import {
  ConfirmImport,
  GetImport,
  SelectImportRow,
  UndoImport,
} from '../application/review-import.use-cases.js';
import { StartImport } from '../application/start-import.use-case.js';
import { toImportJobDto, toImportRowDto } from './import.mapper.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';

const collectionIdPipe = new UuidParamPipe('collection_not_found');
const importIdPipe = new UuidParamPipe('import_not_found');
const FILE_NAME_MAX = 200;
const UTF8_BOM = '\uFEFF';

/**
 * Importación de CSV en una colección propia (ADR 032): se sube el fichero tal cual
 * (`Content-Type: text/csv`), se identifica en segundo plano, se revisa y se confirma.
 */
@Controller('collections/:collectionId/imports')
export class ImportsController {
  constructor(
    @Inject(StartImport) private readonly startImport: StartImport,
    @Inject(GetImport) private readonly getImport: GetImport,
    @Inject(SelectImportRow) private readonly selectRow: SelectImportRow,
    @Inject(ConfirmImport) private readonly confirmImport: ConfirmImport,
    @Inject(UndoImport) private readonly undoImport: UndoImport,
    @Inject(GetImportTemplate) private readonly template: GetImportTemplate,
  ) {}

  @Get('template')
  async downloadTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<string> {
    const columns = unwrapOrThrow(
      await this.template.execute({ userId: user.userId, collectionId }),
    );
    void reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', 'attachment; filename="plantilla-importacion.csv"');
    // Con BOM para que Excel lo abra como UTF-8.
    return `${UTF8_BOM}${stringify([columns])}`;
  }

  @Post()
  @RateLimit({ name: 'import-start', by: 'user', limit: 10, windowSeconds: 86_400 })
  @HttpCode(202)
  async start(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Query('fileName') fileName: string | undefined,
    @Body() body: unknown,
  ): Promise<ImportJobDto> {
    const job = unwrapOrThrow(
      await this.startImport.execute({
        userId: user.userId,
        collectionId,
        fileName: fileName?.trim().slice(0, FILE_NAME_MAX) || null,
        // Con otro Content-Type el cuerpo no llega como bytes: se trata como fichero vacío.
        bytes: Buffer.isBuffer(body) ? new Uint8Array(body) : new Uint8Array(),
      }),
    );
    return toImportJobDto(job);
  }

  @Get(':importId')
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('importId', importIdPipe) importId: string,
  ): Promise<ImportJobDto> {
    const job = unwrapOrThrow(
      await this.getImport.execute({ userId: user.userId, collectionId, importId }),
    );
    return toImportJobDto(job);
  }

  @Put(':importId/rows/:line/selection')
  async select(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('importId', importIdPipe) importId: string,
    @Param('line') lineParam: string,
    @Body(new ZodValidationPipe(selectImportRowSchema)) body: SelectImportRowRequest,
  ): Promise<ImportRowDto> {
    const line = Number(lineParam);
    if (!Number.isSafeInteger(line)) {
      throw new DomainException(new NotFoundError('import_row_not_found'));
    }
    const row = unwrapOrThrow(
      await this.selectRow.execute({
        userId: user.userId,
        collectionId,
        importId,
        line,
        selection: body.selection,
      }),
    );
    return toImportRowDto(row);
  }

  @Post(':importId/confirm')
  @HttpCode(202)
  async confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('importId', importIdPipe) importId: string,
    @Body(new ZodValidationPipe(confirmImportSchema)) body: ConfirmImportRequest,
  ): Promise<ImportJobDto> {
    const job = unwrapOrThrow(
      await this.confirmImport.execute({
        userId: user.userId,
        collectionId,
        importId,
        unresolved: body.unresolved,
      }),
    );
    return toImportJobDto(job);
  }

  @Post(':importId/undo')
  @HttpCode(200)
  async undo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('importId', importIdPipe) importId: string,
  ): Promise<ImportJobDto> {
    const job = unwrapOrThrow(
      await this.undoImport.execute({ userId: user.userId, collectionId, importId }),
    );
    return toImportJobDto(job);
  }
}
