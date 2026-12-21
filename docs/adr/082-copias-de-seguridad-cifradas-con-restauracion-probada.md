# 082. Copias de seguridad cifradas, con restauración probada en la CI

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

La guía de despliegue decía «haz `pg_dump` y prueba la restauración de vez en cuando», pero no había nada hecho (#35). Con el compose de `deploy/`, perder el disco del servidor era perder las colecciones y las fotos de todo el mundo. Las copias llevan datos personales (emails, mensajes, direcciones de envío de los acuerdos), así que tampoco pueden quedar legibles en cualquier sitio. La plataforma de despliegue sigue sin decidir: la solución no puede depender de un proveedor (ADR 027).

## Decisión

1. **Un servicio `copias` en el compose, opcional** (perfil `copias`), con una imagen propia sobre la de PostgreSQL. Una vez al día guarda la base de datos (`pg_dump`, formato propio) y las fotos si están en disco (`tar`). Con `MEDIA_STORAGE=s3` las fotos ya están fuera del servidor y las protege el versionado del bucket.
2. **Cifrado con clave pública** ([age](https://age-encryption.org)). El servidor solo conoce la clave pública. La privada la crea y la guarda la persona que administra, fuera del servidor, y solo se pasa por la entrada estándar al probar o restaurar.
3. **Copia fuera del servidor, opcional**, a cualquier bucket compatible con S3 con `rclone`. El servicio nunca borra en el bucket: la caducidad se configura allí, y así unas credenciales robadas sin permiso de borrado no destruyen el historial.
4. **Sin cron.** El servicio mira cada 5 minutos si falta la copia del día. Un reinicio o un fallo no se saltan el día, y lo que falla se reintenta. Las copias caducadas solo se borran después de una copia correcta. El contenedor pasa a `unhealthy` si la última copia tiene más de 26 horas o falta subirla.
5. **Restaurar no destruye nada.** La copia se restaura en una base de datos nueva y solo al final se intercambian los nombres, en una transacción. La anterior queda como `<nombre>_anterior_<fecha>`. No restaura con la API conectada.
6. **La restauración se prueba en cada PR**: `deploy/smoke-test.sh` hace una copia, vacía los datos, borra una foto, restaura y comprueba que todo vuelve y que la API recupera sus permisos (ADR 068). En un servidor real, `probar` restaura en una base de datos temporal sin tocar la de verdad.

## Alternativas

- **Cifrado simétrico con una contraseña en `deploy/.env`**: quien entre en el servidor podría leer todas las copias, también las del bucket.
- **WAL-G o pgBackRest** (recuperación a cualquier minuto): pierden menos datos, pero piden más configuración y mantenimiento de los que justifica un servidor pequeño. Un PostgreSQL gestionado ya lo ofrece.
- **`restic`**: deduplica, pero su clave es simétrica y está en el servidor.
- **Copiar el volumen de PostgreSQL**: solo vale con el servidor parado y con la misma versión mayor.

## Consecuencias

- Positivas: perder el servidor cuesta como mucho un día de datos, si las copias se suben a un bucket. Vale para cualquier proveedor.
- Negativas o riesgos: si se pierde la clave privada, las copias no se pueden leer. `deploy/.env` (con `MFA_ENCRYPTION_KEY`) no entra en la copia y hay que guardarlo aparte. Cada copia es completa, así que con muchas fotos conviene `MEDIA_STORAGE=s3`. Redis no se copia: se pierden contadores y tareas en cola, que se rehacen solas o caducan. La imagen de copias tiene que subir de versión mayor a la vez que PostgreSQL.
