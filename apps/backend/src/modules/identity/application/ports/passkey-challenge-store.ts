export interface PasskeyChallenge {
  readonly challenge: string;
  /** Registro: la cuenta que añade la passkey. Login: `null`, aún no se sabe quién es. */
  readonly userId: string | null;
  readonly purpose: 'registration' | 'authentication';
}

/** Retos WebAuthn pendientes, de un solo uso y con caducidad. */
export interface PasskeyChallengeStore {
  save(id: string, challenge: PasskeyChallenge, ttlMs: number): Promise<void>;
  /** Lo devuelve y lo borra a la vez: un reto no se puede usar dos veces. */
  take(id: string): Promise<PasskeyChallenge | null>;
}

export const PASSKEY_CHALLENGE_STORE = Symbol('PasskeyChallengeStore');
