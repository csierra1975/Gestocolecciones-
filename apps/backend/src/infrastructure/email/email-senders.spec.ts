import { Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { LoggingEmailSender } from './logging-email-sender.js';
import { SmtpEmailSender } from './smtp-email-sender.js';

describe('SmtpEmailSender', () => {
  it('envía el mensaje con el remitente configurado', async () => {
    const transport = nodemailer.createTransport({ jsonTransport: true });
    const sendMail = vi.spyOn(transport, 'sendMail');
    const sender = new SmtpEmailSender(transport, 'Gesto <no-reply@example.com>');

    await sender.send({ to: 'ada@example.com', subject: 'Hola', text: 'Texto', html: '<p>T</p>' });
    sender.close();

    expect(sendMail).toHaveBeenCalledWith({
      from: 'Gesto <no-reply@example.com>',
      to: 'ada@example.com',
      subject: 'Hola',
      text: 'Texto',
      html: '<p>T</p>',
    });
  });

  it('se construye a partir de una URL SMTP', () => {
    expect(SmtpEmailSender.fromUrl('smtp://localhost:1025', 'a@example.com')).toBeInstanceOf(
      SmtpEmailSender,
    );
  });
});

describe('LoggingEmailSender', () => {
  it('escribe el email en el log', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await new LoggingEmailSender().send({ to: 'a@example.com', subject: 'Asunto', text: 'Cuerpo' });
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Asunto'));
  });
});
