# Despliegue

Gestocolecciones se despliega igual en un servidor propio, en Docker, en AWS, en Azure o en cualquier otra nube. No depende de ningún proveedor: solo necesita **PostgreSQL 17**, **Redis 7**, un **servidor SMTP** y un sitio donde ejecutar Node.js o contenedores. La decisión y sus motivos están en el [ADR 027](adr/027-despliegue-portable.md).

## Piezas

| Pieza              | Qué es                                         | Cómo se despliega                                                                                     |
| ------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Web                | Estáticos de Angular                           | Imagen `apps/frontend/Dockerfile` (nginx sin root) o cualquier hosting estático                       |
| API                | Node.js (NestJS + Fastify), sin estado         | Imagen `apps/backend/Dockerfile` o `node` + `systemd`; se puede escalar en réplicas                   |
| Migraciones        | Paso aparte que aplica `apps/backend/drizzle/` | `node dist/migrate.js` con la imagen de la API, antes de cada versión nueva                           |
| PostgreSQL 17      | Datos                                          | Propio, en contenedor o gestionado (RDS, Azure Database for PostgreSQL...)                            |
| Redis 7            | Rate limiting y bloqueos de login              | Propio, en contenedor o gestionado (ElastiCache, Azure Cache for Redis...)                            |
| SMTP               | Emails de verificación y de recuperación       | Cualquier proveedor: SES, Azure Communication Services, Mailgun, Postfix propio...                    |
| Whisper (opcional) | Transcripción del alta por voz                 | Imagen `infra/whisper/Dockerfile` (la incluye el compose) o un servicio externo compatible con OpenAI |

**Regla de origen único.** La web llama a la API en la ruta relativa `/api/v1` y la sesión usa una cookie `SameSite=Strict`. Por eso la web y la API se publican bajo **el mismo dominio**: el nginx de la imagen web reenvía `/api/` a la API (`API_UPSTREAM`), y si la web va en un CDN, esa regla la pone el CDN o el balanceador. Lo mismo con `/s/`, los enlaces para redes (ADR 061): el nginx de la web los reenvía a `/api/v1/share/` de la API; en un CDN hace falta esa misma regla.

## Configuración

Todo se configura con variables de entorno; no hay ficheros de configuración por entorno ni valores de un proveedor en el código. La API valida las variables al arrancar y no arranca si falta alguna (el error dice el nombre, nunca el valor). La lista completa, con sus valores por defecto, está en `apps/backend/src/config/env.schema.ts`.

| Variable                                                                                          | Obligatoria en producción                                 | Para qué                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV=production`                                                                             | Sí (la imagen ya la pone)                                 | Activa las comprobaciones de producción                                                                                                                                                                                                                               |
| `DATABASE_URL`                                                                                    | Sí                                                        | `postgres://usuario:contraseña@host:5432/base` (añade `?sslmode=require` si hay TLS)                                                                                                                                                                                  |
| `APP_DATABASE_USER`, `APP_DATABASE_PASSWORD`                                                      | Recomendada (solo en el paso de migraciones)              | Rol sin privilegios con el que entra la API. Las migraciones lo crean o actualizan; la API usa ese rol en su `DATABASE_URL` (ADR 068)                                                                                                                                 |
| `REDIS_URL`                                                                                       | Sí                                                        | `redis://:contraseña@host:6379` o `rediss://` con TLS                                                                                                                                                                                                                 |
| `APP_URL`                                                                                         | Sí                                                        | URL pública de la web: base de los enlaces de los emails                                                                                                                                                                                                              |
| `CORS_ORIGINS`                                                                                    | Sí                                                        | Orígenes admitidos, separados por comas (normalmente el mismo `APP_URL`)                                                                                                                                                                                              |
| `SMTP_URL`, `MAIL_FROM`                                                                           | Sí                                                        | `smtps://usuario:contraseña@host:465` o `smtp://...:587` (STARTTLS)                                                                                                                                                                                                   |
| `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`                                                               | Sí                                                        | Claves Ed25519 en PEM o PEM en base64 (ver abajo)                                                                                                                                                                                                                     |
| `MFA_ENCRYPTION_KEY`                                                                              | Sí                                                        | Clave AES-256 (32 bytes en base64) que cifra las semillas de la verificación en dos pasos: `openssl rand -base64 32`. Guárdala con las copias de seguridad                                                                                                            |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                                        | No                                                        | Entrar con Google (ADR 078): cliente OAuth «Aplicación web» con la URI de redirección `<APP_URL>/api/v1/auth/oauth/google/callback`; sin ellas no aparece el botón                                                                                                    |
| `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`                                                            | No                                                        | Alta asistida con IGDB (aplicación de Twitch, uso no comercial, ADR 028); sin ellas, solo alta manual                                                                                                                                                                 |
| `RAWG_API_KEY`                                                                                    | No                                                        | Respaldo de IGDB con RAWG (clave gratuita en rawg.io/apidocs, ADR 028): si IGDB falla o no está configurado, busca en RAWG                                                                                                                                            |
| `RAWG_MONTHLY_BUDGET`                                                                             | No (15000)                                                | Peticiones a RAWG al mes como máximo (el plan gratuito da 20.000); agotado, solo responde IGDB                                                                                                                                                                        |
| `TMDB_API_TOKEN`                                                                                  | No                                                        | Alta asistida de películas con TMDB (ADR 070): el «API Read Access Token» de tu cuenta en themoviedb.org (Ajustes > API). Uso gratuito solo no comercial. Sin él, las colecciones de películas solo tienen alta manual                                                |
| `TMDB_LANGUAGE`                                                                                   | No (`es-ES`)                                              | Idioma de títulos y sinopsis que se piden a TMDB                                                                                                                                                                                                                      |
| `CARDS_SEARCH_ENABLED`                                                                            | No (`true`)                                               | Alta asistida de cartas Pokémon (TCGdex) y Magic (Scryfall), sin clave (ADR 085). Con `false`, solo alta manual                                                                                                                                                       |
| `CARDS_LANGUAGE`                                                                                  | No (`es`)                                                 | Idioma preferido de las cartas (`es`, `en`, `fr`, `de`, `it` o `pt`); si una no existe en él, sale en inglés                                                                                                                                                          |
| `CARDS_USER_AGENT`                                                                                | No (`collection-manager/1.0`)                             | Con qué se identifica la app ante los proveedores de cartas; Scryfall lo exige                                                                                                                                                                                        |
| `BOOKS_SEARCH_ENABLED`                                                                            | No (`true`)                                               | Alta asistida de libros con Open Library, sin clave (ADR 086). Con `false`, solo alta manual                                                                                                                                                                          |
| `BOOKS_LANGUAGE`                                                                                  | No (`es`)                                                 | Idioma preferido entre las ediciones de un libro (`es`, `en`, `fr`, `de`, `it` o `pt`)                                                                                                                                                                                |
| `BOOKS_CONTACT`                                                                                   | No                                                        | Correo o página de contacto que se manda a Open Library en el `User-Agent`. Con él admite 3 peticiones por segundo; sin él, 1                                                                                                                                         |
| `COVER_SCANS_PER_DAY`                                                                             | No (20)                                                   | Fotos de portada que cada persona puede identificar al día (ADR 065); el OCR corre en la propia API y gasta CPU                                                                                                                                                       |
| `COVER_OCR_TIMEOUT_MS`                                                                            | No (15000)                                                | Tiempo máximo de cada lectura OCR; pasado, la API responde 503 y la persona sigue con la búsqueda por título                                                                                                                                                          |
| `SPEECH_API_URL`                                                                                  | No (`http://whisper:8000/v1` en el compose)               | Alta por voz (ADR 072 y 077): base de un servicio compatible con la API de transcripción de OpenAI. El Whisper del compose, OpenAI (`https://api.openai.com/v1`) o Groq (`https://api.groq.com/openai/v1`). Vacía, el botón de dictar avisa de que no está disponible |
| `SPEECH_API_KEY`                                                                                  | Con un servicio externo                                   | Clave del servicio de transcripción; con ella la URL tiene que ser `https`                                                                                                                                                                                            |
| `SPEECH_MODEL`                                                                                    | No (`WHISPER_MODEL` en el compose, `whisper-1` en la API) | Modelo que se pide: `whisper-1` en OpenAI, `whisper-large-v3-turbo` en Groq; con el Whisper del compose no hace falta definirlo                                                                                                                                       |
| `WHISPER_MODEL` (compose)                                                                         | No (`Systran/faster-whisper-small`)                       | Modelo que se mete en la imagen de Whisper; al cambiarlo hay que reconstruirla (`up -d --build`)                                                                                                                                                                      |
| `WHISPER_REPLICAS`, `WHISPER_IMAGE` (compose)                                                     | No (1, imagen construida en el servidor)                  | `0` para no arrancar Whisper; imagen ya publicada en un registro                                                                                                                                                                                                      |
| `SPEECH_LANGUAGE`, `SPEECH_TIMEOUT_MS`                                                            | No (`es`, 20000)                                          | Idioma en el que se habla y tiempo máximo de cada transcripción; pasado, la API responde 503 y la persona sigue con la búsqueda por título                                                                                                                            |
| `VOICE_NOTES_PER_DAY`                                                                             | No (30)                                                   | Grabaciones que cada persona puede transcribir al día                                                                                                                                                                                                                 |
| `METADATA_REFRESH_ENABLED`                                                                        | No (`true`)                                               | Refresco en segundo plano de las fichas del catálogo con BullMQ sobre `REDIS_URL` (ADR 029); solo actúa si hay proveedor configurado                                                                                                                                  |
| `METADATA_REFRESH_INTERVAL_HOURS`, `METADATA_REFRESH_MAX_AGE_DAYS`, `METADATA_REFRESH_BATCH_SIZE` | No (24, 30, 50)                                           | Cada cuánto se refresca, qué antigüedad tiene una ficha para volver a pedirla y cuántas como mucho por pasada                                                                                                                                                         |
| `MEDIA_STORAGE`                                                                                   | No (`local`)                                              | Dónde se guardan las fotos de los ítems: `local` (disco, un volumen montado) o `s3` (AWS S3 o compatible)                                                                                                                                                             |
| `MEDIA_SIGNING_SECRET`                                                                            | Sí, con `local`                                           | Clave (≥ 32 caracteres) para firmar las URLs de las fotos en disco: `openssl rand -hex 32`                                                                                                                                                                            |
| `MEDIA_LOCAL_DIR`                                                                                 | No (`/app/var/media` en la imagen)                        | Directorio de las fotos con `local`; monta ahí un volumen persistente                                                                                                                                                                                                 |
| `S3_BUCKET`, `S3_REGION`                                                                          | Sí, con `s3` (región `us-east-1`)                         | Bucket privado de las fotos                                                                                                                                                                                                                                           |
| `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`                                                              | No                                                        | Solo para servicios compatibles con S3 (MinIO, Cloudflare R2, Backblaze B2...)                                                                                                                                                                                        |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`                                                        | No                                                        | Sin ellas se usa la cadena de credenciales estándar de AWS (rol de IAM de la máquina o de la tarea)                                                                                                                                                                   |
| `MEDIA_URL_TTL_SECONDS`, `MEDIA_PURGE_INTERVAL_MINUTES`                                           | No (300, 60)                                              | Vida de las URLs firmadas y cada cuánto se purgan las fotos de ítems borrados                                                                                                                                                                                         |
| `TRUST_PROXY`                                                                                     | Sí                                                        | Proxies delante de la API: `1` si solo está el nginx de la web, `2` con un proxy TLS o balanceador más (ADR 067)                                                                                                                                                      |
| `PORT`, `HOST`                                                                                    | No                                                        | 3000 y 0.0.0.0                                                                                                                                                                                                                                                        |
| `LOG_LEVEL`                                                                                       | No                                                        | `info`; los logs salen en JSON por la salida estándar                                                                                                                                                                                                                 |
| `TELEMETRY_ENABLED`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS`                  | No                                                        | Métricas, trazas y logs con OpenTelemetry hacia cualquier colector OTLP (ver «Observabilidad»)                                                                                                                                                                        |
| `API_UPSTREAM` (imagen web)                                                                       | Sí, en la imagen web                                      | URL interna de la API, por ejemplo `http://api:3000`                                                                                                                                                                                                                  |

Los secretos (`DATABASE_URL`, `REDIS_URL`, `SMTP_URL`, `JWT_PRIVATE_KEY`, `MFA_ENCRYPTION_KEY`, `GOOGLE_CLIENT_SECRET`, `MEDIA_SIGNING_SECRET`, `S3_SECRET_ACCESS_KEY`) se guardan en el gestor de secretos de cada plataforma (AWS Secrets Manager, Azure Key Vault, secretos de Docker o un `.env` con permisos `600` en un servidor propio) y llegan a la API como variables de entorno.

### Claves JWT

```sh
openssl genpkey -algorithm ed25519 -out jwt.pem
openssl pkey -in jwt.pem -pubout -out jwt.pub
base64 -w0 jwt.pem   # valor de JWT_PRIVATE_KEY
base64 -w0 jwt.pub   # valor de JWT_PUBLIC_KEY
```

Guarda `jwt.pem` solo en el gestor de secretos y bórralo del disco. Si cambias las claves, las sesiones abiertas se renuevan solas con el refresh token.

## Base de datos y migraciones

- El esquema usa las extensiones `citext`, `pg_trgm` y `unaccent`; la primera migración las crea. En **AWS RDS** el usuario principal puede crearlas. En **Azure Database for PostgreSQL (Flexible Server)** hay que permitirlas antes en el parámetro del servidor `azure.extensions`.
- Las migraciones son un **paso aparte**: la API nunca migra al arrancar, así varias réplicas no compiten. En cada versión nueva:
  1. `node dist/migrate.js` con la imagen nueva (o `npm run migrate -w @gestocolecciones/backend` sin Docker). Es idempotente y termina con código 0 si todo fue bien.
  2. Después, se arranca o se actualiza la API.
- Las migraciones se escriben compatibles hacia atrás (primero se añade y después se retira), para que la versión anterior de la API siga funcionando mientras se actualiza.
- Copias de seguridad: en [Copias de seguridad](#copias-de-seguridad).

## Comprobaciones de salud

| Ruta                       | Qué comprueba                            | Uso                                        |
| -------------------------- | ---------------------------------------- | ------------------------------------------ |
| `GET /api/v1/health`       | El proceso de la API responde            | Liveness (reiniciar si falla)              |
| `GET /api/v1/health/ready` | PostgreSQL y Redis responden (503 si no) | Readiness (sacar del balanceador si falla) |
| `GET /healthz` (web)       | nginx responde                           | Liveness de la web                         |

Las dos imágenes traen su `HEALTHCHECK`. La API cierra de forma ordenada al recibir `SIGTERM`.

## Copias de seguridad

El compose de `deploy/` trae el perfil `copias` ([ADR 083](adr/083-copias-de-seguridad-cifradas-con-restauracion-probada.md)): una copia cifrada al día de la base de datos y de las fotos guardadas en disco. Con PostgreSQL gestionado (RDS, Azure...) usa mejor las copias automáticas del proveedor; con las fotos en S3, activa el versionado del bucket.

### Activarlas

1. En tu ordenador, no en el servidor, instala [age](https://github.com/FiloSottile/age) y crea las claves: `age-keygen -o clave-copias.txt`.
2. Guarda `clave-copias.txt` en un gestor de contraseñas, junto con una copia de `deploy/.env`. **Sin esa clave las copias no se pueden leer**, y sin `MFA_ENCRYPTION_KEY` nadie con verificación en dos pasos puede entrar.
3. En `deploy/.env`, pon la clave pública y repite el `up -d --build`:

```sh
COMPOSE_PROFILES=copias                    # o observabilidad,copias
BACKUP_AGE_RECIPIENT=age1...
```

La primera copia se hace al arrancar y las siguientes a partir de las 3:00 UTC (`BACKUP_HOUR_UTC`). En el servidor se guardan 14 días (`BACKUP_RETENTION_DAYS`), en el volumen `backup-data`.

**Súbelas también fuera del servidor**: si se pierde el disco, se pierden las que haya en él. Define `BACKUP_S3_BUCKET`, `BACKUP_S3_REGION`, `BACKUP_S3_ACCESS_KEY_ID` y `BACKUP_S3_SECRET_ACCESS_KEY` (y `BACKUP_S3_ENDPOINT` si no es AWS). Usa un bucket privado distinto del de las fotos, con una regla que borre lo antiguo, y unas credenciales que puedan listar, leer y escribir, pero no borrar.

### Comprobarlas

En los ejemplos, `dc` es `docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env`.

```sh
dc ps copias                                                  # healthy: la última copia es reciente y está subida
dc run --rm copias crear                                      # una copia ahora
dc run --rm restauracion listar
dc run --rm -T restauracion probar < clave-copias.txt         # restaura la última en una base de datos temporal
```

`probar` no toca los datos reales. Hazlo de vez en cuando. Para no dejar la clave en el servidor, lánzalo desde tu ordenador con `ssh usuario@servidor '...' < clave-copias.txt`.

### Restaurar

```sh
dc stop api web
dc run --rm -T restauracion restaurar 20261221T030000Z < clave-copias.txt
dc up -d                                                      # migra si hace falta y devuelve los permisos a la API
```

La base de datos de antes no se borra: queda como `gestocolecciones_anterior_<fecha>`. Cuando veas que todo está bien, bórrala con `dc exec postgres dropdb -U gesto <nombre>`. Las fotos que falten se añaden y las que ya están no se tocan.

**En un servidor nuevo**: recupera `deploy/.env`, arranca todo una vez con `dc up -d --build`, copia el directorio de la copia al volumen y sigue los pasos de arriba:

```sh
tar -c 20261221T030000Z | dc run --rm -T --entrypoint tar copias -x -C /copias
```

## Observabilidad

La API puede enviar **métricas, trazas y logs** con OpenTelemetry (OTLP por HTTP). Está activada por defecto (`TELEMETRY_ENABLED=true`), pero no sale nada hasta que se define `OTEL_EXPORTER_OTLP_ENDPOINT`; con `false` no se mide nada. Nada más depende de ello: si el colector se cae, la API sigue funcionando y solo se pierden esos datos. Qué se mide y cómo añadir métricas propias está en [observabilidad.md](observabilidad.md).

### Con el Grafana incluido

El compose de `deploy/` trae el perfil `observabilidad`: un solo contenedor ([grafana/otel-lgtm](https://github.com/grafana/docker-otel-lgtm)) con Grafana, Prometheus, Tempo y Loki, y un panel de la app ya montado. En `deploy/.env`:

```sh
COMPOSE_PROFILES=observabilidad
OTEL_EXPORTER_OTLP_ENDPOINT=http://observabilidad:4318
GRAFANA_ADMIN_PASSWORD=                    # obligatoria: openssl rand -hex 24
```

Repite el `up -d`. Grafana escucha solo dentro del servidor, en el puerto 3001. Para abrirlo desde tu ordenador, `ssh -L 3001:127.0.0.1:3001 usuario@servidor` y entra en <http://localhost:3001> con el usuario `admin`. Si prefieres publicarlo, ponlo detrás del proxy con TLS.

- **Memoria**: entre 0,5 y 1 GB en las pruebas; el contenedor tiene un tope de 1,5 GB (`OBSERVABILITY_MEMORY`). La imagen ocupa unos 4 GB en disco.
- **Datos**: en el volumen `observability-data`, y se borran solos a los 15 días (`OBSERVABILITY_RETENTION_HOURS`, en horas). No hace falta copia de seguridad.
- **Contraseña**: `GRAFANA_ADMIN_PASSWORD` solo se aplica la primera vez. Después se cambia desde Grafana.
- **Límite**: Grafana Labs ofrece esta imagen para desarrollo, demostraciones y pruebas, no como producto de producción. Para un servidor pequeño basta, porque perderla no afecta a la app. Si crece, cambia solo el destino, como se explica abajo.
- **Privacidad**: los logs llevan la IP y el navegador de cada petición, igual que los de la salida estándar. Las cabeceras de autenticación, las cookies y las contraseñas llegan censuradas.
- **Qué no incluye**: los logs de nginx, PostgreSQL y Redis siguen en `docker compose logs`.

### Con otro destino

Cualquier servicio que admita OTLP vale (Grafana Cloud, Azure Monitor o AWS a través de un OpenTelemetry Collector, un colector propio...). No actives el perfil: pon la URL en `OTEL_EXPORTER_OTLP_ENDPOINT` y, si pide clave, `OTEL_EXPORTER_OTLP_HEADERS`. Para no enviar alguna señal: `OTEL_TRACES_EXPORTER`, `OTEL_METRICS_EXPORTER` u `OTEL_LOGS_EXPORTER` a `none`.

## Opción 1: un servidor con Docker Compose

Válido para un servidor físico, un VPS o una máquina virtual de cualquier nube.

```sh
cp deploy/.env.example deploy/.env          # rellénalo (contraseñas, SMTP, claves JWT)
chmod 600 deploy/.env
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --build
```

El compose levanta PostgreSQL, Redis, Whisper, el paso de migraciones, la API y la web en el puerto 8080. La API entra en PostgreSQL con el rol `gesto_app` (`APP_DATABASE_USER`), que solo lee y escribe datos; el paso de migraciones usa el rol propietario y crea o actualiza ese rol en cada despliegue (ADR 068). Los contenedores arrancan sin capacidades de Linux ni escalada de privilegios, y la API y las migraciones con el sistema de ficheros en solo lectura. Si las fotos van a S3, pon su origen en `CSP_IMG_SRC_EXTRA` (por ejemplo `https://mi-bucket.s3.eu-west-1.amazonaws.com`) para que la política de contenido de la web deje cargarlas. Delante pon un proxy con TLS (Caddy, Traefik, nginx con Let's Encrypt) que reenvíe todo a `:8080`, y deja `TRUST_PROXY=2`. Para usar una base de datos o un Redis gestionados, quita su servicio del compose y cambia `DATABASE_URL` o `REDIS_URL`.

Para actualizar: `git pull` (o cambia `API_IMAGE` y `WEB_IMAGE` a la versión nueva) y repite el `up -d --build`; el paso `migrate` corre antes de que arranque la API nueva.

**Alta por voz (ADR 072 y 077).** El compose construye y arranca su propio Whisper (servicio `whisper`, speaches en CPU, sin puertos publicados) y la API ya apunta a él: no hay que configurar nada. El modelo va dentro de la imagen, así que la primera construcción tarda varios minutos y necesita acceso a `ghcr.io` y `huggingface.co`; después el contenedor funciona sin Internet. Cuenta con 1-2 GB de RAM para él.

- **Otro modelo:** cambia `WHISPER_MODEL` en `deploy/.env` y repite el `up -d --build`.
- **Sin Whisper propio:** pon `WHISPER_REPLICAS=0` y `SPEECH_API_URL=` (vacía, sin alta por voz), o los datos de un servicio externo en `SPEECH_API_URL`, `SPEECH_API_KEY` y `SPEECH_MODEL`.
- **Comprobarlo:** `docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env ps whisper` tiene que decir `healthy`. Si sale `unhealthy`, lo normal es que se cambiara `WHISPER_MODEL` sin reconstruir la imagen. Si Whisper falla, el resto de la app sigue funcionando.
- **Si venías del perfil `voz`:** quita `COMPOSE_PROFILES=voz` de `deploy/.env`, añade `--remove-orphans` al `up` y borra el volumen antiguo con `docker volume rm gestocolecciones_whisper-models`.

`deploy/smoke-test.sh` hace todo esto con secretos de usar y tirar y comprueba que web, API, PostgreSQL, Redis, SMTP y Whisper funcionan, y que una copia de seguridad se restaura. Lo ejecuta la CI en cada PR.

**Observabilidad (opcional, ADR 079).** El perfil `observabilidad` arranca un Grafana con las métricas, las trazas y los logs de la API. Se explica en [Observabilidad](#observabilidad).

## Opción 2: un servidor sin Docker

1. Instala Node.js 24, PostgreSQL 17, Redis 7 y nginx.
2. `npm ci && npm run build` en la raíz del repositorio.
3. Define las variables de entorno en un fichero de `systemd` (`EnvironmentFile=` con permisos `600`).
4. `npm run migrate -w @gestocolecciones/backend` con el rol propietario y `APP_DATABASE_USER` / `APP_DATABASE_PASSWORD`; la API usa después ese rol sin privilegios en su `DATABASE_URL`.
5. Servicio `systemd` con `WorkingDirectory=apps/backend` y `ExecStart=node --import ./dist/telemetry/register.js dist/main.js`, con un usuario sin privilegios.
6. nginx sirve `apps/frontend/dist/frontend/browser` con la configuración de `apps/frontend/nginx/default.conf.template`, cambiando `${API_UPSTREAM}` por `http://127.0.0.1:3000` y `${CSP_IMG_SRC_EXTRA}` por el origen de S3 o por nada.

## Opción 3: AWS

| Pieza       | Servicio                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------- |
| Imágenes    | Amazon ECR                                                                                     |
| API y web   | ECS en Fargate (o App Runner), detrás de un Application Load Balancer con TLS (ACM)            |
| Migraciones | Tarea de ECS de una sola ejecución con la imagen de la API y el comando `node dist/migrate.js` |
| PostgreSQL  | Amazon RDS for PostgreSQL 17                                                                   |
| Redis       | Amazon ElastiCache (Redis OSS o Valkey), con `rediss://` si activas TLS                        |
| SMTP        | Amazon SES por su interfaz SMTP                                                                |
| Secretos    | Secrets Manager o Parameter Store, inyectados en la definición de la tarea                     |

Con el balanceador delante del nginx de la web, `TRUST_PROXY=2`. Si prefieres servir la web desde S3 y CloudFront, añade en CloudFront un comportamiento para `/api/*` hacia el balanceador de la API (y otro para `/s/*`, reescrito a `/api/v1/share/*`): tiene que ser el mismo dominio.

## Opción 4: Azure

| Pieza       | Servicio                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------ |
| Imágenes    | Azure Container Registry                                                                   |
| API y web   | Azure Container Apps (o App Service para contenedores), con ingress HTTPS                  |
| Migraciones | Job de Container Apps con la imagen de la API y el comando `node dist/migrate.js`          |
| PostgreSQL  | Azure Database for PostgreSQL (Flexible Server), con las extensiones en `azure.extensions` |
| Redis       | Azure Cache for Redis o Azure Managed Redis, con `rediss://`                               |
| SMTP        | Azure Communication Services Email por SMTP                                                |
| Secretos    | Azure Key Vault, referenciado desde los secretos de Container Apps                         |

El ingress de Container Apps es un proxy más delante del nginx de la web: `TRUST_PROXY=2`. Para servir la web desde Azure Static Web Apps, enlaza la API como backend en la ruta `/api` para mantener el mismo dominio.

## Otras nubes y Kubernetes

Cualquier plataforma que ejecute contenedores sirve (Google Cloud Run, DigitalOcean App Platform, Fly.io, Kubernetes...). Lo necesario es lo mismo: las dos imágenes, un trabajo de una sola ejecución para las migraciones, los health checks de arriba, las variables de entorno y la regla de origen único. En Kubernetes, las migraciones van en un `Job` (o un hook de Helm) antes de actualizar el `Deployment` de la API.

## Ficheros de los usuarios

Las fotos de los ítems se guardan detrás de un puerto de almacenamiento ([ADR 031](adr/031-fotos-almacenamiento-privado.md)), con dos adaptadores que se eligen con `MEDIA_STORAGE`. Nunca en el sistema de ficheros efímero del contenedor.

- **Disco (`local`, por defecto)**: para un servidor propio o Docker Compose. La imagen guarda las fotos en `/app/var/media`; el compose de `deploy/` monta ahí el volumen `media-data`. Hace falta `MEDIA_SIGNING_SECRET`: la API sirve cada foto en `/api/v1/media/...` solo con una URL firmada que caduca a los 5 minutos. Las [copias de seguridad](#copias-de-seguridad) incluyen ese volumen. Con varias réplicas de la API, el directorio tiene que ser compartido (NFS, Azure Files, EFS); si no, usa `s3`.
- **S3 y compatibles (`s3`)**: AWS S3, Cloudflare R2, Backblaze B2, Silo (el fork mantenido de MinIO, cuyas imágenes oficiales ya no se publican; [ADR 082](adr/082-silo-en-lugar-de-minio.md)), o Azure Blob a través de una pasarela compatible con S3. El bucket es privado (sin acceso público); el navegador recibe URLs prefirmadas de corta duración. En AWS, mejor un rol de IAM con permisos `s3:PutObject`, `s3:GetObject` y `s3:DeleteObject` sobre el bucket que claves fijas.

Las fotos de ítems borrados se purgan en segundo plano (BullMQ sobre `REDIS_URL`, cada hora). La CSP de la web ya admite imágenes `https:`, así que las URLs del bucket se ven sin tocar nada.

## Súper administrador y permisos

Nadie tiene permisos por registrarse, tampoco la primera cuenta. El súper administrador, que solo puede ser uno, se nombra desde el servidor, sin ningún endpoint público (ADR 038 y 090). La cuenta tiene que existir ya. Con `DATABASE_URL` disponible:

```
npm run user:role -w @gestocolecciones/backend -- <email> superadmin           # desde el repositorio
node dist/modules/identity/interface/cli/user-role.cli.js <email> superadmin   # con la imagen de la API
```

Después, esa persona vuelve a iniciar sesión, activa la verificación en dos pasos en «Seguridad» y reparte permisos desde «Permisos» (`/admin/access`). El comando admite también `user`, `moderator` y `admin`; para traspasar el súper administrador, pasa antes la cuenta actual a `admin`.
