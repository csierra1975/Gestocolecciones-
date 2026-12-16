import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../../shared-kernel/testing/in-memory-rate-limiter.js';
import { InMemoryBarcodeIndex } from '../testing/in-memory-barcode-index.js';
import { CONFIRMATIONS_PER_HOUR, ConfirmBarcode, LookupBarcode } from './barcode-use-cases.js';

const CODE = '4006381333931';
const PLATFORM = '00000000-0000-7000-8000-0000000000b1';

function fixture() {
  const index = new InMemoryBarcodeIndex();
  const clock = new FixedClock();
  return {
    lookup: new LookupBarcode(index),
    confirm: new ConfirmBarcode(index, new InMemoryRateLimiter(clock), clock),
  };
}

const ico = { userId: 'u1', barcode: CODE, provider: 'igdb', externalId: '1001', title: '  Ico  ' };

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

  it('la primera confirmación se conserva: otra ficha para el mismo código es un conflicto', async () => {
    const f = fixture();
    await f.confirm.execute({ ...ico, platformId: PLATFORM });
    const other = await f.confirm.execute({
      ...ico,
      userId: 'u2',
      externalId: '2002',
      title: 'Ico (PAL)',
    });
    expect(!other.ok && other.error.code).toBe('barcode_already_mapped');
    const found = await f.lookup.execute({ barcode: CODE });
    expect(found.ok && [found.value.externalId, found.value.platformId]).toEqual([
      '1001',
      PLATFORM,
    ]);
  });

  it('confirmar otra vez la misma ficha no cambia nada y responde lo guardado', async () => {
    const f = fixture();
    await f.confirm.execute({ ...ico, platformId: PLATFORM });
    const again = await f.confirm.execute({ ...ico, userId: 'u2' });
    expect(again.ok && [again.value.externalId, again.value.platformId]).toEqual([
      '1001',
      PLATFORM,
    ]);
  });

  it('limita las confirmaciones por persona', async () => {
    const f = fixture();
    for (let i = 0; i < CONFIRMATIONS_PER_HOUR; i++) {
      expect((await f.confirm.execute(ico)).ok).toBe(true);
    }
    const blocked = await f.confirm.execute(ico);
    expect(!blocked.ok && blocked.error.code).toBe('too_many_requests');
    expect((await f.confirm.execute({ ...ico, userId: 'u2' })).ok).toBe(true);
  });

  it('rechaza códigos falsos, claves raras y títulos vacíos o largos', async () => {
    const f = fixture();
    const paths = async (over: object) => {
      const r = await f.confirm.execute({ ...ico, ...over });
      return r.ok || r.error.kind !== 'validation' ? [] : r.error.issues.map((i) => i.path);
    };
    expect(await paths({ barcode: '1234567890123' })).toEqual(['barcode']);
    expect(await paths({ provider: 'ig db' })).toEqual(['provider']);
    expect(await paths({ externalId: '' })).toEqual(['externalId']);
    expect(await paths({ title: '   ' })).toEqual(['title']);
    expect(await paths({ title: 'a'.repeat(201) })).toEqual(['title']);
  });
});
