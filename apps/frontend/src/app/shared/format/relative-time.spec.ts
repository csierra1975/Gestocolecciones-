import { relativeTime } from './relative-time';

describe('relativeTime', () => {
  const now = new Date('2026-12-15T12:00:00Z');

  it('elige la unidad más grande que cabe', () => {
    expect(relativeTime('2026-12-15T09:00:00Z', 'es', now)).toBe('hace 3 horas');
    expect(relativeTime('2026-12-14T12:00:00Z', 'es', now)).toBe('ayer');
    expect(relativeTime('2026-12-15T11:58:00Z', 'en', now)).toBe('2 minutes ago');
    expect(relativeTime('2025-12-01T12:00:00Z', 'en', now)).toBe('last year');
  });

  it('por debajo de un minuto dice «ahora»', () => {
    expect(relativeTime('2026-12-15T11:59:40Z', 'es', now)).toBe('ahora');
  });
});
