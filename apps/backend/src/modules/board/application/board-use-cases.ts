import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { RateLimiter } from '../../../shared-kernel/application/ports/rate-limiter.js';
import {
  ConflictError,
  NotFoundError,
  TooManyRequestsError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Ad } from '../domain/ad.js';
import type { AdPublished } from '../domain/board-events.js';
import type { Catalog, Directory, PersonRef } from './ports/directory.js';
import type { AdFilter, AdRepository, ClosedSalePrice, Cursor } from './ports/ad-repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Las cuentas con un perfil más reciente que esto publican menos anuncios (ADR 046). */
export const NEW_ACCOUNT_DAYS = 7;
export const NEW_ACCOUNT_ADS_PER_DAY = 2;
export const ESTABLISHED_ADS_PER_DAY = 10;
/** Anuncios abiertos a la vez por persona. */
export const MAX_OPEN_ADS = 20;

const adNotFound = () => new NotFoundError('ad_not_found');

export interface AdView {
  readonly ad: Ad;
  readonly owner: PersonRef;
}

async function views(directory: Directory, ads: readonly Ad[]): Promise<AdView[]> {
  const people = new Map(
    (await directory.find([...new Set(ads.map((a) => a.ownerId))])).map((p) => [p.userId, p]),
  );
  const result: AdView[] = [];
  for (const ad of ads) {
    const owner = people.get(ad.ownerId);
    // Un anuncio de alguien sin perfil no se enseña.
    if (owner) result.push({ ad, owner });
  }
  return result;
}

export interface CreateAdCommand {
  readonly userId: string;
  readonly type: string;
  readonly title: string;
  readonly description?: string | undefined;
  readonly catalogEntryId?: string | undefined;
  readonly price?: { readonly amountMinor: number; readonly currency: string } | undefined;
}

/** Publica un anuncio. Hace falta perfil y se limitan los anuncios por día y abiertos. */
export class CreateAd {
  constructor(
    private readonly ads: AdRepository,
    private readonly directory: Directory,
    private readonly catalog: Catalog,
    private readonly limiter: RateLimiter,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {}

  async execute(
    command: CreateAdCommand,
  ): Promise<Result<AdView, ValidationError | ConflictError | TooManyRequestsError>> {
    const [owner] = await this.directory.find([command.userId]);
    if (!owner) return err(new ConflictError('profile_required'));
    const now = this.clock.now();
    const ad = Ad.create({ id: this.ids.next(), ownerId: command.userId, ...command, now });
    if (!ad.ok) return ad;
    if (command.catalogEntryId && !(await this.catalog.exists(command.catalogEntryId))) {
      return err(
        new ValidationError([{ path: 'catalogEntryId', code: 'catalog_entry_not_found' }]),
      );
    }
    if ((await this.ads.countOpenBy(command.userId, now)) >= MAX_OPEN_ADS) {
      return err(new ConflictError('too_many_open_ads'));
    }
    const isNew = now.getTime() - owner.since.getTime() < NEW_ACCOUNT_DAYS * DAY_MS;
    const hit = await this.limiter.hit(
      `ads:${command.userId}`,
      isNew ? NEW_ACCOUNT_ADS_PER_DAY : ESTABLISHED_ADS_PER_DAY,
      DAY_MS,
    );
    if (!hit.allowed) {
      return err(new TooManyRequestsError(Math.max(1, Math.ceil(hit.retryAfterMs / 1000))));
    }
    await this.ads.insert(ad.value);
    const p = ad.value.toProps();
    const event: AdPublished = {
      type: 'AdPublished',
      occurredAt: now,
      adId: p.id,
      ownerId: p.ownerId,
      ownerHandle: owner.handle,
      ownerDisplayName: owner.displayName,
      adType: p.type,
      title: p.title,
      catalogEntryId: p.catalogEntryId,
      priceMinor: p.price?.amountMinor ?? null,
      currency: p.price?.currency ?? null,
    };
    await this.events.publish([event]);
    return ok({ ad: ad.value, owner });
  }
}

export interface ListAdsQuery extends AdFilter {
  readonly limit: number;
  readonly after?: Cursor | undefined;
}

/** Tablón público: anuncios abiertos y sin caducar. */
export class ListAds {
  constructor(
    private readonly ads: AdRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  async execute(query: ListAdsQuery): Promise<{ views: AdView[]; next: Cursor | null }> {
    const { limit, after, ...filter } = query;
    const page = await this.ads.pageOpen(filter, this.clock.now(), limit, after);
    return { views: await views(this.directory, page.items), next: page.next };
  }
}

/** Un anuncio del tablón: solo si sigue abierto (o es de quien lo pide). */
export class GetAd {
  constructor(
    private readonly ads: AdRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  async execute(query: {
    adId: string;
    userId?: string | undefined;
  }): Promise<Result<AdView, NotFoundError>> {
    const ad = await this.ads.findById(query.adId);
    if (!ad || (!ad.isOpenAt(this.clock.now()) && ad.ownerId !== query.userId)) {
      return err(adNotFound());
    }
    const [view] = await views(this.directory, [ad]);
    return view ? ok(view) : err(adNotFound());
  }
}

/** Mis anuncios, abiertos y cerrados. */
export class ListMyAds {
  constructor(
    private readonly ads: AdRepository,
    private readonly directory: Directory,
  ) {}

  async execute(query: {
    userId: string;
    limit: number;
    after?: Cursor | undefined;
  }): Promise<{ views: AdView[]; next: Cursor | null }> {
    const page = await this.ads.pageByOwner(query.userId, query.limit, query.after);
    return { views: await views(this.directory, page.items), next: page.next };
  }
}

/** Cierra un anuncio propio (vendido, encontrado o retirado). */
export class CloseAd {
  constructor(
    private readonly ads: AdRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    adId: string;
  }): Promise<Result<AdView, NotFoundError | ConflictError>> {
    const ad = await this.ads.findById(command.adId);
    // Un anuncio ajeno no se distingue de uno inexistente.
    if (ad?.ownerId !== command.userId) return err(adNotFound());
    const closed = ad.close(this.clock.now());
    if (closed !== ad && !(await this.ads.update(closed))) {
      return err(new ConflictError('ad_version_conflict'));
    }
    const [view] = await views(this.directory, [closed]);
    return view ? ok(view) : err(adNotFound());
  }
}

/** Borra un anuncio propio. */
export class DeleteAd {
  constructor(private readonly ads: AdRepository) {}

  async execute(command: { userId: string; adId: string }): Promise<Result<void, NotFoundError>> {
    return (await this.ads.deleteOwned(command.adId, command.userId))
      ? ok(undefined)
      : err(adNotFound());
  }
}

/** Lo que pedían los Vendo cerrados con ficha, para el valor de mercado (ADR 062). */
export class ListClosedSalePrices {
  constructor(private readonly ads: AdRepository) {}

  execute(query: { since: Date }): Promise<readonly ClosedSalePrice[]> {
    return this.ads.closedSalePrices(query.since);
  }
}
