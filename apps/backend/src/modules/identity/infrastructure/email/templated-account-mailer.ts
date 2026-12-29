import { Logger } from '@nestjs/common';
import type {
  EmailMessage,
  EmailSender,
} from '../../../../shared-kernel/application/ports/email-sender.js';
import type {
  AccountEmailRecipient,
  AccountMailer,
} from '../../application/ports/account-mailer.js';
import type { OAuthProviderName } from '../../domain/oauth-identity.js';
import { ACCOUNT_EMAIL_TEMPLATES } from './account-email-templates.js';

/** Nombre comercial de cada proveedor en los emails. */
const OAUTH_PROVIDER_LABELS: Record<OAuthProviderName, string> = { google: 'Google' };

type AccountEmailContent = Omit<EmailMessage, 'to'>;

/** El código de nodemailer (`ECONNECTION`, `EENVELOPE`...): el mensaje puede llevar el email. */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return 'error';
  return 'code' in error && typeof error.code === 'string' ? error.code : error.name;
}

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
  private readonly logger = new Logger(TemplatedAccountMailer.name);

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
    await this.deliver(to, content);
  }

  async sendAlreadyRegistered(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].alreadyRegistered(
      this.link(ACCOUNT_LINKS.login),
      this.link(ACCOUNT_LINKS.forgotPassword),
    );
    await this.deliver(to, content);
  }

  async sendPasswordReset(to: AccountEmailRecipient, token: string): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].passwordReset(
      this.link(ACCOUNT_LINKS.resetPassword, token),
    );
    await this.deliver(to, content);
  }

  async sendPasswordChanged(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].passwordChanged(
      this.link(ACCOUNT_LINKS.forgotPassword),
    );
    await this.deliver(to, content);
  }

  async sendTwoFactorEnabled(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].twoFactorEnabled(
      this.link(ACCOUNT_LINKS.security),
    );
    await this.deliver(to, content);
  }

  async sendTwoFactorDisabled(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].twoFactorDisabled(
      this.link(ACCOUNT_LINKS.security),
    );
    await this.deliver(to, content);
  }

  async sendPasskeyAdded(to: AccountEmailRecipient): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].passkeyAdded(
      this.link(ACCOUNT_LINKS.security),
    );
    await this.deliver(to, content);
  }

  async sendOAuthLinked(to: AccountEmailRecipient, provider: OAuthProviderName): Promise<void> {
    const content = ACCOUNT_EMAIL_TEMPLATES[to.locale].oauthLinked(
      OAUTH_PROVIDER_LABELS[provider],
      this.link(ACCOUNT_LINKS.security),
    );
    await this.deliver(to, content);
  }

  /**
   * Un fallo del envío no cambia la respuesta (ADR 092): si no, «he olvidado mi contraseña»
   * daría error solo cuando la cuenta existe. En el log va la causa, sin el destinatario.
   */
  private async deliver(to: AccountEmailRecipient, content: AccountEmailContent): Promise<void> {
    try {
      await this.sender.send({ to: to.email.value, ...content });
    } catch (error) {
      this.logger.error(`No se pudo enviar un correo de cuenta (${describe(error)})`);
    }
  }

  private link(path: string, token?: string): string {
    const query = token === undefined ? '' : `?token=${encodeURIComponent(token)}`;
    return `${this.baseUrl}${path}${query}`;
  }
}
