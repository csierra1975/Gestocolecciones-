import { PlatformMatcher } from './platform-matcher.js';

const matcher = new PlatformMatcher([
  { id: 'ps2', slug: 'ps2', name: 'PlayStation 2', manufacturer: 'Sony' },
  { id: 'md', slug: 'mega-drive', name: 'Mega Drive', manufacturer: 'Sega' },
  { id: 'x360', slug: 'xbox-360', name: 'Xbox 360', manufacturer: 'Microsoft' },
]);

describe('PlatformMatcher', () => {
  it('reconoce el nombre, el slug, el fabricante y las abreviaturas habituales', () => {
    for (const text of ['PS2', 'ps 2', 'PlayStation 2', 'playstation2', 'Sony PlayStation 2']) {
      expect(matcher.find(text)).toBe('ps2');
    }
    for (const text of ['Megadrive', 'Genesis', 'SEGA Mega Drive']) {
      expect(matcher.find(text)).toBe('md');
    }
    expect(matcher.find('X360')).toBe('x360');
    expect(matcher.find('Dreamcast')).toBeNull();
  });
});
