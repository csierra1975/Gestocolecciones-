import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  isDevMode,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
  type ApplicationConfig,
} from '@angular/core';
import {
  provideRouter,
  TitleStrategy,
  withComponentInputBinding,
  withViewTransitions,
} from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { providePrimeNG } from 'primeng/config';
import { API_PREFIX } from '@gestocolecciones/contracts';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { provideAuth } from './core/auth/auth.providers';
import { GestoPreset } from './core/theme/gesto-preset';
import { onPageTransition } from './core/layout/page-transition';
import { problemDetailsInterceptor } from './core/http/problem-details.interceptor';
import { provideI18n } from './core/i18n/i18n';
import { TranslatedTitleStrategy } from './core/i18n/translated-title.strategy';
import { provideApiConfiguration } from './data-access/api/generated/api-configuration';
import { AuthSessionService } from './data-access/auth/auth-session.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: onPageTransition,
      }),
    ),
    // Orden: problemDetails envuelve a auth, que ve el 401 original y decide si renovar.
    provideHttpClient(withInterceptors([problemDetailsInterceptor, authInterceptor])),
    providePrimeNG({
      theme: { preset: GestoPreset, options: { darkModeSelector: '.app-dark' } },
      ripple: false,
      // El icono de un botón es decorativo: sin esto, el lector de pantalla lee también su glifo.
      pt: { button: { icon: { 'aria-hidden': 'true' } } },
    }),
    provideI18n(),
    { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
    // Cliente generado desde OpenAPI: mismas rutas que API_BASE_URL.
    provideApiConfiguration(API_PREFIX),
    provideAuth(AuthSessionService),
    // PWA instalable (ADR 054): solo la aplicación se guarda para abrirla al instante; los datos
    // (`/api`) nunca pasan por la caché del service worker.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
