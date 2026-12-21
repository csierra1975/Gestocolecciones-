import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import type { IncomingMessage } from 'node:http';
import {
  CORRELATION_ID_HEADER,
  PHOTO_ACCEPTED_TYPES,
  IMPORT_MAX_BYTES,
  PHOTO_MAX_BYTES,
  VOICE_NOTE_ACCEPTED_TYPES,
  VOICE_NOTE_MAX_BYTES,
  XSRF_HEADER,
} from '@gestocolecciones/contracts';
import { NestFactory } from '@nestjs/core';
import { context, trace } from '@opentelemetry/api';
import { getRPCMetadata } from '@opentelemetry/core';
import { ATTR_HTTP_ROUTE } from '@opentelemetry/semantic-conventions';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { resolveTrustProxy, type AppConfig } from '../config/env.schema.js';
import { resolveCorrelationId } from '../shared-kernel/interface/http/correlation-id.js';
import { ProblemDetailsFilter } from '../shared-kernel/interface/http/problem-details.filter.js';

export const GLOBAL_PREFIX = 'api/v1';

/** Atributo del span HTTP con el id de correlación (el mismo que llevan los logs). */
export const CORRELATION_ID_SPAN_ATTRIBUTE = 'app.correlation_id';

export function createFastifyAdapter(config: AppConfig): FastifyAdapter {
  return new FastifyAdapter({
    bodyLimit: config.BODY_LIMIT_BYTES,
    trustProxy: toFastifyTrustProxy(resolveTrustProxy(config)),
    genReqId: (req: IncomingMessage) => resolveCorrelationId(req),
  });
}

/**
 * El adaptador de Nest no tipa el número de saltos de Fastify: se expresa con la función
 * equivalente (confía en los `hops` saltos más cercanos).
 */
function toFastifyTrustProxy(
  value: boolean | number | string[],
): boolean | string[] | ((address: string, hop: number) => boolean) {
  if (typeof value !== 'number') return value;
  return (_address, hop) => hop < value;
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
    allowedHeaders: [
      'content-type',
      'authorization',
      'if-match',
      CORRELATION_ID_HEADER,
      XSRF_HEADER,
    ],
    exposedHeaders: [CORRELATION_ID_HEADER, 'etag'],
  });

  const fastify = app.getHttpAdapter().getInstance();
  // Subida de fotos: el cuerpo es el fichero tal cual (sin multipart) y tiene su propio
  // límite. El tipo real se comprueba después por su firma, no por esta cabecera.
  fastify.addContentTypeParser(
    ['application/octet-stream', ...PHOTO_ACCEPTED_TYPES],
    { parseAs: 'buffer', bodyLimit: PHOTO_MAX_BYTES },
    (_request, body, done) => {
      done(null, body);
    },
  );
  // Alta por voz (ADR 072): la grabación tal cual, con su propio límite. El tipo real se
  // comprueba por su firma; `application/octet-stream` llega por el parser de las fotos.
  fastify.addContentTypeParser(
    [...VOICE_NOTE_ACCEPTED_TYPES],
    { parseAs: 'buffer', bodyLimit: VOICE_NOTE_MAX_BYTES },
    (_request, body, done) => {
      done(null, body);
    },
  );
  // Importación de CSV: el fichero tal cual, con su propio límite.
  fastify.addContentTypeParser(
    ['text/csv'],
    { parseAs: 'buffer', bodyLimit: IMPORT_MAX_BYTES },
    (_request, body, done) => {
      done(null, body);
    },
  );
  // Si OpenTelemetry está activo: enlaza la traza HTTP con el id de correlación de los logs
  // y le pone la ruta (plantilla, sin ids) para poder agrupar.
  fastify.addHook('onRequest', (request, _reply, done) => {
    const span = trace.getActiveSpan();
    if (span) {
      span.setAttribute(CORRELATION_ID_SPAN_ATTRIBUTE, request.id);
      const route = request.routeOptions.url;
      if (route) {
        span.setAttribute(ATTR_HTTP_ROUTE, route);
        span.updateName(`${request.method} ${route}`);
        // De aquí saca la instrumentación HTTP la ruta de la métrica http.server.request.duration.
        const rpcMetadata = getRPCMetadata(context.active());
        if (rpcMetadata) rpcMetadata.route = route;
      }
    }
    done();
  });
  fastify.addHook('onSend', async (request, reply) => {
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
