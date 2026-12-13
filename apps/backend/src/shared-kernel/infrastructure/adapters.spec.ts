import { SequentialIdGenerator } from '../testing/sequential-id-generator.js';
import { FixedClock } from '../testing/fixed-clock.js';
import { SystemClock } from './system-clock.js';
import { UuidV7IdGenerator } from './uuid-v7-id-generator.js';

describe('adaptadores del shared-kernel', () => {
  it('UuidV7IdGenerator genera UUID v7 ordenables', () => {
    const generator = new UuidV7IdGenerator();
    const a = generator.next();
    const b = generator.next();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
  });

  it('SystemClock devuelve la hora actual', () => {
    const before = Date.now();
    expect(new SystemClock().now().getTime()).toBeGreaterThanOrEqual(before);
  });

  it('los dobles de test son deterministas', () => {
    const clock = new FixedClock(new Date('2026-01-01T00:00:00.000Z'));
    clock.advance(1_000);
    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:01.000Z');
    const ids = new SequentialIdGenerator('item');
    expect([ids.next(), ids.next()]).toEqual(['item-1', 'item-2']);
  });
});
