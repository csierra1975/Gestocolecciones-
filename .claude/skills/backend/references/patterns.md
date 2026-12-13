# Patrones de diseño

Usa el patrón cuando resuelve un problema real del cambio, no por adorno. Esta tabla dice dónde se espera cada uno; si introduces uno fuera de ella, justifícalo en el PR.

| Patrón                    | Dónde se usa                                                                                             | Señal de que lo necesitas                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Repository + Unit of Work | Persistencia de agregados; una transacción por caso de uso                                               | Un caso de uso modifica más de una tabla                        |
| Adapter                   | Cada proveedor de metadatos (IGDB, RAWG), almacenamiento de ficheros                                     | Hablas con un sistema externo                                   |
| Decorator                 | Caché, rate limit, reintentos y circuit breaker sobre proveedores; logging y métricas sobre casos de uso | Quieres añadir un comportamiento transversal sin tocar la clase |
| Strategy                  | Tipos de dato de campos (`FieldTypeStrategy`), hashing de contraseñas                                    | Varias variantes del mismo algoritmo                            |
| Registry + Factory        | `TypeRegistry` de tipos de colección; fábrica de validadores Zod a partir de definiciones                | Añadir una variante debería ser registrar una clase             |
| Chain of Responsibility   | Orden de consulta de proveedores (IGDB y, si falla, RAWG)                                                | Varios manejadores en orden con respaldo                        |
| Specification             | Filtros de listado combinables que el repositorio traduce a SQL                                          | Filtros que se combinan con AND/OR                              |
| Command / Query           | Casos de uso de escritura y de lectura separados                                                         | Siempre                                                         |
| Domain Events + Observer  | `ItemAdded`, `CatalogEntryLinked`... para estadísticas, comunidad y trabajos                             | Otro módulo debe reaccionar sin que el emisor lo conozca        |
| State machine             | Intercambios (`trading`)                                                                                 | Un agregado con estados y transiciones permitidas               |
| Result / Either           | Errores de negocio                                                                                       | Siempre para fallos previstos                                   |
| Mapper / DTO              | Entre dominio, persistencia y API                                                                        | Siempre: nunca se expone una entidad                            |
| Outbox                    | Eventos que disparan notificaciones o emails                                                             | El efecto no puede perderse si el proceso cae                   |

## Ejemplos breves

### Objeto de valor con invariantes

```ts
export class Money {
  private constructor(
    readonly amountMinor: number,
    readonly currency: CurrencyCode,
  ) {}
  static of(amountMinor: number, currency: CurrencyCode): Result<Money, ValidationError> {
    if (!Number.isSafeInteger(amountMinor) || amountMinor < 0)
      return err(new ValidationError('money.invalid_amount'));
    return ok(new Money(amountMinor, currency));
  }
  add(other: Money): Result<Money, ValidationError> {
    if (other.currency !== this.currency)
      return err(new ValidationError('money.currency_mismatch'));
    return Money.of(this.amountMinor + other.amountMinor, this.currency);
  }
}
```

Constructor privado y fábrica que valida: un objeto de valor inválido no puede existir. Inmutable.

### Decorator sobre un puerto

```ts
export class CachedMetadataProvider implements MetadataProvider {
  constructor(
    private readonly inner: MetadataProvider,
    private readonly cache: Cache,
    private readonly ttl: number,
  ) {}
  async search(q: GameQuery) {
    const key = `meta:${this.inner.id}:${q.hash()}`;
    const hit = await this.cache.get<GameCandidate[]>(key);
    if (hit) return ok(hit);
    const res = await this.inner.search(q);
    if (res.isOk()) await this.cache.set(key, res.value, this.ttl);
    return res;
  }
}
```

La composición encadena: `new CircuitBreaker(new RateLimited(new Cached(new IgdbProvider(...))))`. El caso de uso solo ve `MetadataProvider`.

### Registry en lugar de switch

```ts
export class FieldTypeRegistry {
  private readonly strategies = new Map<DataType, FieldTypeStrategy>();
  register(s: FieldTypeStrategy) {
    this.strategies.set(s.dataType, s);
  }
  get(t: DataType): FieldTypeStrategy {
    const s = this.strategies.get(t);
    if (!s) throw new Error(`Unknown data type ${t}`); // error de programación, no de negocio
    return s;
  }
}
```

Añadir un tipo de campo = una clase `FieldTypeStrategy` nueva + registrarla. Ningún `switch (dataType)` repartido por el código.

### Specification

```ts
const spec = and(
  ownedBy(userId),
  inCollection(collectionId),
  onPlatform('ps2'),
  customField('region', eq('PAL')),
);
const page = await itemReader.list(spec, { cursor, limit: 50 });
```

El repositorio traduce cada especificación a SQL parametrizado. Las claves de campos personalizados se validan contra el esquema antes de llegar aquí.

## Antipatrones a evitar

- Servicios «manager» o «helper» que hacen de todo.
- Entidades anémicas con la lógica en el controlador.
- Lanzar excepciones para validaciones de negocio.
- `if (provider === 'igdb')` en un caso de uso.
- Pasar el `DrizzleDatabase` o el `Request` de Fastify a `application`.
- Herencia profunda: prefiere composición.
- Genéricos o abstracciones para un único caso de uso «por si acaso».
