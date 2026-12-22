# 090. Súper administrador, permisos delegados y diario de administración

- Estado: Aceptada
- Fecha: 2026-12-22

## Contexto

Las fuentes de noticias y los retos son globales, pero cualquier `admin` (y para los retos, cualquier `moderator`) podía cambiarlos, todos los administradores eran iguales y los roles solo se daban con un comando. Quien lleva el proyecto quiere un único control sobre lo que se publica, poder delegarlo y que la seguridad sea prioritaria.

## Decisión

1. **Rol `superadmin`**, por encima de los demás: cumple cualquier `@Roles` (`roleSatisfies`). Solo hay uno, garantizado por un índice único parcial en `users`.
2. **Solo se nombra con el comando** (`user:role -- <email> superadmin`, con acceso al servidor). La API no puede darlo, quitarlo ni cambiar esa cuenta.
3. **Delegación desde la web** (`/admin/access`, solo `superadmin`): da o quita `admin` y `moderator`. Cada cambio exige la verificación en dos pasos activada y un código válido (ADR 063), así una sesión o una contraseña robadas no bastan. Solo recibe permisos una cuenta activa con el email confirmado.
4. **Reparto**: `admin` gestiona fuentes y retos, y modera; `moderator` solo modera (deja de crear retos).
5. **El rol sigue en el token de acceso**, pero las rutas con `@Roles` lo releen en la base de datos y cambiarlo revoca las sesiones (ADR 055).
6. **Diario de administración** (`admin_actions`): cambios de rol (también por comando), altas y bajas de fuentes y retos creados. Solo se añade y lo ve el súper administrador. Los demás módulos escriben por el puerto `AdminAudit` del shared-kernel.

## Consecuencias

- Tras desplegar no hay súper administrador hasta ejecutar el comando.
- Si el súper administrador pierde el segundo factor y sus códigos de recuperación, no puede delegar desde la web; los roles se siguen pudiendo cambiar con el comando.
- El diario se escribe después de la acción y no en la misma transacción: un fallo entre ambas dejaría una acción sin anotar.
- El diario no se purga; su volumen es muy bajo.
