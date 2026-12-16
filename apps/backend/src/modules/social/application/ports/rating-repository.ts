import type { LikeTarget } from './like-repository.js';

export interface RatingAggregate {
  readonly dimension: string;
  readonly votes: number;
  /** Mediana exacta de los votos (con dos centrales, su media). */
  readonly median: number;
}

/** Puerto de persistencia de valoraciones: un voto por persona, destino y dimensión. */
export interface RatingRepository {
  /** Crea o cambia el voto. */
  upsert(
    userId: string,
    target: LikeTarget,
    dimension: string,
    value: number,
    at: Date,
  ): Promise<void>;
  /** Idempotente. */
  remove(userId: string, target: LikeTarget, dimension: string): Promise<void>;
  /** Lo que votó una persona. */
  mine(userId: string, target: LikeTarget): Promise<{ dimension: string; value: number }[]>;
  /** Solo las dimensiones con algún voto. */
  aggregates(target: LikeTarget): Promise<RatingAggregate[]>;
  /** En cuántas colecciones o ítems distintos ha votado una persona. */
  countTargetsRatedBy(userId: string): Promise<number>;
}

export const RATING_REPOSITORY = Symbol('RatingRepository');
