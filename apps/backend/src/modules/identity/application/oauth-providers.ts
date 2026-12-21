import type { OAuthProviderName } from '../domain/oauth-identity.js';
import type { OAuthProvider } from './ports/oauth-provider.js';

/** Registro de los proveedores configurados: se buscan por nombre, sin `switch`. */
export class OAuthProviders {
  private readonly byName: ReadonlyMap<string, OAuthProvider>;

  constructor(providers: readonly OAuthProvider[]) {
    this.byName = new Map(providers.map((provider) => [provider.name, provider]));
  }

  get(name: string): OAuthProvider | null {
    return this.byName.get(name) ?? null;
  }

  names(): OAuthProviderName[] {
    return [...this.byName.values()].map((provider) => provider.name);
  }
}
