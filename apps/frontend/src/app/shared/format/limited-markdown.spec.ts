import { parseLimitedMarkdown } from './limited-markdown';

describe('parseLimitedMarkdown', () => {
  it('separa párrafos y saltos de línea', () => {
    const paragraphs = parseLimitedMarkdown('uno\ndos\n\ntres');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toHaveLength(2);
    expect(paragraphs[1]?.[0]).toEqual([{ type: 'text', text: 'tres' }]);
  });

  it('interpreta negrita, cursiva, código y enlaces', () => {
    const [[line]] = parseLimitedMarkdown('a **b** *c* `d` [e](https://example.com/x?y=(1)) f') as [
      [ReturnType<typeof parseLimitedMarkdown>[number][number]],
    ];
    expect(line).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'bold', text: 'b' },
      { type: 'text', text: ' ' },
      { type: 'italic', text: 'c' },
      { type: 'text', text: ' ' },
      { type: 'code', text: 'd' },
      { type: 'text', text: ' ' },
      { type: 'link', text: 'e', url: 'https://example.com/x?y=(1)' },
      { type: 'text', text: ' f' },
    ]);
  });

  it('un enlace que no es http(s) se queda como texto', () => {
    const [[line]] = parseLimitedMarkdown('[x](javascript:alert(1)) y [y](data:text/html,x)') as [
      [ReturnType<typeof parseLimitedMarkdown>[number][number]],
    ];
    expect(line.every((segment) => segment.type === 'text')).toBe(true);
  });

  it('el HTML llega como texto, sin interpretar', () => {
    const [[line]] = parseLimitedMarkdown('<img src=x onerror=alert(1)>') as [
      [ReturnType<typeof parseLimitedMarkdown>[number][number]],
    ];
    expect(line).toEqual([{ type: 'text', text: '<img src=x onerror=alert(1)>' }]);
  });

  it('un cuerpo vacío no da párrafos', () => {
    expect(parseLimitedMarkdown(' \n\n ')).toEqual([]);
  });
});
