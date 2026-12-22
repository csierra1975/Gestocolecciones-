import type { Collection } from '../../collections/index.js';
import { createTypeRegistry } from '../../type-system/index.js';
import { schemaOf } from './import-schema-builder.js';

describe('schemaOf', () => {
  const collection = { currency: 'EUR', customFields: [] } as unknown as Collection;

  it.each([
    ['videogames', ['sealed', 'for_parts']],
    ['magic_cards', ['mint', 'near_mint']],
  ])('admite la escala de estado de %s', (typeId, grades) => {
    const type = createTypeRegistry().find(typeId);
    if (!type) throw new Error('setup');
    const { conditionGrades } = schemaOf(type, collection, []);
    expect(conditionGrades).toEqual(expect.arrayContaining(grades));
    expect(conditionGrades).toEqual(type.kinds[0]?.condition.grades ?? conditionGrades);
  });
});
