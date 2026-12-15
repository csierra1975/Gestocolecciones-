import type { Cursor, Page } from './report-repository.js';

export interface BlockRow {
  readonly blockedId: string;
  readonly createdAt: Date;
}

export interface BlockRepository {
  /** Devuelve si es un bloqueo nuevo. */
  add(blockerId: string, blockedId: string, now: Date): Promise<boolean>;
  remove(blockerId: string, blockedId: string): Promise<void>;
  /** Si `blockerId` bloquea a `blockedId`. */
  exists(blockerId: string, blockedId: string): Promise<boolean>;
  /** Si alguna de las dos personas bloquea a la otra. */
  existsEitherWay(firstId: string, secondId: string): Promise<boolean>;
  /** Bloqueos de una persona, del más reciente al más antiguo. */
  page(blockerId: string, limit: number, after?: Cursor): Promise<Page<BlockRow>>;
}

export const BLOCK_REPOSITORY = Symbol('BlockRepository');
