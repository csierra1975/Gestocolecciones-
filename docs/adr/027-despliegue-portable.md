# 027. Despliegue portable: imágenes por pieza, configuración por entorno y migraciones aparte

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

La persona quiere poder desplegar la app sin complicaciones en un servidor físico, en AWS, en Azure, en otra nube o con Docker, y cambiar de sitio sin reescribir código. La plataforma concreta sigue abierta (#35). Hasta ahora solo había un Docker Compose de desarrollo: no había imágenes de producción, las migraciones dependían de `drizzle-kit` (herramienta de desarrollo) y la API confiaba en toda la cadena de proxies en producción.

## Decisión

1. **Una imagen por pieza, construidas desde la raíz del monorepo.**
   - API (`apps/backend/Dockerfile`): multi-stage sobre `node:24-bookworm-slim`, solo dependencias de ejecución, usuario `node` sin privilegios, `HEALTHCHECK` contra `/api/v1/health`.
   - Web (`apps/frontend/Dockerfile`): estáticos de Angular en `nginx-unprivileged` (puerto 8080), con fallback de SPA, caché inmutable para ficheros con hash, cabeceras de seguridad (CSP sin scripts en línea) y reenvío de `/api/` a la API. La URL de la API (`API_UPSTREAM`) se resuelve al arrancar, así que la misma imagen vale para cualquier entorno.
2. **Configuración solo por variables de entorno** (doce factores), validada con Zod al arrancar. Ningún host, región ni servicio de un proveedor en el código. Nueva variable `TRUST_PROXY` (booleano, número de saltos o lista de IPs/CIDR; un salto por defecto en producción) para que la IP del cliente, que usa el rate limiting, sea correcta detrás de cualquier balanceador.
3. **Las migraciones son un paso de despliegue aparte**: `node dist/migrate.js` (`runMigrations`, el migrador de `drizzle-orm`, el mismo que usan los tests de integración) con la imagen de la API. La API nunca migra al arrancar.
4. **Servicios externos detrás de protocolos estándar o de puertos**:
   - Base de datos: PostgreSQL 17 por `DATABASE_URL` (propio, contenedor o gestionado).
   - Redis 7 por `REDIS_URL` (`redis://` o `rediss://`).
   - Email: el puerto `EmailSender` (ADR 010) con el adaptador SMTP; SMTP lo ofrecen todos los proveedores (SES, Azure Communication Services, Mailgun, Postfix).
   - Ficheros (fase 4, #31): un puerto `FileStorage` en el módulo `media` con dos adaptadores, disco local (para un servidor propio, con un volumen) y almacenamiento compatible con S3 (AWS S3, MinIO, Cloudflare R2 y otros), elegidos con `STORAGE_DRIVER` y sus variables. Si se elige Azure, se añade un adaptador de Azure Blob Storage sin tocar los casos de uso. No se implementa ahora porque aún no hay ningún fichero que guardar.
   - Trazas: OpenTelemetry por OTLP hacia cualquier colector (ADR 013); logs en JSON por la salida estándar.
5. **Web y API bajo el mismo origen**, porque la sesión usa una cookie `SameSite=Strict` y la web llama a `/api/v1` en ruta relativa. El nginx de la imagen web o el CDN/balanceador hacen ese enrutado.
6. **`deploy/docker-compose.prod.yml`** como ejemplo de despliegue completo en un servidor y **`deploy/smoke-test.sh`** como prueba de humo en la CI: construye las imágenes, migra, arranca y comprueba web, API, PostgreSQL, Redis y SMTP. La guía para cada plataforma está en [`docs/despliegue.md`](../despliegue.md).

## Alternativas

- Elegir ya una plataforma y usar sus servicios propios (Lambda, Azure Functions, colas o almacenamiento propietarios): ata el código a un proveedor; se descarta mientras #35 siga abierto y, aun después, solo entraría como adaptador.
- Migrar al arrancar la API: sencillo con una réplica, pero varias réplicas compiten y un fallo de migración tumba la API. Se descarta.
- Servir la web desde la API (Fastify sirviendo estáticos): acopla dos piezas que escalan y se cachean distinto. Se descarta; la imagen web es ligera e independiente.
- Imagen Alpine para la API: más pequeña, pero las dependencias nativas (Argon2) y las de OpenTelemetry van mejor probadas en glibc. Se usa `bookworm-slim`.
- Configurar la URL de la API en un `config.json` en tiempo de ejecución: no hace falta mientras web y API compartan origen.

## Consecuencias

- Positivas: el mismo par de imágenes sirve para un servidor propio, Docker Compose, AWS, Azure, otras nubes o Kubernetes; cambiar de proveedor es cambiar variables de entorno y servicios gestionados, no código. La CI prueba el despliegue completo en cada PR.
- Positivas: la API es sin estado y puede escalar en réplicas; las migraciones son explícitas y repetibles.
- Negativas o riesgos: la CSP exige que la web no tenga scripts en línea (por eso se desactiva el CSS crítico en línea de Angular). Detrás de varios proxies hay que ajustar `TRUST_PROXY`, o el rate limiting verá la IP del proxy. Las imágenes aún no se publican en un registro ni se escanean (Trivy); queda para #35.
