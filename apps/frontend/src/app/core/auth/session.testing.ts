import type { SessionResponse } from '@gestocolecciones/contracts';

/** Sesión de ejemplo para los tests. */
export function aSession(overrides: Partial<SessionResponse> = {}): SessionResponse {
  return {
    accessToken: 'access-1',
    tokenType: 'Bearer',
    expiresAt: '2026-12-14T10:15:00.000Z',
    user: { id: 'u-1', email: 'ada@example.com', emailVerified: true, locale: 'es', role: 'user' },
    ...overrides,
  };
}
