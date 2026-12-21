import type { OAuthIdentityRepository } from '../application/ports/oauth-identity-repository.js';
import { OAuthIdentity, type OAuthProviderName } from '../domain/oauth-identity.js';

export class InMemoryOAuthIdentityRepository implements OAuthIdentityRepository {
  private readonly identities: OAuthIdentity[] = [];

  findBySubject(provider: OAuthProviderName, subject: string): Promise<OAuthIdentity | null> {
    const found = this.identities.find(
      (identity) => same(identity.provider, provider) && identity.subject === subject,
    );
    return Promise.resolve(found ? copy(found) : null);
  }

  listByUser(userId: string): Promise<OAuthIdentity[]> {
    return Promise.resolve(
      this.identities.filter((identity) => identity.userId === userId).map(copy),
    );
  }

  add(identity: OAuthIdentity): Promise<boolean> {
    const clash = this.identities.some(
      (other) =>
        same(other.provider, identity.provider) &&
        (other.subject === identity.subject || other.userId === identity.userId),
    );
    if (!clash) {
      this.identities.push(copy(identity));
    }
    return Promise.resolve(!clash);
  }

  remove(userId: string, provider: OAuthProviderName): Promise<boolean> {
    const index = this.identities.findIndex(
      (identity) => identity.userId === userId && same(identity.provider, provider),
    );
    if (index < 0) {
      return Promise.resolve(false);
    }
    this.identities.splice(index, 1);
    return Promise.resolve(true);
  }
}

/** Hoy solo hay un proveedor: se compara como texto para que el fake no dependa de eso. */
function same(a: string, b: string): boolean {
  return a === b;
}

function copy(identity: OAuthIdentity): OAuthIdentity {
  return OAuthIdentity.restore(identity.toSnapshot());
}
