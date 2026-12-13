import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';

const MAX_LENGTH = 254;
// Validación deliberadamente sencilla: la prueba real de que el email existe es la verificación.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Email de una cuenta. Se normaliza (sin espacios y en minúsculas) para compararlo. */
export class Email {
  private constructor(readonly value: string) {}

  static create(raw: string, path = 'email'): Result<Email, ValidationError> {
    const normalized = raw.trim().toLowerCase();
    if (normalized.length === 0 || normalized.length > MAX_LENGTH) {
      return err(new ValidationError([{ path, code: 'invalid_email' }]));
    }
    if (!EMAIL_PATTERN.test(normalized)) {
      return err(new ValidationError([{ path, code: 'invalid_email' }]));
    }
    return ok(new Email(normalized));
  }

  equals(other: Email): boolean {
    return this.value === other.value;
  }

  /** Versión apta para logs: «c***@example.com». Nunca se registra el email completo. */
  masked(): string {
    const [local = '', domain = ''] = this.value.split('@');
    return `${local.slice(0, 1)}***@${domain}`;
  }
}
