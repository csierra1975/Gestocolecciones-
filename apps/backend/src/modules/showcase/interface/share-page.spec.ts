import { sharePage } from './share-page.js';

const preview = (indexable: boolean) => ({
  card: {
    kind: 'collection' as const,
    title: 'x',
    subtitle: null,
    owner: null,
    itemCount: 1,
    tone: 'sun' as const,
  },
  title: 'Retro "<script>alert(1)</script>"',
  description: 'Clásicos & rarezas',
  indexable,
});

describe('sharePage', () => {
  const render = (indexable: boolean) =>
    sharePage({
      preview: preview(indexable),
      lang: 'es',
      shareUrl: 'https://gc.example/s/c/1?lang=es',
      cardUrl: 'https://gc.example/s/c/1/card.png?lang=es',
      appUrl: 'https://gc.example/c/1',
    });

  it('escapa los textos y no lleva scripts', () => {
    const html = render(true);
    expect(html).not.toContain('<script>');
    expect(html).toContain('Retro &quot;&lt;script&gt;alert(1)&lt;/script&gt;&quot;');
    expect(html).toContain('Clásicos &amp; rarezas');
  });

  it('lleva Open Graph, tarjeta grande de X y la redirección a la web', () => {
    const html = render(true);
    expect(html).toContain('<meta property="og:url" content="https://gc.example/s/c/1?lang=es">');
    expect(html).toContain(
      '<meta property="og:image" content="https://gc.example/s/c/1/card.png?lang=es">',
    );
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=https://gc.example/c/1">');
    expect(html).not.toContain('noindex');
  });

  it('lo compartido por enlace no se deja indexar', () => {
    expect(render(false)).toContain('<meta name="robots" content="noindex">');
  });
});
