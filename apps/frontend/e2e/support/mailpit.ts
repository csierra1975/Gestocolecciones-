import { expect } from '@playwright/test';

/** API de Mailpit (docker-compose en local, servicio en la CI). */
const MAILPIT_URL = process.env['E2E_MAILPIT_URL'] ?? 'http://localhost:8025';

interface MailpitSearch {
  messages: { ID: string }[];
}

interface MailpitMessage {
  Text: string;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${MAILPIT_URL}${path}`);
  if (!response.ok) {
    throw new Error(`Mailpit respondió ${response.status} a ${path}`);
  }
  return (await response.json()) as T;
}

/**
 * Espera a que llegue a `email` un mensaje con un enlace a `path` y devuelve ese enlace
 * relativo (ruta y query), listo para `page.goto`.
 */
export async function waitForEmailLink(email: string, path: string): Promise<string> {
  const pattern = new RegExp(`https?://[^\\s"]+(${path.replace('/', '\\/')}\\?token=[\\w-]+)`);
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${email}"`);
        const { messages } = await getJson<MailpitSearch>(`/api/v1/search?query=${query}`);
        for (const { ID } of messages) {
          const { Text } = await getJson<MailpitMessage>(`/api/v1/message/${ID}`);
          link = pattern.exec(Text)?.[1];
          if (link) return true;
        }
        return false;
      },
      { message: `No llega a ${email} un email con enlace a ${path}`, timeout: 15_000 },
    )
    .toBe(true);
  return link ?? '';
}
