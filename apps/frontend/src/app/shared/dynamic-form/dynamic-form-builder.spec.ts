import { TestBed } from '@angular/core/testing';
import type { CollectionType, FieldDefinition } from '@gestocolecciones/contracts';
import videogames from '../testing/videogames-type.json';
import { DynamicFormBuilder } from './dynamic-form-builder';
import { FieldTypeRegistry } from './field-type-registry';

const type = videogames as CollectionType;
const fieldsOf = (kind: string): FieldDefinition[] =>
  type.kinds.find((k) => k.kind === kind)?.fields ?? [];
const PS2 = '01940000-0000-7000-8000-000000000202';
const lookups = {
  platforms: [{ id: PS2, name: 'PlayStation 2' }],
  currency: 'EUR',
  literalLabels: false,
};

describe('DynamicFormBuilder', () => {
  let builder: DynamicFormBuilder;

  beforeEach(() => {
    builder = TestBed.inject(DynamicFormBuilder);
  });

  it('crea un control por campo del esquema real de juegos', () => {
    const form = builder.build(fieldsOf('game'));
    expect(Object.keys(form.controls)).toEqual(fieldsOf('game').map((f) => f.key));
  });

  it('marca como inválidos los obligatorios vacíos', () => {
    const form = builder.build(fieldsOf('game'));
    expect(form.valid).toBe(false);
    expect(form.controls['platform'].errors).toEqual({ required: true });
    expect(form.controls['format'].errors).toEqual({ required: true });
    expect(form.controls['edition'].errors).toBeNull();
    form.patchValue({ platform: PS2, format: 'physical' });
    expect(form.valid).toBe(true);
  });

  it('aplica las restricciones del esquema', () => {
    const form = builder.build(fieldsOf('game'));
    form.controls['barcode'].setValue('1'.repeat(33));
    expect(form.controls['barcode'].errors).toHaveProperty('maxlength');
    const hardware = builder.build(fieldsOf('hardware'));
    hardware.controls['includedItems'].setValue(
      Array.from({ length: 31 }, (_, i) => `x${String(i)}`).join('\n'),
    );
    expect(hardware.controls['includedItems'].errors).toHaveProperty('maxItems');
  });

  it('carga valores guardados y devuelve el formato de la API, sin vacíos al crear', () => {
    const stored = {
      platform: PS2,
      format: 'physical',
      edition: 'Platinum',
      hasManual: true,
      languages: ['es', 'en'],
    };
    const form = builder.build(fieldsOf('game'), stored, lookups);
    form.controls['edition'].setValue('  Platinum  ');
    expect(builder.value(fieldsOf('game'), form, 'create', lookups)).toEqual(stored);
  });

  it('en modo patch envía null para borrar lo que se vació', () => {
    const form = builder.build(fieldsOf('game'), {
      platform: PS2,
      format: 'physical',
      region: 'pal',
    });
    form.controls['region'].setValue(null);
    const value = builder.value(fieldsOf('game'), form, 'patch');
    expect(value).toMatchObject({ platform: PS2, format: 'physical', region: null, edition: null });
  });

  it('convierte listas de texto y dinero entre el control y la API', () => {
    const fields: FieldDefinition[] = [
      { key: 'items', labelKey: 'k', dataType: 'textList', required: false },
      { key: 'price', labelKey: 'k', dataType: 'money', required: false },
      { key: 'score', labelKey: 'k', dataType: 'rating', required: false },
      {
        key: 'size',
        labelKey: 'k',
        dataType: 'number',
        required: false,
        constraints: { integer: true, min: 1, max: 9 },
      },
      { key: 'web', labelKey: 'k', dataType: 'url', required: false },
    ];
    const form = builder.build(
      fields,
      {
        items: ['Mando', 'Cable'],
        price: { amountMinor: 1999, currency: 'EUR' },
      },
      lookups,
    );
    expect(form.controls['items'].value).toBe('Mando\nCable');
    expect(form.controls['price'].value).toBe(19.99);
    form.controls['items'].setValue('Mando\n\n  Caja ');
    form.controls['score'].setValue(0);
    expect(builder.value(fields, form, 'create', lookups)).toEqual({
      items: ['Mando', 'Caja'],
      price: { amountMinor: 1999, currency: 'EUR' },
    });
    form.controls['size'].setValue(2.5);
    expect(form.controls['size'].errors).toEqual({ integer: true });
    form.controls['size'].setValue(10);
    expect(form.controls['size'].errors).toHaveProperty('max');
    form.controls['web'].setValue('javascript:alert(1)');
    expect(form.controls['web'].errors).toEqual({ url: true });
  });

  it('el dinero respeta los decimales de cada moneda', () => {
    const fields: FieldDefinition[] = [
      { key: 'price', labelKey: 'k', dataType: 'money', required: true },
    ];
    const yen = { ...lookups, currency: 'JPY' };
    const form = builder.build(fields, { price: { amountMinor: 4500, currency: 'JPY' } }, yen);
    expect(form.controls['price'].value).toBe(4500);
    expect(builder.value(fields, form, 'create', yen)).toEqual({
      price: { amountMinor: 4500, currency: 'JPY' },
    });
  });

  it('falla de forma explícita con un tipo de dato sin componente', () => {
    expect(() => new FieldTypeRegistry([]).get('text')).toThrow(/sin componente/);
  });
});
