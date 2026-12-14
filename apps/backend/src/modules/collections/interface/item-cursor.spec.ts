import { DomainException } from '../../../shared-kernel/interface/http/domain-exception.js';
import { decodeCursor, encodeCursor } from './item-cursor.js';

describe('cursor de ítems', () => {
  it('codifica y decodifica sin perder información, también con acentos', () => {
    const cursor = { value: 'pokémon rojo', id: '00000000-0000-7000-8000-0000000a0001' };
    const raw = encodeCursor(cursor);
    expect(raw).toMatch(/^[\w-]+$/);
    expect(decodeCursor(raw)).toEqual(cursor);
  });

  it.each([
    'no-es-base64-json',
    Buffer.from('{"a":1}').toString('base64url'),
    Buffer.from('["x","not-a-uuid"]').toString('base64url'),
  ])('rechaza un cursor manipulado (%s)', (raw) => {
    expect(() => decodeCursor(raw)).toThrow(DomainException);
  });
});
