import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { RecoveryCodesResponse } from '../api/generated/models/recovery-codes-response';
import type { TotpSetupResponse } from '../api/generated/models/totp-setup-response';
import type { TwoFactorStatus } from '../api/generated/models/two-factor-status';
import { MeService } from '../api/generated/services/me.service';

export type { RecoveryCodesResponse, TotpSetupResponse, TwoFactorStatus };

/** Verificación en dos pasos de la cuenta autenticada (ADR 063) sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class TwoFactorApi {
  private readonly me = inject(MeService);

  status(): Observable<TwoFactorStatus> {
    return this.me.getTwoFactorStatus();
  }

  startSetup(password: string): Observable<TotpSetupResponse> {
    return this.me.startTotpSetup({ body: { password } });
  }

  confirmSetup(code: string): Observable<RecoveryCodesResponse> {
    return this.me.confirmTotpSetup({ body: { code } });
  }

  disable(code: string): Observable<void> {
    return this.me.disableTotp({ body: { code } });
  }

  regenerateRecoveryCodes(code: string): Observable<RecoveryCodesResponse> {
    return this.me.regenerateRecoveryCodes({ body: { code } });
  }
}
