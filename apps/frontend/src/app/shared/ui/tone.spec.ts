import { TONES, toneClass, toneFor } from './tone';

describe('toneFor', () => {
  it('da siempre el mismo tono para el mismo id y reparte los ids entre los tonos', () => {
    const ids = Array.from(
      { length: 60 },
      (_, i) => `0194a000-0000-7000-8000-${String(i).padStart(12, '0')}`,
    );
    expect(toneFor(ids[0] ?? '')).toBe(toneFor(ids[0] ?? ''));
    expect(new Set(ids.map(toneFor)).size).toBe(TONES.length);
  });

  it('compone las clases del tono', () => {
    expect(toneClass('mint')).toBe('tone tone--mint');
  });
});
