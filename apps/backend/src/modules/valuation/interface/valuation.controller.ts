import { Controller, Get, Inject, Param } from '@nestjs/common';
import type { CollectionValueHistory, ItemMarketValue } from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import {
  GetCollectionValueHistory,
  GetItemMarketValue,
} from '../application/valuation-use-cases.js';

const collectionIdPipe = new UuidParamPipe('collection_not_found');
const itemIdPipe = new UuidParamPipe('item_not_found');

/** Valor de mercado estimado de lo propio (ADR 062). Solo la dueña de la colección. */
@Controller('collections/:collectionId')
export class ValuationController {
  constructor(
    @Inject(GetItemMarketValue) private readonly itemValue: GetItemMarketValue,
    @Inject(GetCollectionValueHistory) private readonly history: GetCollectionValueHistory,
  ) {}

  @Get('items/:itemId/market-value')
  async marketValue(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
  ): Promise<ItemMarketValue> {
    const value = unwrapOrThrow(
      await this.itemValue.execute({ userId: user.userId, collectionId, itemId }),
    );
    const { estimate } = value;
    return {
      catalogued: value.catalogued,
      currency: value.currency,
      estimate: estimate
        ? {
            valueMinor: estimate.valueMinor,
            currency: estimate.currency,
            sampleSize: estimate.sampleSize,
            sources: { community: estimate.sources.community, board: estimate.sources.board },
            scope: estimate.scope,
            takenAt: estimate.takenAt.toISOString(),
          }
        : null,
      history: value.history.map((p) => ({
        takenAt: p.takenAt.toISOString(),
        valueMinor: p.valueMinor,
      })),
    };
  }

  @Get('value-history')
  async valueHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
  ): Promise<CollectionValueHistory> {
    const history = unwrapOrThrow(
      await this.history.execute({ userId: user.userId, collectionId }),
    );
    return {
      currency: history.currency,
      heldItems: history.heldItems,
      cataloguedItems: history.cataloguedItems,
      points: history.points.map((p) => ({
        takenAt: p.takenAt.toISOString(),
        valueMinor: p.valueMinor,
        paidMinor: p.paidMinor,
        valuedItems: p.valuedItems,
      })),
    };
  }
}
