import type {
  AchievementFacts,
  AchievementPeople,
  PersonRef,
} from '../application/ports/achievement-sources.js';
import type { AchievementFact } from '../domain/achievement-rules.js';

/** Cifras fijadas a mano por persona; cuenta cuántas veces se pide cada una. */
export class FakeAchievementFacts implements AchievementFacts {
  readonly values = new Map<string, number>();
  readonly asked: string[] = [];

  set(userId: string, fact: AchievementFact, value: number): void {
    this.values.set(`${userId}:${fact}`, value);
  }

  valueOf(fact: AchievementFact, userId: string): Promise<number> {
    this.asked.push(`${userId}:${fact}`);
    return Promise.resolve(this.values.get(`${userId}:${fact}`) ?? 0);
  }
}

export class FakeAchievementPeople implements AchievementPeople {
  constructor(private readonly people: PersonRef[] = []) {}

  findByHandle(handle: string): Promise<PersonRef | null> {
    return Promise.resolve(this.people.find((p) => p.handle === handle) ?? null);
  }

  findById(userId: string): Promise<PersonRef | null> {
    return Promise.resolve(this.people.find((p) => p.userId === userId) ?? null);
  }
}
