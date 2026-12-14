# 011. Rate limiting en Redis y bloqueo progresivo de login

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Login, registro, reenvío de verificación y reset de contraseña son objetivo de fuerza bruta, relleno de credenciales y envío masivo de emails. La API puede correr en varias instancias, así que los contadores tienen que ser compartidos.

## Decisión

- **Rate limiting propio detrás del puerto `RateLimiter`** (shared-kernel), con adaptador Redis de ventana fija (`INCR` + `PEXPIRE NX` en una transacción) y fake en memoria. Un guard global (`RateLimitGuard`) aplica a todas las rutas un límite por IP (`RATE_LIMIT_GLOBAL_PER_MINUTE`, 300) y los límites de `@RateLimit(...)` de cada ruta, por IP o por el email del cuerpo (guardado como hash). Responde `429 too_many_requests` con `Retry-After`.
- Límites de cuenta: login 10/min por IP; registro, reenvío y «he olvidado mi contraseña» 5 cada 15 min por IP y 3 por hora por email; verificación y reset 10 cada 15 min por IP; refresh 30/min por IP.
- **Bloqueo progresivo de login** en el caso de uso `LogIn`, con el servicio `LoginThrottle` y el puerto `LoginAttemptStore` (Redis). Por cuenta: a partir de 5 fallos seguidos, 1, 2, 4, 8 y hasta 15 minutos. Por IP: a partir de 20, hasta 1 hora. Durante el bloqueo no se comprueba la contraseña y se responde `429 login_locked` con `Retry-After`. La clave de cuenta es el email recibido, exista o no, para no revelar qué cuentas existen. Un login correcto limpia la cuenta, no la IP.
- Si Redis no responde, ambos adaptadores dejan pasar (**fail-open**) y avisan en el log.

## Alternativas

- `@fastify/rate-limit`: no encaja con los guards y metadatos de NestJS ni con los puertos, y no cubre el bloqueo por cuenta.
- `@nestjs/throttler`: su almacén Redis es de terceros y tampoco cubre el bloqueo progresivo.
- Bloqueo permanente tras N fallos: permitiría a cualquiera dejar sin acceso a otro usuario.
- Fail-closed sin Redis: una caída de Redis tumbaría el login de todos.

## Consecuencias

- Positivas: límites compartidos entre instancias, probados con la misma batería de contrato contra memoria y Redis real.
- Negativas o riesgos: ventana fija (permite ráfagas en el cambio de ventana); con Redis caído no hay límites. Detrás de un proxy, la IP depende de `trustProxy`, activo solo en producción.
