# Gestocolecciones

Aplicación web para gestionar colecciones personales, empezando por videojuegos (juegos, consolas y accesorios). Backend en Node.js con NestJS y frontend en Angular, con arquitectura hexagonal, SOLID y tests desde el primer día.

- Diseño completo: [documento de diseño](https://claude.ai/artifact/6DsUTr6A75boDoL3Qg4eF7)
- Roadmap: [docs/roadmap.md](docs/roadmap.md)
- Decisiones de arquitectura: [docs/adr](docs/adr/README.md)

## Estructura

```
apps/
  backend/     API REST (NestJS 12 + Fastify, Drizzle, PostgreSQL, Redis)
  frontend/    Web (Angular 22 zoneless, PrimeNG, Transloco, NgRx Signals)
packages/
  contracts/   Esquemas Zod y tipos compartidos entre backend y frontend
docs/          Roadmap y ADRs
infra/         Scripts de inicialización de la infraestructura local
```

### Backend

Monolito modular con arquitectura hexagonal ([ADR 001](docs/adr/001-monolito-modular-hexagonal.md)). Cada módulo de negocio vive en `apps/backend/src/modules/<módulo>/`:

```
domain/          entidades, objetos de valor, reglas de negocio (TypeScript puro)
application/     casos de uso (una clase por caso) y puertos en application/ports
infrastructure/  adaptadores que implementan los puertos (Drizzle, Redis, proveedores)
interface/       controladores HTTP, sin lógica
testing/         fakes reutilizables de los puertos
<módulo>.module.ts   composición: NestJS enchufa adaptadores a puertos
index.ts         API pública del módulo
```

Las dependencias van siempre hacia el dominio. `npm run lint` lo comprueba con dependency-cruiser: el dominio no importa frameworks, la aplicación no conoce adaptadores y un módulo no puede usar los internos de otro.

Lo transversal está en `src/shared-kernel` (`Result`, errores de dominio, puertos `Clock` e `IdGenerator`, filtro de Problem Details, pipe de validación con Zod) y en `src/infrastructure` (conexiones a PostgreSQL y Redis). El módulo `health` sirve de ejemplo completo.

### Frontend

```
src/app/
  core/         configuración, interceptores HTTP, i18n
  shared/       componentes de presentación (solo input/output)
  data-access/  servicios de API y stores (NgRx Signal Store)
  features/     una carpeta por feature, cargada de forma diferida
```

Una feature solo puede importar de `core`, `shared` y `data-access`, nunca de otra feature (lo comprueba ESLint con eslint-plugin-boundaries). Textos en `public/i18n/{es,en}.json`; español por defecto.

## Requisitos

- Node.js 24 (`.nvmrc`; funciona desde 22.12)
- Docker con Docker Compose

## Arrancar en local

```bash
npm install
npm run infra:up                           # PostgreSQL 17, Redis, Mailpit, Silo (S3) y Whisper, y Grafana (docs/observabilidad.md)
cp apps/backend/.env.example apps/backend/.env
npm run dev:backend                        # http://localhost:3000/api/v1/health
npm run dev:frontend                       # http://localhost:4200
```

Las migraciones pendientes se aplican solas: `infra:up` (o `docker compose up`) las ejecuta en el servicio `migrate`, que termina al acabar, y `dev:backend` lo repite antes de arrancar la API ([ADR 091](docs/adr/091-migraciones-automaticas-en-desarrollo.md)). Tras un `git pull` con migraciones nuevas, vuelve a lanzar cualquiera de los dos; el modo watch de `dev:backend` recarga el código, pero no migra. Si algo falla, el motivo sale en `docker compose logs migrate`.

La primera vez, `infra:up` tarda varios minutos: construye la imagen que migra y la imagen de Whisper para el alta por voz, con el modelo dentro ([ADR 077](docs/adr/077-whisper-incluido-en-el-compose.md)). Si no la necesitas, pon `WHISPER_REPLICAS=0` en `.env`. Si ya tenías un `apps/backend/.env`, añádele `SPEECH_API_URL` y `SPEECH_MODEL` de `.env.example`.

Si «Dictar el juego» avisa de que el servicio de voz no responde, la API tiene `SPEECH_API_URL`, pero la transcripción ha fallado. El log de `dev:backend` dice el motivo; el estado de Whisper se ve así:

```sh
docker compose ps -a whisper                                              # tiene que decir «healthy»
docker compose logs --tail 50 whisper
curl http://localhost:8000/v1/models/Systran/faster-whisper-small         # tiene que devolver el modelo
```

- **No aparece el contenedor:** la imagen no se ha construido; `docker compose up -d --build whisper` y espera a que termine.
- **`unhealthy` o 404 al pedir el modelo:** `WHISPER_MODEL` (`.env`) y `SPEECH_MODEL` (`apps/backend/.env`) no son el mismo, o cambió el modelo sin reconstruir la imagen con `--build`.
- **Se agota el tiempo:** la primera grabación carga el modelo y puede tardar más; vuelve a probar o sube `SPEECH_TIMEOUT_MS` en `apps/backend/.env`.

Tras cambiar `apps/backend/.env`, reinicia `dev:backend`.

`dev:backend` y `dev:frontend` compilan `packages/contracts` antes de arrancar y lo recompilan cada vez que cambia: backend y frontend leen su versión compilada (`dist`, que no está en git), no `src`. Si tras un `git pull` ves `'@gestocolecciones/contracts' has no exported member…` al usar otro comando (por ejemplo, `start:dev` dentro de `apps/backend`), ejecuta `npm run build:contracts` en la raíz. Si el `pull` trae dependencias nuevas, ejecuta antes `npm install`.

El frontend redirige `/api` al backend con el proxy de `ng serve` (`apps/frontend/proxy.conf.json`). Usa `127.0.0.1:3000` y no `localhost`: en Windows, `localhost` puede ser también la dirección IPv6 `::1`, y si otro programa escucha ahí en el 3000, contesta él en lugar de la API. Tras cambiar ese fichero hay que reiniciar `dev:frontend`.

Si todas las llamadas a `/api/v1` fallan en el navegador:

- **502:** no hay nada en el puerto 3000; arranca `npm run dev:backend`.
- **404:** contesta otro programa. En PowerShell, `Get-NetTCPConnection -LocalPort 3000 -State Listen | Select-Object LocalAddress, OwningProcess` dice cuáles escuchan, y `Get-Process -Id <OwningProcess>`, qué son.

La configuración del backend se valida con Zod al arrancar: si falta una variable obligatoria, la app no arranca y dice cuál. Todas las variables están documentadas en [`apps/backend/.env.example`](apps/backend/.env.example).

### Endpoints disponibles

| Método | Ruta                   | Descripción                                                   |
| ------ | ---------------------- | ------------------------------------------------------------- |
| GET    | `/api/v1/health`       | Liveness: el proceso responde                                 |
| GET    | `/api/v1/health/ready` | Readiness: comprueba PostgreSQL y Redis (503 si alguno falla) |

## Comandos

| Comando                                            | Qué hace                                                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run lint`                                     | ESLint en todo el repo y fronteras de capas con dependency-cruiser               |
| `npm run format` / `format:check`                  | Prettier                                                                         |
| `npm run typecheck`                                | `tsc --noEmit` en los tres paquetes                                              |
| `npm test`                                         | Tests unitarios y e2e (Vitest)                                                   |
| `npm run api:generate`                             | Regenera `openapi.json` y el cliente Angular (la CI falla si no están al día)    |
| `npm run test:int`                                 | Tests de integración contra PostgreSQL real (Testcontainers)                     |
| `npm run e2e`                                      | Playwright: registro, verificación y login en Chromium (con `npm run infra:up`)  |
| `npm run test:cov`                                 | Unitarios e integración con umbrales: dominio y aplicación ≥ 90 %, global ≥ 80 % |
| `npm run build`                                    | Compila contratos, backend y frontend                                            |
| `npm run db:generate -w @gestocolecciones/backend` | Genera migraciones de Drizzle                                                    |
| `npm run db:migrate -w @gestocolecciones/backend`  | Aplica migraciones a mano (`infra:up` y `dev:backend` ya lo hacen)               |

## Tests

- Dominio y casos de uso se prueban sin red ni base de datos, sustituyendo los puertos por fakes (`testing/`).
- Los tests e2e del backend (`apps/backend/test`) arrancan la app completa con la configuración HTTP real y fakes en lugar de PostgreSQL y Redis.
- Los repositorios se prueban con `*.int-spec.ts` contra PostgreSQL real: Testcontainers levanta PostgreSQL y Redis efímeros (necesita Docker) o, si defines `TEST_DATABASE_URL` y `TEST_REDIS_URL`, se usan esos servicios. La misma batería de contrato corre contra el fake en memoria y contra el repositorio Drizzle.
- El reloj y los ids se inyectan (`FixedClock`, `SequentialIdGenerator`) para que los tests sean deterministas.

## Seguridad incluida

- Cabeceras con Helmet (CSP mínima, HSTS, nosniff, Referrer-Policy) y CORS solo para los orígenes configurados.
- Límite de tamaño del cuerpo y validación estricta de entrada con Zod.
- Errores en formato Problem Details (RFC 9457); los errores inesperados devuelven un 500 genérico sin trazas.
- Logs estructurados con Pino, id de correlación (`x-request-id`) y redacción de cabeceras sensibles.
- Métricas, trazas y logs con OpenTelemetry, con un panel de Grafana en <http://localhost:3001>; cada log lleva su `trace_id`. `TELEMETRY_ENABLED=false` lo apaga ([observabilidad](docs/observabilidad.md)).
- CI con gitleaks, `npm audit`, Semgrep (SAST) y Dependabot.

## Despliegue

La app se despliega igual en un servidor propio, con Docker, en AWS, en Azure o en otra nube: una imagen para la API y otra para la web, configuración solo por variables de entorno y migraciones como paso aparte (`node dist/migrate.js`). Guía completa en [docs/despliegue.md](docs/despliegue.md) y decisión en el [ADR 027](docs/adr/027-despliegue-portable.md).

```sh
cp deploy/.env.example deploy/.env   # rellénalo
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --build
```

`deploy/smoke-test.sh` levanta todo con secretos de usar y tirar y comprueba que funciona; la CI lo ejecuta en cada PR. Las copias de seguridad cifradas son el perfil `copias` ([guía](docs/despliegue.md#copias-de-seguridad)).

## Integración continua

Cada pull request ejecuta formato, lint, tipos, tests con cobertura, build y escaneo de seguridad (`.github/workflows`). Para que bloquee el merge, activa la protección de `main` en GitHub (Settings → Branches) exigiendo los checks de CI.

## Flujo de trabajo

Cada tarea o feature se desarrolla en su propia rama y entra en `main` mediante pull request.

Automatizaciones en GitHub:

| Workflow                 | Qué hace                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| CI                       | Formato, lint, tipos, tests con cobertura, build, gitleaks y `npm audit` en cada PR                    |
| SAST                     | Análisis estático de seguridad con Semgrep en cada PR y cada lunes                                     |
| Automatización de PRs    | Etiqueta el PR por área (backend, frontend, docs…) y tamaño, y exige que enlace un issue (`Closes #N`) |
| Auto-merge de Dependabot | Fusiona solo las actualizaciones patch y minor cuando la CI pasa                                       |
| Dependabot               | PRs semanales de dependencias npm, Actions e imágenes de Docker                                        |

Los issues se crean con plantillas (funcionalidad o error) y los PRs con una plantilla que recuerda enlazar el issue y pasar los checks.

Ajustes recomendados en GitHub (Settings): proteger `main` exigiendo los checks de CI, activar "Allow auto-merge" y "Automatically delete head branches".
