import { RATING_DIMENSIONS, MIN_VOTES_TO_SHOW } from '@gestocolecciones/contracts';
import type { TargetKind } from './comment.js';

export type RatingDimension = (typeof RATING_DIMENSIONS)[TargetKind][number];

export { MIN_VOTES_TO_SHOW };

const ALL_DIMENSIONS: readonly string[] = [
  ...RATING_DIMENSIONS.collections,
  ...RATING_DIMENSIONS.items,
];

export const isRatingDimension = (value: string): value is RatingDimension =>
  ALL_DIMENSIONS.includes(value);

export const dimensionsOf = (kind: TargetKind): readonly string[] => RATING_DIMENSIONS[kind];

/** Una dimensión solo vale para el tipo de destino al que pertenece. */
export const isDimensionOf = (kind: TargetKind, dimension: string): boolean =>
  dimensionsOf(kind).includes(dimension);

export const isValidVote = (value: number): boolean =>
  Number.isInteger(value) && value >= 1 && value <= 5;

export interface DimensionAggregate {
  readonly dimension: string;
  readonly votes: number;
}

/** Mediana de votos (con dos centrales, su media). Sin votos, `null`. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const low = sorted[middle - 1] ?? 0;
  const high = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? high : (low + high) / 2;
}

/** Con pocos votos la mediana no se enseña: un solo voto identificaría a quien lo dio. */
export const publishableMedian = (votes: number, value: number | null): number | null =>
  votes >= MIN_VOTES_TO_SHOW ? value : null;
