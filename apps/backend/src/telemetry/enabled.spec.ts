import { isTelemetryEnabled } from './enabled.js';

describe('isTelemetryEnabled', () => {
  it('activada por defecto, también con la variable vacía', () => {
    expect(isTelemetryEnabled({})).toBe(true);
    expect(isTelemetryEnabled({ TELEMETRY_ENABLED: '' })).toBe(true);
    expect(isTelemetryEnabled({ TELEMETRY_ENABLED: 'true' })).toBe(true);
  });

  it('se apaga con TELEMETRY_ENABLED=false o con OTEL_SDK_DISABLED=true', () => {
    expect(isTelemetryEnabled({ TELEMETRY_ENABLED: 'FALSE' })).toBe(false);
    expect(isTelemetryEnabled({ OTEL_SDK_DISABLED: 'true' })).toBe(false);
  });
});
