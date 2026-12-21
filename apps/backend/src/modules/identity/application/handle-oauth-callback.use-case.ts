import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import { AccountToken } from '../domain/account-token.js';
import { Email } from '../domain/email.js';
import { OAuthIdentity, type OAuthProviderName } from '../domain/oauth-identity.js';
import { User } from '../domain/user.js';
import { oauthCallbackUrl } from './oauth-flow-starter.js';
import type { OAuthProviders } from './oauth-providers.js';
import type { AccountMailer } from './ports/account-mailer.js';
import type { AccountTokenRepository } from './ports/account-token-repository.js';
import type { OAuthIdentityRepository } from './ports/oauth-identity-repository.js';
import type { OAuthProfile } from './ports/oauth-provider.js';
import type { OAuthStateStore, PendingOAuthFlow } from './ports/oauth-state-store.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { PasswordHasher } from './ports/password-hasher.js';
import type { UserRepository } from './ports/user-repository.js';

export interface HandleOAuthCallbackCommand {
  readonly provider: string;
  readonly state: string | undefined;
  readonly code: string | undefined;
  /** El proveedor manda `error` si la persona cancela o algo falla de su lado. */
  readonly error: string | undefined;
  /** Valor de la cookie que fijó el inicio del flujo en este navegador. */
  readonly browserBinding: string | undefined;
}

export type OAuthFailureCode =
  | 'oauth_failed'
  | 'oauth_cancelled'
  | 'oauth_unavailable'
  | 'oauth_email_unverified'
  | 'oauth_account_exists'
  | 'oauth_identity_in_use'
  | 'oauth_already_linked';

export type OAuthIntent = 'login' | 'link';

/** La API no responde JSON aquí: redirige a la web con el resultado. */
export type OAuthCallbackOutcome =
  | { readonly kind: 'login'; readonly ticket: string }
  | { readonly kind: 'linked'; readonly provider: OAuthProviderName }
  | { readonly kind: 'failed'; readonly intent: OAuthIntent; readonly code: OAuthFailureCode };

const failed = (intent: OAuthIntent, code: OAuthFailureCode): OAuthCallbackOutcome => ({
  kind: 'failed',
  intent,
  code,
});

/**
 * Vuelta del proveedor (ADR 078). Comprueba el `state` (un solo uso) y que el navegador es el
 * que empezó, canjea el código con PKCE y verifica el ID token. Después:
 * - Vincular: añade el proveedor a la cuenta que lo pidió.
 * - Entrar: si el proveedor ya está vinculado, a esa cuenta. Si no, crea una cuenta nueva con
 *   el email verificado del proveedor, salvo que ese email ya tenga cuenta: no se vincula
 *   solo, hay que entrar como siempre y vincularlo desde Seguridad.
 * El login no da la sesión aquí: emite un ticket de un solo uso que la web canjea con
 * `CompleteOAuthLogin`, que pide el segundo factor si la cuenta lo tiene.
 */
export class HandleOAuthCallback {
  constructor(
    private readonly providers: OAuthProviders,
    private readonly states: OAuthStateStore,
    private readonly identities: OAuthIdentityRepository,
    private readonly users: UserRepository,
    private readonly tokens: AccountTokenRepository,
    private readonly hasher: PasswordHasher,
    private readonly generator: OpaqueTokenGenerator,
    private readonly mailer: AccountMailer,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly appUrl: string,
  ) {}

  async execute(command: HandleOAuthCallbackCommand): Promise<OAuthCallbackOutcome> {
    const flow = command.state ? await this.states.take(command.state) : null;
    if (
      !flow ||
      flow.provider !== command.provider ||
      !command.browserBinding ||
      this.generator.hash(command.browserBinding) !== flow.browserBindingHash
    ) {
      return failed('login', 'oauth_failed');
    }
    const intent: OAuthIntent = flow.userId === null ? 'login' : 'link';
    if (command.error !== undefined || !command.code) {
      return failed(intent, 'oauth_cancelled');
    }
    const provider = this.providers.get(flow.provider);
    if (!provider) {
      return failed(intent, 'oauth_failed');
    }

    let profile: OAuthProfile | null;
    try {
      profile = await provider.exchangeCode({
        code: command.code,
        codeVerifier: flow.codeVerifier,
        redirectUri: oauthCallbackUrl(this.appUrl, provider.name),
        nonce: flow.nonce,
      });
    } catch {
      return failed(intent, 'oauth_unavailable');
    }
    if (!profile) {
      return failed(intent, 'oauth_failed');
    }

    return flow.userId === null ? this.logIn(flow, profile) : this.link(flow, flow.userId, profile);
  }

  private async link(
    flow: PendingOAuthFlow,
    userId: string,
    profile: OAuthProfile,
  ): Promise<OAuthCallbackOutcome> {
    const user = await this.users.findById(userId);
    if (!user?.isActive) {
      return failed('link', 'oauth_failed');
    }
    const existing = await this.identities.findBySubject(flow.provider, profile.subject);
    if (existing) {
      return existing.userId === user.id
        ? { kind: 'linked', provider: flow.provider }
        : failed('link', 'oauth_identity_in_use');
    }
    const added = await this.identities.add(
      OAuthIdentity.link({
        userId: user.id,
        provider: flow.provider,
        subject: profile.subject,
        email: profile.email,
        createdAt: this.clock.now(),
      }),
    );
    if (!added) {
      return failed('link', 'oauth_already_linked');
    }
    await this.mailer.sendOAuthLinked({ email: user.email, locale: user.locale }, flow.provider);
    return { kind: 'linked', provider: flow.provider };
  }

  private async logIn(
    flow: PendingOAuthFlow,
    profile: OAuthProfile,
  ): Promise<OAuthCallbackOutcome> {
    const existing = await this.identities.findBySubject(flow.provider, profile.subject);
    if (existing) {
      const user = await this.users.findById(existing.userId);
      return user?.isActive ? this.ticketFor(user.id) : failed('login', 'oauth_failed');
    }

    const email = profile.email && profile.emailVerified ? Email.create(profile.email) : null;
    if (!email?.ok) {
      return failed('login', 'oauth_email_unverified');
    }
    if (await this.users.findByEmail(email.value)) {
      return failed('login', 'oauth_account_exists');
    }
    const now = this.clock.now();
    // Sin contraseña elegida: un hash de un valor aleatorio que nadie conoce. Para tener una,
    // la persona usa «He olvidado mi contraseña».
    const passwordHash = await this.hasher.hash(this.generator.generate().token);
    const user = User.register({
      id: this.ids.next(),
      email: email.value,
      passwordHash,
      locale: flow.locale,
      now,
    });
    user.verifyEmail(now);
    if (!(await this.users.save(user))) {
      return failed('login', 'oauth_account_exists');
    }
    const added = await this.identities.add(
      OAuthIdentity.link({
        userId: user.id,
        provider: flow.provider,
        subject: profile.subject,
        email: email.value.value,
        createdAt: now,
      }),
    );
    if (!added) {
      return failed('login', 'oauth_failed');
    }
    return this.ticketFor(user.id);
  }

  private async ticketFor(userId: string): Promise<OAuthCallbackOutcome> {
    const { token, hash } = this.generator.generate();
    await this.tokens.save(
      AccountToken.issue({
        id: this.ids.next(),
        userId,
        purpose: 'oauth_login',
        tokenHash: hash,
        now: this.clock.now(),
      }),
    );
    return { kind: 'login', ticket: token };
  }
}
