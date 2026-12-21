# 081. Enlace secreto renovable para las colecciones no listadas

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

El enlace de una colección con visibilidad `unlisted` era su propio id (ADR 035). No se puede adivinar, pero tampoco cambiar: si se filtraba, la única salida era hacerla privada, y al volver a compartirla se reabría el mismo enlace (#146).

## Decisión

1. **Identificador de enlace aparte** (`collections.share_id`, único), que es lo que lleva la URL `/c/{shareId}`. Empieza siendo el id de la colección, así que **los enlaces ya compartidos siguen funcionando** hasta que alguien los cambia.
2. **`POST /collections/{id}/share-link`** lo sustituye por otro nuevo. Solo su dueña (404 para el resto), con `If-Match` opcional. El anterior deja de funcionar al momento en las vistas públicas y en las páginas para redes.
3. **Quién entra por dónde**: una colección `unlisted` se abre solo con el enlace vigente; una `public`, con el enlace o con su id, que es lo que enlazan el perfil y el portal. En una pública no se puede cambiar (409 `collection_is_public`), porque no cerraría nada.
4. **El id real no sale en las vistas de una colección con enlace**: las respuestas llevan el identificador del enlace.

## Alternativas

- **Token aparte en la URL (`?t=...`)**: rompería los enlaces ya compartidos y habría que arrastrarlo en cada petición y en las tarjetas.
- **Cambiar el id de la colección**: es la clave de los ítems, las valoraciones y los intercambios.
- **Varios enlaces por colección, con caducidad**: más control, pero nadie lo ha pedido.

## Consecuencias

- Una colección que fue pública y pasa a `unlisted` se sigue abriendo con su id hasta que se cambia el enlace.
- Las páginas y tarjetas para redes se guardan en caché 5 y 10 minutos (ADR 061), y las redes conservan la vista previa que ya hubieran leído.
- La migración es compatible hacia atrás: `share_id` tiene un valor por defecto para la versión anterior de la API mientras se actualiza. Para revertirla basta con borrar la columna; los enlaces cambiados volverían a ser el id.
