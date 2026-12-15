import type {
  NotificationEmail,
  NotificationMailer,
} from '../application/ports/notification-mailer.js';

/** Fake del puerto NotificationMailer: apunta los correos y puede fallar a demanda. */
export class FakeNotificationMailer implements NotificationMailer {
  readonly sent: NotificationEmail[] = [];
  failing = false;

  send(email: NotificationEmail): Promise<void> {
    if (this.failing) return Promise.reject(new Error('smtp caído'));
    this.sent.push(email);
    return Promise.resolve();
  }
}
