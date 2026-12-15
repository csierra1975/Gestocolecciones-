# 041. Notificaciones en la app con bandeja de salida y SSE

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

Las personas deben enterarse de que alguien las sigue o comenta su contenido (#42) sin recargar la página. Los eventos de dominio viajan por un bus en proceso (ADR 037), que no es duradero: si el servidor se cae o un manejador falla, el evento se pierde.

## Decisión

1. **Bandeja de salida (`outbox_events`)**. Un suscriptor del bus guarda el evento serializado (`FollowCreated`, `CommentPosted`) y avisa al procesador. Este reclama lotes de 20 con `FOR UPDATE SKIP LOCKED` y un bloqueo de 30 s, crea los avisos y marca el evento como procesado en **una sola transacción**. Si falla, lo libera con reintento escalonado (`intentos × 5 s`); tras 5 intentos queda en `failed_at` (cola de errores) y se informa.
2. **Entrega idempotente**: `notifications` tiene clave única `(outbox_event_id, destinatario)`, así que reprocesar un evento no duplica avisos.
3. **Sin avisos a uno mismo.** Solo hay dos tipos: `new_follower` y `new_comment` (a la dueña del contenido comentado). Los datos del aviso son una lista blanca (alias y nombre visibles, ids de colección e ítem), nunca el cuerpo del comentario.
4. **Honestidad sobre la atomicidad**: el bus es en proceso y no hay transacción compartida entre módulos, así que un fallo entre la confirmación del cambio de negocio y la escritura en la bandeja pierde el aviso. Es aceptable para avisos informativos; la atomicidad completa exigiría pasar la transacción entre módulos o reconstruir desde las tablas de origen.
5. **SSE** en `GET /me/notifications/stream`. `EventSource` no permite la cabecera `Authorization`, así que el cliente usa `fetch` con un lector de flujo y el token de acceso. Evento `notification` con `{notification, unread}`, latido cada 25 s, vida máxima de 10 min (el cliente reconecta) y máximo 3 conexiones por persona (se cierra la más antigua).
6. **Un hub en memoria** reparte a las conexiones del propio proceso. Con varias réplicas haría falta Redis pub/sub; hoy se despliega una sola instancia. Mientras tanto la lista (`GET /me/notifications`, paginada por cursor) es la fuente de verdad y el cliente la recarga al reconectar.
7. **nginx** sirve el flujo sin búfer (`proxy_buffering off`) y con lectura larga.

## Consecuencias

- Los avisos sobreviven a reinicios una vez escritos en la bandeja, y el procesador es seguro con varios trabajadores.
- Añadir un tipo de aviso es añadir una regla en `notification-rules.ts` y un valor en el contrato.
