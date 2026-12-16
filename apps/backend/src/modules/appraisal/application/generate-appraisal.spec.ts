import { describe, expect, it } from 'vitest';
import { err, ok } from '../../../shared-kernel/domain/result.js';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import type { AppraisalLine, AppraisalReport } from '../domain/appraisal-report.js';
import { GenerateAppraisal } from './generate-appraisal.use-case.js';
import type { AppraisalSource, ReportLang, ReportRenderer } from './ports/ports.js';

const lines: AppraisalLine[] = [
  {
    title: 'Ico',
    status: 'owned',
    quantity: 2,
    conditionGrade: 'good',
    acquiredAt: '2024-05-01',
    purchasePrice: { amountMinor: 3000, currency: 'EUR' },
    purchasePlace: null,
  },
];

function fixture() {
  const rendered: { report: AppraisalReport; lang: ReportLang }[] = [];
  const source: AppraisalSource = {
    read: (_userId, collectionId) =>
      Promise.resolve(
        collectionId === 'c1'
          ? ok({ name: 'Retro', lines, truncated: false })
          : err(new NotFoundError('collection_not_found')),
      ),
  };
  const renderer: ReportRenderer = {
    render: (report, lang) => {
      rendered.push({ report, lang });
      return Promise.resolve(new Uint8Array([37, 80, 68, 70]));
    },
  };
  return { rendered, generate: new GenerateAppraisal(source, renderer, new FixedClock()) };
}

describe('GenerateAppraisal', () => {
  it('arma el informe con totales y recuentos, y le da nombre con la fecha', async () => {
    const f = fixture();
    const r = await f.generate.execute({ userId: 'u1', collectionId: 'c1', lang: 'en' });
    expect(r.ok && r.value.fileName).toBe('informe-2026-01-01.pdf');
    expect(f.rendered[0]?.lang).toBe('en');
    expect(f.rendered[0]?.report).toMatchObject({
      collectionName: 'Retro',
      itemCount: 1,
      unitCount: 2,
      totals: [{ currency: 'EUR', amountMinor: 6000 }],
    });
  });

  it('una colección ajena o inexistente no existe', async () => {
    const f = fixture();
    const r = await f.generate.execute({ userId: 'u1', collectionId: 'c2', lang: 'es' });
    expect(!r.ok && r.error.code).toBe('collection_not_found');
    expect(f.rendered).toEqual([]);
  });
});
