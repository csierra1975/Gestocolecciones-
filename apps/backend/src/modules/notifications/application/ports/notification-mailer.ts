import type { EmailableNotificationType } from '../../domain/notification.js';

export interface NotificationEmail {
  readonly userId: string;
  readonly type: EmailableNotificationType;
  /** Quien provoca el aviso (alias y nombre visible, nunca su correo). */
  readonly actor: { readonly handle: string; readonly displayName: string | null };
}

/**
 * Puerto de envío del correo de un aviso. Busca la dirección y el idioma de la cuenta; si la
 * cuenta no tiene el email verificado, no envía nada.
 */
export interface NotificationMailer {
  send(email: NotificationEmail): Promise<void>;
}

export const NOTIFICATION_MAILER = Symbol('NotificationMailer');
