import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';

interface AgreementEventBase extends DomainEvent {
  readonly agreementId: string;
  readonly proposerId: string;
  readonly counterpartyId: string;
}

export interface AgreementProposed extends AgreementEventBase {
  readonly type: 'AgreementProposed';
}
/** La otra parte aceptó los términos: desde ahora el acuerdo es de las dos. */
export interface AgreementAccepted extends AgreementEventBase {
  readonly type: 'AgreementAccepted';
}
export interface AgreementRejected extends AgreementEventBase {
  readonly type: 'AgreementRejected';
}
export interface AgreementCancelled extends AgreementEventBase {
  readonly type: 'AgreementCancelled';
  /** Quién canceló. */
  readonly byId: string;
}
/** Las dos partes confirmaron que el acuerdo se cumplió. */
export interface AgreementFulfilled extends AgreementEventBase {
  readonly type: 'AgreementFulfilled';
}

export type AgreementEvent =
  | AgreementProposed
  | AgreementAccepted
  | AgreementRejected
  | AgreementCancelled
  | AgreementFulfilled;
