# 050. Préstamos con aviso de vencimiento

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

Quien presta un ítem (un juego, una consola) acaba sin saber a quién se lo dejó ni cuándo. #56 pide registrar préstamos y devoluciones, y recordatorios.

## Decisión

1. **Módulo `loans`**, privado: `GET /me/loans?status=active|returned` (por defecto, activos), `POST /me/loans` y `POST /me/loans/{id}/return`. Ajeno o inexistente es 404. Quien recibe el ítem es un **nombre en texto libre** (hasta 80 caracteres, sin enlaces): no tiene por qué usar la app. Nota opcional (hasta 300) y fecha prevista de devolución opcional (AAAA-MM-DD, no anterior a hoy en UTC).
2. **Solo se prestan ítems propios** (404 `item_not_found` si es ajeno o no existe) y **un ítem, a una persona a la vez**: un índice único parcial (`item_id` donde `returned_at is null`) lo garantiza y el caso de uso responde 409 `item_already_lent`. Devolver dos veces es 409 `loan_already_returned`. El préstamo devuelto queda en el historial; no cambia el estado del ítem.
3. **El préstamo guarda el título del ítem al prestarlo**, así el listado no depende de `collections`; las claves foráneas a `users` e `items` son `ON DELETE CASCADE` (borrar el ítem borra su historial de préstamos).
4. **Recordatorios.** Una pasada periódica (`LOANS_REMINDER_ENABLED`, `LOANS_REMINDER_INTERVAL_MINUTES`, por defecto cada hora; como el agregador de noticias, ADR 047) busca préstamos sin devolver con la fecha ya pasada y sin avisar. Por cada uno anota `reminded_at` y publica `LoanOverdue`; `notifications` lo convierte en un aviso `loan_overdue` para quien prestó, a través del outbox (ADR 041). **Se avisa una sola vez por préstamo** y se anota antes de publicar: si algo falla, no se repite. La migración amplía el `CHECK` de tipos de aviso.
5. **Sin correo, de momento**, igual que los deseos (ADR 049): `wantsEmailFor('loan_overdue')` es falso y el aviso solo sale en la app. El aviso lleva el título del ítem (reutiliza `adTitle` de la notificación) y enlaza a `/loans`; su «actor» es la propia persona, por eso la interfaz no lo muestra.
6. **Interfaz.** `/loans` lista activos e historial y permite marcar como devuelto. El formulario para prestar aparece al llegar desde el detalle de un ítem propio («Prestar este ítem», `/loans?item=…&title=…`); no hay selector de ítems propio.

## Consecuencias

- El aviso depende de la pasada periódica: llega con un retraso de hasta el intervalo configurado desde que vence el día.
- Se compara el día en UTC, no en la zona horaria de la persona.
- El préstamo no avisa a quien tiene el ítem: la app no lo conoce.
- Prestar desde un selector de ítems, o recordar antes de que venza, serían mejoras naturales.
