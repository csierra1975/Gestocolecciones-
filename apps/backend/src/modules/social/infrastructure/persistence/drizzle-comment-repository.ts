import { and, asc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type {
  CommentPage,
  CommentPageRequest,
  CommentRepository,
} from '../../application/ports/comment-repository.js';
import { Comment, TARGET_KINDS, type TargetKind } from '../../domain/comment.js';
import { comments, type CommentRow } from './social.schema.js';

export class DrizzleCommentRepository implements CommentRepository {
  constructor(private readonly db: Database) {}

  async save(comment: Comment): Promise<void> {
    const p = comment.toProps();
    await this.db
      .insert(comments)
      .values({
        id: p.id,
        targetKind: p.targetKind,
        targetId: p.targetId,
        authorId: p.authorId,
        body: p.body,
        createdAt: p.createdAt,
        deletedAt: p.deletedAt,
      })
      .onConflictDoUpdate({ target: comments.id, set: { deletedAt: p.deletedAt } });
  }

  async findById(id: string): Promise<Comment | null> {
    const [row] = await this.db.select().from(comments).where(eq(comments.id, id)).limit(1);
    return row ? toComment(row) : null;
  }

  async page(request: CommentPageRequest): Promise<CommentPage> {
    const conditions: SQL[] = [
      eq(comments.targetKind, request.kind),
      eq(comments.targetId, request.targetId),
      isNull(comments.deletedAt),
    ];
    if (request.after) {
      conditions.push(
        sql`(${comments.createdAt}, ${comments.id}) > (${new Date(request.after.value)}, ${request.after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(comments)
      .where(and(...conditions))
      .orderBy(asc(comments.createdAt), asc(comments.id))
      .limit(request.limit + 1);
    const last = rows.length > request.limit ? rows[request.limit - 1] : undefined;
    return {
      comments: rows.slice(0, request.limit).map(toComment),
      next: last ? { value: last.createdAt.toISOString(), id: last.id } : null,
    };
  }
}

function toComment(row: CommentRow): Comment {
  return Comment.restore({
    id: row.id,
    targetKind: kind(row.targetKind),
    targetId: row.targetId,
    authorId: row.authorId,
    body: row.body,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
  });
}

function kind(value: string): TargetKind {
  const found = TARGET_KINDS.find((candidate) => candidate === value);
  if (!found) {
    throw new Error(`Tipo de destino no válido en comments: ${value}`);
  }
  return found;
}
