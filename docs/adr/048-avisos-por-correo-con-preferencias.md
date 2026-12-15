# 048. Avisos por correo con preferencias

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

Los avisos de la aplicación (ADR 041) solo se ven dentro de la app. #50 pide que quien quiera los reciba también por correo, sin saturar a nadie ni exponer datos de terceros.

## Decisión

1. **Opt-in.** Las preferencias (`notification_preferences`: una fila por cuenta, con `email_new_follower` y `email_new_comment`) empiezan **apagadas**: sin fila, no se envía ningún correo. `GET` y `PUT /me/notification-preferences` las leen y reemplazan por completo (cuerpo estricto: los dos campos y nada más). Borrar la cuenta borra las preferencias (ON DELETE CASCADE).
2. **Dónde se envía.** El procesador del outbox (`DispatchOutbox`) crea los avisos de la app como siempre; **después** de dejar el evento como procesado, y solo si la persona activó ese tipo, pide el correo a un puerto `NotificationMailer`. Un reintento del evento nunca repite el correo, y un fallo del correo (SMTP caído) no pierde ni repite el aviso de la app: el correo es «como mucho una vez», se anota en el registro (solo el id del aviso, nunca direcciones) y no se reintenta.
3. **Dirección e idioma.** Los guarda `identity`; el módulo expone un caso de uso `FindAccountContact` que solo devuelve cuentas con el email **verificado**. `notifications` nunca ve contraseñas ni otros datos de la cuenta.
4. **Contenido.** Plantillas de solo texto en español e inglés (según el idioma de la cuenta). Solo llevan el **alias** de quien provoca el aviso (nunca su nombre visible, que podría llevar saltos de línea), el enlace a los avisos y el enlace para desactivar el correo (`/notifications/preferences`). El envío usa el `EmailSender` compartido (SMTP, o el registro en desarrollo).
5. **Qué avisos hay.** Los que ya existen: nuevo seguidor y nuevo comentario. Los intercambios (ADR 044) y el tablón (ADR 046) todavía **no** generan avisos, ni en la app ni por correo; añadirlos será generar su evento y su regla, y el correo saldrá con sus plantillas y su preferencia.

## Consecuencias

- Nadie recibe correo sin haberlo pedido, y siempre puede apagarlo desde el propio mensaje.
- Si el SMTP falla en ese momento, el correo se pierde (el aviso sigue en la app). Aceptable para avisos de baja urgencia; si hiciera falta entrega garantizada, el correo pasaría a su propia cola con reintentos.
- No hay resumen diario ni agrupación de correos: cada aviso es un correo. Los límites de seguir y comentar (ADR 038) acotan el volumen.
