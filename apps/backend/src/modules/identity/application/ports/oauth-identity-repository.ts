import type { OAuthIdentity, OAuthProviderName } from '../../domain/oauth-identity.js';

export interface OAuthIdentityRepository {
  findBySubject(provider: OAuthProviderName, subject: string): Promise<OAuthIdentity | null>;
  listByUser(userId: string): Promise<OAuthIdentity[]>;
  /**
   * Inserta la vinculación. Devuelve `false` si ese `subject` ya está vinculado o si la cuenta
   * ya tiene ese proveedor.
   */
  add(identity: OAuthIdentity): Promise<boolean>;
  /** Desvincula el proveedor de esa cuenta. Devuelve si había algo que borrar. */
  remove(userId: string, provider: OAuthProviderName): Promise<boolean>;
}

export const OAUTH_IDENTITY_REPOSITORY = Symbol('OAuthIdentityRepository');
