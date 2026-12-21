import { Writable } from 'node:stream';
import { pino, type LoggerOptions } from 'pino';
import type { AppConfig } from '../config/env.schema.js';
import { buildLoggerOptions } from './logger.options.js';

function logged(record: object): string {
  let output = '';
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      output += chunk.toString();
      done();
    },
  });
  const { pinoHttp } = buildLoggerOptions({
    NODE_ENV: 'production',
    LOG_LEVEL: 'info',
  } as AppConfig);
  pino({ redact: (pinoHttp as LoggerOptions).redact }, stream).info(record);
  return output;
}

describe('censura de los logs', () => {
  it('no guarda el código ni el estado de la vuelta del login social', () => {
    const output = logged({
      req: {
        url: '/api/v1/auth/oauth/google/callback?state=estado1&code=codigo1&scope=email',
        query: { state: 'estado1', code: 'codigo1', scope: 'email' },
      },
    });

    expect(output).not.toMatch(/estado1|codigo1/);
    expect(output).toContain('scope=email');
  });

  it('no guarda el ticket de la redirección ni las firmas de las fotos', () => {
    const output = logged({
      req: { url: '/api/v1/media/k?expires=1&signature=firma1', query: { signature: 'firma1' } },
      res: { headers: { location: 'https://app.example.com/auth/callback#ticket=ticket1' } },
    });

    expect(output).not.toMatch(/firma1|ticket1/);
    expect(output).toContain('https://app.example.com/auth/callback#');
  });

  it('sigue censurando la autorización y las cookies', () => {
    const output = logged({ req: { headers: { authorization: 'Bearer abc', cookie: 'rt=xyz' } } });

    expect(output).not.toMatch(/abc|xyz/);
  });
});
