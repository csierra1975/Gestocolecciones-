import type { Params } from 'nestjs-pino';
import type { AppConfig } from '../config/env.schema.js';
import { resolveCorrelationId } from '../shared-kernel/interface/http/correlation-id.js';
import {
  REDACTED,
  redactSensitiveUrl,
  SENSITIVE_QUERY_PARAMS,
} from '../telemetry/sensitive-url.js';

/**
 * Logs estructurados (JSON) con id de correlación. Nunca se registran cabeceras de
 * autenticación, cookies ni parámetros sensibles de las URLs.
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
          'req.url',
          'res.headers.location',
          ...SENSITIVE_QUERY_PARAMS.map((name) => `req.query["${name}"]`),
          '*.password',
          '*.token',
        ],
        // De las URLs se conserva el resto, que hace falta para saber qué se pidió.
        censor: (value: unknown, path: string[]) =>
          typeof value === 'string' && ['url', 'location'].includes(path.at(-1) ?? '')
            ? redactSensitiveUrl(value)
            : REDACTED,
      },
      ...(config.NODE_ENV === 'development'
        ? { transport: { target: 'pino-pretty', options: { singleLine: true } } }
        : {}),
    },
  };
}
