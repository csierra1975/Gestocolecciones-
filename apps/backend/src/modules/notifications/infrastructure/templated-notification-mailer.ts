import type { EmailSender } from '../../../shared-kernel/application/ports/email-sender.js';
import type { AccountContact } from '../../identity/index.js';
import type {
  NotificationEmail,
  NotificationMailer,
} from '../application/ports/notification-mailer.js';
import { NOTIFICATION_EMAIL_TEMPLATES } from './notification-email-templates.js';

/** Dónde escribir a una cuenta (la dirección y el idioma los guarda identity). */
export interface ContactFinder {
  find(userId: string): Promise<AccountContact | null>;
}

/** Rutas del frontend a las que apuntan los enlaces del correo. */
export const NOTIFICATION_LINKS = {
  notifications: '/notifications',
  preferences: '/notifications/preferences',
} as const;

export class TemplatedNotificationMailer implements NotificationMailer {
  private readonly baseUrl: string;

  constructor(
    private readonly sender: EmailSender,
    private readonly contacts: ContactFinder,
    appUrl: string,
  ) {
    this.baseUrl = appUrl.replace(/\/+$/, '');
  }

  async send(email: NotificationEmail): Promise<void> {
    const contact = await this.contacts.find(email.userId);
    if (!contact) return;
    const content = NOTIFICATION_EMAIL_TEMPLATES[contact.locale][email.type](email.actor.handle, {
      notifications: `${this.baseUrl}${NOTIFICATION_LINKS.notifications}`,
      preferences: `${this.baseUrl}${NOTIFICATION_LINKS.preferences}`,
    });
    await this.sender.send({ to: contact.email, ...content });
  }
}
