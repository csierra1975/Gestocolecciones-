import type { ReportKind, ReportStatus } from '@gestocolecciones/contracts';
import type { Report } from '../../domain/report.js';

export interface Cursor {
  /** Fecha ISO del último elemento de la página. */
  readonly value: string;
  readonly id: string;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly next: Cursor | null;
}

export interface ReportRepository {
  /** Inserta o actualiza (resolver una denuncia es una actualización). */
  save(report: Report): Promise<void>;
  findById(id: string): Promise<Report | null>;
  /** Si `reporterId` ya tiene una denuncia abierta sobre lo mismo. */
  hasOpen(reporterId: string, kind: ReportKind, target: string): Promise<boolean>;
  /** Denuncias de un estado, de la más antigua a la más reciente. */
  page(status: ReportStatus, limit: number, after?: Cursor): Promise<Page<Report>>;
  /**
   * Cuántas cosas distintas de una persona (comentarios, colecciones, ítems o ella misma) tienen
   * alguna denuncia confirmada (`actioned`). Varias denuncias sobre lo mismo cuentan una vez.
   */
  countActionedAgainst(ownerId: string): Promise<number>;
}

export const REPORT_REPOSITORY = Symbol('ReportRepository');
