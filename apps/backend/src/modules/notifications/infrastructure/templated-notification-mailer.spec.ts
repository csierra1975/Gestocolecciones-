import { describe, expect, it } from 'vitest';
import type { EmailMessage } from '../../../shared-kernel/application/ports/email-sender.js';
import { TemplatedNotificationMailer } from './templated-notification-mailer.js';

function setup(contact: { email: string; locale: 'es' | 'en' } | null) {
  const sent: EmailMessage[] = [];
  const mailer = new TemplatedNotificationMailer(
    {
      send: (message) => {
        sent.push(message);
        return Promise.resolve();
      },
    },
    { find: () => Promise.resolve(contact) },
    'https://app.example.com/',
  );
  return { mailer, sent };
}

const follower = {
  userId: 'u1',
  type: 'new_follower' as const,
  actor: { handle: 'bob', displayName: 'Bob\r\nBcc: x@evil.test' },
};

describe('TemplatedNotificationMailer', () => {
  it('escribe en el idioma de la cuenta, con enlaces a la app y solo el alias', async () => {
    const { mailer, sent } = setup({ email: 'ada@example.com', locale: 'es' });
    await mailer.send(follower);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe('ada@example.com');
    expect(sent[0]?.subject).toBe('@bob te sigue en Gestocolecciones');
    expect(sent[0]?.text).toContain('https://app.example.com/notifications/preferences');
    expect(sent[0]?.text).not.toContain('Bcc');
  });

  it('usa la plantilla inglesa y la de comentarios', async () => {
    const { mailer, sent } = setup({ email: 'ada@example.com', locale: 'en' });
    await mailer.send({ ...follower, type: 'new_comment' });
    expect(sent[0]?.subject).toBe('@bob commented on Gestocolecciones');
  });

  it('no envía nada si la cuenta no se puede contactar', async () => {
    const { mailer, sent } = setup(null);
    await mailer.send(follower);
    expect(sent).toEqual([]);
  });
});
