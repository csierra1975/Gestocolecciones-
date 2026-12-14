import { describe, expect, it } from 'vitest';
import { findKind } from '../domain/collection-type-definition.js';
import { VIDEOGAMES_TYPE } from '../domain/definitions/videogames.js';
import type { FieldDefinition } from '../domain/field-definition.js';
import { FieldTypeRegistry } from './field-type-strategies.js';
import { ZodAttributesValidator } from './zod-attributes-validator.js';

const PLATFORM_ID = '0193b6f0-0000-7000-8000-000000000001';
const validator = new ZodAttributesValidator();
const gameFields = findKind(VIDEOGAMES_TYPE, 'game')?.fields ?? [];

const def = (
  dataType: FieldDefinition['dataType'],
  extra: Partial<FieldDefinition> = {},
): FieldDefinition[] => [{ key: 'value', labelKey: 'k', dataType, required: true, ...extra }];

const accepts = (fields: FieldDefinition[], value: unknown): boolean =>
  validator.validate(fields, { value }).ok;

const issuesOf = (fields: readonly FieldDefinition[], values: unknown) => {
  const result = validator.validate(fields, values);
  return result.ok ? [] : result.error.issues.map(({ path, code }) => ({ path, code }));
};

describe('ZodAttributesValidator con el tipo Videojuegos', () => {
  it('acepta un juego válido y normaliza los textos', () => {
    const result = validator.validate(gameFields, {
      platform: PLATFORM_ID,
      format: 'physical',
      region: 'pal',
      edition: '  Platinum ',
      hasManual: true,
      languages: ['es', 'en'],
    });
    expect(result.ok && result.value).toEqual({
      platform: PLATFORM_ID,
      format: 'physical',
      region: 'pal',
      edition: 'Platinum',
      hasManual: true,
      languages: ['es', 'en'],
    });
  });

  it('exige los campos obligatorios', () => {
    expect(issuesOf(gameFields, {})).toEqual([
      { path: 'platform', code: 'required' },
      { path: 'format', code: 'required' },
    ]);
  });

  it('rechaza campos desconocidos y valores fuera de las opciones', () => {
    expect(
      issuesOf(gameFields, { platform: PLATFORM_ID, format: 'cloud', price: 3, other: 1 }),
    ).toEqual([
      { path: 'format', code: 'invalid_value' },
      { path: 'price', code: 'unknown_field' },
      { path: 'other', code: 'unknown_field' },
    ]);
  });

  it('rechaza algo que no es un objeto', () => {
    expect(issuesOf(gameFields, 'x')).toEqual([{ path: '', code: 'invalid_type' }]);
  });

  it('reutiliza el esquema construido para la misma lista de campos', () => {
    expect(validator.schemaFor(gameFields)).toBe(validator.schemaFor(gameFields));
  });
});

describe('estrategias de tipo de dato', () => {
  it.each<[FieldDefinition['dataType'], Partial<FieldDefinition>, unknown, unknown]>([
    ['text', {}, 'Hola', ''],
    ['text', { constraints: { maxLength: 3 } }, 'abc', 'abcd'],
    ['longText', {}, 'x'.repeat(5000), 'x'.repeat(10_001)],
    ['number', { constraints: { integer: true, min: 0, max: 10 } }, 7, 7.5],
    ['number', { constraints: { min: 0 } }, 0.5, -1],
    ['money', {}, { amountMinor: 1999, currency: 'EUR' }, { amountMinor: 19.99, currency: 'EUR' }],
    ['money', {}, { amountMinor: 0, currency: 'JPY' }, { amountMinor: 1, currency: 'eur' }],
    ['date', {}, '2024-02-29', '2024-02-30'],
    ['boolean', {}, false, 'true'],
    ['select', { options: [{ value: 'a', labelKey: 'a' }] }, 'a', 'b'],
    [
      'multiselect',
      {
        options: [
          { value: 'a', labelKey: 'a' },
          { value: 'b', labelKey: 'b' },
        ],
      },
      ['a', 'b'],
      ['a', 'a'],
    ],
    ['url', {}, 'https://example.org/x', 'javascript:alert(1)'],
    ['rating', {}, 5, 6],
    ['platform', {}, PLATFORM_ID, 'ps2'],
    ['textList', { constraints: { maxItems: 2 } }, ['Mando', 'Cable'], ['a', 'b', 'c']],
  ])('%s %j acepta %j y rechaza %j', (dataType, extra, valid, invalid) => {
    const fields = def(dataType, extra);
    expect(accepts(fields, valid)).toBe(true);
    expect(accepts(fields, invalid)).toBe(false);
  });

  it('un campo opcional puede omitirse pero no ser null', () => {
    const fields = def('text', { required: false });
    expect(validator.validate(fields, {}).ok).toBe(true);
    expect(accepts(fields, null)).toBe(false);
  });

  it('falla al arrancar si un tipo de dato no tiene estrategia', () => {
    expect(() => new FieldTypeRegistry([]).get('text')).toThrow(/sin estrategia/);
  });

  it('falla si un select no tiene opciones', () => {
    expect(() => validator.validate(def('select'), { value: 'a' })).toThrow(/no tiene opciones/);
  });
});
