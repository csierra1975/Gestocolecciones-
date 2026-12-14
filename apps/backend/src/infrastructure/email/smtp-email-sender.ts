import nodemailer from 'nodemailer';
import type {
  EmailMessage,
  EmailSender,
} from '../../shared-kernel/application/ports/email-sender.js';

type Transport = Pick<ReturnType<typeof nodemailer.createTransport>, 'sendMail' | 'close'>;

/** Envío por SMTP (Mailpit en desarrollo, el proveedor que toque en producción). */
export class SmtpEmailSender implements EmailSender {
  constructor(
    private readonly transport: Transport,
    private readonly from: string,
  ) {}

  static fromUrl(smtpUrl: string, from: string): SmtpEmailSender {
    return new SmtpEmailSender(nodemailer.createTransport(smtpUrl), from);
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
    });
  }

  close(): void {
    this.transport.close();
  }
}
