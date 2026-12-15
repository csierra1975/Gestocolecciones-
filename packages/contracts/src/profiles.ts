import * as z from 'zod';
import {
  BIO_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  HANDLE_MAX_LENGTH,
  HANDLE_MIN_LENGTH,
  HANDLE_PATTERN,
} from './profile-limits.js';

export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(HANDLE_MIN_LENGTH)
  .max(HANDLE_MAX_LENGTH)
  .regex(new RegExp(HANDLE_PATTERN));

/** Datos que la persona edita de su perfil público. El email nunca forma parte de él. */
export const updateProfileSchema = z.strictObject({
  handle: handleSchema,
  displayName: z.string().trim().max(DISPLAY_NAME_MAX_LENGTH).nullable(),
  bio: z.string().trim().max(BIO_MAX_LENGTH).nullable(),
  /** País en ISO 3166-1 alfa-2 («ES»). */
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/)
    .nullable(),
});
export type UpdateProfileRequest = z.infer<typeof updateProfileSchema>;

/** Perfil público: lo que ve cualquiera, también sin cuenta. */
export const publicProfileSchema = z.object({
  handle: z.string(),
  displayName: z.string().nullable(),
  bio: z.string().nullable(),
  country: z.string().nullable(),
  memberSince: z.iso.datetime(),
  /** Cuántas personas le siguen y a cuántas sigue. */
  followers: z.number().int(),
  following: z.number().int(),
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

/** El perfil propio (de momento, los mismos datos que el público). */
export const profileSchema = publicProfileSchema.extend({
  updatedAt: z.iso.datetime(),
});
export type Profile = z.infer<typeof profileSchema>;

/** GET /profiles/{handle}/follow: si la persona autenticada sigue a ese perfil. */
export const followStatusSchema = z.object({ following: z.boolean() });
export type FollowStatus = z.infer<typeof followStatusSchema>;

/** Una persona en una lista de seguidores o seguidos: solo su cara pública. */
export const profileSummarySchema = z.object({
  handle: z.string(),
  displayName: z.string().nullable(),
});
export type ProfileSummary = z.infer<typeof profileSummarySchema>;

/** GET /profiles/{handle}/followers y /following. */
export const listFollowsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().max(500).optional(),
});
export type ListFollowsQuery = z.input<typeof listFollowsQuerySchema>;

/** Página de personas, de la que siguió más recientemente a la más antigua. */
export const profileSummaryPageSchema = z.object({
  items: z.array(profileSummarySchema),
  nextCursor: z.string().nullable(),
});
export type ProfileSummaryPage = z.infer<typeof profileSummaryPageSchema>;
