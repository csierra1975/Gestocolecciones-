# 043. Denuncias, bloqueos y cola de moderación auditada

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

Con comentarios, valoraciones y mensajes privados hace falta que las personas puedan protegerse (bloquear), avisar de abusos (denunciar) y que quien modera (ADR 038) tenga una cola de trabajo con trazabilidad (#44).

## Decisión

1. **Módulo `moderation`** con tres piezas: denuncias, bloqueos y diario de auditoría.
2. **Denunciar** (`POST /reports`): comentarios, colecciones e ítems públicos y personas (por alias). Motivos cerrados (`spam`, `harassment`, `inappropriate`, `illegal`, `other`) y detalle opcional de hasta 500 caracteres. No se puede denunciar lo propio (403 `cannot_report_own`), ni lo que no existe o no es público (404 `target_not_found`), ni dos veces lo mismo mientras siga abierta (409 `already_reported`, con índice único parcial). Límite de 10 denuncias por hora. Los mensajes privados no se denuncian por ahora: moderar su contenido exigiría leerlos y eso se decidirá aparte.
3. **La denuncia guarda una copia** de lo denunciado (el texto del comentario, el nombre de la colección...), para que moderación vea lo que se denunció aunque después se edite o se retire.
4. **Cola de moderación** (`/moderation/reports`, solo `moderator` y `admin`): las denuncias más antiguas primero, filtradas por estado (`open`, `dismissed`, `actioned`). Cada denuncia se cierra una sola vez: `dismissed` (sin infracción) o `actioned` (con infracción) con una nota opcional. Al cerrar con infracción un **comentario**, se retira al momento; para colecciones, ítems y personas la API solo registra la decisión y quien modera actúa por el procedimiento de `docs/normas-comunidad.md` (retirar a mano es una acción que hoy no tiene endpoint).
5. **Acceso auditado**: listar la cola, abrir una denuncia, cerrarla y leer el propio diario escriben una entrada (`moderation_audit`: quién, qué acción, sobre qué denuncia y cuándo) **antes** de devolver nada; si no se puede auditar, no se atiende la petición. El diario (`GET /moderation/audit`) solo lo lee `admin`. Solo se añade, nunca se modifica.
6. **Bloquear** (`PUT /profiles/{handle}/block`, idempotente): quien bloquea y quien es bloqueado no pueden abrir conversaciones ni escribirse (`messaging` consulta `AreBlocked` y responde 403 `message_not_allowed` sin decir quién bloqueó a quién). Hay lista (`GET /me/blocks`) y se deshace con `DELETE`. Los bloqueos todavía no filtran comentarios, avisos ni seguimientos; queda como mejora (hecha en el [ADR 057](057-bloqueos-en-toda-la-comunidad.md)).
7. **Normas de la comunidad** en `docs/normas-comunidad.md` y en la página `/rules`, con el procedimiento de retirada.

## Consecuencias

- Moderación no lee mensajes privados ni borra cuentas: son decisiones con más impacto que se tomarán por separado.
- El diario crece con cada acceso; si llegara a pesar, se archivará por fecha.
- `messaging` depende de `moderation` (solo de su caso de uso `AreBlocked`); `moderation` depende de `social`, `collections` y `profiles`.
