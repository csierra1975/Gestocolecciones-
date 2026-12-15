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
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

/** El perfil propio (de momento, los mismos datos que el público). */
export const profileSchema = publicProfileSchema.extend({
  updatedAt: z.iso.datetime(),
});
export type Profile = z.infer<typeof profileSchema>;
