import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';
import type { AdType } from './ad.js';

/** Se ha publicado un anuncio en el tablón (lo escuchan, por ejemplo, las listas de deseos). */
export interface AdPublished extends DomainEvent {
  readonly type: 'AdPublished';
  readonly adId: string;
  readonly ownerId: string;
  readonly ownerHandle: string;
  readonly ownerDisplayName: string | null;
  readonly adType: AdType;
  readonly title: string;
  readonly catalogEntryId: string | null;
  readonly priceMinor: number | null;
  readonly currency: string | null;
}
