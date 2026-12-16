import { MAX_WISHES } from '@gestocolecciones/contracts';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Wish } from '../domain/wish.js';
import type { WishlistMatched } from '../domain/wishlist-events.js';
import type { Catalog } from './ports/catalog.js';
import type { WishRepository } from './ports/wish-repository.js';
import * as z from 'zod';

export { MAX_WISHES };

export interface AddWishCommand {
  readonly userId: string;
  readonly title: string;
  readonly catalogEntryId?: string | undefined;
  readonly note?: string | undefined;
  readonly maxPrice?: { readonly amountMinor: number; readonly currency: string } | undefined;
}

export class AddWish {
  constructor(
    private readonly wishes: WishRepository,
    private readonly catalog: Catalog,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: AddWishCommand): Promise<Result<Wish, ValidationError | ConflictError>> {
    const wish = Wish.create({
      id: this.ids.next(),
      ownerId: command.userId,
      title: command.title,
      catalogEntryId: command.catalogEntryId,
      note: command.note,
      maxPrice: command.maxPrice,
      now: this.clock.now(),
    });
    if (!wish.ok) return wish;
    if (command.catalogEntryId && !(await this.catalog.exists(command.catalogEntryId))) {
      return err(
        new ValidationError([{ path: 'catalogEntryId', code: 'catalog_entry_not_found' }]),
      );
    }
    if ((await this.wishes.countByOwner(command.userId)) >= MAX_WISHES) {
      return err(new ConflictError('too_many_wishes'));
    }
    await this.wishes.insert(wish.value);
    return ok(wish.value);
  }
}

export class ListWishes {
  constructor(private readonly wishes: WishRepository) {}

  execute(query: { userId: string }): Promise<Wish[]> {
    return this.wishes.listByOwner(query.userId);
  }
}

export class RemoveWish {
  constructor(private readonly wishes: WishRepository) {}

  async execute(command: { userId: string; wishId: string }): Promise<Result<void, NotFoundError>> {
    return (await this.wishes.deleteOwned(command.wishId, command.userId))
      ? ok(undefined)
      : err(new NotFoundError('wish_not_found'));
  }
}

const adPublished = z.object({
  adId: z.uuid(),
  ownerId: z.uuid(),
  ownerHandle: z.string(),
  ownerDisplayName: z.string().nullable(),
  adType: z.string(),
  title: z.string(),
  catalogEntryId: z.uuid().nullable(),
  priceMinor: z.number().int().nullable(),
  currency: z.string().nullable(),
});

/**
 * Reacciona a un anuncio publicado: por cada deseo que encaja avisa a su dueña (una vez por
 * persona, aunque tenga varios deseos de la misma ficha) con `WishlistMatched`. Nadie recibe
 * avisos de sus propios anuncios.
 */
export class MatchPublishedAd {
  constructor(
    private readonly wishes: WishRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(event: unknown): Promise<number> {
    const parsed = adPublished.safeParse(event);
    if (!parsed.success || !parsed.data.catalogEntryId) return 0;
    const ad = parsed.data;
    const wishers = new Set<string>();
    for (const wish of await this.wishes.findByCatalogEntry(ad.catalogEntryId ?? '')) {
      if (wish.ownerId !== ad.ownerId && wish.matches({ ...ad, type: ad.adType })) {
        wishers.add(wish.ownerId);
      }
    }
    const now = this.clock.now();
    const matched: WishlistMatched[] = [...wishers].map((wisherId) => ({
      type: 'WishlistMatched',
      occurredAt: now,
      wisherId,
      adId: ad.adId,
      adTitle: ad.title,
      sellerId: ad.ownerId,
      sellerHandle: ad.ownerHandle,
      sellerDisplayName: ad.ownerDisplayName,
    }));
    if (matched.length > 0) await this.events.publish(matched);
    return matched.length;
  }
}
