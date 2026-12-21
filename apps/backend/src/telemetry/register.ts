/**
 * Punto de entrada de OpenTelemetry. Se carga antes que la aplicación con
 * `node --import ./dist/telemetry/register.js dist/main.js` para que las instrumentaciones
 * parcheen `http`, `pg`, `ioredis` y `pino` antes de que la app los importe.
 *
 * La app es ESM, así que hace falta el hook de carga de import-in-the-middle (el que usa
 * `@opentelemetry/instrumentation`). Se registra aquí, antes de importar nada instrumentado:
 * síncrono con `module.registerHooks` si este Node lo admite y, si no, el hook asíncrono.
 * `TELEMETRY_ENABLED=false` lo desactiva por completo.
 */
import { existsSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { register, supportsSyncHooks } from 'import-in-the-middle/register-hooks.mjs';
import { isTelemetryEnabled } from './enabled.js';

// Igual que main.ts: en local las variables OTEL_* pueden venir de .env, que se lee después.
if (process.env['NODE_ENV'] !== 'production' && existsSync('.env')) {
  process.loadEnvFile('.env');
}

if (isTelemetryEnabled(process.env)) {
  const { INSTRUMENTED_MODULES, buildTelemetryOptions } = await import('./telemetry-options.js');

  if (supportsSyncHooks()) {
    register({ include: INSTRUMENTED_MODULES });
  } else {
    // Node < 22.22.3: solo queda el hook asíncrono, el que documenta OpenTelemetry.
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- alternativa en Node antiguos
    nodeModule.register('@opentelemetry/instrumentation/hook.mjs', import.meta.url, {
      data: { include: INSTRUMENTED_MODULES },
    });
  }

  const { startNodeSdk } = await import('@opentelemetry/sdk-node');
  const sdk = startNodeSdk(buildTelemetryOptions(process.env));

  // Vacía la telemetría pendiente al parar; Nest cierra la app con sus propios shutdown hooks.
  const shutdown = (): void => {
    sdk.shutdown().catch(() => undefined);
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
  process.once('beforeExit', shutdown);
}
