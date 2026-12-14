import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, type Observable } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import type { ForgotPasswordRequest } from '../../data-access/api/generated/models/forgot-password-request';
import type { LoginRequest } from '../../data-access/api/generated/models/login-request';
import type { RegisterRequest } from '../../data-access/api/generated/models/register-request';
import type { ResendVerificationRequest } from '../../data-access/api/generated/models/resend-verification-request';
import type { ResetPasswordRequest } from '../../data-access/api/generated/models/reset-password-request';
import type { VerifyEmailRequest } from '../../data-access/api/generated/models/verify-email-request';
import { AuthService } from '../../data-access/api/generated/services/auth.service';
import { AuthSessionService } from '../../data-access/auth/auth-session.service';

export type FlowStatus = 'idle' | 'pending' | 'done' | 'error';

interface AuthFlowState {
  status: FlowStatus;
  error: ApiError | null;
  /** Se ha (re)enviado el email de verificación desde la propia pantalla. */
  verificationResent: boolean;
}

const initialState: AuthFlowState = { status: 'idle', error: null, verificationResent: false };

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
  withMethods((store, api = inject(AuthService), session = inject(AuthSessionService)) => {
    async function run(request: () => Observable<unknown>): Promise<boolean> {
      patchState(store, { status: 'pending', error: null, verificationResent: false });
      try {
        await firstValueFrom(request(), { defaultValue: undefined });
        patchState(store, { status: 'done' });
        return true;
      } catch (error) {
        const apiError = error instanceof ApiError ? error : new ApiError(0, 'unexpected_error');
        patchState(store, { status: 'error', error: apiError });
        return false;
      }
    }

    return {
      logIn: (body: LoginRequest) => run(() => session.logIn(body)),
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
          const apiError = error instanceof ApiError ? error : new ApiError(0, 'unexpected_error');
          patchState(store, { status: 'error', error: apiError });
        }
      },
      reset(): void {
        patchState(store, initialState);
      },
    };
  }),
);
