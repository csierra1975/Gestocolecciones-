import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { DomainException } from '../../../shared-kernel/interface/http/domain-exception.js';
import type { NotificationCursor } from '../application/ports/notification-repository.js';

/** El cursor viaja opaco: JSON en base64url. */
export function encodeNotificationCursor(cursor: NotificationCursor): string {
  return Buffer.from(JSON.stringify([cursor.value, cursor.id])).toString('base64url');
}

/** Un cursor manipulado o corrupto da 400 `invalid_cursor`. */
export function decodeNotificationCursor(raw: string): NotificationCursor {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      typeof parsed[0] === 'string' &&
      !Number.isNaN(Date.parse(parsed[0])) &&
      typeof parsed[1] === 'string' &&
      /^[0-9a-f-]{36}$/.test(parsed[1])
    ) {
      return { value: parsed[0], id: parsed[1] };
    }
  } catch {
    // Cae al error de abajo.
  }
  throw new DomainException(new ValidationError([{ path: 'cursor', code: 'invalid_cursor' }]));
}
