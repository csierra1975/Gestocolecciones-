import { problemDetailsSchema, XSRF_HEADER } from '@gestocolecciones/contracts';
import { z } from 'zod';
import type { ApiOperation, NamedSchema } from './api-operation.js';

type JsonObject = Record<string, unknown>;

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'Entrada no válida',
  401: 'Sin autenticación válida',
  403: 'Prohibido',
  404: 'No encontrado',
  409: 'Conflicto',
  413: 'Cuerpo demasiado grande',
  429: 'Demasiadas peticiones (ver Retry-After)',
  503: 'Servicio externo no disponible',
};

export interface OpenApiInfo {
  readonly title: string;
  readonly version: string;
}

/**
 * Construye el documento OpenAPI 3.1 a partir de las operaciones declaradas y de los esquemas
 * Zod compartidos. Es determinista (orden estable) para que el fichero generado solo cambie
 * cuando cambia la API.
 */
export function buildOpenApiDocument(
  operations: readonly ApiOperation[],
  info: OpenApiInfo,
  /** Esquemas anidados que deben publicarse con nombre propio (p. ej. CurrentUser). */
  shared: readonly NamedSchema[] = [],
): JsonObject {
  const inputs = new Map<string, NamedSchema>();
  const outputs = new Map<string, NamedSchema>([
    ['ProblemDetails', { name: 'ProblemDetails', schema: problemDetailsSchema }],
    ...shared.map((named): [string, NamedSchema] => [named.name, named]),
  ]);
  const register = (named: NamedSchema, io: 'input' | 'output') => {
    (io === 'input' ? inputs : outputs).set(named.name, named);
    return { $ref: `#/components/schemas/${named.name}` };
  };

  const paths: Record<string, Record<string, JsonObject>> = {};
  for (const operation of [...operations].sort(byPathAndMethod)) {
    const responses: Record<string, JsonObject> = {};
    for (const [status, response] of Object.entries(operation.responses)) {
      responses[status] = {
        description: response.description,
        ...(response.setsCookies
          ? {
              headers: {
                'Set-Cookie': {
                  description: `Fija ${response.setsCookies.join(' y ')}`,
                  schema: { type: 'string' },
                },
              },
            }
          : {}),
        ...(response.body
          ? { content: { 'application/json': { schema: register(response.body, 'output') } } }
          : {}),
        ...(response.binaryContentType
          ? {
              content: {
                [response.binaryContentType]: { schema: { type: 'string', format: 'binary' } },
              },
            }
          : {}),
      };
    }
    for (const status of [...(operation.errors ?? [])].sort()) {
      responses[String(status)] = {
        description: ERROR_DESCRIPTIONS[status] ?? 'Error',
        content: {
          'application/problem+json': { schema: { $ref: '#/components/schemas/ProblemDetails' } },
        },
      };
    }

    const parameters = [
      ...pathParametersOf(operation.path),
      ...(operation.query ? queryParametersOf(operation.query) : []),
      ...(operation.requestHeaders ?? []).map(({ name, description }) => ({
        name,
        in: 'header',
        required: false,
        description,
        schema: { type: 'string' },
      })),
    ];
    (paths[operation.path] ??= {})[operation.method] = {
      operationId: operation.operationId,
      tags: [operation.tag],
      summary: operation.summary,
      ...(operation.queryNote ? { description: operation.queryNote } : {}),
      security: securityOf(operation),
      ...(parameters.length > 0 ? { parameters } : {}),
      ...(operation.requestBody
        ? {
            requestBody: {
              required: true,
              content: {
                'application/json': { schema: register(operation.requestBody, 'input') },
              },
            },
          }
        : {}),
      ...(operation.binaryRequestBody
        ? {
            requestBody: {
              required: true,
              content: Object.fromEntries(
                operation.binaryRequestBody.map((type) => [
                  type,
                  { schema: { type: 'string', format: 'binary' } },
                ]),
              ),
            },
          }
        : {}),
      responses,
    };
  }

  return {
    openapi: '3.1.0',
    info: { title: info.title, version: info.version },
    servers: [{ url: '/api/v1' }],
    paths,
    components: {
      schemas: sortKeys({ ...toJsonSchemas(outputs, 'output'), ...toJsonSchemas(inputs, 'input') }),
      securitySchemes: {
        bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        refreshCookie: { type: 'apiKey', in: 'cookie', name: 'refresh_token' },
        xsrfHeader: { type: 'apiKey', in: 'header', name: XSRF_HEADER },
      },
    },
  };
}

/** Parámetros de consulta a partir de un esquema Zod de objeto. */
function queryParametersOf(schema: z.ZodType): JsonObject[] {
  const json = z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'input' }) as {
    properties?: Record<string, JsonObject>;
    required?: string[];
  };
  return Object.entries(json.properties ?? {}).map(([name, property]) => ({
    name,
    in: 'query',
    required: json.required?.includes(name) ?? false,
    schema: property,
  }));
}

/** Parámetros de ruta a partir de la plantilla (`/collections/{collectionId}`). */
function pathParametersOf(path: string): JsonObject[] {
  return [...path.matchAll(/\{([^}]+)\}/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: { type: 'string' },
  }));
}

function securityOf(operation: ApiOperation): JsonObject[] {
  switch (operation.auth) {
    case 'none':
      return [];
    case 'bearer':
      return [{ bearer: [] }];
    case 'refreshCookie':
      return [{ refreshCookie: [], xsrfHeader: [] }];
  }
}

/**
 * Convierte los esquemas con nombre a JSON Schema 2020-12. Se registran juntos para que un
 * esquema con nombre usado dentro de otro salga como `$ref` y no repetido en línea.
 */
function toJsonSchemas(
  named: ReadonlyMap<string, NamedSchema>,
  io: 'input' | 'output',
): Record<string, JsonObject> {
  const registry = z.registry<{ id: string }>();
  for (const { name, schema } of named.values()) {
    registry.add(schema, { id: name });
  }
  const { schemas } = z.toJSONSchema(registry, {
    target: 'draft-2020-12',
    io,
    uri: (id) => `#/components/schemas/${id}`,
  });
  return Object.fromEntries(
    Object.entries(schemas).map(([name, schema]) => [name, withoutKeys(schema, '$schema', '$id')]),
  );
}

function withoutKeys(schema: object, ...keys: string[]): JsonObject {
  return Object.fromEntries(Object.entries(schema).filter(([key]) => !keys.includes(key)));
}

function byPathAndMethod(a: ApiOperation, b: ApiOperation): number {
  return a.path === b.path ? a.method.localeCompare(b.method) : a.path.localeCompare(b.path);
}

function sortKeys<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}
