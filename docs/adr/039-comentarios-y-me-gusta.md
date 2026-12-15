# 039. Comentarios y me gusta en un módulo `social`

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

La comunidad empieza a interactuar (#40): comentar y dar me gusta a colecciones e ítems públicos. Los comentarios son texto de desconocidos que otras personas leen, así que la seguridad pesa más que la comodidad.

## Decisión

1. **Módulo `social`** con las tablas `comments` y `likes`. El destino es polimórfico (`collections` o `items`), sin clave foránea al destino; la clave a `users` (borrado en cascada) vive solo en la migración. Lo que ya no es público deja de verse y de aceptar interacción, aunque sus filas sigan ahí.
2. **Solo sobre contenido público.** Cada operación pregunta a `collections` (`FindPublicContent`) si el destino es público ahora mismo; si no, responde 404 `target_not_found`, igual que si no existiera. Un ítem es público solo si lo es su colección y no está oculto.
3. **Markdown limitado y saneado en el servidor.** Se admiten negrita, cursiva, código en línea, enlaces `http(s)` y saltos de línea. Se quitan el HTML, las imágenes (queda su texto), los enlaces con otro esquema (`javascript:`, `data:`...), los caracteres de control y las marcas de dirección de texto. El cuerpo guardado ya está saneado (hasta 2000 caracteres). El cliente no pinta HTML: monta el texto con un intérprete propio, así que aunque el saneado fallara no habría inyección.
4. **Hace falta perfil para comentar** (409 `profile_required`), como al seguir: el comentario lleva el alias, nunca el id de la cuenta. Quien borra su perfil deja de salir en los comentarios.
5. **Límite por persona** con el `RateLimiter` existente: 3 comentarios cada 10 minutos mientras el perfil tiene menos de 7 días, y 20 después; 60 me gusta por minuto. Se responde 429 con `Retry-After`.
6. **Retirar**: un comentario se retira (marca `deleted_at`, no se borra) por su autora o por quien tenga rol `moderator` o `admin` (ADR 038). El comentario retirado no se lista. Editar comentarios queda fuera por ahora.
7. **Endpoints**: `GET` y `POST /social/{kind}/{id}/comments` (el listado es público y paginado por cursor, del más antiguo al más reciente), `DELETE /social/comments/{id}`, `GET /social/{kind}/{id}/likes` (público, el total) y `GET`, `PUT` y `DELETE /social/{kind}/{id}/like` (el estado propio y dar o quitar, idempotentes).

## Consecuencias

- Los reportes y la cola de moderación (#44) se apoyarán en `deleted_at` y en el rol de moderación.
- Las notificaciones (#42) podrán suscribirse a un evento de comentario nuevo.
