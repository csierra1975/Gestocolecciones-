# 037. Portal de novedades y feed con una proyección de actividad alimentada por eventos

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

La comunidad necesita un portal público con lo último que se comparte y un feed con las novedades de la gente que sigues (#39). Las novedades nacen en `collections` (altas de ítems, publicación de colecciones), pero quién sigue a quién vive en `profiles` (ADR 036) y la privacidad puede cambiar después (ADR 035).

## Decisión

1. **Módulo `activity` propio** con la tabla `activity_entries` (`actor_id`, `type`, `collection_id`, `item_ids`, `item_count`, `occurred_at`). Se alimenta de los eventos de dominio `ItemAdded` y `CollectionPublished` del bus en proceso; no consulta tablas de otros módulos.
2. **Qué se registra**: `item_added` y `collection_published`. `CollectionPublished` se emite solo la primera vez que una colección deja de ser privada; volver a publicarla no se anuncia otra vez. Los ítems creados ya ocultos no se registran.
3. **Agrupación**: las altas de la misma persona en la misma colección durante una hora se suman a la misma novedad (una importación de 200 juegos es una sola entrada). Se guardan hasta cuatro ids para la vista previa y el total en `item_count`.
4. **La privacidad se resuelve al leer**, no al escribir: cada página se cruza con el contenido público actual (`FindPublicContent` en `collections`) y con los perfiles (`FindProfiles` en `profiles`). Si una colección vuelve a ser privada, un ítem se oculta o la persona borra su perfil, sus novedades desaparecen al instante. Para rellenar la página se leen como mucho cinco tandas.
5. **Endpoints**: `GET /portal` es público, con `Cache-Control: public, max-age=60`; `GET /me/feed` necesita sesión y enseña solo a quien sigues. Ambos paginan por cursor (fecha e id) y devuelven el alias, nunca el id de la cuenta.

## Consecuencias

- Añadir tipos de novedad (reseñas, logros) es suscribirse a otro evento.
- Una persona sin perfil público no aparece nunca, aunque sus colecciones sean públicas.
- El feed de alguien que sigue a mucha gente filtra por `actor_id`; si crece, se podrá materializar por persona.
