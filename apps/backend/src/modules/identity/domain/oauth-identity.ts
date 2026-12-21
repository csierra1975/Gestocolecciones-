/** Proveedores de login social admitidos (ADR 078). Añadir uno es registrar su adaptador. */
export const OAUTH_PROVIDER_NAMES = ['google'] as const;
export type OAuthProviderName = (typeof OAUTH_PROVIDER_NAMES)[number];

export const isOAuthProviderName = (value: string): value is OAuthProviderName =>
  (OAUTH_PROVIDER_NAMES as readonly string[]).includes(value);

export interface OAuthIdentityProps {
  readonly userId: string;
  readonly provider: OAuthProviderName;
  /** Identificador estable de la persona en el proveedor (`sub` del ID token). */
  readonly subject: string;
  /** Email que dio el proveedor al vincular: solo informativo, nunca para buscar la cuenta. */
  readonly email: string | null;
  readonly createdAt: Date;
}

/**
 * Cuenta de un proveedor externo vinculada a un usuario. Una por proveedor y usuario, y un
 * mismo `subject` nunca puede estar en dos cuentas.
 */
export class OAuthIdentity {
  private constructor(private readonly props: OAuthIdentityProps) {}

  static link(props: OAuthIdentityProps): OAuthIdentity {
    return new OAuthIdentity({ ...props });
  }

  static restore(props: OAuthIdentityProps): OAuthIdentity {
    return new OAuthIdentity({ ...props });
  }

  get userId(): string {
    return this.props.userId;
  }

  get provider(): OAuthProviderName {
    return this.props.provider;
  }

  get subject(): string {
    return this.props.subject;
  }

  get email(): string | null {
    return this.props.email;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  toSnapshot(): OAuthIdentityProps {
    return { ...this.props };
  }
}
