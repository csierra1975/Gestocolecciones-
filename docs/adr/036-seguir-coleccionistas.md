# 036. Seguir a coleccionistas dentro del módulo de perfiles

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

La comunidad necesita que una persona pueda seguir a otra (#38), para ver sus seguidores y seguidos y, en la fase siguiente, alimentar el feed de novedades de la gente que sigue (#39). El seguimiento une dos perfiles públicos (ADR 034).

## Decisión

1. **En el módulo `profiles`**: un seguimiento es una relación entre dos perfiles, así que vive junto a ellos. La tabla `follows` (`follower_id`, `followee_id`, `created_at`) tiene clave primaria compuesta, una restricción que impide seguirse a sí mismo y claves foráneas a `profiles` con borrado en cascada (mismo módulo).
2. **Hace falta perfil propio para seguir** (409 `profile_required`). Así las listas de seguidores, que son públicas, solo enseñan alias y nombre visible, nunca datos de la cuenta, y nadie aparece en la comunidad sin haberlo decidido.
3. **Endpoints**: `PUT` y `DELETE /profiles/{handle}/follow` son idempotentes y responden 204; `GET /profiles/{handle}/follow` dice si la persona autenticada le sigue. `GET /profiles/{handle}/followers` y `/following` son públicos, paginados por cursor (fecha del seguimiento e id) y devuelven `ProfileSummary` (alias y nombre visible).
4. **Contadores** en el perfil público: `followers` y `following`.
5. Seguir colecciones queda fuera de esta fase.

## Consecuencias

- El feed de seguidos (#39) puede leer `follows` por `follower_id` (índice `follows_follower_idx`).
- Borrar el perfil borra sus seguimientos en las dos direcciones.
