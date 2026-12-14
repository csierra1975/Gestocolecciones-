import { readFileSync } from 'node:fs';
import { buildApiDocument, API_OPERATIONS } from '../src/openapi/api-operations.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const PREFIX = '/api/v1';

/** `/auth/{id}` en OpenAPI equivale a `/auth/:id` en Fastify. */
const toFastifyPath = (path: string) => `${PREFIX}${path.replace(/\{(\w+)\}/g, ':$1')}`;

describe('Contrato OpenAPI (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('cada operación documentada existe en la aplicación', () => {
    const registered = new Set(t.routes.map((route) => `${route.method} ${route.url}`));
    const missing = API_OPERATIONS.map(
      (operation) => `${operation.method.toUpperCase()} ${toFastifyPath(operation.path)}`,
    ).filter((route) => !registered.has(route));

    expect(missing).toEqual([]);
  });

  it('documenta los parámetros de ruta', () => {
    const document = buildApiDocument() as {
      paths: Record<string, Record<string, { parameters?: { name: string; in: string }[] }>>;
    };
    expect(document.paths['/collection-types/{typeId}']?.['get']?.parameters).toEqual([
      { name: 'typeId', in: 'path', required: true, schema: { type: 'string' } },
    ]);
  });

  it('no hay rutas de la API sin documentar', () => {
    const documented = new Set(
      API_OPERATIONS.map(
        (operation) => `${operation.method.toUpperCase()} ${toFastifyPath(operation.path)}`,
      ),
    );
    const undocumented = t.routes
      .filter(
        (route) => route.url.startsWith(PREFIX) && !['HEAD', 'OPTIONS'].includes(route.method),
      )
      .map((route) => `${route.method} ${route.url}`)
      .filter((route) => !documented.has(route));

    expect(undocumented).toEqual([]);
  });

  it('openapi.json está al día (npm run api:generate)', () => {
    const committed: unknown = JSON.parse(
      readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'),
    );
    expect(committed).toEqual(buildApiDocument());
  });
});
