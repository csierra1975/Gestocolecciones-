import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';

/** Alguien ha empezado a seguir a otra persona (las notificaciones avisan a quien es seguida). */
export interface FollowCreated extends DomainEvent {
  readonly type: 'FollowCreated';
  readonly followerId: string;
  readonly followeeId: string;
  readonly followerHandle: string;
  readonly followerDisplayName: string | null;
}
