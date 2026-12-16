import type { ShareCardRenderer } from '../application/share.use-cases.js';
import type { ShareCard } from '../domain/share-card.js';
import { CachingShareCardRenderer } from './caching-share-card-renderer.js';

const card = (title: string): ShareCard => ({
  kind: 'collection',
  title,
  subtitle: null,
  owner: '@ada',
  itemCount: 3,
  tone: 'sun',
});

describe('CachingShareCardRenderer', () => {
  const setup = (capacity = 2) => {
    const calls: string[] = [];
    const inner: ShareCardRenderer = {
      render: (c, lang) => {
        calls.push(`${c.title}/${lang}`);
        return Promise.resolve(new Uint8Array([calls.length]));
      },
    };
    return { calls, renderer: new CachingShareCardRenderer(inner, capacity) };
  };

  it('reutiliza la tarjeta mientras no cambia su contenido', async () => {
    const { calls, renderer } = setup();
    await renderer.render(card('Retro'), 'es');
    await renderer.render(card('Retro'), 'es');
    expect(calls).toEqual(['Retro/es']);
    await renderer.render(card('Retro'), 'en');
    await renderer.render({ ...card('Retro'), itemCount: 4 }, 'es');
    expect(calls).toHaveLength(3);
  });

  it('descarta lo que lleva más tiempo sin pedirse', async () => {
    const { calls, renderer } = setup(2);
    await renderer.render(card('A'), 'es');
    await renderer.render(card('B'), 'es');
    await renderer.render(card('A'), 'es');
    await renderer.render(card('C'), 'es');
    await renderer.render(card('A'), 'es');
    expect(calls).toEqual(['A/es', 'B/es', 'C/es']);
    await renderer.render(card('B'), 'es');
    expect(calls).toEqual(['A/es', 'B/es', 'C/es', 'B/es']);
  });
});
