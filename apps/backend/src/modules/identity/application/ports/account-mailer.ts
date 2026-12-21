import type { Email } from '../../domain/email.js';
import type { OAuthProviderName } from '../../domain/oauth-identity.js';
import type { Locale } from '../../domain/user.js';

export interface AccountEmailRecipient {
  readonly email: Email;
  readonly locale: Locale;
}

/** Emails de la cuenta. El adaptador elige la plantilla del idioma y compone los enlaces. */
export interface AccountMailer {
  sendEmailVerification(to: AccountEmailRecipient, token: string): Promise<void>;
  /** Se envía cuando alguien intenta registrarse con un email que ya tiene cuenta. */
  sendAlreadyRegistered(to: AccountEmailRecipient): Promise<void>;
  sendPasswordReset(to: AccountEmailRecipient, token: string): Promise<void>;
  /** Aviso de seguridad tras cambiar la contraseña. */
  sendPasswordChanged(to: AccountEmailRecipient): Promise<void>;
  /** Avisos de seguridad al activar o desactivar la verificación en dos pasos. */
  sendTwoFactorEnabled(to: AccountEmailRecipient): Promise<void>;
  sendTwoFactorDisabled(to: AccountEmailRecipient): Promise<void>;
  /** Aviso de seguridad al añadir una passkey a la cuenta. */
  sendPasskeyAdded(to: AccountEmailRecipient): Promise<void>;
  /** Aviso de seguridad al vincular un proveedor de login social. */
  sendOAuthLinked(to: AccountEmailRecipient, provider: OAuthProviderName): Promise<void>;
}

export const ACCOUNT_MAILER = Symbol('AccountMailer');
