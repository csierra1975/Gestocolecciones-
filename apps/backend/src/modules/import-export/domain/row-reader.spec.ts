import { PS2_ID, videogamesSchema } from '../testing/fake-import-target.js';
import { columnsOf } from './import-schema.js';
import { normalizeBarcode, planColumns, readRow } from './row-reader.js';

const schema = videogamesSchema();

function read(header: string[], record: string[]) {
  return readRow(record, planColumns(header, schema), schema);
}

describe('lectura de filas', () => {
  it('reconoce columnas base, alias en español, campos del tipo y propios', () => {
    const plan = planColumns(
      ['Título', 'Plataforma', 'region', 'cf.Tasación', 'cf.cf_shelf0001', 'Otra', 'title'],
      schema,
    );
    expect(plan.targets.map((t) => t && (t.kind === 'base' ? t.column : t.field.key))).toEqual([
      'title',
      'platform',
      'region',
      'cf_value0001',
      'cf_shelf0001',
      null,
      null,
    ]);
    expect(plan.ignored).toEqual(['Otra']);
    expect(plan.duplicated).toEqual(['title']);
  });

  it('convierte los valores y aplica los de por defecto de la clase', () => {
    const { values, issues } = read(
      [
        'title',
        'platform',
        'barcode',
        'quantity',
        'purchase_price',
        'acquired_at',
        'hasManual',
        'languages',
        'cf.Tasación',
        'cf.Balda',
        'tags',
        'status',
        'condition',
      ],
      [
        'Ico',
        'PS2',
        '711719 - 123',
        '2',
        '19,95',
        '07/03/2024',
        'sí',
        'es|en',
        '90',
        'arriba',
        'retro|favoritos',
        'Owned',
        'good',
      ],
    );
    expect(issues).toEqual([]);
    expect(values).toEqual({
      title: 'Ico',
      barcode: '711719123',
      platformText: 'PS2',
      platformId: PS2_ID,
      kind: 'game',
      status: 'owned',
      quantity: 2,
      conditionGrade: 'good',
      acquiredAt: '2024-03-07',
      purchasePrice: { amountMinor: 1995, currency: 'EUR' },
      tags: ['retro', 'favoritos'],
      attributes: {
        format: 'physical',
        platform: PS2_ID,
        barcode: '711719123',
        hasManual: true,
        languages: ['es', 'en'],
      },
      customValues: {
        cf_value0001: { amountMinor: 9000, currency: 'EUR' },
        cf_shelf0001: 'o_top00001',
      },
    });
  });

  it('señala por columna lo que no se entiende sin detener el resto', () => {
    const { values, issues } = read(
      ['title', 'platform', 'kind', 'quantity', 'region', 'status', 'condition'],
      ['Ico', 'Dreamcast', 'hardware', 'dos', 'europa', 'perdido', 'regular'],
    );
    expect(values.kind).toBe('hardware');
    expect(issues).toEqual([
      { path: 'platform', code: 'unknown_platform' },
      { path: 'region', code: 'invalid_value' },
      { path: 'status', code: 'invalid_value' },
      { path: 'quantity', code: 'invalid_value' },
      { path: 'condition', code: 'invalid_value' },
    ]);
  });

  it('exige título o código de barras e ignora campos de otra clase', () => {
    expect(read(['title', 'platform'], ['', 'PS2']).issues).toEqual([
      { path: 'title', code: 'required' },
    ]);
    const hardware = read(
      ['title', 'kind', 'hasManual', 'modded'],
      ['PS2 Slim', 'hardware', 'sí', 'no'],
    );
    expect(hardware.values.attributes).toEqual({ modded: false });
  });

  it('las columnas de la plantilla se leen igual (viaje de ida y vuelta)', () => {
    const columns = columnsOf(schema);
    expect(columns.slice(0, 3)).toEqual(['title', 'barcode', 'platform']);
    expect(columns).toContain('cf.Tasación');
    const plan = planColumns(columns, schema);
    expect(plan.ignored).toEqual([]);
    expect(plan.duplicated).toEqual([]);
  });

  it('normaliza los códigos de barras', () => {
    expect(normalizeBarcode(' 8 711719-123456 ')).toBe('8711719123456');
  });
});
