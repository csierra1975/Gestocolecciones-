# 007. JWT corto en memoria y refresh token opaco en cookie HttpOnly

- Estado: Aceptada
- Fecha: 2026-12-13

## Contexto

La sesión debe resistir XSS y CSRF (OWASP ASVS nivel 2).

## Decisión

Token de acceso JWT de 10 a 15 minutos, firmado con clave asimétrica y guardado solo en memoria del frontend. Refresh token opaco en cookie `HttpOnly`, `Secure`, `SameSite=Strict`, limitada a `/api/v1/auth`, guardado hasheado, rotado en cada uso y con detección de reutilización.

### Implementación (fase 1)

- JWT con `jose`, firmado con **Ed25519 (EdDSA)**, `typ: at+jwt` (RFC 9068), emisor y audiencia fijos; al verificar solo se acepta EdDSA. Vida configurable de 1 a 15 minutos (`JWT_ACCESS_TTL_SECONDS`, 15 por defecto). Claves en `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEY`, obligatorias en producción; en desarrollo se genera un par efímero.
- Refresh token opaco de 256 bits en la cookie `refresh_token` (`HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`), guardado como SHA-256 en `refresh_tokens`, con vida de `REFRESH_TOKEN_TTL_DAYS` (30). Cada uso lo revoca como `rotated` y emite un sucesor en la misma familia; presentar uno ya rotado revoca la familia entera (`reuse_detected`).
- Anti-CSRF de doble envío en `/auth/refresh` y `/auth/logout`: cookie `XSRF-TOKEN` legible y cabecera `X-XSRF-TOKEN`, los nombres que Angular usa por defecto. Comparación en tiempo constante.
- Guard global: toda ruta exige `Authorization: Bearer` salvo las marcadas con `@Public()`; `@Roles('admin')` restringe por rol (403).
- Errores de login genéricos (`401 invalid_credentials`) para email inexistente, contraseña incorrecta o cuenta desactivada, con un hash señuelo para igualar tiempos. Solo con la contraseña correcta se responde `403 email_not_verified`.
- Dos pestañas que renuevan a la vez con el mismo refresh token disparan la detección de reutilización: el interceptor del frontend debe renovar una sola vez y en cola.

## Alternativas

- Sesiones de servidor puras: más estado compartido y peor encaje con la API.
- JWT en localStorage: vulnerable a XSS.

## Consecuencias

- Positivas: un XSS no puede robar el refresh token.
- Negativas: más lógica en el interceptor del frontend (renovación en cola).
