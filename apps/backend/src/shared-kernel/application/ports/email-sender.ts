/** Mensaje de email ya compuesto (asunto y cuerpos en el idioma del destinatario). */
export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html?: string;
}

/** Puerto de envío de emails. Lo implementan SMTP y, en desarrollo, un adaptador de log. */
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export const EMAIL_SENDER = Symbol('EmailSender');
