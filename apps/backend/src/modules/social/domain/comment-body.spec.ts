import { sanitizeCommentBody } from './comment-body.js';

describe('sanitizeCommentBody', () => {
  it('conserva negrita, cursiva, código y enlaces http(s)', () => {
    const text = 'Un **gran** juego, *muy* bueno: `ico` y [la web](https://example.com/ico?a=1)';
    expect(sanitizeCommentBody(text)).toBe(text);
  });

  it('quita el HTML, también el roto', () => {
    expect(sanitizeCommentBody('hola <script>alert(1)</script> <b>mundo</b>')).toBe(
      'hola alert(1) mundo',
    );
    expect(sanitizeCommentBody('a <img src=x onerror=alert(1) b > c < d')).toBe('a  c  d');
  });

  it('un enlace con otro esquema pierde el enlace y deja el texto', () => {
    expect(sanitizeCommentBody('[pulsa](javascript:alert(1)) y [aquí](data:text/html,x)')).toBe(
      'pulsa y aquí',
    );
    expect(sanitizeCommentBody('[a](ftp://example.com) [b]() [c](//example.com)')).toBe('a b c');
    expect(sanitizeCommentBody(`[largo](https://example.com/${'a'.repeat(600)})`)).toBe('largo');
  });

  it('las imágenes se quedan en su texto alternativo', () => {
    expect(sanitizeCommentBody('![portada](https://example.com/a.png) bonita')).toBe(
      'portada bonita',
    );
  });

  it('quita controles y marcas invisibles, y ordena los saltos de línea', () => {
    expect(sanitizeCommentBody('a\u0000b​c‮d')).toBe('abcd');
    expect(sanitizeCommentBody('\r\n  uno  \r\n\r\n\r\n\r\ndos \n')).toBe('uno\n\ndos');
  });
});
