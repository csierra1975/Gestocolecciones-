import { linkHost, linkify } from './linkify';

describe('linkify', () => {
  it('separa texto y enlaces y deja fuera la puntuación final', () => {
    expect(linkify('Mira https://ejemplo.es/a?b=1, y (http://otro.com).')).toEqual([
      { type: 'text', text: 'Mira ' },
      { type: 'link', text: 'https://ejemplo.es/a?b=1', url: 'https://ejemplo.es/a?b=1' },
      { type: 'text', text: ', y (' },
      { type: 'link', text: 'http://otro.com', url: 'http://otro.com' },
      { type: 'text', text: ').' },
    ]);
  });

  it('un texto sin enlaces es un solo trozo y otros esquemas no se enlazan', () => {
    expect(linkify('hola')).toEqual([{ type: 'text', text: 'hola' }]);
    expect(linkify('ftp://x.es javascript:alert(1)')).toEqual([
      { type: 'text', text: 'ftp://x.es javascript:alert(1)' },
    ]);
    expect(linkify('')).toEqual([]);
  });

  it('muestra el dominio', () => {
    expect(linkHost('https://www.ejemplo.es/x')).toBe('www.ejemplo.es');
    expect(linkHost('no es url')).toBe('no es url');
  });
});
