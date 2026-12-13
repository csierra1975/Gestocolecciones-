import { ReadinessReport } from './readiness-report.js';

const at = new Date('2026-01-01T00:00:00.000Z');

describe('ReadinessReport', () => {
  it('está listo cuando todas las dependencias responden', () => {
    const report = ReadinessReport.create(at, [
      { name: 'database', status: 'up', latencyMs: 2 },
      { name: 'redis', status: 'up', latencyMs: 1 },
    ]);
    expect(report.status).toBe('up');
    expect(report.isReady).toBe(true);
  });

  it('no está listo si una dependencia falla', () => {
    const report = ReadinessReport.create(at, [
      { name: 'database', status: 'up', latencyMs: 2 },
      { name: 'redis', status: 'down', latencyMs: 1 },
    ]);
    expect(report.status).toBe('down');
    expect(report.isReady).toBe(false);
  });

  it('sin dependencias registradas se considera listo', () => {
    expect(ReadinessReport.create(at, []).isReady).toBe(true);
  });

  it('no se ve afectado si se modifica la lista original', () => {
    const components = [{ name: 'database', status: 'up' as const, latencyMs: 1 }];
    const report = ReadinessReport.create(at, components);
    components.push({ name: 'redis', status: 'up', latencyMs: 1 });
    expect(report.components).toHaveLength(1);
  });
});
