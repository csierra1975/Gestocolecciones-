# 010. Registro sin enumeración de cuentas y envío de emails por puerto

- Estado: Aceptada; el fallo de envío cambia con el [ADR 091](091-fallos-de-envio-de-correos-de-cuenta.md)
- Fecha: 2026-12-13

## Contexto

El registro exige verificar el email. Responder «este email ya existe» permite a un atacante averiguar quién tiene cuenta (enumeración, OWASP ASVS 2.2 / 3.x). Además, el backend tiene que enviar emails de cuenta en el idioma del usuario y poder probarse sin red.

## Decisión

- `POST /auth/register` y `POST /auth/verify-email/resend` responden siempre **202 sin cuerpo**. Si el email ya tiene cuenta, se avisa al titular por email («ya tienes una cuenta») en vez de responder un error. El hash de la contraseña se calcula siempre, antes de buscar el email, para que el tiempo de respuesta tampoco delate la existencia.
- Los tokens de verificación (y de reset) son opacos de 256 bits, se guardan como SHA-256 en `account_tokens`, son de un solo uso, caducan (24 h verificación, 30 min reset) y emitir uno nuevo invalida los anteriores del mismo tipo.
- Un token inválido, usado o caducado responde siempre `400 invalid_token`, sin distinguir el motivo.
- Envío por el puerto `EmailSender` del shared-kernel: SMTP con nodemailer (Mailpit en desarrollo, `SMTP_URL`) y, solo fuera de producción y sin SMTP, un adaptador que escribe el email en el log. En producción `SMTP_URL` es obligatoria. El módulo `identity` compone sus emails con plantillas por idioma detrás de su puerto `AccountMailer`.

## Alternativas

- Responder 409 `email_taken`: mejor experiencia, pero revela qué emails están registrados.
- Proveedor transaccional por API (SES, Postmark...): se decidirá con la plataforma de despliegue (#35); SMTP lo soportan todos.
- Outbox para los emails: llegará con las notificaciones (fase 6). Hasta entonces, si el SMTP falla la petición devuelve 500 y el usuario puede pedir el reenvío.

## Consecuencias

- Positivas: no se filtra la existencia de cuentas; los tests usan fakes del mailer y leen el token enviado.
- Negativas o riesgos: quien se registra con un email ya usado no ve un error en pantalla, solo recibe el email; la interfaz debe decir «revisa tu correo» en todos los casos.
