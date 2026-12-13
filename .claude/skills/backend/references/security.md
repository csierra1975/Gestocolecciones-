# Seguridad del backend

Objetivo: **OWASP ASVS nivel 2** y cubrir el **OWASP Top 10**. El riesgo principal de esta app es el acceso a datos de otro usuario (IDOR): la autorización por propietario es la regla más importante del backend.

## Autorización

- Cada caso de uso recibe `userId` del contexto autenticado y filtra por `owner_id` en la consulta, no después.
- Nunca se usa un `ownerId`, `userId` o rol que venga en el cuerpo, la query o una cabecera del cliente.
- Recurso ajeno o inexistente: **404** en ambos casos (no se revela su existencia).
- Roles mínimos (`user`, `admin`) con guards. El admin no ve el contenido de colecciones por defecto.
- Moderadores solo acceden a un mensaje concreto tras un reporte, y queda auditado.
- Cada endpoint tiene su test «B no puede leer ni modificar lo de A».

## Autenticación y sesiones

- Contraseñas con **Argon2id** (parámetros OWASP), mínimo 12 caracteres, comprobación contra contraseñas filtradas (HIBP por k-anonimato), sin reglas de composición arbitrarias.
- Token de acceso JWT de 10–15 min firmado con clave asimétrica (EdDSA o RS256). El frontend lo guarda solo en memoria.
- Refresh token opaco en cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`, guardado hasheado, rota en cada uso y detecta reutilización (revoca toda la familia).
- `/auth/refresh` exige además token anti-CSRF de doble envío.
- Tokens de verificación de email y reset: un solo uso, hasheados, con caducidad.
- Mensajes de error de login genéricos; bloqueo progresivo y rate limit por IP y por cuenta.

## Entrada y salida

- Toda entrada validada con Zod estricto (`.strict()`): tipos, longitudes, enumerados, rechazo de propiedades desconocidas. Límite de tamaño del cuerpo.
- Consultas siempre parametrizadas. Los filtros por JSONB se construyen con claves validadas contra el esquema de la colección, nunca concatenando texto del usuario.
- Salida por DTO explícito: nunca serializar una entidad o una fila. Las vistas públicas usan DTOs propios que solo incluyen campos marcados como públicos (precio pagado, números de serie y email nunca salen).
- Cabeceras con Helmet: CSP estricta, HSTS, `X-Content-Type-Options`, `Referrer-Policy`. CORS solo para el origen del frontend.
- Contenido de usuarios en Markdown limitado, renderizado en servidor con lista blanca (sanitize-html o DOMPurify en servidor).

## Ficheros subidos

- Tipo por firma real (magic bytes), no por extensión ni `Content-Type`. Máximo 5 MB.
- Reprocesar con Sharp para quitar EXIF y ubicación.
- Almacenamiento privado, nombres aleatorios, servidos con URLs firmadas de corta duración.

## Terceros y SSRF

- Las llamadas a proveedores salen solo del backend y solo a hosts de una lista blanca.
- Respuestas de proveedores validadas con Zod y tratadas como no confiables.
- Noticias: solo fuentes registradas por un administrador, con timeout y tamaño máximo.
- Enlaces en mensajes sin vista previa automática.

## Abuso y rate limiting

- Rate limit global y por endpoint sensible (login, registro, reset, `/metadata/search`, comentarios, mensajes, propuestas de intercambio).
- Límites más bajos para cuentas nuevas.
- Valoraciones: un voto por usuario, prohibido valorar lo propio.

## Secretos, logs y cadena de suministro

- Secretos solo en variables de entorno o gestor de secretos; nunca en el repo ni en tests. Gitleaks en CI.
- Logs sin contraseñas, tokens ni cookies; emails enmascarados. Auditoría de acciones de cuenta.
- Dependencias con lockfile; no añadir una dependencia sin justificarla en el PR (mantenimiento, licencia, tamaño). `npm audit`, Dependabot/Renovate, CodeQL o Semgrep.
- Contenedores sin root, imagen mínima, escaneo con Trivy.

## Revisión rápida para un endpoint nuevo

- [ ] ¿Requiere autenticación? ¿Qué guard lo protege?
- [ ] ¿Filtra por propietario en la consulta? ¿Devuelve 404 para lo ajeno?
- [ ] ¿Valida con Zod estricto y limita tamaños?
- [ ] ¿La respuesta es un DTO que no filtra campos privados?
- [ ] ¿Necesita rate limit propio?
- [ ] ¿Registra algo sensible en logs?
- [ ] ¿Tiene test de aislamiento entre usuarios?
