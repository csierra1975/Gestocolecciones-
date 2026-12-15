import type {
  CommentPage,
  CommentPageRequest,
  CommentRepository,
} from '../application/ports/comment-repository.js';
import { Comment } from '../domain/comment.js';

/** Fake en memoria del puerto CommentRepository. */
export class InMemoryCommentRepository implements CommentRepository {
  private readonly comments = new Map<string, Comment>();

  save(comment: Comment): Promise<void> {
    this.comments.set(comment.id, Comment.restore(comment.toProps()));
    return Promise.resolve();
  }

  findById(id: string): Promise<Comment | null> {
    return Promise.resolve(this.comments.get(id) ?? null);
  }

  page(request: CommentPageRequest): Promise<CommentPage> {
    const after = request.after;
    const ordered = [...this.comments.values()]
      .map((comment) => comment.toProps())
      .filter(
        (p) => p.targetKind === request.kind && p.targetId === request.targetId && !p.deletedAt,
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .filter(
        (p) =>
          !after ||
          p.createdAt.toISOString() > after.value ||
          (p.createdAt.toISOString() === after.value && p.id > after.id),
      );
    const last = ordered.length > request.limit ? ordered[request.limit - 1] : undefined;
    return Promise.resolve({
      comments: ordered.slice(0, request.limit).map((p) => Comment.restore(p)),
      next: last ? { value: last.createdAt.toISOString(), id: last.id } : null,
    });
  }

  all(): Comment[] {
    return [...this.comments.values()];
  }
}
