import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Comment } from '../api/generated/models/comment';
import type { CommentPage } from '../api/generated/models/comment-page';
import type { LikeCount } from '../api/generated/models/like-count';
import type { LikeStatus } from '../api/generated/models/like-status';
import { SocialService } from '../api/generated/services/social.service';

export type { Comment, CommentPage, LikeCount, LikeStatus };

/** Sobre qué se comenta o se da me gusta. */
export type SocialTargetKind = 'collections' | 'items';
export const COMMENTS_PAGE_SIZE = 30;
export const COMMENT_MAX_LENGTH = 2000;

/** Comentarios y me gusta sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class SocialApi {
  private readonly social = inject(SocialService);

  comments(kind: SocialTargetKind, targetId: string, cursor?: string): Observable<CommentPage> {
    return this.social.listComments({
      kind,
      targetId,
      limit: COMMENTS_PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
  }

  comment(kind: SocialTargetKind, targetId: string, body: string): Observable<Comment> {
    return this.social.createComment({ kind, targetId, body: { body } });
  }

  removeComment(commentId: string): Observable<void> {
    return this.social.removeComment({ commentId });
  }

  likeCount(kind: SocialTargetKind, targetId: string): Observable<LikeCount> {
    return this.social.getLikeCount({ kind, targetId });
  }

  likeStatus(kind: SocialTargetKind, targetId: string): Observable<LikeStatus> {
    return this.social.getLikeStatus({ kind, targetId });
  }

  like(kind: SocialTargetKind, targetId: string): Observable<void> {
    return this.social.likeTarget({ kind, targetId });
  }

  unlike(kind: SocialTargetKind, targetId: string): Observable<void> {
    return this.social.unlikeTarget({ kind, targetId });
  }
}
