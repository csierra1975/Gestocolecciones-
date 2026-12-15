# 029. Tareas en segundo plano con BullMQ sobre el Redis de la app

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Las fichas compartidas del catálogo (ADR 005) se importan del proveedor de metadatos al dar de alta un ítem (#26). Con el tiempo cambian: sinopsis, portada, fechas, el título corregido. Hay que refrescarlas sin que la persona espere y sin gastar más cuota del proveedor de la que permiten sus términos (ADR 028). Es la primera tarea periódica de la app, y vendrán más (outbox de emails y notificaciones, ver la guía de arquitectura).

El despliegue tiene que seguir siendo portable (ADR 027): nada de colas ni planificadores propios de una nube.

## Decisión

1. **BullMQ sobre el mismo Redis (`REDIS_URL`)**. No añade servicios: Redis ya es obligatorio (rate limiting, caché, intentos de login). Funciona igual con Redis propio, en contenedor o gestionado (ElastiCache, Azure Cache).
2. **Planificador repetible e idempotente** (`upsertJobScheduler`): cada réplica lo registra al arrancar con el mismo id, así que hay uno solo aunque haya varias réplicas, y BullMQ entrega cada ejecución a un único worker. No hace falta un proceso «líder» ni un cron del sistema.
3. **Hexagonal**: la pasada es un caso de uso puro (`RefreshCatalogEntries`, módulo metadata) que habla con el catálogo a través de un puerto (`RefreshableCatalog`) y con el proveedor a través de `MetadataProvider`. BullMQ es solo un adaptador de entrada (`CatalogRefreshScheduler`), como un controlador HTTP: cambiar de mecanismo no toca la lógica.
4. **Cuota acotada**: cada pasada refresca como mucho `METADATA_REFRESH_BATCH_SIZE` fichas (50) que lleven más de `METADATA_REFRESH_MAX_AGE_DAYS` días (30) sin consultarse, cada `METADATA_REFRESH_INTERVAL_HOURS` horas (24). Las peticiones pasan por los mismos decoradores que el alta (límites de IGDB, reintentos, circuit breaker). Si el proveedor no responde, la pasada se corta y las fichas se reintentan en la siguiente.
5. **Qué se refresca**: solo la ficha compartida (título, datos y URL de la referencia). Lo que cada persona escribe en su ítem no está en la ficha, así que nunca se pisa. Si el proveedor ya no tiene la obra, se conservan los datos y se anota la consulta.
6. **Se activa sola** si hay proveedor configurado; `METADATA_REFRESH_ENABLED=false` la apaga (los tests la apagan).

## Alternativas descartadas

- **Cron del sistema o de la plataforma** (EventBridge, Azure Functions, CronJob de Kubernetes): ata el despliegue a una plataforma o exige configurarlo en cada una.
- **`setInterval` en la API**: con varias réplicas se ejecutaría varias veces y se perdería en cada reinicio.
- **Un proceso worker aparte desde ya**: más piezas que desplegar sin necesidad por ahora. El adaptador puede moverse a su propio proceso con la misma imagen cuando la carga lo pida.

## Consecuencias

- La API abre dos conexiones más a Redis (cola y worker) cuando el refresco está activo.
- Las fichas guardan `fetched_at`, con un índice para pedir primero las más antiguas.
- El detalle del ítem muestra los datos de la ficha con la atribución al proveedor y la fecha de la última consulta.
