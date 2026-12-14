import { TranslocoTestingModule, type TranslocoTestingOptions } from '@jsverse/transloco';
import en from '../../../../public/i18n/en.json';
import es from '../../../../public/i18n/es.json';

/** Transloco con las traducciones reales y `es` activo: una clave sin traducir se ve en el test. */
export function provideTestingI18n(options: Partial<TranslocoTestingOptions> = {}) {
  return TranslocoTestingModule.forRoot({
    langs: { es, en },
    translocoConfig: {
      availableLangs: ['es', 'en'],
      defaultLang: 'es',
      reRenderOnLangChange: true,
    },
    preloadLangs: true,
    ...options,
  });
}
