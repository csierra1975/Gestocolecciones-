import type { ActivityEntry } from '../../domain/activity-entry.js';

/** Posición tras la última entrada leída: fecha e id para desempatar. */
export interface ActivityCursor {
  readonly value: string;
  readonly id: string;
}

export interface ActivityPageRequest {
  /** Solo entradas de estas personas (feed); sin filtro, todas (portal). */
  readonly actorIds?: readonly string[];
  readonly limit: number;
  readonly after?: ActivityCursor;
}

export interface ActivityPage {
  readonly entries: readonly ActivityEntry[];
  readonly next: ActivityCursor | null;
}

/** La proyección de actividad. */
export interface ActivityRepository {
  /** La entrada más reciente de una persona (para agrupar altas seguidas). */
  latestOfActor(actorId: string): Promise<ActivityEntry | null>;
  insert(entry: ActivityEntry): Promise<void>;
  update(entry: ActivityEntry): Promise<void>;
  /** De la más reciente a la más antigua. */
  page(request: ActivityPageRequest): Promise<ActivityPage>;
}

export const ACTIVITY_REPOSITORY = Symbol('ActivityRepository');
