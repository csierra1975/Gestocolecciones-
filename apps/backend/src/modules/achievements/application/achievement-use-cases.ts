import type { AchievementCode } from '@gestocolecciones/contracts';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { AchievementUnlocked } from '../domain/achievement-events.js';
import {
  ACHIEVEMENT_RULES,
  type AchievementFact,
  type AchievementRule,
} from '../domain/achievement-rules.js';
import { Achievement } from '../domain/achievement.js';
import type { AchievementRepository } from './ports/achievement-repository.js';
import type { AchievementFacts, AchievementPeople } from './ports/achievement-sources.js';

const achievementNotFound = () => new NotFoundError('achievement_not_found');

/** A quién afecta cada evento que despierta reglas. */
export function subjectsOf(event: DomainEvent): string[] {
  const e = event as DomainEvent & Partial<Record<string, unknown>>;
  const ids = (...keys: string[]) =>
    keys.flatMap((key) => (typeof e[key] === 'string' ? [e[key]] : []));
  switch (event.type) {
    case 'ItemAdded':
      return ids('ownerId');
    case 'TradeCompleted':
      return ids('proposerId', 'receiverId');
    case 'RatingGiven':
      return ids('userId');
    case 'ChallengeWon':
      return Array.isArray(e['winnerIds'])
        ? e['winnerIds'].filter((id): id is string => typeof id === 'string')
        : [];
    default:
      return [];
  }
}

/** Los tipos de evento que escucha el motor. */
export const ACHIEVEMENT_TRIGGERS: readonly string[] = [
  ...new Set(ACHIEVEMENT_RULES.flatMap((rule) => rule.triggers)),
];

/**
 * Motor de logros (ADR 059): ante un evento, comprueba las reglas que despierta para cada
 * persona afectada y concede las que se cumplen. Cada cifra se pide una sola vez por pasada y
 * las reglas ya conseguidas no se vuelven a mirar.
 */
export class EvaluateAchievements {
  constructor(
    private readonly achievements: AchievementRepository,
    private readonly facts: AchievementFacts,
    private readonly people: AchievementPeople,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
    private readonly rules: readonly AchievementRule[] = ACHIEVEMENT_RULES,
  ) {}

  async onEvent(event: DomainEvent): Promise<void> {
    const rules = this.rules.filter((rule) => rule.triggers.includes(event.type));
    if (rules.length === 0) return;
    for (const userId of subjectsOf(event)) await this.evaluate(userId, rules);
  }

  /** Comprueba todas las reglas de una persona: recoge lo que se cumplía antes de existir el logro. */
  async execute(query: { userId: string }): Promise<AchievementCode[]> {
    return this.evaluate(query.userId, this.rules);
  }

  private async evaluate(
    userId: string,
    rules: readonly AchievementRule[],
  ): Promise<AchievementCode[]> {
    const earned = new Set((await this.achievements.listByUser(userId)).map((a) => a.code));
    const pending = rules.filter((rule) => !earned.has(rule.code));
    const values = new Map<AchievementFact, Promise<number>>();
    const valueOf = (fact: AchievementFact) => {
      const known = values.get(fact) ?? this.facts.valueOf(fact, userId);
      values.set(fact, known);
      return known;
    };
    const granted: AchievementCode[] = [];
    for (const rule of pending) {
      if (!rule.isMetBy(await valueOf(rule.fact))) continue;
      const now = this.clock.now();
      if (await this.achievements.grant(Achievement.earn({ userId, code: rule.code, now }))) {
        granted.push(rule.code);
      }
    }
    if (granted.length > 0) await this.announce(userId, granted);
    return granted;
  }

  /** Avisa de cada logro nuevo; sin perfil público no hay a quién nombrar y no se avisa. */
  private async announce(userId: string, codes: readonly AchievementCode[]): Promise<void> {
    const person = await this.people.findById(userId);
    if (!person) return;
    const now = this.clock.now();
    await this.events.publish(
      codes.map((code): AchievementUnlocked => ({
        type: 'AchievementUnlocked',
        occurredAt: now,
        userId,
        handle: person.handle,
        displayName: person.displayName,
        code,
      })),
    );
  }
}

export interface MyAchievementView {
  readonly code: AchievementCode;
  readonly earnedAt: Date | null;
  readonly hidden: boolean;
}

/** Mis logros: todos, conseguidos o pendientes, tras ponerlos al día. */
export class ListMyAchievements {
  constructor(
    private readonly achievements: AchievementRepository,
    private readonly evaluate: EvaluateAchievements,
    private readonly rules: readonly AchievementRule[] = ACHIEVEMENT_RULES,
  ) {}

  async execute(query: { userId: string }): Promise<MyAchievementView[]> {
    await this.evaluate.execute(query);
    const earned = new Map(
      (await this.achievements.listByUser(query.userId)).map((a) => [a.code, a.toProps()]),
    );
    return this.rules.map((rule) => {
      const found = earned.get(rule.code);
      return { code: rule.code, earnedAt: found?.earnedAt ?? null, hidden: found?.hidden ?? false };
    });
  }
}

/** Enseña u oculta en el perfil público un logro conseguido. */
export class SetAchievementVisibility {
  constructor(private readonly achievements: AchievementRepository) {}

  async execute(command: {
    userId: string;
    code: AchievementCode;
    hidden: boolean;
  }): Promise<Result<MyAchievementView, NotFoundError>> {
    const found = await this.achievements.find(command.userId, command.code);
    if (!found) return err(achievementNotFound());
    const changed = found.withHidden(command.hidden);
    await this.achievements.save(changed);
    const p = changed.toProps();
    return ok({ code: p.code, earnedAt: p.earnedAt, hidden: p.hidden });
  }
}

export interface PublicAchievementView {
  readonly code: AchievementCode;
  readonly earnedAt: Date;
}

/** Los logros que una persona enseña en su perfil público. */
export class ListPublicAchievements {
  constructor(
    private readonly achievements: AchievementRepository,
    private readonly people: AchievementPeople,
  ) {}

  async execute(query: {
    handle: string;
  }): Promise<Result<PublicAchievementView[], NotFoundError>> {
    const person = await this.people.findByHandle(query.handle);
    if (!person) return err(new NotFoundError('profile_not_found'));
    const list = await this.achievements.listByUser(person.userId);
    return ok(
      list
        .filter((a) => a.isPublic)
        .map((a) => {
          const p = a.toProps();
          return { code: p.code, earnedAt: p.earnedAt };
        }),
    );
  }
}
