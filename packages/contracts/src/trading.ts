import * as z from 'zod';
import { profileSummarySchema } from './profiles.js';

export const TRADE_STATUSES = [
  'proposed',
  'accepted',
  'rejected',
  'cancelled',
  'completed',
] as const;
export const tradeStatusSchema = z.enum(TRADE_STATUSES);
export type TradeStatus = z.infer<typeof tradeStatusSchema>;

export const TRADE_MESSAGE_MAX_LENGTH = 500;

/**
 * POST /me/trades: propone cambiar un ítem propio por uno de otra persona (solo ítems, sin dinero,
 * ADR 044). `targetCollectionId` es la colección propia donde se guardará lo que se reciba.
 */
export const proposeTradeRequestSchema = z.strictObject({
  offeredItemId: z.uuid(),
  requestedItemId: z.uuid(),
  targetCollectionId: z.uuid(),
  message: z
    .string()
    .max(TRADE_MESSAGE_MAX_LENGTH * 2)
    .optional(),
});
export type ProposeTradeRequest = z.infer<typeof proposeTradeRequestSchema>;

/** Cuerpo común de las transiciones. `expectedVersion` es la versión que la persona ha visto. */
export const tradeTransitionRequestSchema = z.strictObject({
  expectedVersion: z.number().int().min(1).optional(),
});
export type TradeTransitionRequest = z.infer<typeof tradeTransitionRequestSchema>;

/** POST /me/trades/{id}/accept: además de la versión, dónde guardará quien acepta lo que reciba. */
export const acceptTradeRequestSchema = z.strictObject({
  targetCollectionId: z.uuid(),
  expectedVersion: z.number().int().min(1).optional(),
});
export type AcceptTradeRequest = z.infer<typeof acceptTradeRequestSchema>;

const tradeItemSchema = z.object({
  itemId: z.uuid(),
  title: z.string(),
});

export const tradeSchema = z.object({
  id: z.uuid(),
  status: tradeStatusSchema,
  /** Papel de quien consulta: quien propuso o quien recibe la propuesta. */
  role: z.enum(['proposer', 'receiver']),
  with: profileSummarySchema,
  /** Lo que ofrece quien propone. */
  offered: tradeItemSchema,
  /** Lo que pide a quien recibe. */
  requested: tradeItemSchema,
  message: z.string().nullable(),
  confirmedByMe: z.boolean(),
  confirmedByThem: z.boolean(),
  /** Para el bloqueo optimista: se devuelve en `expectedVersion`. */
  version: z.number().int(),
  /** Mi valoración de la otra persona, si ya la hice. */
  review: z.object({ rating: z.number().int(), comment: z.string().nullable() }).nullable(),
  /** Si el intercambio está completado y todavía no he valorado a la otra persona. */
  canReview: z.boolean(),
  /** Qué puede hacer quien consulta ahora mismo. */
  actions: z.array(z.enum(['accept', 'reject', 'cancel', 'confirm'])),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Trade = z.infer<typeof tradeSchema>;

export const listTradesQuerySchema = z.strictObject({
  status: tradeStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});
export type ListTradesQuery = z.input<typeof listTradesQuerySchema>;

export const tradePageSchema = z.object({
  items: z.array(tradeSchema),
  nextCursor: z.string().nullable(),
});
export type TradePage = z.infer<typeof tradePageSchema>;

export const TRADE_REVIEW_COMMENT_MAX_LENGTH = 500;

/** POST /me/trades/{id}/review: valoración de la otra parte de un intercambio completado. */
export const reviewTradeRequestSchema = z.strictObject({
  rating: z.number().int().min(1).max(5),
  comment: z
    .string()
    .max(TRADE_REVIEW_COMMENT_MAX_LENGTH * 2)
    .optional(),
});
export type ReviewTradeRequest = z.infer<typeof reviewTradeRequestSchema>;

/**
 * Nivel de reputación, de menos a más confianza (ADR 058). Se muestra siempre con su desglose,
 * nunca como una puntuación numérica.
 */
export const REPUTATION_LEVELS = ['newcomer', 'reliable', 'trusted', 'exemplary'] as const;
export const reputationLevelSchema = z.enum(REPUTATION_LEVELS);
export type ReputationLevel = z.infer<typeof reputationLevelSchema>;

/** GET /profiles/{handle}/reputation: lo que cualquiera puede saber de cómo intercambia una persona. */
export const reputationSchema = z.object({
  handle: z.string(),
  /** Nivel compuesto de valoraciones, intercambios, antigüedad y denuncias confirmadas. */
  level: reputationLevelSchema,
  completedTrades: z.number().int(),
  reviewCount: z.number().int(),
  /** Media de las valoraciones recibidas (1 a 5), o null si todavía no tiene. */
  averageRating: z.number().nullable(),
  /** Desde cuándo tiene perfil en la comunidad. */
  memberSince: z.iso.datetime(),
});
export type Reputation = z.infer<typeof reputationSchema>;
