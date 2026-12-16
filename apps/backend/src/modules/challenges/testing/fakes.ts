import type { ChallengeEntryKind } from '@gestocolecciones/contracts';
import type {
  ChallengePeople,
  PersonRef,
  PublicTarget,
  PublicTargets,
} from '../application/ports/challenge-sources.js';

/** Lo público, fijado a mano: se puede «despublicar» quitándolo. */
export class FakePublicTargets implements PublicTargets {
  readonly targets = new Map<string, PublicTarget>();

  add(target: PublicTarget): void {
    this.targets.set(`${target.kind}:${target.id}`, target);
  }

  remove(kind: ChallengeEntryKind, id: string): void {
    this.targets.delete(`${kind}:${id}`);
  }

  find(
    targets: readonly { kind: ChallengeEntryKind; id: string }[],
  ): Promise<readonly PublicTarget[]> {
    return Promise.resolve(targets.flatMap((t) => this.targets.get(`${t.kind}:${t.id}`) ?? []));
  }
}

export class FakeChallengePeople implements ChallengePeople {
  constructor(private readonly people: PersonRef[] = []) {}

  find(userIds: readonly string[]): Promise<readonly PersonRef[]> {
    return Promise.resolve(this.people.filter((p) => userIds.includes(p.userId)));
  }
}
