import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Agreement } from '../api/generated/models/agreement';
import type { AgreementPage } from '../api/generated/models/agreement-page';
import type { ProposeAgreementRequest } from '../api/generated/models/propose-agreement-request';
import { AgreementsService } from '../api/generated/services/agreements.service';

export type { Agreement, AgreementPage, ProposeAgreementRequest };
export type AgreementStatus = Agreement['status'];
export type AgreementAction = Agreement['actions'][number];
export type AgreementKind = Agreement['kind'];
export type AgreementParty = Agreement['role'];
export type DeliveryMethod = Agreement['delivery'];
export const AGREEMENTS_PAGE_SIZE = 20;
export const AGREEMENT_ITEMS_MAX = 10;
export const AGREEMENT_SHIPPING_DETAILS_MAX_LENGTH = 500;
export const AGREEMENT_TERMS_MAX_LENGTH = 1000;

/** Acuerdos de compraventa o intercambio sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class AgreementsApi {
  private readonly agreements = inject(AgreementsService);

  list(status?: AgreementStatus, cursor?: string): Observable<AgreementPage> {
    return this.agreements.listAgreements({
      limit: AGREEMENTS_PAGE_SIZE,
      ...(status ? { status } : {}),
      ...(cursor ? { cursor } : {}),
    });
  }

  get(id: string): Observable<Agreement> {
    return this.agreements.getAgreement({ id });
  }

  propose(body: ProposeAgreementRequest): Observable<Agreement> {
    return this.agreements.proposeAgreement({ body });
  }

  /** Aplica una transición con la versión que la persona ha visto (bloqueo optimista). */
  act(agreement: Agreement, action: AgreementAction): Observable<Agreement> {
    const params = { id: agreement.id, body: { expectedVersion: agreement.version } };
    switch (action) {
      case 'accept':
        return this.agreements.acceptAgreement(params);
      case 'reject':
        return this.agreements.rejectAgreement(params);
      case 'cancel':
        return this.agreements.cancelAgreement(params);
      case 'confirm':
        return this.agreements.confirmAgreement(params);
    }
  }
}
