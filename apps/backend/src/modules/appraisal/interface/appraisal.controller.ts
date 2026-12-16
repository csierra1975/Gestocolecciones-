import { Controller, Get, Inject, Param, Query, Res } from '@nestjs/common';
import { appraisalQuerySchema, type AppraisalQuery } from '@gestocolecciones/contracts';
import type { FastifyReply } from 'fastify';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { GenerateAppraisal } from '../application/generate-appraisal.use-case.js';

/** Informe en PDF de una colección propia (ADR 053). */
@Controller('collections/:collectionId/appraisal')
export class AppraisalController {
  constructor(@Inject(GenerateAppraisal) private readonly generate: GenerateAppraisal) {}

  @Get()
  // Generar el PDF es caro: un límite propio, además del global (#145).
  @RateLimit({ name: 'appraisal', limit: 10, windowSeconds: 60 })
  async report(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', new UuidParamPipe('collection_not_found')) collectionId: string,
    @Query(new ZodValidationPipe(appraisalQuerySchema)) query: AppraisalQuery,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Buffer> {
    const file = unwrapOrThrow(
      await this.generate.execute({ userId: user.userId, collectionId, lang: query.lang }),
    );
    // El nombre lo genera la API (solo letras, números y guiones), así que va tal cual.
    void reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', `attachment; filename="${file.fileName}"`)
      .header('cache-control', 'private, no-store');
    return Buffer.from(file.content);
  }
}
