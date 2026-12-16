import { describe, expect, it } from 'vitest';
import { totalsOf, type AppraisalLine } from './appraisal-report.js';

const line = (over: Partial<AppraisalLine> = {}): AppraisalLine => ({
  title: 'Ico',
  status: 'owned',
  quantity: 1,
  conditionGrade: null,
  acquiredAt: null,
  purchasePrice: null,
  purchasePlace: null,
  ...over,
});

describe('totalsOf', () => {
  it('suma lo pagado por moneda, por unidad, y ordena por moneda', () => {
    const totals = totalsOf([
      line({ purchasePrice: { amountMinor: 1000, currency: 'USD' } }),
      line({ quantity: 2, purchasePrice: { amountMinor: 2500, currency: 'EUR' } }),
      line({ purchasePrice: { amountMinor: 500, currency: 'EUR' } }),
      line(),
    ]);
    expect(totals).toEqual([
      { currency: 'EUR', amountMinor: 5500 },
      { currency: 'USD', amountMinor: 1000 },
    ]);
  });

  it('sin precios no hay totales', () => {
    expect(totalsOf([line(), line()])).toEqual([]);
  });
});
