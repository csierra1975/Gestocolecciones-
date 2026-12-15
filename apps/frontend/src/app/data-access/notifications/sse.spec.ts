import { parseSse } from './sse';

describe('parseSse', () => {
  it('separa mensajes completos y deja el resto', () => {
    const { messages, rest } = parseSse(
      'event: notification\ndata: {"a":1}\n\n: latido\n\nevent: notification\ndata: {"b"',
    );
    expect(messages).toEqual([{ event: 'notification', data: '{"a":1}' }]);
    expect(rest).toBe('event: notification\ndata: {"b"');
  });

  it('acepta CRLF, evento por defecto y varias líneas de datos', () => {
    const { messages, rest } = parseSse('data: uno\r\ndata: dos\r\n\r\n');
    expect(messages).toEqual([{ event: 'message', data: 'uno\ndos' }]);
    expect(rest).toBe('');
  });

  it('ignora los comentarios y los bloques sin datos', () => {
    expect(parseSse(': ping\n\nevent: x\n\n').messages).toEqual([]);
  });
});
