/** Opciones para `navigator.credentials.create()` o `.get()`, tal cual las espera el navegador. */
export type WebAuthnOptionsJson = Readonly<Record<string, unknown>>;

export interface WebAuthnCeremony {
  readonly options: WebAuthnOptionsJson;
  /** Reto aleatorio en base64url que hay que guardar para verificar la respuesta. */
  readonly challenge: string;
}

export interface CredentialDescriptor {
  readonly credentialId: string;
  readonly transports: readonly string[];
}

export interface RegisteredCredential {
  readonly credentialId: string;
  readonly publicKey: string;
  readonly counter: number;
  readonly transports: readonly string[];
  readonly deviceType: 'singleDevice' | 'multiDevice';
  readonly backedUp: boolean;
}

export interface StoredCredential extends CredentialDescriptor {
  readonly publicKey: string;
  readonly counter: number;
}

export interface VerifiedAssertion {
  readonly counter: number;
  readonly backedUp: boolean;
}

/**
 * Ceremonias WebAuthn (registro e inicio de sesión con passkeys). Las respuestas del
 * navegador llegan ya validadas en forma; el adaptador comprueba firma, reto, origen y RP.
 */
export interface WebAuthn {
  registrationOptions(params: {
    readonly userHandle: string;
    readonly userName: string;
    readonly exclude: readonly CredentialDescriptor[];
  }): Promise<WebAuthnCeremony>;
  /** `null` si la respuesta no es válida para ese reto. */
  verifyRegistration(response: unknown, challenge: string): Promise<RegisteredCredential | null>;
  authenticationOptions(): Promise<WebAuthnCeremony>;
  verifyAuthentication(
    response: unknown,
    challenge: string,
    credential: StoredCredential,
  ): Promise<VerifiedAssertion | null>;
}

export const WEB_AUTHN = Symbol('WebAuthn');
