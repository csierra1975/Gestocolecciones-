# 068. Contenedores y base de datos con el mínimo privilegio

- Estado: Aceptada
- Fecha: 2026-12-17

## Contexto

La auditoría de seguridad (#165) encontró que el despliegue con Docker daba más privilegios de los necesarios:

- La API entraba en PostgreSQL con el rol que crea la imagen oficial (`POSTGRES_USER`), que es superusuario. Un fallo de inyección SQL, aunque improbable con consultas parametrizadas, daría control total del servidor de base de datos (`COPY ... TO PROGRAM`).
- Los contenedores conservaban las capacidades de Linux por defecto y podían escalar privilegios con binarios setuid; la API podía escribir en todo su sistema de ficheros.
- La contraseña de Redis iba en la línea de órdenes (visible con `ps`) y Redis corría como root, porque el `sh -c` saltaba el cambio de usuario del entrypoint.
- La web no enviaba HSTS y su CSP dejaba cargar imágenes de cualquier `https:`, lo que permite píxeles de seguimiento en contenido de usuarios.

## Decisión

1. **Dos roles de base de datos.** El propietario del esquema solo lo usa el paso de migraciones. Con `APP_DATABASE_USER` y `APP_DATABASE_PASSWORD`, ese paso crea o actualiza un rol `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE` con `SELECT, INSERT, UPDATE, DELETE` sobre las tablas de `public` (y uso de sus secuencias), y vuelve a dar los permisos en cada despliegue. La API se conecta con ese rol.
2. **Contenedores endurecidos.** Todos con `no-new-privileges`; la API, las migraciones y la web sin capacidades (`cap_drop: ALL`); la API y las migraciones con el sistema de ficheros en solo lectura (la API escribe solo en el volumen de fotos y en un `tmpfs` en `/tmp`). PostgreSQL y Redis mantienen las capacidades que su entrypoint necesita para cambiar de usuario.
3. **Redis sin secretos en la línea de órdenes.** La contraseña se escribe en un fichero de configuración con permisos `600` y Redis arranca con el entrypoint de la imagen, que lo baja a su usuario. La comprobación de salud usa `REDISCLI_AUTH`.
4. **Cabeceras de la web.** HSTS (un año, subdominios) cuando la petición llegó por HTTPS al proxy de delante; por HTTP no se envía. `img-src` admite solo el propio origen, `data:`, `blob:`, las CDN de IGDB, RAWG y TMDB y, si las fotos están en S3, el origen de `CSP_IMG_SRC_EXTRA`.

## Consecuencias

- Los despliegues con el compose necesitan `APP_DATABASE_PASSWORD`. En una base de datos ya existente, el siguiente `migrate` crea el rol y la API pasa a usarlo sin más pasos.
- Una plataforma gestionada (RDS, Azure) sigue el mismo esquema: el trabajo de migraciones con el rol administrador y las dos variables, la API con el rol sin privilegios.
- Una fuente nueva de imágenes externas exige ampliar `img-src` en la plantilla de nginx.
- `includeSubDomains` obliga a que todos los subdominios del dominio sirvan HTTPS.
