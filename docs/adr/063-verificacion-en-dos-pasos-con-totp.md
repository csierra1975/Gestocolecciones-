# 063. Verificación en dos pasos con TOTP y códigos de recuperación

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El documento de diseño (sección «Seguridad») deja para después de la fase 9 la verificación en dos pasos (TOTP y passkeys) y el login social (#66). Este ADR cubre la primera parte: un segundo factor TOTP opcional que funcione con cualquier app de autenticación (Google Authenticator, Aegis, 1Password...), con una salida si se pierde el móvil. Las passkeys y el login social tendrán su propio ADR.

## Decisión

1. **TOTP de la RFC 6238** con los parámetros que entienden todas las apps: HMAC-SHA1, 6 dígitos, pasos de 30 s y un paso de desfase admitido a cada lado. Se implementa sobre `node:crypto` (adaptador `Rfc6238Totp` del puerto `Totp`), sin dependencias de terceros, y lo cubren los vectores de la RFC. Secreto de 160 bits en Base32; el QR codifica una URI `otpauth://` que dibuja el frontend.
2. **Opcional para todos**, también para moderación y administración. Se activa en dos pasos: con la contraseña actual se genera un secreto pendiente (una sesión robada no puede activarlo y dejar fuera al dueño) y con un primer código válido se confirma. Solo entonces protege el login.
3. **El secreto se guarda cifrado** con AES-256-GCM (puerto `SecretCipher`, formato versionado `v1.<iv>.<tag>.<datos>`) y la clave `MFA_ENCRYPTION_KEY` (32 bytes en base64), obligatoria en producción. Un volcado de la base de datos no basta para generar códigos. Fuera de producción, sin clave, se usa una fija de desarrollo.
4. **Sin repetición**: se guarda el último paso aceptado y una actualización atómica rechaza el mismo código o uno anterior, aunque siga en su ventana.
5. **Diez códigos de recuperación** de un solo uso al confirmar: 12 símbolos de un alfabeto de 32 sin caracteres confundibles (60 bits), mostrados como `ABCD-EFGH-JKMN`, que se aceptan escritos de cualquier forma. Solo se guarda su SHA-256 (tienen entropía completa, como los tokens opacos). Se pueden renovar con un código válido, lo que anula los anteriores.
6. **Login en dos pasos**: `POST /auth/login` responde igual que antes si la cuenta no tiene TOTP. Si lo tiene, en lugar de la sesión devuelve `{ mfaRequired, mfaToken, expiresAt }`, sin cookies. `mfaToken` es un token de un solo uso de `account_tokens` (propósito `mfa_challenge`) que caduca a los 5 minutos; pedir otro anula el anterior. `POST /auth/login/mfa` con el token y un código TOTP o de recuperación abre la sesión. Un código erróneo no gasta el reto.
7. **Bloqueo propio del segundo factor**: los fallos de código usan el mismo bloqueo progresivo por cuenta y por IP que el login (ADR 011), pero con contadores aparte. Así, acertar la contraseña (que limpia los de la cuenta) no reinicia los intentos de adivinar el código. Desactivar o renovar códigos desde los ajustes pide un código y comparte esos contadores, de modo que una sesión robada no da intentos extra.
8. **Endpoints de la cuenta autenticada** (`own-scope`, solo la persona del token): `GET /me/two-factor`, `POST /me/two-factor/totp/setup`, `.../totp/confirm`, `.../totp/disable` y `/me/two-factor/recovery-codes`. Activar y desactivar mandan un aviso de seguridad por email.
9. **Restablecer la contraseña no quita el segundo factor**. Quien pierda el móvil y los códigos tiene que pasar por soporte.
10. Migración 0039: tablas `user_totp_factors` (una fila por usuario) y `user_recovery_codes`, y el propósito `mfa_challenge` en `account_tokens`.

## Alternativas

- Una librería como `otplib`: añade dependencias para unas 40 líneas de código bien especificado y con vectores de prueba.
- Guardar la semilla en claro, como hacen muchas aplicaciones: con una fuga de la base de datos el segundo factor dejaría de servir.
- Hashear los códigos de recuperación con Argon2: comprobar uno obligaría a probar contra los diez hashes, y con 60 bits de entropía SHA-256 basta.
- Devolver el reto como un error 401 con extensiones: el frontend lo trataría como sesión caducada, y un 200 con otra forma es más fácil de tipar en el cliente generado.
- SMS o email como segundo factor: SMS es vulnerable al cambio de SIM y cuesta dinero, y el email ya es lo que se usa para restablecer la contraseña.

## Consecuencias

- Positivas: segundo factor estándar sin servicios externos ni costes; la sesión y los tokens existentes no cambian.
- Negativas o riesgos: si se pierde `MFA_ENCRYPTION_KEY`, nadie con TOTP puede entrar hasta desactivarlo a mano en la base de datos, así que la clave se guarda con las copias de seguridad. Rotar la clave exigirá una tarea que vuelva a cifrar las semillas (el formato ya lleva versión).
