import type { IncomingMessage } from 'node:http';
import { resolveCorrelationId } from './correlation-id.js';

const request = (headers: Record<string, string>) => ({ headers }) as unknown as IncomingMessage;

describe('resolveCorrelationId', () => {
  it('reutiliza un id seguro enviado por el cliente', () => {
    expect(resolveCorrelationId(request({ 'x-request-id': 'abc-123' }))).toBe('abc-123');
  });

  it('genera uno nuevo si el recibido no es seguro y lo deja en la cabecera', () => {
    const req = request({ 'x-request-id': 'evil\nheader' });
    const id = resolveCorrelationId(req);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(req.headers['x-request-id']).toBe(id);
    expect(resolveCorrelationId(req)).toBe(id);
  });
});
