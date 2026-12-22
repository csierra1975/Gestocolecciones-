import type { NewsItemRecord, NewsRepository } from '../application/ports/news-repository.js';
import { NewsSource } from '../domain/news-source.js';

const T0 = new Date('2026-06-01T10:00:00.000Z');
let counter = 0;
const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export const aSource = (url = `https://example.com/feed-${String(++counter)}.xml`): NewsSource => {
  const created = NewsSource.register({
    id: uuid(1000 + counter),
    name: 'Prensa',
    url,
    now: T0,
  });
  if (!created.ok) throw new Error('setup');
  return created.value;
};

export const anItem = (
  sourceId: string,
  overrides: Partial<NewsItemRecord> = {},
): NewsItemRecord => ({
  id: uuid(2000 + ++counter),
  sourceId,
  guid: `guid-${String(counter)}`,
  title: 'Noticia',
  summary: 'Resumen',
  url: 'https://example.com/n',
  author: 'Ana',
  publishedAt: T0,
  fetchedAt: T0,
  ...overrides,
});

/** Contrato de NewsRepository, para el fake y el adaptador de PostgreSQL. */
export function newsRepositoryContract(name: string, setup: () => Promise<NewsRepository>) {
  describe(`NewsRepository (${name})`, () => {
    let repo: NewsRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda una fuente y la encuentra por id y por URL', async () => {
      const source = aSource();
      await repo.insertSource(source);
      expect((await repo.findSource(source.id))?.toProps()).toEqual(source.toProps());
      expect((await repo.findSourceByUrl(source.url))?.id).toBe(source.id);
      expect(await repo.findSource(uuid(9999))).toBeNull();
      expect(await repo.findSourceByUrl('https://otra.example.com/x')).toBeNull();
    });

    it('lista las fuentes en orden de alta', async () => {
      const a = aSource();
      const b = aSource();
      await repo.insertSource(b);
      await repo.insertSource(a);
      expect((await repo.listSources()).map((s) => s.id)).toEqual([a.id, b.id].sort());
    });

    it('actualiza el estado de la última descarga', async () => {
      const source = aSource();
      await repo.insertSource(source);
      await repo.updateSource(source.failed('feed_timeout'));
      expect((await repo.findSource(source.id))?.toProps()).toMatchObject({
        lastError: 'feed_timeout',
        consecutiveFailures: 1,
      });
      await repo.updateSource(source.succeeded(T0));
      expect((await repo.findSource(source.id))?.toProps()).toMatchObject({
        lastError: null,
        consecutiveFailures: 0,
        lastFetchedAt: T0,
      });
    });

    it('guarda noticias nuevas e ignora las ya conocidas por fuente y guid', async () => {
      const source = aSource();
      await repo.insertSource(source);
      const first = anItem(source.id, { guid: 'g1' });
      expect(await repo.insertItems([first, anItem(source.id, { guid: 'g2' })])).toBe(2);
      expect(await repo.insertItems([anItem(source.id, { guid: 'g1' })])).toBe(0);
      expect(await repo.insertItems([])).toBe(0);
      const other = aSource();
      await repo.insertSource(other);
      expect(await repo.insertItems([anItem(other.id, { guid: 'g1' })])).toBe(1);
    });

    it('pagina de la más reciente a la más antigua, con filtro por fuente', async () => {
      const a = aSource();
      const b = aSource();
      await repo.insertSource(a);
      await repo.insertSource(b);
      const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);
      await repo.insertItems([
        anItem(a.id, { title: 'A1', publishedAt: at(1) }),
        anItem(b.id, { title: 'B2', publishedAt: at(2) }),
        anItem(a.id, { title: 'A3', publishedAt: at(3) }),
      ]);
      const first = await repo.pageItems({}, 2);
      expect(first.items.map((i) => i.title)).toEqual(['A3', 'B2']);
      expect(first.items[1]?.sourceName).toBe('Prensa');
      expect(first.next).not.toBeNull();
      const second = await repo.pageItems({}, 2, first.next ?? undefined);
      expect(second.items.map((i) => i.title)).toEqual(['A1']);
      expect(second.next).toBeNull();
      const onlyA = await repo.pageItems({ sourceId: a.id }, 10);
      expect(onlyA.items.map((i) => i.title)).toEqual(['A3', 'A1']);
    });

    it('borrar la fuente borra sus noticias', async () => {
      const source = aSource();
      await repo.insertSource(source);
      await repo.insertItems([anItem(source.id)]);
      expect(await repo.deleteSource(source.id)).toBe(true);
      expect(await repo.deleteSource(source.id)).toBe(false);
      expect((await repo.pageItems({}, 10)).items).toEqual([]);
    });

    it('poda las noticias anteriores a una fecha', async () => {
      const source = aSource();
      await repo.insertSource(source);
      await repo.insertItems([
        anItem(source.id, { publishedAt: new Date('2026-01-01T00:00:00.000Z') }),
        anItem(source.id, { publishedAt: T0 }),
      ]);
      expect(await repo.pruneItems(new Date('2026-03-01T00:00:00.000Z'))).toBe(1);
      expect((await repo.pageItems({}, 10)).items).toHaveLength(1);
    });
  });
}
