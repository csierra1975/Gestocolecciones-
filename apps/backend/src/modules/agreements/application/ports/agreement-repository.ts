import type { Agreement, AgreementStatus } from '../../domain/agreement.js';

export interface Cursor {
  /** Fecha ISO de la última actualización del último acuerdo de la página. */
  readonly value: string;
  readonly id: string;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly next: Cursor | null;
}

/** Puerto de persistencia de acuerdos. */
export interface AgreementRepository {
  findById(id: string): Promise<Agreement | null>;
  insert(agreement: Agreement): Promise<void>;
  /** Guarda solo si la versión almacenada es la anterior (bloqueo optimista). */
  update(agreement: Agreement): Promise<boolean>;
  /** Acuerdos en los que participa la persona, del más reciente al más antiguo. */
  page(
    userId: string,
    filter: { status?: AgreementStatus | undefined },
    limit: number,
    after?: Cursor,
  ): Promise<Page<Agreement>>;
}

export const AGREEMENT_REPOSITORY = Symbol('AgreementRepository');
