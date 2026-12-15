import type { Comment, TargetKind } from '../../domain/comment.js';

export interface CommentCursor {
  /** Fecha ISO del último comentario de la página. */
  readonly value: string;
  readonly id: string;
}

export interface CommentPageRequest {
  readonly kind: TargetKind;
  readonly targetId: string;
  readonly limit: number;
  readonly after?: CommentCursor;
}

export interface CommentPage {
  readonly comments: readonly Comment[];
  readonly next: CommentCursor | null;
}

/** Puerto de persistencia de comentarios. */
export interface CommentRepository {
  /** Inserta o actualiza (retirar un comentario es una actualización). */
  save(comment: Comment): Promise<void>;
  findById(id: string): Promise<Comment | null>;
  /** Comentarios vigentes, del más antiguo al más reciente. */
  page(request: CommentPageRequest): Promise<CommentPage>;
}

export const COMMENT_REPOSITORY = Symbol('CommentRepository');
