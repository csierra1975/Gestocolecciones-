import * as z from 'zod';
import { moneySchema } from './items.js';
import { profileSummarySchema } from './profiles.js';

export const AD_TYPES = ['sell', 'buy', 'swap'] as const;
export const adTypeSchema = z.enum(AD_TYPES);
export type AdType = z.infer<typeof adTypeSchema>;

export const AD_TITLE_MAX_LENGTH = 120;
export const AD_DESCRIPTION_MAX_LENGTH = 2000;
/** Días que un anuncio sigue abierto si nadie lo cierra antes. */
export const AD_LIFETIME_DAYS = 60;

/**
 * POST /me/ads: anuncio estructurado. `price` solo en ventas y compras (opcional: sin precio es
 * «a convenir»); los cambios no llevan precio. Sin enlaces ni correos: el trato es por mensajes.
 */
export const createAdRequestSchema = z.strictObject({
  type: adTypeSchema,
  title: z.string().max(AD_TITLE_MAX_LENGTH * 2),
  description: z
    .string()
    .max(AD_DESCRIPTION_MAX_LENGTH * 2)
    .optional(),
  /** Ficha del catálogo a la que se refiere el anuncio, si la hay. */
  catalogEntryId: z.uuid().optional(),
  price: moneySchema.optional(),
});
export type CreateAdRequest = z.infer<typeof createAdRequestSchema>;

export const adSchema = z.object({
  id: z.uuid(),
  type: adTypeSchema,
  status: z.enum(['open', 'closed']),
  title: z.string(),
  description: z.string().nullable(),
  catalogEntryId: z.uuid().nullable(),
  price: moneySchema.nullable(),
  owner: profileSummarySchema,
  /** Si el anuncio es de quien consulta. */
  mine: z.boolean(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});
export type Ad = z.infer<typeof adSchema>;

export const listAdsQuerySchema = z.strictObject({
  type: adTypeSchema.optional(),
  catalogEntryId: z.uuid().optional(),
  /** Texto contenido en el título. */
  q: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});
export type ListAdsQuery = z.input<typeof listAdsQuerySchema>;

export const listMyAdsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});
export type ListMyAdsQuery = z.input<typeof listMyAdsQuerySchema>;

export const adPageSchema = z.object({
  items: z.array(adSchema),
  nextCursor: z.string().nullable(),
});
export type AdPage = z.infer<typeof adPageSchema>;
