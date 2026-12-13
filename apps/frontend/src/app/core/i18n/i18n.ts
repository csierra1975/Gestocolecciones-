import { HttpClient } from '@angular/common/http';
import {
  inject,
  Injectable,
  isDevMode,
  type EnvironmentProviders,
  type Provider,
} from '@angular/core';
import { provideTransloco, type Translation, type TranslocoLoader } from '@jsverse/transloco';

export const AVAILABLE_LANGS = ['es', 'en'] as const;
export type Lang = (typeof AVAILABLE_LANGS)[number];
export const DEFAULT_LANG: Lang = 'es';

@Injectable({ providedIn: 'root' })
export class HttpTranslocoLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);

  getTranslation(lang: string) {
    return this.http.get<Translation>(`/i18n/${lang}.json`);
  }
}

/** Idioma inicial: el del navegador si está soportado; si no, español (RNF-09). */
export function detectInitialLang(browserLang: string | undefined): Lang {
  const short = browserLang?.slice(0, 2).toLowerCase();
  return AVAILABLE_LANGS.find((lang) => lang === short) ?? DEFAULT_LANG;
}

export function provideI18n(): (Provider | EnvironmentProviders)[] {
  return provideTransloco({
    config: {
      availableLangs: [...AVAILABLE_LANGS],
      defaultLang: detectInitialLang(navigator.language),
      fallbackLang: DEFAULT_LANG,
      reRenderOnLangChange: true,
      prodMode: !isDevMode(),
      missingHandler: { useFallbackTranslation: true },
    },
    loader: HttpTranslocoLoader,
  });
}
