import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type {
  CredentialDescriptor,
  RegisteredCredential,
  StoredCredential,
  VerifiedAssertion,
  WebAuthn,
  WebAuthnCeremony,
} from '../application/ports/web-authn.js';

export interface WebAuthnSettings {
  readonly rpName: string;
  /** Dominio de la web (sin esquema ni puerto): las passkeys quedan ligadas a él. */
  readonly rpId: string;
  /** Orígenes desde los que se aceptan respuestas (`https://colecciones.example.com`). */
  readonly origins: readonly string[];
}

const TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Ceremonias WebAuthn con `@simplewebauthn/server`. Exige siempre verificación de usuario
 * (huella, cara o PIN) y credenciales descubribles, para entrar sin escribir el email. Sin
 * atestación: no se restringe qué autenticadores se pueden usar.
 */
export class SimpleWebAuthn implements WebAuthn {
  constructor(private readonly settings: WebAuthnSettings) {}

  async registrationOptions(params: {
    readonly userHandle: string;
    readonly userName: string;
    readonly exclude: readonly CredentialDescriptor[];
  }): Promise<WebAuthnCeremony> {
    const options = await generateRegistrationOptions({
      rpName: this.settings.rpName,
      rpID: this.settings.rpId,
      userName: params.userName,
      userID: new Uint8Array(Buffer.from(params.userHandle, 'utf8')),
      attestationType: 'none',
      timeout: TIMEOUT_MS,
      excludeCredentials: params.exclude.map((credential) => ({
        id: credential.credentialId,
        transports: [...credential.transports],
      })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    return { options: { ...options }, challenge: options.challenge };
  }

  async verifyRegistration(
    response: unknown,
    challenge: string,
  ): Promise<RegisteredCredential | null> {
    try {
      const result = await verifyRegistrationResponse({
        response: response as RegistrationResponseJSON,
        expectedChallenge: challenge,
        expectedOrigin: [...this.settings.origins],
        expectedRPID: this.settings.rpId,
        requireUserVerification: true,
      });
      if (!result.verified) {
        return null;
      }
      const { credential, credentialDeviceType, credentialBackedUp } = result.registrationInfo;
      return {
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: credential.transports ?? [],
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
      };
    } catch {
      // Respuesta mal formada, firma o reto incorrectos: para la aplicación es lo mismo.
      return null;
    }
  }

  async authenticationOptions(): Promise<WebAuthnCeremony> {
    const options = await generateAuthenticationOptions({
      rpID: this.settings.rpId,
      timeout: TIMEOUT_MS,
      userVerification: 'required',
    });
    return { options: { ...options }, challenge: options.challenge };
  }

  async verifyAuthentication(
    response: unknown,
    challenge: string,
    credential: StoredCredential,
  ): Promise<VerifiedAssertion | null> {
    try {
      const result = await verifyAuthenticationResponse({
        response: response as AuthenticationResponseJSON,
        expectedChallenge: challenge,
        expectedOrigin: [...this.settings.origins],
        expectedRPID: this.settings.rpId,
        requireUserVerification: true,
        credential: {
          id: credential.credentialId,
          publicKey: new Uint8Array(Buffer.from(credential.publicKey, 'base64url')),
          counter: credential.counter,
          transports: [...credential.transports],
        },
      });
      return result.verified
        ? {
            counter: result.authenticationInfo.newCounter,
            backedUp: result.authenticationInfo.credentialBackedUp,
          }
        : null;
    } catch {
      return null;
    }
  }
}
