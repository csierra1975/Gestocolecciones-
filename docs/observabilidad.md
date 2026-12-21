# Observabilidad

Cómo ver qué pasa en la API y cómo añadir métricas y trazas propias. La puesta en marcha en un servidor está en [despliegue.md](despliegue.md#observabilidad) y la decisión, en el [ADR 079](adr/079-observabilidad-con-otlp-y-grafana.md).

## Verlo en local

Viene activado. `npm run infra:up` levanta Grafana junto al resto y `npm run dev:backend` envía los datos. Abre <http://localhost:3001>: sale el panel «Gestocolecciones», sin contraseña.

Si ya tenías un `apps/backend/.env`, añádele `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318`.

Para apagarlo, pon `TELEMETRY_ENABLED=false` en `apps/backend/.env`. Para no arrancar tampoco el contenedor (hasta 1 GB de RAM y unos 4 GB de imagen), `OBSERVABILITY_REPLICAS=0` en el `.env` de la raíz.

Las métricas se envían cada minuto. Para verlas antes, `OTEL_METRIC_EXPORT_INTERVAL=15000`.

## Qué hay

| Señal    | Qué trae sin hacer nada                                                                                                      |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Trazas   | Cada petición con sus consultas a PostgreSQL y Redis, sus llamadas a otros servicios y los oyentes de eventos que dispara    |
| Métricas | Peticiones por ruta y código, latencias, PostgreSQL, servicios externos, bucle de eventos y memoria de Node, y las de la app |
| Logs     | Los mismos de la salida estándar, ya censurados, con `trace_id` y `correlationId`                                            |

Métricas propias de la app:

| Métrica                               | Qué cuenta                                                                      | Atributos                         |
| ------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------- |
| `gesto.domain_events`                 | Eventos de dominio publicados: ítems añadidos, comentarios, acuerdos, logros... | `event.type`                      |
| `gesto.domain_event.handler_failures` | Oyentes de eventos que han fallado                                              | `event.type`                      |
| `gesto.job.duration`                  | Duración de cada tarea en segundo plano; su cuenta es el número de ejecuciones  | `job.name`, `job.outcome`         |
| `gesto.metadata.cache.lookups`        | Consultas a la caché de IGDB, RAWG y TMDB                                       | `provider`, `operation`, `result` |

En Prometheus los puntos pasan a guiones bajos y se añade la unidad: `gesto_domain_events_total`, `gesto_job_duration_seconds_count`.

Para seguir un fallo concreto, copia el id de correlación que devuelve la API (`x-request-id`) y búscalo en Explore, con Loki: `{service_name="gestocolecciones-api"} | correlationId="..."`. Desde el log se abre su traza.

## Añadir las tuyas

Las ayudas están en `apps/backend/src/shared-kernel/infrastructure/telemetry/telemetry.ts`. Sin colector no hacen nada, así que no hay que comprobar si está activo. Van siempre en `infrastructure` o en el módulo: ni dominio ni aplicación conocen OpenTelemetry (lo vigila dependency-cruiser).

**Una acción de negocio.** Publica un evento de dominio. El bus lo cuenta solo.

**Una tarea en segundo plano.** Envuélvela en `runJob`: tendrá su traza, su duración y su resultado.

```ts
await runJob('loan-reminders', () => this.remind.execute());
```

**Un contador o un histograma.** Créalo una vez, al construir el adaptador:

```ts
private readonly lookups = appMeter().createCounter('gesto.metadata.cache.lookups', {
  description: 'Consultas a la caché de los proveedores de metadatos',
});
// ...
this.lookups.add(1, { provider: this.id, result: 'hit' });
```

**Un tramo propio dentro de la traza.** Para saber cuánto tarda una parte concreta:

```ts
const text = await inSpan('ocr read_cover', { 'image.bytes': image.length }, () =>
  this.read(image),
);
```

Dos reglas:

- En los atributos de una **métrica**, solo valores de una lista corta (un tipo, un resultado). Nunca ids, títulos ni rutas con ids: cada valor distinto es una serie más.
- Ni en métricas ni en trazas van datos personales, claves o textos que escriba la gente.

## El panel

Está en `infra/observabilidad/gestocolecciones.json` y Grafana lo carga al arrancar. Para cambiarlo, edítalo en Grafana, exporta el JSON y guárdalo ahí: los cambios hechos solo en Grafana no llegan al repositorio.
