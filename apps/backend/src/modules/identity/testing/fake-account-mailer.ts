import type { AccountEmailRecipient, AccountMailer } from '../application/ports/account-mailer.js';
import type { OAuthProviderName } from '../domain/oauth-identity.js';

export interface SentAccountEmail {
  readonly kind:
    | 'email_verification'
    | 'already_registered'
    | 'password_reset'
    | 'password_changed'
    | 'two_factor_enabled'
    | 'two_factor_disabled'
    | 'passkey_added'
    | 'oauth_linked';
  readonly to: string;
  readonly locale: string;
  readonly token?: string;
}

/** Fake que guarda los emails «enviados» para poder leer el token en los tests. */
export class FakeAccountMailer implements AccountMailer {
  readonly sent: SentAccountEmail[] = [];

  sendEmailVerification(to: AccountEmailRecipient, token: string): Promise<void> {
    this.sent.push({ kind: 'email_verification', to: to.email.value, locale: to.locale, token });
    return Promise.resolve();
  }

  sendAlreadyRegistered(to: AccountEmailRecipient): Promise<void> {
    this.sent.push({ kind: 'already_registered', to: to.email.value, locale: to.locale });
    return Promise.resolve();
  }

  sendPasswordReset(to: AccountEmailRecipient, token: string): Promise<void> {
    this.sent.push({ kind: 'password_reset', to: to.email.value, locale: to.locale, token });
    return Promise.resolve();
  }

  sendPasswordChanged(to: AccountEmailRecipient): Promise<void> {
    this.sent.push({ kind: 'password_changed', to: to.email.value, locale: to.locale });
    return Promise.resolve();
  }

  sendTwoFactorEnabled(to: AccountEmailRecipient): Promise<void> {
    this.sent.push({ kind: 'two_factor_enabled', to: to.email.value, locale: to.locale });
    return Promise.resolve();
  }

  sendTwoFactorDisabled(to: AccountEmailRecipient): Promise<void> {
    this.sent.push({ kind: 'two_factor_disabled', to: to.email.value, locale: to.locale });
    return Promise.resolve();
  }

  sendPasskeyAdded(to: AccountEmailRecipient): Promise<void> {
    this.sent.push({ kind: 'passkey_added', to: to.email.value, locale: to.locale });
    return Promise.resolve();
  }

  sendOAuthLinked(to: AccountEmailRecipient, provider: OAuthProviderName): Promise<void> {
    this.sent.push({
      kind: 'oauth_linked',
      to: to.email.value,
      locale: to.locale,
      token: provider,
    });
    return Promise.resolve();
  }

  /** Último token enviado a ese email para ese propósito. */
  lastToken(email: string, kind: SentAccountEmail['kind']): string | undefined {
    return this.sent.filter((mail) => mail.to === email && mail.kind === kind).at(-1)?.token;
  }

  clear(): void {
    this.sent.length = 0;
  }
}
