import { Logger } from '@nestjs/common';
import type {
  EmailMessage,
  EmailSender,
} from '../../shared-kernel/application/ports/email-sender.js';

/**
 * Adaptador solo para desarrollo, cuando no hay SMTP configurado: escribe el email en el
 * log para poder seguir los enlaces de verificación. La configuración impide usarlo en
 * producción, porque el cuerpo lleva tokens de un solo uso.
 */
export class LoggingEmailSender implements EmailSender {
  private readonly logger = new Logger('Email');

  send(message: EmailMessage): Promise<void> {
    this.logger.log(`Email para ${message.to}: «${message.subject}»\n${message.text}`);
    return Promise.resolve();
  }
}
