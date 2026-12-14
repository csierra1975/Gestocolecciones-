import { InProcessEventBus } from './in-process-event-bus.js';

describe('InProcessEventBus', () => {
  const event = { type: 'ItemAdded', occurredAt: new Date(0) };

  it('entrega cada evento a los oyentes de su tipo', async () => {
    const bus = new InProcessEventBus();
    const seen: string[] = [];
    bus.subscribe('ItemAdded', (e) => {
      seen.push(`a:${e.type}`);
    });
    bus.subscribe('ItemAdded', (e) => {
      seen.push(`b:${e.type}`);
    });
    bus.subscribe('Other', () => {
      seen.push('other');
    });
    await bus.publish([event]);
    expect(seen).toEqual(['a:ItemAdded', 'b:ItemAdded']);
  });

  it('un oyente que falla no impide los demás ni rompe la publicación', async () => {
    const bus = new InProcessEventBus();
    const seen: string[] = [];
    bus.subscribe('ItemAdded', () => Promise.reject(new Error('boom')));
    bus.subscribe('ItemAdded', () => {
      seen.push('ok');
    });
    await expect(bus.publish([event])).resolves.toBeUndefined();
    expect(seen).toEqual(['ok']);
  });
});
