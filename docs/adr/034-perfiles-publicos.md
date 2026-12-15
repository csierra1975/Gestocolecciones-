# 034. Perfiles públicos en su propio módulo, con alias único y vista pública propia

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

La fase 5 abre la comunidad (#36): cada coleccionista necesita una página pública con la que otros le encuentren y le sigan. La cuenta (identity) guarda datos sensibles, como el email, que nunca pueden salir al público, y un perfil tiene que poder enlazarse con una dirección estable y legible.

## Decisión

1. **Módulo `profiles`** separado de identity. Guarda solo lo que la persona decide enseñar: alias, nombre visible, biografía y país. La clave es el `user_id` y la clave foránea a `users` (ON DELETE CASCADE) se declara solo en la migración. Identity no sabe nada de perfiles.
2. **El perfil es opcional** y se crea la primera vez que se guarda (`PUT /me/profile`). Sin perfil no hay página pública: nadie aparece en la comunidad sin haberlo decidido.
3. **Alias único**: entre 3 y 30 caracteres, solo minúsculas, números y guion bajo, empezando por letra. Se guarda en `citext` con restricción única, así que «Ada» y «ada» son el mismo. La unicidad se comprueba en el caso de uso y la garantiza la base de datos si dos personas lo cogen a la vez (409 `handle_taken`). Una lista de alias reservados (`admin`, `support`, rutas de la app...) evita suplantaciones. El alias se puede cambiar, y el anterior queda libre.
4. **Vista pública propia**: `GET /profiles/{handle}` es público (sin token) y devuelve `PublicProfile`, construido campo a campo en el mapper. Así un dato nuevo del perfil no sale al público sin decidirlo ahí. Ni el email ni el id interno salen nunca, y los tests e2e comprueban las claves exactas de la respuesta.
5. **Avatar**: de momento se genera con la inicial sobre el tono estable del alias. Subir una imagen propia queda para más adelante, reutilizando el almacenamiento privado de fotos (ADR 031).

## Consecuencias

- Las piezas de comunidad que vienen (visibilidad, seguir, feed) se apoyan en el alias y en la vista pública, no en datos de la cuenta.
- Los contadores del perfil (colecciones públicas, ítems...) llegarán con la visibilidad (#37), cuando exista contenido público que contar.
