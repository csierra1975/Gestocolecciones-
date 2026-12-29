import en from '../../../../public/i18n/en.json';
import es from '../../../../public/i18n/es.json';
import { ApiError } from './api-error';
import { FEATURE_ERROR_CODES, featureErrorKey, type ErrorFeature } from './feature-error-key';

const features = Object.keys(FEATURE_ERROR_CODES) as ErrorFeature[];

describe('featureErrorKey', () => {
  it.each(features)('los códigos de %s coinciden con las traducciones', (feature) => {
    for (const translations of [es, en]) {
      expect([...FEATURE_ERROR_CODES[feature]].sort()).toEqual(
        Object.keys(translations[feature].errors).sort(),
      );
    }
  });

  it.each(features)('en %s un fallo del servidor no muestra ninguna clave interna', (feature) => {
    for (const code of ['internal_error', 'external_service_unavailable', 'http_error']) {
      expect(featureErrorKey(feature, new ApiError(500, code))).toBe('errors.unexpected_error');
    }
    expect(featureErrorKey(feature, new ApiError(0, 'network_error'))).toBe('errors.network_error');
    expect(featureErrorKey(feature, new Error('x'))).toBe('errors.unexpected_error');
  });

  it('mantiene el motivo concreto que la persona puede corregir', () => {
    expect(featureErrorKey('trading', new ApiError(409, 'trade_already_open'))).toBe(
      'trading.errors.trade_already_open',
    );
  });
});
