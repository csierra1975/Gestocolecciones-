# 008. Drizzle ORM detrás de repositorios

- Estado: Aceptada
- Fecha: 2026-12-13

## Contexto

Hace falta SQL tipado, migraciones y control sobre JSONB sin que el dominio conozca el ORM.

## Decisión

Drizzle ORM con `drizzle-kit` para migraciones (`apps/backend/drizzle/`). Solo se usa en `infrastructure`; el dominio y los casos de uso trabajan con puertos de repositorio.

## Alternativas

- Prisma: cliente generado y menos control sobre SQL y JSONB.
- MikroORM o TypeORM: más magia y acoplamiento con entidades decoradas.

## Consecuencias

- Positivas: SQL explícito y tipado.
- Negativas: menos utilidades de alto nivel que otros ORM.
