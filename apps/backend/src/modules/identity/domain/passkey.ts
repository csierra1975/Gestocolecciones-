/** Máximo de passkeys por cuenta: de sobra para móvil, ordenador y llaves de seguridad. */
export const MAX_PASSKEYS_PER_USER = 10;
export const PASSKEY_NAME_MAX_LENGTH = 60;

export type PasskeyDeviceType = 'singleDevice' | 'multiDevice';

export interface PasskeyProps {
  readonly id: string;
  readonly userId: string;
  /** Id de la credencial que da el autenticador, en base64url. Único en todo el sistema. */
  readonly credentialId: string;
  /** Clave pública COSE en base64url: no es secreta. */
  readonly publicKey: string;
  readonly counter: number;
  readonly transports: readonly string[];
  /** `multiDevice`: se sincroniza entre dispositivos (iCloud, Google, gestor de contraseñas). */
  readonly deviceType: PasskeyDeviceType;
  readonly backedUp: boolean;
  readonly name: string;
  readonly createdAt: Date;
  readonly lastUsedAt: Date | null;
}

/** Passkey (credencial WebAuthn) con la que una persona entra sin contraseña (ADR 064). */
export class Passkey {
  private constructor(private props: PasskeyProps) {}

  static register(props: Omit<PasskeyProps, 'lastUsedAt' | 'name'> & { name: string }): Passkey {
    return new Passkey({ ...props, name: normalizePasskeyName(props.name), lastUsedAt: null });
  }

  static restore(props: PasskeyProps): Passkey {
    return new Passkey({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get userId(): string {
    return this.props.userId;
  }

  get credentialId(): string {
    return this.props.credentialId;
  }

  get counter(): number {
    return this.props.counter;
  }

  /** Tras un login: el contador nuevo (anti-clonado lo comprueba WebAuthn) y la fecha. */
  recordUse(counter: number, backedUp: boolean, now: Date): void {
    this.props = { ...this.props, counter, backedUp, lastUsedAt: now };
  }

  toSnapshot(): PasskeyProps {
    return { ...this.props, transports: [...this.props.transports] };
  }
}

/** Nombre visible: sin espacios sobrantes y con un límite; vacío si la persona no puso uno. */
export function normalizePasskeyName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, PASSKEY_NAME_MAX_LENGTH);
}
