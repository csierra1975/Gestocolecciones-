# 012. OpenAPI 3.1 desde los esquemas Zod y cliente Angular generado

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

El diseño pide un contrato OpenAPI 3.1 generado desde el código del backend y un cliente Angular generado a partir de él, de modo que un cambio de contrato rompa la compilación del frontend y no la ejecución. Los esquemas de entrada y salida ya viven en Zod (`@gestocolecciones/contracts`) y el backend valida con ellos.

## Decisión

- Cada módulo declara sus operaciones junto a su controlador (`interface/<modulo>.openapi.ts`) con los **mismos esquemas Zod** que usa para validar. `src/openapi/openapi-document.ts` las convierte a OpenAPI 3.1 con `z.toJSONSchema` (JSON Schema 2020-12), publica cada esquema con nombre en `components.schemas` y describe los errores como Problem Details.
- `npm run api:generate` escribe `apps/backend/openapi.json` y genera el cliente con **ng-openapi-gen** en `apps/frontend/src/app/data-access/api/generated` (servicios por etiqueta con `Observable`, tipos como alias, sin enums).
- Garantías: un test e2e comprueba que cada operación documentada existe en la app, que no hay rutas de `/api/v1` sin documentar y que `openapi.json` está al día; la CI ejecuta `npm run api:check`, que regenera contrato y cliente y falla si hay diferencias.
- El código generado no se edita a mano ni pasa por ESLint.

## Alternativas

- `@nestjs/swagger` con decoradores: duplica los esquemas en clases decoradas y no parte de Zod.
- `nestjs-zod` o `zod-openapi`: más dependencias para lo que `z.toJSONSchema` ya cubre.
- `@hey-api/openapi-ts`: aún en versión 0.x, con cambios incompatibles frecuentes.
- Clientes escritos a mano validando con Zod: no detectan en compilación un cambio de contrato.

## Consecuencias

- Positivas: una sola fuente para validar, documentar y tipar el cliente; la CI impide que contrato y cliente se desincronicen.
- Negativas o riesgos: la descripción de cada operación (método, ruta, respuestas) se escribe a mano junto al controlador; el test de rutas evita que se olvide una, pero no comprueba los códigos de respuesta.
