import type { EmailSender } from '../../../../shared-kernel/application/ports/email-sender.js';
import type {
  AccountEmailRecipient,
  AccountMailer,
} from '../../application/ports/account-mailer.js';
import type { OAuthProviderName } from '../../domain/oauth-identity.js';
import { ACCOUNT_EMAIL_TEMPLATES } from './account-email-templates.js';

/** Nombre comercial de cada proveedor en los emails. */
const OAUTH_PROVIDER_LABELS: Record<OAuthProviderName, string> = { google: 'Google' };

/** Rutas del frontend a las que apuntan los enlaces de los emails. */
export const ACCOUNT_LINKS = {
  login: '/auth/login',
  verifyEmail: '/auth/verify-email',
  forgotPassword: '/auth/forgot-password',
  resetPassword: '/auth/reset-password',
  security: '/account/security',
} as const;

/** Compone los emails de cuenta con la plantilla del idioma y los envía. */
export class TemplatedAccountMailer implements AccountMailer {
  private readonly baseUrl: string;

  constructor(
    private readonly sender: EmailSender,
    appUrl: string,
  ) {
    this.baseUrl = appUrl.replace(/\/+$/, '');
  }

  async sendEmailVerification(to: AccountEmailRecipient, token: string): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].emailVerification(
      this.link(ACCOUNT_LINKS.verifyEmail, token),
    );
    await this.sender.send({ to: to.email.value, ...content });
  }

  async sendAlreadyRegistered(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].alreadyRegistered(
      this.link(ACCOUNT_LINKS.login),
      this.link(ACCOUNT_LINKS.forgotPassword),
    );
    await this.sender.send({ to: to.email.value, ...content });
  }

  async sendPasswordReset(to: AccountEmailRecipient, token: string): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].passwordReset(
      this.link(ACCOUNT_LINKS.resetPassword, token),
    );
    await this.sender.send({ to: to.email.value, ...content });
  }

  async sendPasswordChanged(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].passwordChanged(
      this.link(ACCOUNT_LINKS.forgotPassword),
    );
    await this.sender.send({ to: to.email.value, ...content });
  }

  async sendTwoFactorEnabled(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].twoFactorEnabled(
      this.link(ACCOUNT_LINKS.security),
    );
    await this.sender.send({ to: to.email.value, ...content });
  }

  async sendTwoFactorDisabled(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].twoFactorDisabled(
      this.link(ACCOUNT_LINKS.security),
    );
    await this.sender.send({ to: to.email.value, ...content });
  }

  async sendPasskeyAdded(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].passkeyAdded(
      this.link(ACCOUNT_LINKS.security),
    );
    await this.sender.send({ to: to.email.value, ...content });
  }

  async sendOAuthLinked(to: AccountEmailRecipient, provider: OAuthProviderName): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].oauthLinked(
      OAUTH_PROVIDER_LABELS[provider],
      this.link(ACCOUNT_LINKS.security),
    );
    await this.sender.send({ to: to.email.value, ...content });
  }

  private link(path: string, token?: string): string {
    const query = token === undefined ? '' : `?token=${encodeURIComponent(token)}`;
    return `${this.baseUrl}${path}${query}`;
  }
}
