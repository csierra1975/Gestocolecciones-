import { anExportItem } from '../testing/fake-export-source.js';
import { PS2_ID, videogamesSchema } from '../testing/fake-import-target.js';
import { planColumns, readRow } from './row-reader.js';
import { escapeFormula, RowWriter, unescapeFormula } from './row-writer.js';

describe('RowWriter', () => {
  const schema = videogamesSchema();
  const writer = new RowWriter(schema);
  const cellOf = (row: readonly string[], column: string) => row[writer.header.indexOf(column)];

  const fullItem = anExportItem({
    title: 'Ico',
    platformId: PS2_ID,
    status: 'owned',
    quantity: 2,
    conditionGrade: 'very_good',
    acquiredAt: '2024-05-01',
    purchasePrice: { amountMinor: 1995, currency: 'EUR' },
    purchasePlace: 'Rastro',
    description: 'Con caja',
    tags: ['favorito', 'ps2'],
    attributes: {
      platform: PS2_ID,
      barcode: '711719',
      format: 'physical',
      region: 'pal',
      hasManual: true,
      languages: ['es', 'en'],
    },
    customValues: {
      cf_value0001: { amountMinor: 3000, currency: 'USD' },
      cf_shelf0001: 'o_top00001',
    },
  });

  it('escribe las columnas de la plantilla con los formatos que lee la importación', () => {
    const row = writer.write(fullItem);
    expect(row).toHaveLength(writer.header.length);
    expect(cellOf(row, 'platform')).toBe('PlayStation 2');
    expect(cellOf(row, 'barcode')).toBe('711719');
    expect(cellOf(row, 'purchase_price')).toBe('19.95');
    expect(cellOf(row, 'purchase_currency')).toBe('EUR');
    expect(cellOf(row, 'tags')).toBe('favorito|ps2');
    expect(cellOf(row, 'hasManual')).toBe('true');
    expect(cellOf(row, 'languages')).toBe('es|en');
    expect(cellOf(row, 'cf.Tasación')).toBe('30.00 USD');
    expect(cellOf(row, 'cf.Balda')).toBe('Arriba');
    expect(cellOf(row, 'modded')).toBe('');
  });

  it('lo exportado se vuelve a importar igual (viaje de ida y vuelta)', () => {
    const plan = planColumns(writer.header, schema);
    const { values, issues } = readRow(writer.write(fullItem), plan, schema);
    expect(issues).toEqual([]);
    expect(values).toMatchObject({
      title: 'Ico',
      platformId: PS2_ID,
      barcode: '711719',
      kind: 'game',
      status: 'owned',
      quantity: 2,
      conditionGrade: 'very_good',
      acquiredAt: '2024-05-01',
      purchasePrice: { amountMinor: 1995, currency: 'EUR' },
      purchasePlace: 'Rastro',
      description: 'Con caja',
      tags: ['favorito', 'ps2'],
      attributes: fullItem.attributes,
      customValues: fullItem.customValues,
    });
  });

  it('protege de fórmulas sin romper los números negativos', () => {
    expect(escapeFormula('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
    expect(escapeFormula('+34 600')).toBe("'+34 600");
    expect(escapeFormula('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeFormula('\tx')).toBe("'\tx");
    expect(escapeFormula('-12.5')).toBe('-12.5');
    expect(escapeFormula('Ico')).toBe('Ico');
    expect(unescapeFormula("'=1+1")).toBe('=1+1');
    expect(unescapeFormula("'hola")).toBe("'hola");

    const row = writer.write(anExportItem({ title: '=1+1', description: '-a' }));
    expect(cellOf(row, 'title')).toBe("'=1+1");
    const read = readRow(row, planColumns(writer.header, schema), schema);
    expect(read.values.title).toBe('=1+1');
    expect(read.values.description).toBe('-a');
  });

  it('deja vacías las celdas sin valor y los valores con otra forma', () => {
    const row = writer.write(
      anExportItem({ attributes: { languages: 'es' }, customValues: { cf_value0001: 5 } }),
    );
    expect(cellOf(row, 'languages')).toBe('');
    expect(cellOf(row, 'cf.Tasación')).toBe('');
    expect(cellOf(row, 'purchase_price')).toBe('');
    expect(cellOf(row, 'platform')).toBe('');
  });
});
