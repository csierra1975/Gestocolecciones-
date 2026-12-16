import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryBarcodeIndex } from '../testing/in-memory-barcode-index.js';
import { ConfirmBarcode, LookupBarcode } from './barcode-use-cases.js';

const CODE = '4006381333931';
const PLATFORM = '00000000-0000-7000-8000-0000000000b1';

function fixture() {
  const index = new InMemoryBarcodeIndex();
  return {
    lookup: new LookupBarcode(index),
    confirm: new ConfirmBarcode(index, new FixedClock()),
  };
}

const ico = { barcode: CODE, provider: 'igdb', externalId: '1001', title: '  Ico  ' };

describe('barcodes', () => {
  it('un código sin identificar no existe, y uno mal formado se rechaza', async () => {
    const f = fixture();
    const unknown = await f.lookup.execute({ barcode: CODE });
    expect(!unknown.ok && unknown.error.code).toBe('barcode_not_found');
    const bad = await f.lookup.execute({ barcode: '4006381333932' });
    expect(!bad.ok && bad.error.code).toBe('validation_failed');
  });

  it('al confirmar un código, la consulta lo devuelve', async () => {
    const f = fixture();
    const confirmed = await f.confirm.execute({ ...ico, platformId: PLATFORM });
    expect(confirmed.ok && confirmed.value).toEqual({
      barcode: CODE,
      provider: 'igdb',
      externalId: '1001',
      title: 'Ico',
      platformId: PLATFORM,
    });
    const found = await f.lookup.execute({ barcode: CODE });
    expect(found.ok && found.value.externalId).toBe('1001');
  });

  it('la última confirmación manda', async () => {
    const f = fixture();
    await f.confirm.execute(ico);
    await f.confirm.execute({ ...ico, externalId: '2002', title: 'Ico (PAL)' });
    const found = await f.lookup.execute({ barcode: CODE });
    expect(found.ok && [found.value.externalId, found.value.platformId]).toEqual(['2002', null]);
  });

  it('rechaza códigos falsos, claves raras y títulos vacíos o largos', async () => {
    const f = fixture();
    const paths = async (over: object) => {
      const r = await f.confirm.execute({ ...ico, ...over });
      return r.ok ? [] : r.error.issues.map((i) => i.path);
    };
    expect(await paths({ barcode: '1234567890123' })).toEqual(['barcode']);
    expect(await paths({ provider: 'ig db' })).toEqual(['provider']);
    expect(await paths({ externalId: '' })).toEqual(['externalId']);
    expect(await paths({ title: '   ' })).toEqual(['title']);
    expect(await paths({ title: 'a'.repeat(201) })).toEqual(['title']);
  });
});
