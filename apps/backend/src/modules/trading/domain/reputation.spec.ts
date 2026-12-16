import { reputationLevel, reputationScore, type ReputationFacts } from './reputation.js';

const NOW = new Date('2026-06-01T10:00:00.000Z');
const monthsAgo = (n: number) => new Date(NOW.getTime() - n * 30 * 24 * 60 * 60 * 1000);

const facts = (over: Partial<ReputationFacts> = {}): ReputationFacts => ({
  completedTrades: 0,
  reviewCount: 0,
  ratingSum: 0,
  memberSince: NOW,
  confirmedReports: 0,
  ...over,
});

describe('reputación compuesta', () => {
  it('sin intercambios completados se es newcomer, aunque la cuenta sea antigua', () => {
    expect(reputationLevel(facts({ memberSince: monthsAgo(60) }), NOW)).toBe('newcomer');
  });

  it('las valoraciones pesan más que la antigüedad y los intercambios', () => {
    const veteranWithoutReviews = facts({ completedTrades: 1, memberSince: monthsAgo(60) });
    const fiveStars = facts({ completedTrades: 1, reviewCount: 10, ratingSum: 50 });
    expect(reputationScore(fiveStars, NOW)).toBeGreaterThan(
      reputationScore(veteranWithoutReviews, NOW),
    );
  });

  it('una sola valoración no lleva al máximo ni al mínimo (media bayesiana)', () => {
    const one = reputationScore(facts({ completedTrades: 1, reviewCount: 1, ratingSum: 5 }), NOW);
    const many = reputationScore(
      facts({ completedTrades: 1, reviewCount: 20, ratingSum: 100 }),
      NOW,
    );
    expect(one).toBeLessThan(many);
    expect(
      reputationScore(facts({ completedTrades: 1, reviewCount: 1, ratingSum: 1 }), NOW),
    ).toBeGreaterThan(0);
  });

  it('los intercambios y la antigüedad tienen tope', () => {
    const capped = facts({ completedTrades: 10, memberSince: monthsAgo(20) });
    const more = facts({ completedTrades: 500, memberSince: monthsAgo(500) });
    expect(reputationScore(capped, NOW)).toBe(40);
    expect(reputationScore(more, NOW)).toBe(40);
  });

  it('una fecha de alta futura no suma ni resta', () => {
    expect(reputationScore(facts({ memberSince: new Date('2027-01-01T00:00:00Z') }), NOW)).toBe(0);
  });

  it('sube de nivel con buenas valoraciones, intercambios y antigüedad', () => {
    expect(reputationLevel(facts({ completedTrades: 1, memberSince: monthsAgo(2) }), NOW)).toBe(
      'newcomer',
    );
    expect(reputationLevel(facts({ completedTrades: 1, reviewCount: 1, ratingSum: 5 }), NOW)).toBe(
      'reliable',
    );
    expect(
      reputationLevel(
        facts({ completedTrades: 3, reviewCount: 3, ratingSum: 15, memberSince: monthsAgo(6) }),
        NOW,
      ),
    ).toBe('trusted');
    expect(
      reputationLevel(
        facts({ completedTrades: 12, reviewCount: 12, ratingSum: 59, memberSince: monthsAgo(12) }),
        NOW,
      ),
    ).toBe('exemplary');
  });

  it('las denuncias confirmadas restan y pueden bajar el nivel', () => {
    const good = facts({
      completedTrades: 12,
      reviewCount: 12,
      ratingSum: 59,
      memberSince: monthsAgo(12),
    });
    expect(reputationLevel({ ...good, confirmedReports: 1 }, NOW)).toBe('trusted');
    expect(reputationLevel({ ...good, confirmedReports: 4 }, NOW)).toBe('newcomer');
    expect(reputationScore({ ...good, confirmedReports: 10 }, NOW)).toBe(0);
  });
});
