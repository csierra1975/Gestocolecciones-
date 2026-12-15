import { Money } from '../../../shared-kernel/domain/money.js';
import { aCollection } from '../testing/collection.builder.js';
import { anItem } from '../testing/item.builder.js';
import { publicCustomFields, sharedItemView } from './shared-view.js';

const collection = aCollection()
  .withCustomFields([
    { key: 'cf_hours001', label: 'Horas', dataType: 'number', required: false, public: true },
    { key: 'cf_value001', label: 'Valor', dataType: 'money', required: false, public: false },
  ])
  .build();

const price = Money.of(4500, 'EUR');
if (!price.ok) throw new Error('fixture');

describe('sharedItemView', () => {
  it('solo enseña los campos de la lista blanca y nunca los datos de compra', () => {
    const item = anItem()
      .with({
        acquiredAt: '2026-01-02',
        purchasePrice: price.value,
        purchasePlace: 'Tienda del barrio',
        attributes: { platform: 'ps2', serialCode: 'SLES-50001', region: 'pal' },
        customValues: { cf_hours001: 40, cf_value001: { amountMinor: 9000, currency: 'EUR' } },
      })
      .build();

    const view = sharedItemView(item, collection, (kind) =>
      kind === 'game' ? new Set(['platform', 'region']) : new Set(),
    );

    expect(view.attributes).toEqual({ platform: 'ps2', region: 'pal' });
    expect(view.customValues).toEqual({ cf_hours001: 40 });
    expect(Object.keys(view).sort()).toEqual(
      [
        'id',
        'collectionId',
        'kind',
        'title',
        'description',
        'status',
        'quantity',
        'condition',
        'tags',
        'attributes',
        'customValues',
        'platformId',
        'catalogEntryId',
        'createdAt',
      ].sort(),
    );
  });

  it('una clase desconocida no enseña ningún campo específico', () => {
    const view = sharedItemView(anItem().build(), collection, () => new Set());
    expect(view.attributes).toEqual({});
  });
});

describe('publicCustomFields', () => {
  it('devuelve solo los campos propios públicos', () => {
    expect(publicCustomFields(collection).map((f) => f.key)).toEqual(['cf_hours001']);
  });
});
