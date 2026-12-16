import { Challenge, winnersOf } from './challenge.js';

const NOW = new Date('2026-06-01T10:00:00.000Z');
const hours = (n: number) => new Date(NOW.getTime() + n * 3600 * 1000);

const valid = {
  id: 'ch-1',
  title: 'La mejor colección de Mega Drive',
  theme: 'Enseña tu colección de Mega Drive',
  entryKind: 'collection' as const,
  entriesOpenAt: hours(0),
  votingOpensAt: hours(48),
  votingClosesAt: hours(96),
  createdBy: 'mod',
  now: NOW,
};
const issues = (input: Partial<typeof valid>) => {
  const result = Challenge.create({ ...valid, ...input });
  return result.ok ? [] : result.error.issues.map((i) => `${i.path}:${i.code}`);
};

describe('reto', () => {
  it('se crea limpio y sin resultados', () => {
    const result = Challenge.create({ ...valid, title: '  Mega​ Drive  ' });
    expect(result.ok && result.value.toProps()).toMatchObject({
      title: 'Mega Drive',
      finalizedAt: null,
      createdAt: NOW,
    });
  });

  it('valida textos y fechas', () => {
    expect(issues({ title: 'ab' })).toEqual(['title:too_short']);
    expect(issues({ theme: 'visita www.tienda.es' })).toEqual(['theme:links_not_allowed']);
    expect(issues({ votingOpensAt: hours(0.5) })).toContain('votingOpensAt:phase_too_short');
    expect(issues({ votingClosesAt: hours(48) })).toContain('votingClosesAt:phase_too_short');
    expect(issues({ votingClosesAt: hours(24 * 200) })).toContain(
      'votingClosesAt:challenge_too_long',
    );
    expect(
      issues({ entriesOpenAt: hours(-100), votingOpensAt: hours(-50), votingClosesAt: hours(10) }),
    ).toContain('votingOpensAt:in_the_past');
  });

  it('pasa por las fases según sus fechas', () => {
    const result = Challenge.create({ ...valid, entriesOpenAt: hours(1), votingOpensAt: hours(3) });
    if (!result.ok) throw new Error('setup');
    const c = result.value;
    expect(c.phaseAt(NOW)).toBe('upcoming');
    expect(c.phaseAt(hours(1))).toBe('entries');
    expect(c.phaseAt(hours(3))).toBe('voting');
    expect(c.phaseAt(hours(96))).toBe('closed');
    expect(c.needsResults(hours(95))).toBe(false);
    expect(c.needsResults(hours(96))).toBe(true);
    expect(c.finalize(hours(97)).needsResults(hours(98))).toBe(false);
  });
});

describe('ganadoras', () => {
  it('gana la más votada y empatan todas las que tienen el máximo', () => {
    expect(
      winnersOf(
        new Map([
          ['a', 3],
          ['b', 1],
        ]),
      ),
    ).toEqual(['a']);
    expect(
      winnersOf(
        new Map([
          ['a', 2],
          ['b', 2],
          ['c', 1],
        ]),
      ),
    ).toEqual(['a', 'b']);
  });

  it('sin votos no gana nadie', () => {
    expect(winnersOf(new Map([['a', 0]]))).toEqual([]);
    expect(winnersOf(new Map())).toEqual([]);
  });
});
