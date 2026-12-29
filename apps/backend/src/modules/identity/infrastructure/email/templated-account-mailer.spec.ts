import { Logger } from '@nestjs/common';
import type {
  EmailMessage,
  EmailSender,
} from '../../../../shared-kernel/application/ports/email-sender.js';
import { Email } from '../../domain/email.js';
import { TemplatedAccountMailer } from './templated-account-mailer.js';

class RecordingSender implements EmailSender {
  readonly messages: EmailMessage[] = [];
  send(message: EmailMessage): Promise<void> {
    this.messages.push(message);
    return Promise.resolve();
  }
}

const email = Email.create('ada@example.com');
if (!email.ok) throw new Error();
const to = (locale: 'es' | 'en') => ({ email: email.value, locale });

describe('TemplatedAccountMailer', () => {
  it('envía el enlace de verificación en el idioma del usuario', async () => {
    const sender = new RecordingSender();
    const mailer = new TemplatedAccountMailer(sender, 'https://app.example.com/');

    await mailer.sendEmailVerification(to('es'), 'abc_-123');

    expect(sender.messages[0]).toMatchObject({
      to: 'ada@example.com',
      subject: 'Confirma tu email en Gestocolecciones',
    });
    expect(sender.messages[0]?.text).toContain(
      'https://app.example.com/auth/verify-email?token=abc_-123',
    );
  });

  it('avisa en inglés de que la cuenta ya existe, sin token', async () => {
    const sender = new RecordingSender();
    const mailer = new TemplatedAccountMailer(sender, 'https://app.example.com/base');

    await mailer.sendAlreadyRegistered(to('en'));

    expect(sender.messages[0]?.subject).toBe('You already have a Gestocolecciones account');
    expect(sender.messages[0]?.text).toContain('https://app.example.com/base/auth/login');
    expect(sender.messages[0]?.text).toContain('https://app.example.com/base/auth/forgot-password');
    expect(sender.messages[0]?.text).not.toContain('token=');
  });

  it('envía el enlace de restablecimiento y el aviso de cambio', async () => {
    const sender = new RecordingSender();
    const mailer = new TemplatedAccountMailer(sender, 'https://app.example.com');

    await mailer.sendPasswordReset(to('en'), 'reset-token');
    await mailer.sendPasswordChanged(to('es'));

    expect(sender.messages[0]?.subject).toBe('Reset your Gestocolecciones password');
    expect(sender.messages[0]?.text).toContain(
      'https://app.example.com/auth/reset-password?token=reset-token',
    );
    expect(sender.messages[1]?.subject).toBe('Tu contraseña de Gestocolecciones ha cambiado');
    expect(sender.messages[1]?.text).not.toContain('token=');
  });

  it('un fallo del envío no se propaga y el log no lleva el destinatario', async () => {
    const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const failure = Object.assign(new Error('550 ada@example.com'), { code: 'EENVELOPE' });
    const mailer = new TemplatedAccountMailer(
      { send: () => Promise.reject(failure) },
      'https://app.example.com',
    );

    await expect(mailer.sendPasswordReset(to('es'), 'secreto')).resolves.toBeUndefined();

    expect(logged).toHaveBeenCalledWith('No se pudo enviar un correo de cuenta (EENVELOPE)');
    logged.mockRestore();
  });
});
