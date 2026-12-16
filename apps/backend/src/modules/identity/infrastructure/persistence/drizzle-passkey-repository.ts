import { and, asc, eq } from 'drizzle-orm';
import { isUniqueViolation } from '../../../../infrastructure/database/pg-errors.js';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { PasskeyRepository } from '../../application/ports/passkey-repository.js';
import { Passkey, type PasskeyDeviceType } from '../../domain/passkey.js';
import { userPasskeys, type UserPasskeyRow } from './identity.schema.js';

export class DrizzlePasskeyRepository implements PasskeyRepository {
  constructor(private readonly db: Database) {}

  async listByUser(userId: string): Promise<Passkey[]> {
    const rows = await this.db
      .select()
      .from(userPasskeys)
      .where(eq(userPasskeys.userId, userId))
      .orderBy(asc(userPasskeys.createdAt), asc(userPasskeys.id));
    return rows.map(toDomain);
  }

  async findByCredentialId(credentialId: string): Promise<Passkey | null> {
    const [row] = await this.db
      .select()
      .from(userPasskeys)
      .where(eq(userPasskeys.credentialId, credentialId))
      .limit(1);
    return row ? toDomain(row) : null;
  }

  async save(passkey: Passkey): Promise<boolean> {
    const { transports, ...snapshot } = passkey.toSnapshot();
    try {
      await this.db
        .insert(userPasskeys)
        .values({ ...snapshot, transports: [...transports] })
        .onConflictDoUpdate({
          target: userPasskeys.id,
          set: {
            counter: snapshot.counter,
            backedUp: snapshot.backedUp,
            name: snapshot.name,
            lastUsedAt: snapshot.lastUsedAt,
          },
        });
      return true;
    } catch (error) {
      if (isUniqueViolation(error, 'user_passkeys_credential_id_unique')) {
        return false;
      }
      throw error;
    }
  }

  async delete(userId: string, passkeyId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(userPasskeys)
      .where(and(eq(userPasskeys.id, passkeyId), eq(userPasskeys.userId, userId)))
      .returning({ id: userPasskeys.id });
    return deleted.length > 0;
  }
}

function toDomain(row: UserPasskeyRow): Passkey {
  if (row.deviceType !== 'singleDevice' && row.deviceType !== 'multiDevice') {
    throw new Error('user_passkeys.device_type con valor inesperado');
  }
  return Passkey.restore({ ...row, deviceType: row.deviceType satisfies PasskeyDeviceType });
}
