# 013. OpenTelemetry: trazas HTTP, PostgreSQL y Redis enlazadas con los logs

- Estado: Aceptada; ampliada por el [ADR 078](078-observabilidad-con-otlp-y-grafana.md) (métricas y logs por OTLP)
- Fecha: 2026-12-14

## Contexto

RNF-07 pide observabilidad: logs estructurados con id de correlación (ya están, con Pino) y trazas distribuidas con OpenTelemetry. La API es ESM (`"type": "module"`), y en ESM las instrumentaciones necesitan un hook de carga para parchear los módulos antes de que la aplicación los importe. En local y en CI no siempre hay un colector al que enviar trazas.

## Decisión

- SDK de OpenTelemetry (`startNodeSdk` de `@opentelemetry/sdk-node`). Se carga antes que la app con `node --import ./dist/telemetry/register.js dist/main.js`, que es lo que hace `npm start`.
- El hook de import-in-the-middle (el mismo que usa `@opentelemetry/instrumentation`) se registra en `register.ts`, antes de importar nada instrumentado:
  - con `module.registerHooks` (síncrono) cuando Node lo admite, desde 22.22.3 y 24.11.1;
  - si no, con el hook asíncrono `@opentelemetry/instrumentation/hook.mjs`.
  - Solo intercepta los módulos instrumentados.
- Instrumentaciones:
  - HTTP: ignora `/api/v1/health` para no llenar de trazas las sondas.
  - PostgreSQL: el texto de la consulta va sin valores.
  - Redis: solo el nombre del comando, porque las claves llevan IPs.
  - Pino: añade `trace_id`, `span_id` y `trace_flags` a cada log emitido dentro de una traza.
- Exportación solo si se define `OTEL_EXPORTER_OTLP_ENDPOINT`: OTLP/HTTP protobuf en lotes, configurable con las variables estándar `OTEL_EXPORTER_OTLP_*`. Sin endpoint se usa un procesador vacío. Las trazas se siguen creando, de modo que los logs llevan `trace_id` y se propaga `traceparent`, pero no sale nada del proceso.
- Correlación en las dos direcciones:
  - Cada log lleva `correlationId` (cabecera `x-request-id`) y `trace_id`.
  - El span HTTP lleva el atributo `app.correlation_id`.
  - El span HTTP lleva además `http.route` con la plantilla de la ruta, y se llama `MÉTODO /ruta`.
- Solo trazas en esta fase. Métricas y logs por OTLP quedan para cuando haya colector en el despliegue.
- `OTEL_SDK_DISABLED=true` apaga todo. Sin `--import` (tests, `start:dev`) la API de OpenTelemetry es un no-op.
- `@opentelemetry/*` cuenta como framework para dependency-cruiser: ni dominio ni aplicación pueden importarlo.

## Alternativas

- `@opentelemetry/auto-instrumentations-node`: instala decenas de instrumentaciones que no usamos y amplía la superficie de dependencias.
- `--experimental-loader` en la línea de comandos: hace lo mismo que el registro programático, pero con una opción experimental en cada arranque.
- Exportar siempre a `localhost:4318`, el valor por defecto del SDK: genera errores de conexión en local y en CI cuando no hay colector.
- Instrumentación de Fastify (`@fastify/otel`): añadiría spans por hook. Para esta fase basta con la ruta en el span HTTP, que se pone con un hook de la app.

## Consecuencias

- Positivas:
  - Desde un log se llega a la traza (`trace_id`) y desde la traza al log (`app.correlation_id`).
  - Activar la exportación en un entorno solo requiere una variable de entorno.
- Negativas o riesgos:
  - Los hooks de carga ESM siguen siendo experimentales en Node. Si una actualización rompe el parcheo, la app sigue funcionando: solo se pierden spans.
  - Al parar con SIGTERM, Nest puede terminar el proceso antes de que se vacíe el último lote de trazas.
