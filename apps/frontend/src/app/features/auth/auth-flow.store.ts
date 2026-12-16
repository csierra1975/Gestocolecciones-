import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { defer, firstValueFrom, tap, type Observable } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import type { ForgotPasswordRequest } from '../../data-access/api/generated/models/forgot-password-request';
import type { LoginRequest } from '../../data-access/api/generated/models/login-request';
import type { RegisterRequest } from '../../data-access/api/generated/models/register-request';
import type { ResendVerificationRequest } from '../../data-access/api/generated/models/resend-verification-request';
import type { ResetPasswordRequest } from '../../data-access/api/generated/models/reset-password-request';
import type { VerifyEmailRequest } from '../../data-access/api/generated/models/verify-email-request';
import { AuthService } from '../../data-access/api/generated/services/auth.service';
import { AuthSessionService, isMfaChallenge } from '../../data-access/auth/auth-session.service';
import { PasskeysService } from '../../data-access/auth/passkeys.service';

export type FlowStatus = 'idle' | 'pending' | 'done' | 'error';

interface AuthFlowState {
  status: FlowStatus;
  error: ApiError | null;
  /** Se ha (re)enviado el email de verificación desde la propia pantalla. */
  verificationResent: boolean;
  /** Reto del segundo paso del login, mientras se espera el código (ADR 063). */
  mfaToken: string | null;
}

const initialState: AuthFlowState = {
  status: 'idle',
  error: null,
  verificationResent: false,
  mfaToken: null,
};

/** Cómo acaba el primer paso del login. */
export type LogInOutcome = 'session' | 'mfa' | 'failed';

/**
 * Estado de una pantalla de autenticación. Se provee en cada página, así que cada una
 * empieza limpia. Los componentes leen señales y llaman a estos métodos; nunca a la API.
 */
export const AuthFlowStore = signalStore(
  withState(initialState),
  withComputed(({ status, error }) => ({
    pending: computed(() => status() === 'pending'),
    done: computed(() => status() === 'done'),
    errorCode: computed(() => error()?.code ?? null),
    /** Errores por campo que devuelve el backend (`errors[]` de Problem Details), por ruta. */
    fieldErrors: computed<Readonly<Record<string, string>>>(() =>
      Object.fromEntries((error()?.problem?.errors ?? []).map((issue) => [issue.path, issue.code])),
    ),
  })),
  withMethods(
    (
      store,
      api = inject(AuthService),
      session = inject(AuthSessionService),
      passkeys = inject(PasskeysService),
    ) => {
      async function run(request: () => Observable<unknown>): Promise<boolean> {
        patchState(store, { status: 'pending', error: null, verificationResent: false });
        try {
          await firstValueFrom(request(), { defaultValue: undefined });
          patchState(store, { status: 'done' });
          return true;
        } catch (error) {
          const apiError = error instanceof ApiError ? error : new ApiError(0, 'unexpected_error');
          patchState(store, { status: 'error', error: apiError });
          if (apiError.code === 'mfa_challenge_expired') {
            // Caducado o ya usado: hay que volver a escribir la contraseña.
            patchState(store, { mfaToken: null });
          }
          return false;
        }
      }

      return {
        async logIn(body: LoginRequest): Promise<LogInOutcome> {
          patchState(store, { mfaToken: null });
          const done = await run(() =>
            session.logIn(body).pipe(
              tap((response) => {
                if (isMfaChallenge(response)) {
                  patchState(store, { mfaToken: response.mfaToken });
                }
              }),
            ),
          );
          if (!done) {
            return 'failed';
          }
          if (store.mfaToken() !== null) {
            patchState(store, { status: 'idle' });
            return 'mfa';
          }
          return 'session';
        },
        /** Entra con una passkey: el navegador pregunta cuál, sin escribir el email (ADR 064). */
        logInWithPasskey: () => run(() => defer(() => passkeys.logIn())),
        /** El navegador sabe usar passkeys (WebAuthn). */
        passkeysSupported: () => passkeys.supported(),
        /** Segundo paso del login con un código TOTP o de recuperación. */
        completeMfa(code: string): Promise<boolean> {
          const mfaToken = store.mfaToken();
          return mfaToken === null
            ? Promise.resolve(false)
            : run(() => session.completeMfa({ mfaToken, code }));
        },
        register: (body: RegisterRequest) => run(() => api.register({ body })),
        verifyEmail: (body: VerifyEmailRequest) => run(() => api.verifyEmail({ body })),
        requestVerificationEmail: (body: ResendVerificationRequest) =>
          run(() => api.resendVerification({ body })),
        requestPasswordReset: (body: ForgotPasswordRequest) =>
          run(() => api.requestResetLink({ body })),
        resetPassword: (body: ResetPasswordRequest) => run(() => api.completeReset({ body })),
        /** Reenvío desde el login cuando la cuenta no está verificada: conserva el error. */
        async resendVerification(body: ResendVerificationRequest): Promise<void> {
          try {
            await firstValueFrom(api.resendVerification({ body }), { defaultValue: undefined });
            patchState(store, { verificationResent: true });
          } catch (error) {
            const apiError =
              error instanceof ApiError ? error : new ApiError(0, 'unexpected_error');
            patchState(store, { status: 'error', error: apiError });
          }
        },
        reset(): void {
          patchState(store, initialState);
        },
      };
    },
  ),
);
