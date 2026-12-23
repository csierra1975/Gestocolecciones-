# 091. Migraciones automáticas al arrancar en desarrollo

- Estado: Aceptada
- Fecha: 2026-12-23

## Contexto

El compose de producción aplica las migraciones en un paso propio antes de arrancar la API. En desarrollo había que acordarse de ejecutar `db:migrate`. El 2026-12-23 una base local se quedó en 43 de 49 migraciones tras bajar cambios y fallaron pantallas sin un aviso claro. La persona responsable del proyecto pidió que `docker compose` las tenga en cuenta para que no se repita.

## Decisión

1. **El compose de desarrollo tiene un servicio `migrate`**, como el de producción: espera a PostgreSQL, aplica lo pendiente con `dist/migrate.js` y termina. Se ejecuta en cada `docker compose up`.
2. **Los SQL se montan desde el repositorio.** La imagen (la de `apps/backend/Dockerfile`) solo aporta el código que migra, así que una migración nueva no obliga a reconstruirla.
3. **`dev:backend` también migra antes de arrancar**, para quien baja cambios sin volver a lanzar el compose. Si la migración falla, la API no arranca.
4. **Las ejecuciones simultáneas se ponen en fila** con un bloqueo de PostgreSQL (`pg_advisory_lock`) en `runMigrations`.
5. **La API sigue sin migrar por sí misma**, ni en desarrollo ni en producción.

## Alternativas

- Migrar solo en `dev:backend`: más simple, pero no cubre `docker compose up`, que es lo que se pidió.
- Montar el repositorio y su `node_modules` en un contenedor de Node: evita construir la imagen, pero falla si no se ha hecho `npm install`.
- Migrar dentro de la API al arrancar: mezcla el rol propietario con el de la aplicación (ADR 068).

## Consecuencias

- Positivas: la base local se pone al día sola con cualquiera de los dos arranques.
- Negativas o riesgos: la primera vez hay que construir la imagen; al cambiar de rama, las migraciones de la rama se aplican a la base local sin preguntar; con `dev:backend` ya en marcha hay que reiniciarlo o relanzar el compose tras un `git pull`.
