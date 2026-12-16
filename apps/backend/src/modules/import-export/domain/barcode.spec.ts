import { describe, expect, it } from 'vitest';
import { isValidBarcode } from './barcode.js';

describe('isValidBarcode', () => {
  it('acepta EAN-13, UPC-A, EAN-8 y GTIN-14 con su dígito de control', () => {
    expect(isValidBarcode('4006381333931')).toBe(true);
    expect(isValidBarcode('036000291452')).toBe(true);
    expect(isValidBarcode('96385074')).toBe(true);
    expect(isValidBarcode('10012345678902')).toBe(true);
  });

  it('rechaza dígito de control erróneo, longitud rara y caracteres que no son dígitos', () => {
    expect(isValidBarcode('4006381333932')).toBe(false);
    expect(isValidBarcode('400638133393')).toBe(false);
    expect(isValidBarcode('')).toBe(false);
    expect(isValidBarcode('40063813339a1')).toBe(false);
    expect(isValidBarcode('4006381333 31')).toBe(false);
  });
});
