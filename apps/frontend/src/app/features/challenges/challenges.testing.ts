/** Datos de ejemplo para los tests de retos. */
export const CHALLENGE_ID = '01940000-0000-7000-8000-0000000c0001';

export const aChallenge = (over: Record<string, unknown> = {}) => ({
  id: CHALLENGE_ID,
  title: 'Mi estantería retro',
  theme: 'Enseña tus clásicos.',
  entryKind: 'collection',
  phase: 'entries',
  entriesOpenAt: '2026-12-01T10:00:00.000Z',
  votingOpensAt: '2026-12-20T10:00:00.000Z',
  votingClosesAt: '2026-12-27T10:00:00.000Z',
  entryCount: 3,
  ...over,
});
