import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';

/** Un reto ha cerrado con ganadoras (achievements les da la insignia). */
export interface ChallengeWon extends DomainEvent {
  readonly type: 'ChallengeWon';
  readonly challengeId: string;
  readonly winnerIds: readonly string[];
}
