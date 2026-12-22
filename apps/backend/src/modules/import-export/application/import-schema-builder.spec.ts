import { aCollection } from '../../collections/testing/collection.builder.js';
import { CARD_GRADES } from '../../type-system/domain/condition-scales.js';
import { createTypeRegistry } from '../../type-system/type-system.module.js';
import { STANDARD_GRADES } from '../../type-system/index.js';
import { schemaOf } from './import-schema-builder.js';

describe('schemaOf', () => {
  it.each([
    ['videogames', STANDARD_GRADES],
    ['magic_cards', CARD_GRADES],
  ])('admite la escala de estado de %s', (typeId, grades) => {
    const type = createTypeRegistry().find(typeId);
    if (!type) throw new Error('setup');
    const schema = schemaOf(type, aCollection().ofType(typeId).build(), []);
    expect(schema.conditionGrades).toEqual(grades);
  });
});
