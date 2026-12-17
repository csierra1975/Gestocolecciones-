# 055. Rol releído en rutas protegidas y sesiones revocadas al cambiar el rol

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El token de acceso (ADR 007) lleva el rol de la cuenta y dura hasta 15 minutos. El guard de roles se fiaba de ese dato, así que a una persona a la que se le quitaba el rol de moderación o administración (comando `user:role`, ADR 038) le seguía funcionando la cola de moderación hasta que caducaba su token, y su sesión renovaba con normalidad. La auditoría de autorización (#141) lo señaló como mejora.

## Decisión

1. **El guard de roles relee la cuenta.** En las rutas con `@Roles(...)` el guard llama al caso de uso `CheckUserRole`, que busca la cuenta en la base de datos y exige que esté activa y que su rol guardado sea uno de los pedidos. El rol del token deja de decidir. Son pocas rutas y de poco tráfico (moderación, auditoría y fuentes de noticias), así que la consulta extra no pesa.
2. **Cambiar el rol revoca todas las sesiones.** `ChangeUserRole` llama a `revokeAllForUser` con el motivo nuevo `role_changed` cuando el rol cambia de verdad. Repetir el mismo rol no toca las sesiones.

## Consecuencias

- Degradar a alguien surte efecto al momento en las rutas protegidas por rol y le obliga a iniciar sesión de nuevo.
- Las rutas sin `@Roles` siguen confiando en el token durante su vida: el resto de permisos no dependen del rol, sino de quién es el dueño del recurso, que se comprueba siempre en base de datos.
- Retirar un comentario ajeno (`RemoveComment`) también relee el rol en la base de datos, a través de `CheckUserRole`, aunque la ruta no lleve `@Roles` (#162).

## Alternativas descartadas

- Bajar la vida del token: reduce la ventana pero no la cierra, y multiplica las renovaciones.
- Lista de tokens revocados: obliga a consultar un almacén en cada petición, que es justo lo que el JWT evita.
