import { ACHIEVEMENT_CODES } from '@gestocolecciones/contracts';
import { ACHIEVEMENT_RULES, ThresholdRule } from './achievement-rules.js';
import { Achievement } from './achievement.js';

describe('reglas de logros', () => {
  it('hay exactamente una regla por cada código de logro', () => {
    expect(ACHIEVEMENT_RULES.map((r) => r.code)).toEqual([...ACHIEVEMENT_CODES]);
  });

  it('una regla de mínimo se cumple al llegar a él', () => {
    const rule = new ThresholdRule('catalog_100', 'cataloguedItems', 100, ['ItemAdded']);
    expect(rule.isMetBy(99)).toBe(false);
    expect(rule.isMetBy(100)).toBe(true);
    expect(rule.isMetBy(250)).toBe(true);
  });

  it('cada regla se despierta con algún evento', () => {
    for (const rule of ACHIEVEMENT_RULES) expect(rule.triggers.length).toBeGreaterThan(0);
  });
});

describe('logro', () => {
  it('nace visible y se puede ocultar y volver a enseñar', () => {
    const now = new Date('2026-06-01T10:00:00.000Z');
    const earned = Achievement.earn({ userId: 'u', code: 'first_item', now });
    expect(earned.toProps()).toEqual({
      userId: 'u',
      code: 'first_item',
      earnedAt: now,
      hidden: false,
    });
    expect(earned.withHidden(true).isPublic).toBe(false);
    expect(earned.withHidden(true).withHidden(false).isPublic).toBe(true);
  });
});
