import type { NotFoundError } from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';
import type { AppraisalLine } from '../../domain/appraisal-report.js';
import type { AppraisalReport } from '../../domain/appraisal-report.js';

/** Los ítems de una colección propia (lo sabe `collections`). */
export interface AppraisalSource {
  read(
    userId: string,
    collectionId: string,
  ): Promise<
    Result<{ name: string; lines: readonly AppraisalLine[]; truncated: boolean }, NotFoundError>
  >;
}

export const APPRAISAL_SOURCE = Symbol('AppraisalSource');

/** Convierte el informe en un PDF. */
export type ReportLang = 'es' | 'en';

export interface ReportRenderer {
  render(report: AppraisalReport, lang: ReportLang): Promise<Uint8Array>;
}

export const REPORT_RENDERER = Symbol('ReportRenderer');
