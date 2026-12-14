import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok } from '../../../shared-kernel/domain/result.js';
import { VIDEOGAMES_TYPE } from '../domain/definitions/videogames.js';
import { TypeRegistry } from '../domain/type-registry.js';
import { GetCollectionType } from './get-collection-type.use-case.js';
import { ListCollectionTypes } from './list-collection-types.use-case.js';
import type { AttributesValidator } from './ports/attributes-validator.js';
import { ValidateItemAttributes } from './validate-item-attributes.use-case.js';

const registry = new TypeRegistry().register(VIDEOGAMES_TYPE);

/** Validador de pega: acepta objetos y rechaza el resto con un error en `platform`. */
const fakeValidator: AttributesValidator = {
  validate: (_fields, values) =>
    typeof values === 'object' && values !== null
      ? ok(values as Record<string, unknown>)
      : err(
          new ValidationError([
            { path: 'platform', code: 'invalid_type' },
            { path: '', code: 'x' },
          ]),
        ),
};

describe('casos de uso de type-system', () => {
  it('lista los tipos registrados', () => {
    expect(new ListCollectionTypes(registry).execute()).toEqual([VIDEOGAMES_TYPE]);
  });

  it('devuelve un tipo o NotFound', () => {
    const get = new GetCollectionType(registry);
    expect(get.execute({ typeId: 'videogames' })).toEqual(ok(VIDEOGAMES_TYPE));
    const missing = get.execute({ typeId: 'movies' });
    expect(!missing.ok && missing.error.code).toBe('collection_type_not_found');
  });

  describe('ValidateItemAttributes', () => {
    const validate = new ValidateItemAttributes(registry, fakeValidator);

    it('rechaza un tipo desconocido', () => {
      const result = validate.execute({ typeId: 'movies', kind: 'game', attributes: {} });
      expect(!result.ok && result.error.issues).toEqual([
        { path: 'typeId', code: 'unknown_collection_type' },
      ]);
    });

    it('rechaza una clase que no pertenece al tipo', () => {
      const result = validate.execute({ typeId: 'videogames', kind: 'book', attributes: {} });
      expect(!result.ok && result.error.issues).toEqual([
        { path: 'kind', code: 'unknown_item_kind' },
      ]);
    });

    it('prefija con attributes las rutas de los errores del validador', () => {
      const result = validate.execute({ typeId: 'videogames', kind: 'game', attributes: 'x' });
      expect(!result.ok && result.error.issues.map((i) => i.path)).toEqual([
        'attributes.platform',
        'attributes',
      ]);
    });

    it('devuelve los valores validados', () => {
      const result = validate.execute({ typeId: 'videogames', kind: 'game', attributes: { a: 1 } });
      expect(result.ok && result.value.attributes).toEqual({ a: 1 });
      expect(result.ok && result.value.kind.kind).toBe('game');
    });
  });
});
