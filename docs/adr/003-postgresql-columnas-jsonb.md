# 003. PostgreSQL con columnas relacionales y JSONB

- Estado: Aceptada
- Fecha: 2026-12-13

## Contexto

Los ítems tienen campos base comunes y campos variables por clase de ítem y por colección.

## Decisión

PostgreSQL 17. Campos base en columnas (indexables y con integridad); `attributes` y `custom_values` en JSONB validados en la aplicación contra el esquema, con índices GIN. Extensiones `citext`, `pg_trgm` y `unaccent` activadas desde el inicio.

## Alternativas

- MongoDB: peor integridad relacional.
- EAV (una fila por valor): consultas costosas y complejas.

## Consecuencias

- Positivas: consultas flexibles sin migraciones por cada campo nuevo.
- Negativas: la validación de JSONB depende de la aplicación.
