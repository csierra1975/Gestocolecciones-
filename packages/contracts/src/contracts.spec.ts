import { describe, expect, it } from 'vitest';
import { healthReportSchema, livenessSchema, problemDetailsSchema } from './index.js';

describe('contracts', () => {
  it('acepta un informe de salud válido', () => {
    const report = {
      status: 'up',
      checkedAt: '2026-01-01T00:00:00.000Z',
      components: [{ name: 'database', status: 'up', latencyMs: 3 }],
    };
    expect(healthReportSchema.parse(report)).toEqual(report);
  });

  it('rechaza un estado desconocido', () => {
    expect(livenessSchema.safeParse({ status: 'maybe', version: '1' }).success).toBe(false);
  });

  it('valida Problem Details con código estable', () => {
    const problem = { type: 'about:blank', title: 'Not Found', status: 404, code: 'not_found' };
    expect(problemDetailsSchema.parse(problem)).toEqual(problem);
    expect(problemDetailsSchema.safeParse({ ...problem, status: 200 }).success).toBe(false);
  });
});
