import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import type { IncomingMessage } from 'node:http';
import { CORRELATION_ID_HEADER, XSRF_HEADER } from '@gestocolecciones/contracts';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import type { AppConfig } from '../config/env.schema.js';
import { resolveCorrelationId } from '../shared-kernel/interface/http/correlation-id.js';
import { ProblemDetailsFilter } from '../shared-kernel/interface/http/problem-details.filter.js';

export const GLOBAL_PREFIX = 'api/v1';

export function createFastifyAdapter(config: AppConfig): FastifyAdapter {
  return new FastifyAdapter({
    bodyLimit: config.BODY_LIMIT_BYTES,
    trustProxy: config.NODE_ENV === 'production',
    genReqId: (req: IncomingMessage) => resolveCorrelationId(req),
  });
}

/**
 * Configuración HTTP común a producción y tests e2e: prefijo, cabeceras de seguridad,
 * CORS restringido, errores en Problem Details e id de correlación en la respuesta.
 */
export async function configureApp(app: NestFastifyApplication, config: AppConfig): Promise<void> {
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix(GLOBAL_PREFIX);
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.enableShutdownHooks();

  await app.register(cookie);
  await app.register(helmet, {
    // La API solo sirve JSON: CSP mínima sin las directivas por defecto pensadas para HTML.
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: true },
    referrerPolicy: { policy: 'no-referrer' },
  });
  await app.register(cors, {
    origin: config.CORS_ORIGINS,
    credentials: true,
    allowedHeaders: ['content-type', 'authorization', CORRELATION_ID_HEADER, XSRF_HEADER],
    exposedHeaders: [CORRELATION_ID_HEADER, 'etag'],
  });

  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onSend', async (request, reply) => {
      void reply.header(CORRELATION_ID_HEADER, request.id);
    });
}

export async function createApp(
  rootModule: unknown,
  config: AppConfig,
): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    rootModule as never,
    createFastifyAdapter(config),
    { bufferLogs: true },
  );
  await configureApp(app, config);
  return app;
}
