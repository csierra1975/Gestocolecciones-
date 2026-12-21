import { TestBed } from '@angular/core/testing';
import {
  CollectionViewPreferencesService,
  VIEW_PREFERENCES_KEY,
} from './collection-view.preferences';

const service = () => TestBed.inject(CollectionViewPreferencesService);

describe('CollectionViewPreferencesService', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('recuerda cada elección sin perder las demás', () => {
    expect(service().read()).toEqual({});
    service().save({ view: 'covers' });
    service().save({ sort: 'value', order: 'desc', group: 'status' });
    expect(service().read()).toEqual({
      view: 'covers',
      sort: 'value',
      order: 'desc',
      group: 'status',
    });
    service().save({ group: undefined });
    expect(service().read().group).toBeUndefined();
  });

  it('descarta lo que no reconoce y conserva lo que sí', () => {
    localStorage.setItem(
      VIEW_PREFERENCES_KEY,
      JSON.stringify({
        view: 'shelf',
        fields: ['value', 'x'],
        sort: 'title',
        order: 'desc',
        group: 1,
      }),
    );
    expect(service().read()).toEqual({ fields: ['value'] });
    for (const broken of ['{', 'null', '"cards"']) {
      localStorage.setItem(VIEW_PREFERENCES_KEY, broken);
      expect(service().read()).toEqual({});
    }
  });

  it('sin almacenamiento sigue funcionando, sin recordar', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    expect(() => {
      service().save({ view: 'cards' });
    }).not.toThrow();
    expect(service().read()).toEqual({});
  });
});
