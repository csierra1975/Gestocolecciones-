import type { ChallengeEntryKind } from '@gestocolecciones/contracts';

/** Una colección o un ítem públicos, tal como se pueden enseñar en un reto. */
export interface PublicTarget {
  readonly kind: ChallengeEntryKind;
  readonly id: string;
  readonly ownerId: string;
  readonly collectionId: string;
  readonly title: string;
}

/** Qué es público ahora mismo (lo sabe `collections`). */
export interface PublicTargets {
  find(
    targets: readonly { kind: ChallengeEntryKind; id: string }[],
  ): Promise<readonly PublicTarget[]>;
}

export const PUBLIC_TARGETS = Symbol('ChallengePublicTargets');

export interface PersonRef {
  readonly userId: string;
  readonly handle: string;
  readonly displayName: string | null;
}

/** Perfiles públicos (lo sabe `profiles`). */
export interface ChallengePeople {
  find(userIds: readonly string[]): Promise<readonly PersonRef[]>;
}

export const CHALLENGE_PEOPLE = Symbol('ChallengePeople');
