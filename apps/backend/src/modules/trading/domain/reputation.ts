import type { ReputationLevel } from '@gestocolecciones/contracts';

/** Lo que se sabe de cómo se ha comportado una persona en la comunidad. */
export interface ReputationFacts {
  readonly completedTrades: number;
  readonly reviewCount: number;
  /** Suma de las notas recibidas (1 a 5 cada una). */
  readonly ratingSum: number;
  /** Desde cuándo tiene perfil. */
  readonly memberSince: Date;
  /** Denuncias contra la persona que la moderación dio por buenas. */
  readonly confirmedReports: number;
}

/** Cuánto aporta cada factor, con su tope (ADR 058). */
export const REPUTATION_WEIGHTS = {
  /** Las valoraciones son el peso principal. */
  reviews: 60,
  /** Dos puntos por intercambio completado, hasta 20. */
  perTrade: 2,
  trades: 20,
  /** Un punto por mes de antigüedad, hasta 20. */
  seniority: 20,
  /** Lo que resta cada denuncia confirmada. */
  perConfirmedReport: 20,
} as const;

/**
 * Media bayesiana: se parte de un 3 con el peso de 5 valoraciones, así una sola nota no lleva a
 * nadie al máximo ni al mínimo.
 */
const PRIOR_MEAN = 3;
const PRIOR_WEIGHT = 5;

/** Desde qué puntuación interna se alcanza cada nivel. */
const THRESHOLDS: readonly (readonly [ReputationLevel, number])[] = [
  ['exemplary', 75],
  ['trusted', 50],
  ['reliable', 25],
];

const MS_PER_MONTH = 30 * 24 * 60 * 60 * 1000;

/** Puntuación interna de 0 a 100. No sale de la API: solo decide el nivel. */
export function reputationScore(facts: ReputationFacts, now: Date): number {
  const w = REPUTATION_WEIGHTS;
  const reviews =
    facts.reviewCount === 0
      ? 0
      : (w.reviews *
          ((facts.ratingSum + PRIOR_MEAN * PRIOR_WEIGHT) / (facts.reviewCount + PRIOR_WEIGHT) -
            1)) /
        4;
  const trades = Math.min(facts.completedTrades * w.perTrade, w.trades);
  const months = Math.floor(
    Math.max(0, now.getTime() - facts.memberSince.getTime()) / MS_PER_MONTH,
  );
  const seniority = Math.min(months, w.seniority);
  const penalty = facts.confirmedReports * w.perConfirmedReport;
  return Math.max(0, Math.min(100, Math.round(reviews + trades + seniority - penalty)));
}

/**
 * Nivel de reputación. Sin ningún intercambio completado se es `newcomer`, por antigua que sea la
 * cuenta: la reputación dice cómo intercambia una persona.
 */
export function reputationLevel(facts: ReputationFacts, now: Date): ReputationLevel {
  if (facts.completedTrades === 0) return 'newcomer';
  const score = reputationScore(facts, now);
  return THRESHOLDS.find(([, min]) => score >= min)?.[0] ?? 'newcomer';
}
