# Arquitectura del backend

## Dónde vive el código

Monorepo con npm workspaces:

- `apps/backend` (`@gestocolecciones/backend`): NestJS (ESM) + Fastify.
- `apps/frontend` (`@gestocolecciones/frontend`): Angular.
- `packages/contracts` (`@gestocolecciones/contracts`): esquemas Zod compartidos entre backend y frontend. Se compila antes del typecheck del backend.

Dentro de `apps/backend/src`:

```
main.ts                     arranque
app.module.ts               composición raíz
bootstrap/                  create-app.ts, logger.options.ts
config/env.schema.ts        variables de entorno validadas con Zod (la app no arranca si falta algo)
shared-kernel/
  domain/                   result.ts, domain-error.ts, objetos de valor comunes (Money...)
  application/ports/        clock.ts, id-generator.ts
  infrastructure/
  interface/http/           problem-details.filter.ts, zod-validation.pipe.ts, domain-exception.ts (unwrapOrThrow)
  testing/                  FixedClock, SequentialIdGenerator
infrastructure/
  database/                 Drizzle, tokens PG_POOL / DRIZZLE, schema/index.ts
  redis/
modules/<modulo>/
  domain/                   entidades, agregados, objetos de valor, eventos y errores de dominio
  application/              casos de uso (clases TS puras, sin decoradores)
    ports/                  interfaces + token Symbol para inyección
  infrastructure/           adaptadores: repositorios Drizzle, proveedores HTTP, almacenamiento
  interface/                controladores HTTP, esquemas de petición/respuesta, mappers a DTO
  testing/                  fakes en memoria y builders del módulo
  <modulo>.module.ts        composición NestJS con useFactory
  index.ts                  API pública del módulo (casos de uso y tipos que otros pueden usar)
```

El módulo de ejemplo es `src/modules/health`: cópialo como plantilla.

Tests unitarios `*.spec.ts` junto al código; e2e en `apps/backend/test/*.e2e-spec.ts`, que levantan la app completa con fakes mediante `test/support/test-app.ts`.

## Qué va en cada capa

| Pieza                                                  | Capa                 | Puede importar                               |
| ------------------------------------------------------ | -------------------- | -------------------------------------------- |
| Entidad, agregado, objeto de valor, invariante         | `domain`             | `shared-kernel/domain`                       |
| Evento de dominio (`ItemAdded`)                        | `domain`             | `shared-kernel/domain`                       |
| Error de negocio tipado                                | `domain`             | `shared-kernel/domain`                       |
| Caso de uso (comando o consulta)                       | `application`        | `domain`, sus `ports`                        |
| Puerto (`ItemRepository`, `MetadataProvider`, `Clock`) | `application/ports`  | `domain`                                     |
| Repositorio Drizzle, adaptador IGDB, S3                | `infrastructure`     | `application`, `domain`, librerías           |
| Decorators de caché, rate limit, circuit breaker       | `infrastructure`     | igual que arriba                             |
| Controlador, guard, pipe, esquema Zod de petición      | `interface`          | `application`, `@gestocolecciones/contracts` |
| Composición (qué adaptador implementa cada puerto)     | `<modulo>.module.ts` | todo el módulo                               |

Si una pieza no encaja, casi siempre es porque mezcla dos responsabilidades: pártela.

## Casos de uso sin decoradores

Los casos de uso no llevan `@Injectable()`. Se construyen en el módulo con `useFactory`, así el núcleo no conoce NestJS:

```ts
// application/ports/item-repository.ts
export interface ItemRepository {
  findById(id: ItemId, ownerId: UserId): Promise<Item | null>;
  save(item: Item): Promise<void>;
}
export const ITEM_REPOSITORY = Symbol('ItemRepository');

// application/add-item-to-collection.ts
export class AddItemToCollection {
  constructor(
    private readonly collections: CollectionReader,
    private readonly items: ItemRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {}

  async execute(cmd: AddItemCommand): Promise<Result<ItemId, NotFound | ValidationError>> {
    const collection = await this.collections.findOwned(cmd.collectionId, cmd.userId);
    if (!collection) return err(new NotFound('collection'));
    const item = Item.create({ id: this.ids.next(), ...cmd.data, now: this.clock.now() });
    if (item.isErr()) return item;
    await this.items.save(item.value);
    await this.events.publish(item.value.pullEvents());
    return ok(item.value.id);
  }
}

// collections.module.ts
{
  provide: AddItemToCollection,
  useFactory: (c, i, ids, clock, ev) => new AddItemToCollection(c, i, ids, clock, ev),
  inject: [COLLECTION_READER, ITEM_REPOSITORY, ID_GENERATOR, CLOCK, EVENT_PUBLISHER],
}
```

## Flujo de una petición

1. **Fastify + guards**: autenticación (JWT de acceso), rate limit, roles.
2. **Controlador** (`interface`): valida la entrada con `ZodValidationPipe`, construye el comando con el `userId` del contexto autenticado (nunca del cuerpo).
3. **Caso de uso** (`application`): carga agregados por puerto, aplica reglas de dominio, persiste, publica eventos. Devuelve `Result`.
4. **Controlador**: `unwrapOrThrow` el resultado y mapea a DTO de respuesta.
5. **ProblemDetailsFilter**: traduce errores de dominio a RFC 9457; lo inesperado a 500 genérico con id de correlación.

## Comunicación entre módulos

- **Síncrona**: solo a través de `modules/<otro>/index.ts`. Nunca importes `modules/<otro>/domain/...` ni `infrastructure/...`.
- **Asíncrona**: eventos de dominio. El módulo emisor no conoce a los oyentes (comunidad, estadísticas, notificaciones reaccionan a eventos de `collections`).
- Efectos que deben sobrevivir a un fallo (notificaciones, emails) van por **outbox** en la misma transacción y se despachan con BullMQ.
- `dependency-cruiser` (`npm run lint:deps` en `apps/backend`) falla si se viola una frontera.

## Lecturas y escrituras (CQRS ligero)

- Comandos: cargan el agregado, aplican invariantes, guardan con Unit of Work.
- Consultas: pueden leer directamente con SQL optimizado a un DTO de lectura, sin reconstruir el agregado. Siguen filtrando por propietario.

## Configuración y operación

- Toda configuración por variables de entorno, validadas en `config/env.schema.ts`. Variable nueva: añádela al esquema, a `.env.example` y al Docker Compose.
- Logs estructurados con Pino e id de correlación; trazas, métricas y logs con OpenTelemetry. Los eventos de dominio ya cuentan solos; las tareas en segundo plano se envuelven en `runJob` y el resto usa `appMeter` e `inSpan`, siempre en `infrastructure` (`docs/observabilidad.md`).
- Health checks en el módulo `health`.

## Comandos

Desde la raíz: `npm run lint` (ESLint + dependency-cruiser), `npm run typecheck`, `npm test`, `npm run test:cov`, `npm run format:check`, `npm run build`.
En `apps/backend`: `npm run lint:deps`, `npm run test:e2e`, `npm run db:generate`, `npm run db:migrate`.
