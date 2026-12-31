import { guideForUrl } from './guide-for-url';
import { GUIDES } from './guides';

describe('guideForUrl', () => {
  it.each([
    ['/collections', 'create-collection'],
    ['/collections/abc', 'add-item'],
    ['/collections/abc/items/new', 'add-item'],
    ['/collections/abc/items/i1', 'item-actions'],
    ['/collections/abc/import', 'import-csv'],
    ['/c/abc/items/i1', 'trade'],
    ['/board?type=sell', 'board-ad'],
    ['/account/security', 'security'],
  ])('en %s explica %s', (url, id) => {
    expect(guideForUrl(url)).toBe(id);
    expect(GUIDES.some((guide) => guide.id === id)).toBe(true);
  });

  it('no ofrece ayuda donde no hay nada que explicar', () => {
    expect(guideForUrl('/')).toBeNull();
    expect(guideForUrl('/auth/login')).toBeNull();
    expect(guideForUrl('/guide')).toBeNull();
  });
});
