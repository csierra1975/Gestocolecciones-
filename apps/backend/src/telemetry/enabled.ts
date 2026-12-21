/**
 * La telemetría está activada salvo que se apague con `TELEMETRY_ENABLED=false` (o con la
 * variable estándar `OTEL_SDK_DISABLED=true`). Sin imports: se evalúa antes de cargar nada.
 */
export function isTelemetryEnabled(env: Readonly<Record<string, string | undefined>>): boolean {
  return (
    env['TELEMETRY_ENABLED']?.trim().toLowerCase() !== 'false' &&
    env['OTEL_SDK_DISABLED']?.trim().toLowerCase() !== 'true'
  );
}
