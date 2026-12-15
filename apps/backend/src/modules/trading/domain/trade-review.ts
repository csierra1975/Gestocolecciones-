import { TRADE_REVIEW_COMMENT_MAX_LENGTH } from '@gestocolecciones/contracts';
import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { sanitizeTradeMessage } from './trade.js';

export interface TradeReviewProps {
  readonly tradeId: string;
  readonly reviewerId: string;
  readonly revieweeId: string;
  /** De 1 (mala experiencia) a 5 (muy buena). */
  readonly rating: number;
  readonly comment: string | null;
  readonly createdAt: Date;
}

const LINK_PATTERN = /https?:\/\/|www\./i;

/** Valoración de la otra parte de un intercambio completado: una por persona y por intercambio. */
export class TradeReview {
  private constructor(private readonly props: TradeReviewProps) {}

  static create(input: {
    tradeId: string;
    reviewerId: string;
    revieweeId: string;
    rating: number;
    rawComment?: string | undefined;
    now: Date;
  }): Result<TradeReview, ValidationError> {
    const issues: FieldIssue[] = [];
    if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
      issues.push({ path: 'rating', code: 'invalid_value' });
    }
    // Texto plano y sin enlaces, igual que el mensaje de la propuesta.
    const comment = sanitizeTradeMessage(input.rawComment ?? '') || null;
    if (comment && comment.length > TRADE_REVIEW_COMMENT_MAX_LENGTH) {
      issues.push({ path: 'comment', code: 'too_long' });
    }
    if (comment && LINK_PATTERN.test(comment)) {
      issues.push({ path: 'comment', code: 'links_not_allowed' });
    }
    if (issues.length > 0) return err(new ValidationError(issues));
    return ok(
      new TradeReview({
        tradeId: input.tradeId,
        reviewerId: input.reviewerId,
        revieweeId: input.revieweeId,
        rating: input.rating,
        comment,
        createdAt: input.now,
      }),
    );
  }

  static restore(props: TradeReviewProps): TradeReview {
    return new TradeReview({ ...props });
  }

  get tradeId(): string {
    return this.props.tradeId;
  }

  toProps(): TradeReviewProps {
    return { ...this.props };
  }
}
