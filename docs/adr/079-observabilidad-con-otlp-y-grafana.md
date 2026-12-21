# 079. Métricas, trazas y logs por OTLP, con Grafana opcional en un contenedor

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

El [ADR 013](013-opentelemetry-trazas.md) dejó las trazas listas para exportarse, pero sin un sitio donde verlas, y aplazó las métricas y los logs hasta que hubiera colector. Hace falta poder mirar qué pasa en la app (peticiones, errores, tareas, actividad) y añadir métricas propias, sin atarse a un proveedor (ADR 027) ni encarecer un despliegue que cabe en un servidor pequeño.

## Decisión

1. **La API envía las tres señales por OTLP** al mismo `OTEL_EXPORTER_OTLP_ENDPOINT`. `TELEMETRY_ENABLED` (por defecto `true`) lo apaga del todo. Sin endpoint no se exporta nada. Cada señal se apaga con `OTEL_<SEÑAL>_EXPORTER=none`.
2. **Los logs salen de la misma línea que escribe Pino**, ya censurada, y siguen yendo a la salida estándar.
3. **El destino incluido es `grafana/otel-lgtm`**: Grafana, Prometheus, Tempo, Loki y un OpenTelemetry Collector en un contenedor, con versión fija. En local arranca con `infra:up` (`OBSERVABILITY_REPLICAS=0` para no hacerlo). En el servidor va en el perfil `observabilidad`, porque exige contraseña y gasta memoria.
4. **En el servidor**, Grafana escucha solo en `127.0.0.1`, exige `GRAFANA_ADMIN_PASSWORD` (sin ella el contenedor no arranca), no admite acceso anónimo y tiene tope de memoria. Los datos caducan a los 15 días.
5. **Instrumentaciones nuevas**: `fetch` (undici) y el proceso de Node.
   - De las llamadas salientes se guarda la URL sin la consulta, porque la clave de RAWG va en ella.
   - La ruta de Have I Been Pwned tampoco se guarda, porque es parte del hash de la contraseña.
   - La firma de las URLs de fotos y el código, el estado y el ticket del login social se censuran en las trazas y en los logs.
6. **Telemetría propia en `shared-kernel/infrastructure/telemetry`** (`appMeter`, `inSpan`, `runJob`). El bus de eventos cuenta cada evento de dominio, así que toda acción de negocio con evento tiene métrica sin tocar el dominio.
7. **Solo el backend.** Medir el navegador exige publicar un punto de recogida abierto a Internet, con su límite de peticiones, y decidir sobre el consentimiento. Se deja fuera hasta que haga falta.

## Alternativas

- **Un contenedor por pieza** (Collector, Prometheus, Tempo, Loki y Grafana): es lo habitual en producción, pero son cinco servicios y cinco configuraciones que mantener para un solo servidor. La API no notaría el cambio: basta otro endpoint.
- **SigNoz, OpenObserve o Uptrace**: también reúnen las tres señales, pero en un producto propio, con menos paneles y documentación compartidos que Grafana.
- **Jaeger**: solo trazas.
- **Un servicio en la nube** (Grafana Cloud, Datadog): sin mantenimiento, pero los datos salen del servidor. Sigue siendo posible con una variable de entorno.
- **`/metrics` para Prometheus**: habría que protegerlo y no cubre trazas ni logs.

## Consecuencias

- Positivas:
  - De un pico en el panel se llega a la traza, y de la traza a sus logs.
  - Cambiar de destino no toca el código.
- Negativas o riesgos:
  - Grafana Labs presenta `otel-lgtm` para desarrollo, demostraciones y pruebas. Se acepta porque perderlo no afecta a la app.
  - Ocupa hasta 1,5 GB de RAM y unos 4 GB de disco por la imagen.
  - Los logs guardan IP y navegador durante la retención.
  - Al parar la API puede perderse el último lote, como ya decía el ADR 013.
