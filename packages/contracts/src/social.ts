import * as z from 'zod';
import { profileSummarySchema } from './profiles.js';

/** Sobre qué se comenta o se da me gusta: colecciones e ítems públicos. */
export const socialTargetKindSchema = z.enum(['collections', 'items']);
export type SocialTargetKind = z.infer<typeof socialTargetKindSchema>;

export const COMMENT_MAX_LENGTH = 2000;

/** POST /social/{kind}/{id}/comments. El Markdown se sanea en el servidor. */
export const createCommentRequestSchema = z.strictObject({
  body: z.string().max(COMMENT_MAX_LENGTH * 2),
});
export type CreateCommentRequest = z.infer<typeof createCommentRequestSchema>;

/** Un comentario: `body` es Markdown limitado (negrita, cursiva, código y enlaces http). */
export const commentSchema = z.object({
  id: z.uuid(),
  author: profileSummarySchema,
  body: z.string(),
  createdAt: z.iso.datetime(),
});
export type Comment = z.infer<typeof commentSchema>;

/** GET /social/{kind}/{id}/comments: del más antiguo al más reciente. */
export const listCommentsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().max(500).optional(),
});
export type ListCommentsQuery = z.input<typeof listCommentsQuerySchema>;

export const commentPageSchema = z.object({
  items: z.array(commentSchema),
  nextCursor: z.string().nullable(),
});
export type CommentPage = z.infer<typeof commentPageSchema>;

/** GET /social/{kind}/{id}/likes. */
export const likeCountSchema = z.object({ count: z.number().int() });
export type LikeCount = z.infer<typeof likeCountSchema>;

/** GET /social/{kind}/{id}/like. */
export const likeStatusSchema = z.object({ liked: z.boolean() });
export type LikeStatus = z.infer<typeof likeStatusSchema>;

/** Qué se valora de cada cosa: cada dimensión se vota por separado, de 1 a 5. */
export const RATING_DIMENSIONS = {
  collections: ['curation', 'presentation', 'variety'],
  items: ['appeal', 'rarity', 'condition'],
} as const;
export const ratingDimensionSchema = z.enum([
  'curation',
  'presentation',
  'variety',
  'appeal',
  'rarity',
  'condition',
]);
export type RatingDimension = z.infer<typeof ratingDimensionSchema>;

/** Con menos votos que esto no se enseña la mediana (ADR 040). */
export const MIN_VOTES_TO_SHOW = 3;

/** PUT /social/{kind}/{id}/rating. */
export const rateRequestSchema = z.strictObject({
  dimension: ratingDimensionSchema,
  value: z.number().int().min(1).max(5),
});
export type RateRequest = z.infer<typeof rateRequestSchema>;

/** DELETE /social/{kind}/{id}/rating?dimension=… */
export const unrateQuerySchema = z.strictObject({ dimension: ratingDimensionSchema });

/** GET /social/{kind}/{id}/ratings: `median` es null hasta tener votos suficientes. */
export const ratingSummarySchema = z.object({
  dimensions: z.array(
    z.object({
      dimension: ratingDimensionSchema,
      votes: z.number().int(),
      median: z.number().nullable(),
    }),
  ),
});
export type RatingSummary = z.infer<typeof ratingSummarySchema>;

/** GET /social/{kind}/{id}/rating: lo que votó la persona autenticada. */
export const myRatingsSchema = z.object({
  ratings: z.array(z.object({ dimension: ratingDimensionSchema, value: z.number().int() })),
});
export type MyRatings = z.infer<typeof myRatingsSchema>;
