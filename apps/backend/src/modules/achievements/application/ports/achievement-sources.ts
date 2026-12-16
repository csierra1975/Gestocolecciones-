import type { AchievementFact } from '../../domain/achievement-rules.js';

/** Las cifras de una persona, a través de los casos de uso que exportan otros módulos. */
export interface AchievementFacts {
  valueOf(fact: AchievementFact, userId: string): Promise<number>;
}

export const ACHIEVEMENT_FACTS_SOURCE = Symbol('AchievementFacts');

export interface PersonRef {
  readonly userId: string;
  readonly handle: string;
  readonly displayName: string | null;
}

/** Perfiles públicos (lo sabe `profiles`). */
export interface AchievementPeople {
  findByHandle(handle: string): Promise<PersonRef | null>;
  findById(userId: string): Promise<PersonRef | null>;
}

export const ACHIEVEMENT_PEOPLE = Symbol('AchievementPeople');
