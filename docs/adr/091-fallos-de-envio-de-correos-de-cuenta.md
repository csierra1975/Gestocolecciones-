# 091. Un fallo al enviar un correo de cuenta no cambia la respuesta

- Estado: Aceptada
- Fecha: 2026-12-29

## Contexto

El [ADR 010](010-registro-sin-enumeracion-y-emails.md) evita que el registro y la recuperación de contraseña revelen qué cuentas existen, pero aceptaba un 500 si fallaba el SMTP. Solo se envía correo cuando la cuenta existe, así que con el servidor de correo caído «he olvidado mi contraseña» respondía 500 para una cuenta real y 202 para una inexistente. Además, los avisos posteriores a un cambio (contraseña, segundo factor, passkey) devolvían error cuando el cambio ya estaba hecho.

## Decisión

`TemplatedAccountMailer` captura los fallos del envío y los registra con el código del error, sin el destinatario. La petición responde igual que si el correo hubiera salido.

## Alternativas

- Enviar por outbox con reintentos: no pierde correos y además iguala los tiempos de respuesta, pero pide una tabla y una tarea nuevas y guardar el token en claro hasta enviarlo.
- Capturar en cada caso de uso: repite lo mismo en ocho sitios y se olvida en el siguiente.

## Consecuencias

- Positivas: el código de respuesta ya no delata cuentas cuando falla el correo.
- Negativas o riesgos:
  - Un correo perdido no se reintenta: la persona tiene que volver a pedirlo.
  - El fallo solo se ve en los logs hasta que haya un recolector de errores.
  - El tiempo de respuesta todavía puede diferir, porque solo las cuentas existentes intentan el envío.
