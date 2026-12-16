import * as z from 'zod';
import { moneySchema } from './items.js';

export const WISH_TITLE_MAX_LENGTH = 120;
export const WISH_NOTE_MAX_LENGTH = 300;
/** Deseos por persona. */
export const MAX_WISHES = 200;

/**
 * POST /me/wishlist: algo que se busca. Con `catalogEntryId` la app avisa cuando alguien publica
 * un anuncio de venta o cambio de esa ficha (y, si hay `maxPrice`, a ese precio o menos); sin
 * ficha es solo una anotación.
 */
export const addWishRequestSchema = z.strictObject({
  title: z.string().max(WISH_TITLE_MAX_LENGTH * 2),
  catalogEntryId: z.uuid().optional(),
  note: z
    .string()
    .max(WISH_NOTE_MAX_LENGTH * 2)
    .optional(),
  maxPrice: moneySchema.optional(),
});
export type AddWishRequest = z.infer<typeof addWishRequestSchema>;

export const wishSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  catalogEntryId: z.uuid().nullable(),
  note: z.string().nullable(),
  maxPrice: moneySchema.nullable(),
  createdAt: z.iso.datetime(),
});
export type Wish = z.infer<typeof wishSchema>;

export const wishListSchema = z.object({ items: z.array(wishSchema) });
export type WishList = z.infer<typeof wishListSchema>;
