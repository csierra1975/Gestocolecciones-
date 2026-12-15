import { CsvImportFormat, detectDelimiter } from './csv-import-format.js';

const format = new CsvImportFormat();
const bytes = (text: string) => new TextEncoder().encode(text);

describe('CsvImportFormat', () => {
  it('detecta el separador de la primera línea, fuera de comillas', () => {
    expect(detectDelimiter('title;platform\nIco;PS2')).toBe(';');
    expect(detectDelimiter('"a;b",c\n')).toBe(',');
    expect(detectDelimiter('title\tplatform')).toBe('\t');
    expect(detectDelimiter('title')).toBe(',');
  });

  it('lee CSV de Excel en español: BOM, punto y coma, comillas y líneas vacías', () => {
    const parsed = format.parse(
      bytes('﻿title;platform;notes\n"Ico";PS2;"con ; y ""comillas"""\n\nZelda;Switch\n'),
      10,
    );
    expect(parsed).toEqual({
      ok: true,
      value: {
        header: ['title', 'platform', 'notes'],
        records: [
          ['Ico', 'PS2', 'con ; y "comillas"'],
          ['Zelda', 'Switch'],
        ],
      },
    });
  });

  it('lee como mucho el número de filas de datos pedido', () => {
    const parsed = format.parse(bytes('title\na\nb\nc\nd\n'), 2);
    expect(parsed.ok && parsed.value.records).toEqual([['a'], ['b']]);
  });

  it('rechaza ficheros que no son UTF-8, vacíos o mal formados', () => {
    const issue = (input: Uint8Array) => {
      const parsed = format.parse(input, 10);
      return parsed.ok ? null : parsed.error.issues[0]?.code;
    };
    expect(issue(new Uint8Array([0x74, 0xff, 0xfe]))).toBe('invalid_encoding');
    expect(issue(bytes('\n\n'))).toBe('empty_file');
    expect(issue(bytes('title\n"sin cerrar\n'))).toBe('malformed_csv');
  });
});
