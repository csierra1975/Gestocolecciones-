import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { OAuthIdentityList } from '../api/generated/models/o-auth-identity-list';
import type { OAuthProvidersResponse } from '../api/generated/models/o-auth-providers-response';
import { AuthService } from '../api/generated/services/auth.service';
import { MeService } from '../api/generated/services/me.service';

/** Texto y no la unión del contrato: qué proveedores hay lo decide cada despliegue. */
export type OAuthProvider = string;
export type OAuthIdentity = OAuthIdentityList['items'][number];

/**
 * Login social (ADR 076). La ida al proveedor es una navegación completa: la API devuelve la
 * URL y el navegador va allí. La vuelta llega a la página /auth/oauth.
 */
@Injectable({ providedIn: 'root' })
export class OAuthService {
  private readonly auth = inject(AuthService);
  private readonly me = inject(MeService);
  private readonly document = inject(DOCUMENT);

  async providers(): Promise<OAuthProvider[]> {
    const response: OAuthProvidersResponse = await firstValueFrom(this.auth.listOAuthProviders());
    return response.providers;
  }

  /** Entrar o crear la cuenta con el proveedor: sale de la app hacia él. */
  async startLogin(provider: OAuthProvider, locale: 'es' | 'en'): Promise<void> {
    const { authorizationUrl } = await firstValueFrom(
      this.auth.startOAuthLogin({ provider, body: { locale } }),
    );
    this.go(authorizationUrl);
  }

  /** Vincular el proveedor a la cuenta con sesión: sale de la app hacia él. */
  async startLink(provider: OAuthProvider, password: string, code?: string): Promise<void> {
    const { authorizationUrl } = await firstValueFrom(
      this.me.startOAuthLink({ provider, body: { password, ...(code ? { code } : {}) } }),
    );
    this.go(authorizationUrl);
  }

  async identities(): Promise<OAuthIdentity[]> {
    return (await firstValueFrom(this.me.listOAuthIdentities())).items;
  }

  async unlink(provider: OAuthProvider): Promise<void> {
    await firstValueFrom(this.me.unlinkOAuthIdentity({ provider }));
  }

  private go(url: string): void {
    this.document.defaultView?.location.assign(url);
  }
}
