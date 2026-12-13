# 007. JWT corto en memoria y refresh token opaco en cookie HttpOnly

- Estado: Propuesta
- Fecha: 2026-12-13

## Contexto

La sesión debe resistir XSS y CSRF (OWASP ASVS nivel 2).

## Decisión

Token de acceso JWT de 10 a 15 minutos, firmado con clave asimétrica y guardado solo en memoria del frontend. Refresh token opaco en cookie `HttpOnly`, `Secure`, `SameSite=Strict`, limitada a `/api/v1/auth`, guardado hasheado, rotado en cada uso y con detección de reutilización.

## Alternativas

- Sesiones de servidor puras: más estado compartido y peor encaje con la API.
- JWT en localStorage: vulnerable a XSS.

## Consecuencias

- Positivas: un XSS no puede robar el refresh token.
- Negativas: más lógica en el interceptor del frontend (renovación en cola).
