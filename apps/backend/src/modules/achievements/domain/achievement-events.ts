import type { AchievementCode } from '@gestocolecciones/contracts';
import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';

/** Alguien ha conseguido un logro (notifications le avisa). */
export interface AchievementUnlocked extends DomainEvent {
  readonly type: 'AchievementUnlocked';
  readonly userId: string;
  readonly handle: string;
  readonly displayName: string | null;
  readonly code: AchievementCode;
}
