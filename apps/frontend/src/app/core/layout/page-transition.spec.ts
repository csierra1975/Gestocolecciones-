import { pageDirection } from './page-transition';

describe('pageDirection', () => {
  const list = ['collections'];
  const detail = ['collections', 'a'];

  it('avanza al entrar en una pantalla y al cambiar de sección', () => {
    expect(pageDirection(list, detail, false)).toBe(1);
    expect(pageDirection(detail, ['board'], false)).toBe(1);
  });

  it('retrocede al subir, con enlace o con el botón «atrás»', () => {
    expect(pageDirection(detail, list, false)).toBe(-1);
    expect(pageDirection(['board'], detail, true)).toBe(-1);
  });

  it('avanza al ir adelante en el historial hacia una pantalla interior', () => {
    expect(pageDirection(list, detail, true)).toBe(1);
  });
});
