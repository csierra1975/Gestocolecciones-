import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

export const ACCOUNT_TOKEN_PURPOSES = [
  'email_verification',
  'password_reset',
  'mfa_challenge',
  'oauth_login',
] as const;
export type AccountTokenPurpose = (typeof ACCOUNT_TOKEN_PURPOSES)[number];

/** Vida de cada tipo de token: la verificación da margen; el reset debe ser corto. */
export const ACCOUNT_TOKEN_TTL_MS: Record<AccountTokenPurpose, number> = {
  email_verification: 24 * 60 * 60 * 1000,
  password_reset: 30 * 60 * 1000,
  // Entre la contraseña y el segundo factor: lo justo para abrir la app de autenticación.
  mfa_challenge: 5 * 60 * 1000,
  // De la vuelta del proveedor (login social) a que la web la canjee: solo una redirección.
  oauth_login: 2 * 60 * 1000,
};

export interface AccountTokenProps {
  readonly id: string;
  readonly userId: string;
  readonly purpose: AccountTokenPurpose;
  /** Solo se guarda el hash: el token en claro viaja una vez, en el email. */
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly usedAt: Date | null;
  readonly createdAt: Date;
}

/** Error único para token inexistente, usado o caducado: no se distingue el motivo. */
export const invalidTokenError = (): ValidationError =>
  new ValidationError([{ path: 'token', code: 'invalid_token' }], 'invalid_token');

/**
 * Token de un solo uso: verificar el email, restablecer la contraseña, completar el login
 * con el segundo factor o canjear la vuelta del login social.
 */
export class AccountToken {
  private constructor(private props: AccountTokenProps) {}

  static issue(params: {
    id: string;
    userId: string;
    purpose: AccountTokenPurpose;
    tokenHash: string;
    now: Date;
  }): AccountToken {
    return new AccountToken({
      id: params.id,
      userId: params.userId,
      purpose: params.purpose,
      tokenHash: params.tokenHash,
      expiresAt: new Date(params.now.getTime() + ACCOUNT_TOKEN_TTL_MS[params.purpose]),
      usedAt: null,
      createdAt: params.now,
    });
  }

  static restore(props: AccountTokenProps): AccountToken {
    return new AccountToken({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get userId(): string {
    return this.props.userId;
  }

  get purpose(): AccountTokenPurpose {
    return this.props.purpose;
  }

  get expiresAt(): Date {
    return this.props.expiresAt;
  }

  get usedAt(): Date | null {
    return this.props.usedAt;
  }

  isUsable(now: Date): boolean {
    return this.props.usedAt === null && now.getTime() < this.props.expiresAt.getTime();
  }

  /** Lo marca como usado. Falla con `invalid_token` si ya se usó o caducó. */
  consume(now: Date): Result<void, ValidationError> {
    if (!this.isUsable(now)) {
      return err(invalidTokenError());
    }
    this.props = { ...this.props, usedAt: now };
    return ok(undefined);
  }

  toSnapshot(): AccountTokenProps {
    return { ...this.props };
  }
}
