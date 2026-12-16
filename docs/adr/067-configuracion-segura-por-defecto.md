# 067. Configuración segura por defecto y bloqueo de login cerrado sin Redis

- Estado: Aceptada
- Fecha: 2026-12-17

## Contexto

La auditoría de seguridad (#163) encontró tres valores por defecto que solo eran seguros si quien despliega acertaba:

- `NODE_ENV` valía `development` si faltaba. Fuera del Dockerfile (un PaaS, `node dist/main.js` a mano), la API arrancaba con claves JWT efímeras y cifraba las semillas TOTP con una clave fija que está en el repositorio, sin avisar.
- `TRUST_PROXY` valía 1 en producción, pero la guía pide 2 con un proxy TLS delante. Con un valor menor que los saltos reales, todas las peticiones llegan con la IP del proxy y el bloqueo por IP (20 fallos) deja sin login a todo el mundo; con uno mayor, cualquiera falsea su IP con `X-Forwarded-For` y se salta los límites.
- El bloqueo progresivo de login fallaba en abierto si Redis no respondía: durante la caída, el código de 6 dígitos del segundo factor quedaba sin límite de intentos.

## Decisión

1. **`NODE_ENV` es obligatoria.** Sin ella, o con un valor desconocido, la API no arranca. El Dockerfile, el `.env.example` y Playwright ya la ponen.
2. **`TRUST_PROXY` es obligatoria en producción**, también en el compose de `deploy/`. Fuera de producción, sin valor, no se confía en ningún proxy.
3. **El bloqueo de login falla en cerrado.** Si Redis no responde al comprobar el bloqueo, se responde `login_locked` con 60 segundos de espera. Afecta al login con contraseña, al segundo factor y a las acciones de ajustes que piden contraseña o código. El rate limiting general sigue fallando en abierto (ADR 011): ahí pesa más la disponibilidad.

## Consecuencias

- Un despliegue mal configurado no arranca, en vez de arrancar inseguro.
- Con Redis caído no se puede entrar con contraseña; las sesiones abiertas siguen renovándose y las passkeys ya fallaban en cerrado (su reto vive en Redis).
