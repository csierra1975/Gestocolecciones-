# Testing del backend

Pirámide con el peso en dominio y casos de uso, que se prueban sin red ni base de datos gracias a los puertos. Todo corre en CI en cada PR y bloquea el merge si falla.

| Nivel               | Qué cubre                                                                   | Herramientas                           | Dónde                            |
| ------------------- | --------------------------------------------------------------------------- | -------------------------------------- | -------------------------------- |
| Unitario dominio    | Entidades, objetos de valor, invariantes, estrategias de campo              | Vitest, sin mocks                      | `*.spec.ts` junto al código      |
| Unitario aplicación | Casos de uso con fakes en memoria                                           | Vitest                                 | `*.spec.ts` junto al caso de uso |
| Contrato de puertos | La misma batería contra el fake y el adaptador real                         | Vitest                                 | `infrastructure/*.contract.ts`   |
| Integración         | Repositorios contra PostgreSQL real; proveedores contra respuestas grabadas | Testcontainers, MSW/nock               | `*.int-spec.ts`                  |
| API (e2e)           | Endpoints completos: auth, validación, errores, aislamiento                 | Supertest + `test/support/test-app.ts` | `test/*.e2e-spec.ts`             |
| Seguridad           | Dependencias, SAST                                                          | npm audit, CodeQL/Semgrep              | CI                               |

## Reglas

- **Fakes, no mocks.** Los fakes son clases reales en `modules/<modulo>/testing/` (p. ej. `InMemoryItemRepository`) que implementan el puerto y se reutilizan. Evita `vi.fn()` para dependencias de dominio; úsalo solo para verificar una interacción concreta (p. ej. que se publicó un evento).
- **Determinismo.** Usa `FixedClock` y `SequentialIdGenerator` de `shared-kernel/testing`. Nada de `Date.now()`, `Math.random()` ni esperas con `setTimeout` en tests.
- **Builders legibles.** `anItem().ofKind('game').onPlatform('ps2').build()`. Un builder por agregado en la carpeta `testing` del módulo.
- **Un comportamiento por test**, con nombre que lo describe en español o inglés de forma consistente con el módulo: `devuelve NotFound si la colección es de otro usuario`.
- **Arrange / Act / Assert** visibles.
- **Sin red externa.** Ningún test llama a IGDB, RAWG ni a otra API real; se usan fixtures grabadas.
- **Aislamiento entre usuarios obligatorio** en cada endpoint: crea recursos con el usuario A y comprueba que B recibe 404 al leer, editar y borrar.
- **Tests de privacidad** para vistas públicas: recorren el DTO público buscando campos privados.
- **Máquinas de estado**: prueba todas las transiciones válidas e inválidas.

## Contract tests

```ts
// application/ports/metadata-provider.contract.ts
export function metadataProviderContract(name: string, make: () => Promise<MetadataProvider>) {
  describe(`MetadataProvider contract: ${name}`, () => {
    it('devuelve candidatos con id, título y plataformas', async () => {
      /* ... */
    });
    it('devuelve lista vacía, no error, si no hay resultados', async () => {
      /* ... */
    });
    it('devuelve ExternalServiceUnavailable si el servicio falla', async () => {
      /* ... */
    });
  });
}

// testing/fake-metadata-provider.spec.ts
metadataProviderContract('fake', async () => new FakeMetadataProvider(fixtures));
// infrastructure/igdb-provider.int-spec.ts
metadataProviderContract('igdb', async () => new IgdbProvider(recordedHttpClient));
```

Así se garantiza que fake y adaptador real son intercambiables (Liskov).

## Cobertura

Umbrales en CI (`npm run test:cov`): `domain` y `application` ≥ 90 %, global ≥ 80 %. La cobertura es un mínimo, no el objetivo: un test sin aserciones significativas no cuenta.

## Comandos

`npm test` (raíz), `npm run test:cov`, y en `apps/backend` `npm run test:e2e`. Para iterar, ejecuta solo el fichero que estás tocando: `npx vitest run ruta/al/fichero.spec.ts`.
