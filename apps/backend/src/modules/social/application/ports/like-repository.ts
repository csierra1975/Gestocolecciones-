import type { TargetKind } from '../../domain/comment.js';

export interface LikeTarget {
  readonly kind: TargetKind;
  readonly id: string;
}

/** Puerto de persistencia de me gusta: uno por persona y destino. */
export interface LikeRepository {
  /** Idempotente. */
  add(userId: string, target: LikeTarget, at: Date): Promise<void>;
  /** Idempotente. */
  remove(userId: string, target: LikeTarget): Promise<void>;
  has(userId: string, target: LikeTarget): Promise<boolean>;
  count(target: LikeTarget): Promise<number>;
}

export const LIKE_REPOSITORY = Symbol('LikeRepository');
