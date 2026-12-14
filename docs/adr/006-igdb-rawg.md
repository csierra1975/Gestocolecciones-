# 006. IGDB como proveedor principal y RAWG como respaldo

- Estado: Aceptada (términos revisados en el [ADR 028](028-terminos-igdb-rawg.md))
- Fecha: 2026-12-13

## Contexto

Hacen falta metadatos de juegos y plataformas con buena cobertura y coste bajo.

## Decisión

IGDB es el proveedor principal y RAWG el de respaldo, ambos detrás del puerto `MetadataProvider`, con caché, rate limit, reintentos, timeout y circuit breaker como decoradores.

## Alternativas

- Solo RAWG: límite de 20.000 peticiones al mes en el plan gratuito.

## Consecuencias

- Positivas: datos ricos y un respaldo si IGDB falla.
- Negativas: dos adaptadores que mantener. IGDB es gratis solo para uso no comercial (ADR 028).
