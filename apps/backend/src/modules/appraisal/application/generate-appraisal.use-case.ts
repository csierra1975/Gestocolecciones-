import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { totalsOf } from '../domain/appraisal-report.js';
import type { AppraisalSource, ReportLang, ReportRenderer } from './ports/ports.js';

export interface GeneratedReport {
  readonly fileName: string;
  readonly content: Uint8Array;
}

/** PDF de una colección propia con sus ítems en propiedad, su estado y lo pagado. */
export class GenerateAppraisal {
  constructor(
    private readonly source: AppraisalSource,
    private readonly renderer: ReportRenderer,
    private readonly clock: Clock,
  ) {}

  async execute(query: {
    userId: string;
    collectionId: string;
    lang: ReportLang;
  }): Promise<Result<GeneratedReport, NotFoundError>> {
    const read = await this.source.read(query.userId, query.collectionId);
    if (!read.ok) return err(read.error);
    const generatedAt = this.clock.now();
    const lines = read.value.lines;
    const content = await this.renderer.render(
      {
        collectionName: read.value.name,
        generatedAt,
        lines,
        totals: totalsOf(lines),
        itemCount: lines.length,
        unitCount: lines.reduce((sum, line) => sum + line.quantity, 0),
        truncated: read.value.truncated,
      },
      query.lang,
    );
    return ok({
      fileName: `informe-${generatedAt.toISOString().slice(0, 10)}.pdf`,
      content,
    });
  }
}
