# 040. Valoraciones por dimensión con mediana y mínimo de votos

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

Las colecciones y los ítems públicos se pueden valorar (#41). Una nota única dice poco y una media de pocos votos es fácil de manipular o de interpretar mal, así que hace falta decidir qué se vota, cómo se agrega y qué se enseña.

## Decisión

1. **Por dimensión**, de 1 a 5, cada una por separado. Colecciones: `curation` (selección), `presentation` (presentación) y `variety` (variedad). Ítems: `appeal` (atractivo), `rarity` (rareza) y `condition` (estado). Una dimensión solo vale para su tipo de destino (400 `invalid_dimension`).
2. **Un voto por persona, destino y dimensión.** Volver a votar lo cambia (clave primaria `(user_id, target_kind, target_id, dimension)`) y se puede quitar. Está **prohibido valorar lo propio** (403 `cannot_rate_own`): la dueña de un ítem es la de su colección.
3. **Mediana, no media**, y **mínimo de 3 votos** para enseñarla. Con menos, la API devuelve el número de votos y `median: null`: así un solo voto no identifica a quien lo dio ni pesa de más. Con un número par de votos la mediana es la media de los dos centrales (puede acabar en `.5`). La mediana exacta se calcula en PostgreSQL con `percentile_cont(0.5)`.
4. **Solo sobre contenido público**, como los comentarios (ADR 039): 404 `target_not_found` si no lo es. Límite de 30 votos por minuto y persona.
5. **Endpoints**: `GET /social/{kind}/{id}/ratings` (público, todas las dimensiones del tipo), `GET` y `PUT /social/{kind}/{id}/rating` (lo propio y votar) y `DELETE /social/{kind}/{id}/rating?dimension=…`.

## Consecuencias

- Los votos individuales nunca salen de la API; solo el resumen y los propios de quien los pide.
- Cambiar las dimensiones exige migrar los votos existentes; por eso son una lista corta y estable.
