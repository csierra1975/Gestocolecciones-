# 006. IGDB como proveedor principal y RAWG como respaldo

- Estado: Propuesta
- Fecha: 2026-12-13

## Contexto

Hacen falta metadatos de juegos y plataformas con buena cobertura y coste bajo.

## Decisión

IGDB es el proveedor principal y RAWG el de respaldo, ambos detrás del puerto `MetadataProvider`, con caché, rate limit, reintentos, timeout y circuit breaker como decoradores.

## Alternativas

- Solo RAWG: límite de 20.000 peticiones al mes en el plan gratuito.

## Consecuencias

- Positivas: datos ricos y un respaldo si IGDB falla.
- Negativas: dos adaptadores que mantener; términos de uso por revisar antes de abrir la app.
