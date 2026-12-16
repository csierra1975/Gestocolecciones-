import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import type { WebAuthnOptionsJson } from './ports/web-authn.js';

/** Vida de un reto WebAuthn: lo que tarda la persona en tocar la huella o la llave. */
export const PASSKEY_CHALLENGE_TTL_MS = 5 * 60 * 1000;

/** Lo que recibe el navegador para empezar una ceremonia WebAuthn. */
export interface PasskeyCeremonyStart {
  readonly challengeId: string;
  readonly options: WebAuthnOptionsJson;
}

export const invalidPasskeyError = (): ValidationError =>
  new ValidationError([{ path: 'credential', code: 'invalid_passkey' }], 'invalid_passkey');
