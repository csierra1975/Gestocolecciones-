# 038. Moderación inicial: rol `moderator` y comando de administración

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

La interacción entre personas (comentarios, mensajes, reportes) necesita quien modere (#45). Al principio habrá una sola persona moderando, que podrá dar ese permiso a otras más adelante.

## Decisión

1. **Nuevo rol `moderator`** en `users.role`, junto a `user` y `admin` (restricción `users_role_check`). Moderan quienes tienen `moderator` o `admin`; las rutas de moderación usarán `@Roles('moderator', 'admin')` con el guard de roles que ya existe.
2. **Nadie se hace moderador por una vía pública.** El registro sigue creando siempre `user` y no hay endpoint que cambie roles.
3. **Primer moderador por comando**: `npm run user:role -- <email> <user|moderator|admin>` (en producción, `node dist/modules/identity/interface/cli/user-role.cli.js <email> <rol>`). Solo necesita `DATABASE_URL`, es decir, acceso al servidor. Usa el caso de uso `ChangeUserRole`, es idempotente y no escribe el email en la salida.
4. **El rol viaja en el token de acceso**, así que el cambio se nota al renovarlo (como mucho, la duración del token) o al volver a entrar.
5. **Dar permisos a otras personas**, con un endpoint solo para administradores y una pantalla, queda para cuando haga falta; reutilizará `ChangeUserRole`.

## Consecuencias

- La moderación inicial no añade superficie de ataque a la API.
- Quitar el permiso es el mismo comando con `user`.
