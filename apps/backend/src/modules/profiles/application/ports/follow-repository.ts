import type { Profile } from '../../domain/profile.js';

/** Posición tras la última persona de una página: fecha del seguimiento e id para desempatar. */
export interface FollowCursor {
  readonly value: string;
  readonly id: string;
}

export interface FollowPage {
  readonly profiles: readonly Profile[];
  readonly next: FollowCursor | null;
}

export interface FollowPageRequest {
  readonly limit: number;
  readonly after?: FollowCursor;
}

export interface FollowCounts {
  readonly followers: number;
  readonly following: number;
}

/** Seguimientos entre perfiles. */
export interface FollowRepository {
  /** Idempotente: seguir dos veces no cambia nada (ni la fecha). Devuelve `true` si es un seguimiento nuevo. */
  add(followerId: string, followeeId: string, at: Date): Promise<boolean>;
  remove(followerId: string, followeeId: string): Promise<void>;
  isFollowing(followerId: string, followeeId: string): Promise<boolean>;
  counts(userId: string): Promise<FollowCounts>;
  /** Ids de todas las personas a las que sigue `userId` (para su feed). */
  followeeIds(userId: string): Promise<readonly string[]>;
  /** Perfiles que siguen a `userId`, del seguimiento más reciente al más antiguo. */
  followers(userId: string, page: FollowPageRequest): Promise<FollowPage>;
  /** Perfiles a los que sigue `userId`, del seguimiento más reciente al más antiguo. */
  following(userId: string, page: FollowPageRequest): Promise<FollowPage>;
}

export const FOLLOW_REPOSITORY = Symbol('FollowRepository');
