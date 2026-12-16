export interface TotpFactorProps {
  readonly userId: string;
  /** Secreto cifrado: nunca se guarda en claro (lo descifra la aplicación al verificar). */
  readonly secretCiphertext: string;
  /** Hasta que el usuario no confirma con un código válido, el factor no protege el login. */
  readonly confirmedAt: Date | null;
  /** Último paso de 30 s aceptado: un código ya usado no vale otra vez (anti-repetición). */
  readonly lastUsedStep: number | null;
  readonly createdAt: Date;
}

/** Segundo factor TOTP (RFC 6238) de una cuenta. Hay como mucho uno por usuario. */
export class TotpFactor {
  private constructor(private props: TotpFactorProps) {}

  /** Alta pendiente de confirmar. Sustituye a cualquier alta pendiente anterior. */
  static enroll(params: { userId: string; secretCiphertext: string; now: Date }): TotpFactor {
    return new TotpFactor({
      userId: params.userId,
      secretCiphertext: params.secretCiphertext,
      confirmedAt: null,
      lastUsedStep: null,
      createdAt: params.now,
    });
  }

  static restore(props: TotpFactorProps): TotpFactor {
    return new TotpFactor({ ...props });
  }

  get userId(): string {
    return this.props.userId;
  }

  get secretCiphertext(): string {
    return this.props.secretCiphertext;
  }

  get isConfirmed(): boolean {
    return this.props.confirmedAt !== null;
  }

  /**
   * Acepta un código del paso `step` si es posterior al último usado y lo recuerda.
   * Devuelve `false` si es una repetición.
   */
  acceptStep(step: number): boolean {
    if (this.props.lastUsedStep !== null && step <= this.props.lastUsedStep) {
      return false;
    }
    this.props = { ...this.props, lastUsedStep: step };
    return true;
  }

  /** Confirma el alta con el paso del primer código válido. */
  confirm(step: number, now: Date): boolean {
    if (!this.acceptStep(step)) {
      return false;
    }
    this.props = { ...this.props, confirmedAt: now };
    return true;
  }

  toSnapshot(): TotpFactorProps {
    return { ...this.props };
  }
}
