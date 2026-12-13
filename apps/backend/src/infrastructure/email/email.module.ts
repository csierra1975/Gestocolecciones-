import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import {
  EMAIL_SENDER,
  type EmailSender,
} from '../../shared-kernel/application/ports/email-sender.js';
import { LoggingEmailSender } from './logging-email-sender.js';
import { SmtpEmailSender } from './smtp-email-sender.js';

/** Envío de emails: SMTP si hay SMTP_URL; si no (solo fuera de producción), al log. */
@Global()
@Module({
  providers: [
    {
      provide: EMAIL_SENDER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): EmailSender =>
        config.SMTP_URL
          ? SmtpEmailSender.fromUrl(config.SMTP_URL, config.MAIL_FROM)
          : new LoggingEmailSender(),
    },
  ],
  exports: [EMAIL_SENDER],
})
export class EmailModule {}
