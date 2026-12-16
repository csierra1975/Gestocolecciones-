import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';

/** Un anuncio del tablón encaja con un deseo: se avisa a quien lo tiene. */
export interface WishlistMatched extends DomainEvent {
  readonly type: 'WishlistMatched';
  readonly wisherId: string;
  readonly adId: string;
  readonly adTitle: string;
  readonly sellerId: string;
  readonly sellerHandle: string;
  readonly sellerDisplayName: string | null;
}
