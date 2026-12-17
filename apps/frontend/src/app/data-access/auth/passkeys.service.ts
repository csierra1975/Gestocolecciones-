import { inject, Injectable } from '@angular/core';
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import { ApiError } from '../../core/http/api-error';
import type { Passkey } from '../api/generated/models/passkey';
import type { SessionResponse } from '../api/generated/models/session-response';
import { AuthService } from '../api/generated/services/auth.service';
import { MeService } from '../api/generated/services/me.service';

export type { Passkey };

/**
 * Passkeys (ADR 064): las ceremonias WebAuthn del navegador más el cliente generado. Si la
 * persona cancela o el navegador no puede, falla con el código `passkey_cancelled`.
 */
@Injectable({ providedIn: 'root' })
export class PasskeysService {
  private readonly auth = inject(AuthService);
  private readonly me = inject(MeService);
  private readonly session = inject(SessionStore);

  supported(): boolean {
    return browserSupportsWebAuthn();
  }

  /** Entra con una passkey sin escribir el email y abre la sesión. */
  async logIn(): Promise<SessionResponse> {
    const { challengeId, options } = await firstValueFrom(this.auth.webAuthnLoginOptions());
    const credential = await browserStep(() =>
      startAuthentication({
        optionsJSON: options as unknown as PublicKeyCredentialRequestOptionsJSON,
      }),
    );
    const session = await firstValueFrom(
      this.auth.webAuthnLogin({
        body: {
          challengeId,
          credential: {
            id: credential.id,
            rawId: credential.rawId,
            type: credential.type,
            clientExtensionResults: { ...credential.clientExtensionResults },
            ...(credential.authenticatorAttachment
              ? { authenticatorAttachment: credential.authenticatorAttachment }
              : {}),
            response: {
              clientDataJSON: credential.response.clientDataJSON,
              authenticatorData: credential.response.authenticatorData,
              signature: credential.response.signature,
              ...(credential.response.userHandle
                ? { userHandle: credential.response.userHandle }
                : {}),
            },
          },
        },
      }),
    );
    this.session.start(session);
    return session;
  }

  list(): Promise<Passkey[]> {
    return firstValueFrom(this.me.listWebAuthnCredentials()).then((page) => page.items);
  }

  /**
   * Añade una passkey: pide la contraseña (y el código del segundo factor, si la cuenta lo
   * tiene) al servidor y la crea en el dispositivo.
   */
  async add(password: string, name: string, code?: string): Promise<Passkey> {
    const { challengeId, options } = await firstValueFrom(
      this.me.startWebAuthnRegistration({ body: { password, ...(code ? { code } : {}) } }),
    );
    const credential = await browserStep(() =>
      startRegistration({
        optionsJSON: options as unknown as PublicKeyCredentialCreationOptionsJSON,
      }),
    );
    return firstValueFrom(
      this.me.finishWebAuthnRegistration({
        body: {
          challengeId,
          name,
          credential: {
            id: credential.id,
            rawId: credential.rawId,
            type: credential.type,
            clientExtensionResults: { ...credential.clientExtensionResults },
            ...(credential.authenticatorAttachment
              ? { authenticatorAttachment: credential.authenticatorAttachment }
              : {}),
            response: {
              clientDataJSON: credential.response.clientDataJSON,
              attestationObject: credential.response.attestationObject,
              ...(credential.response.transports
                ? { transports: credential.response.transports }
                : {}),
            },
          },
        },
      }),
    );
  }

  remove(id: string): Promise<void> {
    return firstValueFrom(this.me.deleteWebAuthnCredential({ id }));
  }
}

/** El paso del navegador: cualquier fallo (cancelar, tiempo agotado...) es el mismo código. */
async function browserStep<T>(step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch {
    throw new ApiError(0, 'passkey_cancelled');
  }
}
