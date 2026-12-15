import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';
import type { TargetKind } from './comment.js';

/** Alguien ha comentado una colección o un ítem públicos (se avisa a quien es su dueña). */
export interface CommentPosted extends DomainEvent {
  readonly type: 'CommentPosted';
  readonly commentId: string;
  readonly authorId: string;
  readonly authorHandle: string;
  readonly authorDisplayName: string | null;
  readonly targetKind: TargetKind;
  readonly targetId: string;
  readonly collectionId: string;
  readonly ownerId: string;
}
