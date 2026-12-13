import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { FakeHealthIndicator } from '../testing/fake-health-indicator.js';
import { CheckReadiness } from './check-readiness.use-case.js';
import { GetLiveness } from './get-liveness.use-case.js';

describe('CheckReadiness', () => {
  const clock = new FixedClock(new Date('2026-01-01T00:00:00.000Z'));

  it('informa "up" cuando todas las dependencias responden', async () => {
    const useCase = new CheckReadiness(
      [new FakeHealthIndicator('database'), new FakeHealthIndicator('redis')],
      clock,
    );

    const report = await useCase.execute();

    expect(report.isReady).toBe(true);
    expect(report.checkedAt.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(report.components.map((c) => [c.name, c.status])).toEqual([
      ['database', 'up'],
      ['redis', 'up'],
    ]);
  });

  it('marca "down" la dependencia que falla sin lanzar excepción', async () => {
    const useCase = new CheckReadiness(
      [new FakeHealthIndicator('database'), new FakeHealthIndicator('redis', 'down')],
      clock,
    );

    const report = await useCase.execute();

    expect(report.isReady).toBe(false);
    expect(report.components.find((c) => c.name === 'redis')?.status).toBe('down');
  });

  it('marca "down" la dependencia que no responde a tiempo', async () => {
    const useCase = new CheckReadiness([new FakeHealthIndicator('database', 'hang')], clock, 10);

    const report = await useCase.execute();

    expect(report.components[0]?.status).toBe('down');
  });
});

describe('GetLiveness', () => {
  it('devuelve "up" con la versión', () => {
    expect(new GetLiveness('1.2.3').execute()).toEqual({ status: 'up', version: '1.2.3' });
  });
});
