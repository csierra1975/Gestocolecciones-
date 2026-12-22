import { z } from 'zod';
import { secondFactorCode, userRoleSchema } from './auth.js';

/** Roles que se pueden dar desde la web; `superadmin` solo con el comando del servidor (ADR 090). */
export const delegableRoleSchema = z.enum(['user', 'moderator', 'admin']);
export type DelegableRole = z.infer<typeof delegableRoleSchema>;

export const grantRoleRequestSchema = z.strictObject({
  email: z.email().max(254),
  role: delegableRoleSchema,
  /** Código de la verificación en dos pasos de quien concede (TOTP o recuperación). */
  code: secondFactorCode,
});
export type GrantRoleRequest = z.infer<typeof grantRoleRequestSchema>;

export const accessMemberSchema = z.object({ email: z.string(), role: userRoleSchema });
export type AccessMember = z.infer<typeof accessMemberSchema>;

export const adminActionSchema = z.enum([
  'role_changed',
  'news_source_added',
  'news_source_removed',
  'challenge_created',
]);

export const accessHistoryEntrySchema = z.object({
  id: z.uuid(),
  action: adminActionSchema,
  actorEmail: z.string().nullable(),
  targetEmail: z.string().nullable(),
  detail: z.string(),
  createdAt: z.iso.datetime(),
});

export const accessOverviewSchema = z.object({
  members: z.array(accessMemberSchema),
  history: z.array(accessHistoryEntrySchema),
});
export type AccessOverview = z.infer<typeof accessOverviewSchema>;
