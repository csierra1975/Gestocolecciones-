import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { OAuthIdentityRepository } from '../../application/ports/oauth-identity-repository.js';
import {
  isOAuthProviderName,
  OAuthIdentity,
  type OAuthProviderName,
} from '../../domain/oauth-identity.js';
import { userOAuthIdentities, type UserOAuthIdentityRow } from './identity.schema.js';

export class DrizzleOAuthIdentityRepository implements OAuthIdentityRepository {
  constructor(private readonly db: Database) {}

  async findBySubject(provider: OAuthProviderName, subject: string): Promise<OAuthIdentity | null> {
    const [row] = await this.db
      .select()
      .from(userOAuthIdentities)
      .where(
        and(eq(userOAuthIdentities.provider, provider), eq(userOAuthIdentities.subject, subject)),
      )
      .limit(1);
    return row ? toDomain(row) : null;
  }

  async listByUser(userId: string): Promise<OAuthIdentity[]> {
    const rows = await this.db
      .select()
      .from(userOAuthIdentities)
      .where(eq(userOAuthIdentities.userId, userId))
      .orderBy(asc(userOAuthIdentities.createdAt), asc(userOAuthIdentities.provider));
    return rows.map(toDomain);
  }

  async add(identity: OAuthIdentity): Promise<boolean> {
    // Tanto la clave (proveedor, subject) como (cuenta, proveedor) son únicas: si choca con
    // cualquiera de las dos no se inserta nada.
    const inserted = await this.db
      .insert(userOAuthIdentities)
      .values(identity.toSnapshot())
      .onConflictDoNothing()
      .returning({ subject: userOAuthIdentities.subject });
    return inserted.length > 0;
  }

  async remove(userId: string, provider: OAuthProviderName): Promise<boolean> {
    const deleted = await this.db
      .delete(userOAuthIdentities)
      .where(
        and(eq(userOAuthIdentities.userId, userId), eq(userOAuthIdentities.provider, provider)),
      )
      .returning({ subject: userOAuthIdentities.subject });
    return deleted.length > 0;
  }
}

function toDomain(row: UserOAuthIdentityRow): OAuthIdentity {
  if (!isOAuthProviderName(row.provider)) {
    throw new Error('user_oauth_identities.provider con valor inesperado');
  }
  return OAuthIdentity.restore({ ...row, provider: row.provider });
}
