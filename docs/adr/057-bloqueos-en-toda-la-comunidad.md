# 057. Los bloqueos se aplican en toda la comunidad

- Estado: Aceptada
- Fecha: 2026-12-16
- Amplía: [043](043-denuncias-bloqueos-y-cola-de-moderacion.md), punto 6

## Contexto

El ADR 043 hizo que un bloqueo impidiera los mensajes (y el 044, los intercambios), y dejó como mejora que filtrara comentarios, avisos y seguimientos. Así, quien había sido bloqueado podía seguir comentando, dando me gusta y valorando lo público de la otra persona, seguirla y generarle avisos. La auditoría de autorización (#142) lo señaló.

El obstáculo es de dependencias: `moderation` depende de `social` y `profiles`, así que estos no pueden importar `ModerationModule` para preguntar por los bloqueos sin crear un ciclo.

## Decisión

1. **Puerto en el shared-kernel.** `BlockChecker` (`areBlocked(a, b)`, en cualquier sentido) con el token `BLOCK_CHECKER`. Lo implementa `moderation` en un módulo propio y global, `BlockCheckerModule`, que solo contiene el repositorio de bloqueos y `AreBlocked`. `ModerationModule` lo importa y lo reexporta. `social`, `profiles` y `notifications` inyectan el token sin importar `moderation`.
2. **Qué se impide.** Entre dos personas bloqueadas (en cualquier sentido):
   - comentar, dar me gusta y valorar el contenido público de la otra (`PostComment`, `LikeTarget`, `RateTarget`);
   - seguirse (`FollowProfile`);
   - recibir avisos provocados por la otra: seguimientos, comentarios y coincidencias de la lista de deseos con sus anuncios. Se filtra al repartir el outbox, así que también cae un evento anterior al bloqueo.

   La respuesta es 403 `interaction_not_allowed`, sin decir quién bloqueó a quién, como en mensajes e intercambios.

3. **Al bloquear se cortan los seguimientos** en los dos sentidos. `BlockUser` llama a un puerto `Follows` de moderation, que implementa el caso de uso `SeverFollows` de profiles. Desbloquear no los restaura.
4. **Lo que no cambia.** Leer lo público sigue abierto a cualquiera, también sin cuenta: bloquear no oculta contenido. Quitar un me gusta o una valoración propios se sigue permitiendo. Los comentarios anteriores al bloqueo se quedan; se pueden denunciar.

## Consecuencias

- Un bloqueo protege de todas las interacciones directas, no solo de los mensajes.
- Cada me gusta, valoración, comentario y seguimiento hace una consulta más (por índice) a la tabla de bloqueos.
- Mensajes e intercambios siguen con su propio adaptador de `AreBlocked`; se pueden pasar al puerto común más adelante sin cambiar el comportamiento.
