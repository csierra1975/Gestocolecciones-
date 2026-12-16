import { Controller, Get, Inject, Param, Query, Res } from '@nestjs/common';
import { shareQuerySchema, type ShareQuery } from '@gestocolecciones/contracts';
import type { FastifyReply } from 'fastify';
import { APP_CONFIG, type AppConfig } from '../../../config/env.schema.js';
import { Public } from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { GetSharePreview, RenderShareCard } from '../application/share.use-cases.js';
import { sharePage } from './share-page.js';

const collectionIdPipe = new UuidParamPipe('collection_not_found');
const itemIdPipe = new UuidParamPipe('item_not_found');
const queryPipe = new ZodValidationPipe(shareQuerySchema);

/** Ruta pública de lo compartido: la web la sirve en `/s/…` (ver nginx y ADR 061). */
export const SHARE_PUBLIC_PREFIX = '/s';

/**
 * Páginas y tarjetas para compartir en redes (ADR 061). Sin cuenta: solo lo que ya enseñan
 * las vistas públicas; lo privado responde 404.
 */
@Public()
@Controller('share/c/:collectionId')
export class ShareController {
  constructor(
    @Inject(GetSharePreview) private readonly previews: GetSharePreview,
    @Inject(RenderShareCard) private readonly cards: RenderShareCard,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get()
  async collectionPage(
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Query(queryPipe) query: ShareQuery,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<string> {
    return this.page(reply, query, collectionId);
  }

  @Get('card.png')
  @RateLimit({ name: 'share-card', limit: 60, windowSeconds: 60 })
  async collectionCard(
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Query(queryPipe) query: ShareQuery,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Buffer> {
    return this.card(reply, query, collectionId);
  }

  @Get('i/:itemId')
  async itemPage(
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
    @Query(queryPipe) query: ShareQuery,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<string> {
    return this.page(reply, query, collectionId, itemId);
  }

  @Get('i/:itemId/card.png')
  @RateLimit({ name: 'share-card', limit: 60, windowSeconds: 60 })
  async itemCard(
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
    @Query(queryPipe) query: ShareQuery,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Buffer> {
    return this.card(reply, query, collectionId, itemId);
  }

  private async page(
    reply: FastifyReply,
    { lang }: ShareQuery,
    collectionId: string,
    itemId?: string,
  ): Promise<string> {
    const preview = unwrapOrThrow(
      await this.previews.execute({ collectionId, ...(itemId ? { itemId } : {}) }),
    );
    const path = itemId ? `/c/${collectionId}/i/${itemId}` : `/c/${collectionId}`;
    const base = this.config.APP_URL.replace(/\/+$/, '');
    const shareUrl = `${base}${SHARE_PUBLIC_PREFIX}${path}?lang=${lang}`;
    void reply
      .header('content-type', 'text/html; charset=utf-8')
      // Poco tiempo en caché: si deja de ser pública, la vista previa desaparece pronto.
      .header('cache-control', 'public, max-age=300');
    return sharePage({
      preview,
      lang,
      shareUrl,
      cardUrl: `${base}${SHARE_PUBLIC_PREFIX}${path}/card.png?lang=${lang}`,
      appUrl: itemId ? `${base}/c/${collectionId}/items/${itemId}` : `${base}/c/${collectionId}`,
    });
  }

  private async card(
    reply: FastifyReply,
    { lang }: ShareQuery,
    collectionId: string,
    itemId?: string,
  ): Promise<Buffer> {
    const png = unwrapOrThrow(
      await this.cards.execute({ collectionId, lang, ...(itemId ? { itemId } : {}) }),
    );
    void reply.header('content-type', 'image/png').header('cache-control', 'public, max-age=600');
    return Buffer.from(png);
  }
}
