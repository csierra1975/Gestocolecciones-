---
name: backend
description: Guía obligatoria para cualquier cambio en el backend de Gestocolecciones (Node.js, TypeScript, NestJS + Fastify, Drizzle, PostgreSQL). Úsala al crear o modificar módulos, casos de uso, entidades, repositorios, adaptadores, endpoints, migraciones o tests del backend. Cubre arquitectura hexagonal, SOLID, patrones, gestión de errores, seguridad y testing.
---

# Backend de Gestocolecciones

Monolito modular en Node.js LTS + TypeScript `strict`, con **arquitectura hexagonal** por módulo. NestJS (adaptador Fastify) es solo la capa exterior: inyección de dependencias, módulos, guards y pipes. El dominio y los casos de uso son TypeScript puro.

Fuente de verdad: el [documento de diseño](https://claude.ai/artifact/6DsUTr6A75boDoL3Qg4eF7) y los ADRs de `docs/adr/`. Si esta skill y un ADR discrepan, manda el ADR más reciente; si el código existente discrepa de ambos, señálalo en el PR en vez de copiar el desvío.

## Antes de escribir código

1. Identifica el módulo (bounded context) al que pertenece el cambio: `identity`, `collections`, `catalog`, `metadata`, `type-system`, `media`, `shared-kernel` (y los de comunidad: `profiles`, `social`, `trading`, `notifications`, `news`, `moderation`, `messaging`, `board`).
2. Lee la estructura actual del módulo y sigue sus convenciones de nombres.
3. Decide qué capa toca cada pieza con la tabla de [references/architecture.md](references/architecture.md).
4. Escribe primero el test del dominio o del caso de uso (TDD recomendado) con fakes en memoria.

## Reglas que no se negocian

**Dependencias**

- `domain` no importa nada externo: ni NestJS, ni Drizzle, ni Zod, ni `node:*` salvo tipos triviales. Solo TypeScript y `shared-kernel`.
- `application` depende de `domain` y define los **puertos** (interfaces) que necesita.
- `infrastructure` e `interface` dependen de `application`; nunca al revés.
- Un módulo solo usa otro a través de su API pública (`index.ts` con casos de uso) o de **eventos de dominio**. Nada de importar internos ajenos: lo vigila `dependency-cruiser` en CI.

**SOLID**

- Un caso de uso por clase (`AddItemToCollection`, `SearchExternalGames`), con un único método `execute`.
- Controladores sin lógica: validan entrada, llaman al caso de uso y mapean el resultado.
- Extensión por registro, no por `if/switch`: tipos de colección, tipos de campo y proveedores se añaden registrando una clase nueva.
- Puertos pequeños y específicos (`ItemReader` / `ItemWriter`, `GameSearch` / `PlatformCatalog`).
- Los casos de uso reciben puertos por constructor; la composición (módulo NestJS) inyecta adaptadores.

**Errores**

- Errores de negocio como valores con `Result<T, E>` del `shared-kernel`; no se lanzan excepciones para casos previstos.
- Tipos de error de dominio: `ValidationError`, `NotFound`, `Forbidden`, `Conflict`, `ExternalServiceUnavailable`.
- Un único filtro global los traduce a **Problem Details (RFC 9457)**. Lo inesperado se registra con id de correlación y sale como 500 genérico, sin trazas.
- El backend no devuelve textos de UI: devuelve códigos de error y claves (`condition.like_new`) que traduce el frontend.

**Datos**

- Nunca se expone una entidad: Mapper/DTO entre dominio, persistencia y API.
- Dinero con el objeto de valor `Money` (entero en unidades mínimas + código ISO 4217). Nunca `number` con decimales para importes.
- Reloj e id generator son puertos (`Clock`, `IdGenerator`); nunca `new Date()` ni `randomUUID()` dentro del dominio o de un caso de uso.
- Drizzle vive solo en `infrastructure`, detrás de repositorios. Consultas siempre parametrizadas.
- Toda migración es reversible o documenta por qué no.

**Seguridad (resumen; detalle en [references/security.md](references/security.md))**

- Cada caso de uso recibe el `userId` del contexto autenticado y filtra por `owner_id`. Nunca se confía en un `ownerId` del cuerpo.
- Recursos de otro usuario devuelven **404**, no 403.
- Toda entrada se valida con Zod en modo estricto (rechaza propiedades desconocidas, limita longitudes).
- Datos de proveedores externos son no confiables: se validan con Zod al recibirlos.
- Ni secretos, ni tokens, ni contraseñas, ni emails completos en logs.

**Testing (detalle en [references/testing.md](references/testing.md))**

- Dominio: Vitest, sin mocks. Casos de uso: fakes en memoria reutilizables, no mocks ad hoc.
- Todo puerto con más de una implementación tiene una batería de **contract tests** que corre contra el fake y contra el adaptador real.
- Todo endpoint nuevo lleva el test de aislamiento: «el usuario B no puede leer ni modificar recursos de A».
- Ningún test llama a IGDB, RAWG ni a ninguna red externa: respuestas grabadas con MSW/nock.
- Umbrales: dominio y aplicación ≥ 90 %, global ≥ 80 %.

## Checklist antes de dar por terminado un cambio

- [ ] El dominio no importa NestJS, Drizzle ni Zod.
- [ ] Hay un caso de uso por acción y el controlador no tiene lógica.
- [ ] Los errores de negocio son `Result`, y el filtro los mapea a Problem Details.
- [ ] La autorización por propietario está en el caso de uso y tiene test.
- [ ] La entrada está validada con Zod estricto y la salida pasa por un DTO.
- [ ] Hay tests de dominio/caso de uso, y de contrato si se añadió un adaptador.
- [ ] El contrato OpenAPI se regenera si cambió la API (el cliente Angular se genera de él).
- [ ] Pasan lint, `tsc --noEmit`, `dependency-cruiser` y los tests.
- [ ] Si se tomó una decisión de arquitectura, hay un ADR nuevo en `docs/adr/`.

## Referencias

- [references/architecture.md](references/architecture.md): capas, estructura de carpetas de un módulo, flujo de una petición, eventos entre módulos.
- [references/patterns.md](references/patterns.md): qué patrón usar y dónde, con ejemplos en TypeScript.
- [references/security.md](references/security.md): autenticación, autorización, entrada/salida, ficheros, terceros, comunidad.
- [references/testing.md](references/testing.md): pirámide, fakes, contract tests, builders, Testcontainers.
