import { err, isErr, isOk, map, ok } from './result.js';

describe('Result', () => {
  it('ok envuelve un valor', () => {
    const result = ok(2);
    expect(isOk(result)).toBe(true);
    expect(isErr(result)).toBe(false);
    expect(map(result, (n) => n * 2)).toEqual(ok(4));
  });

  it('err no aplica map', () => {
    const result = err('boom');
    expect(isErr(result)).toBe(true);
    expect(map(result, (n: number) => n * 2)).toEqual(err('boom'));
  });
});
