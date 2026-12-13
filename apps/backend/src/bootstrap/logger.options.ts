import type { Params } from 'nestjs-pino';
import type { AppConfig } from '../config/env.schema.js';
import { resolveCorrelationId } from '../shared-kernel/interface/http/correlation-id.js';

/**
 * Logs estructurados (JSON) con id de correlación. Nunca se registran cabeceras de
 * autenticación ni cookies.
 */
export function buildLoggerOptions(config: AppConfig): Params {
  return {
    pinoHttp: {
      level: config.LOG_LEVEL,
      genReqId: (req) => resolveCorrelationId(req),
      customProps: (req) => ({ correlationId: req.id }),
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          '*.password',
          '*.token',
        ],
        censor: '[REDACTED]',
      },
      ...(config.NODE_ENV === 'development'
        ? { transport: { target: 'pino-pretty', options: { singleLine: true } } }
        : {}),
    },
  };
}
