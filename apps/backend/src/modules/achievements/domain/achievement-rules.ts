import type { AchievementCode } from '@gestocolecciones/contracts';

/** Cifras de una persona con las que se decide un logro (las saben otros módulos). */
export const ACHIEVEMENT_FACTS = [
  'cataloguedItems',
  'completedSets',
  'completedTrades',
  'ratedTargets',
  'challengesWon',
] as const;
export type AchievementFact = (typeof ACHIEVEMENT_FACTS)[number];

/**
 * Una regla de logro (Strategy): qué eventos la despiertan, qué cifra mira y cuándo se cumple.
 * Añadir un logro es añadir una regla; el motor no cambia.
 */
export interface AchievementRule {
  readonly code: AchievementCode;
  /** Tipos de evento de dominio tras los que vale la pena comprobarla. */
  readonly triggers: readonly string[];
  readonly fact: AchievementFact;
  isMetBy(value: number): boolean;
}

/** Se cumple al llegar a un mínimo de la cifra. */
export class ThresholdRule implements AchievementRule {
  constructor(
    readonly code: AchievementCode,
    readonly fact: AchievementFact,
    private readonly minimum: number,
    readonly triggers: readonly string[],
  ) {}

  isMetBy(value: number): boolean {
    return value >= this.minimum;
  }
}

/** Las reglas de la app, en el orden en que se enseñan los logros. */
export const ACHIEVEMENT_RULES: readonly AchievementRule[] = [
  new ThresholdRule('first_item', 'cataloguedItems', 1, ['ItemAdded']),
  new ThresholdRule('catalog_100', 'cataloguedItems', 100, ['ItemAdded']),
  new ThresholdRule('set_completed', 'completedSets', 1, ['ItemAdded']),
  new ThresholdRule('first_trade', 'completedTrades', 1, ['TradeCompleted']),
  new ThresholdRule('trader_10', 'completedTrades', 10, ['TradeCompleted']),
  new ThresholdRule('critic_50', 'ratedTargets', 50, ['RatingGiven']),
  new ThresholdRule('challenge_winner', 'challengesWon', 1, ['ChallengeWon']),
];
