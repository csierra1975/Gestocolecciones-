import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
  type ApplicationConfig,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import Aura from '@primeuix/themes/aura';
import { providePrimeNG } from 'primeng/config';
import { API_PREFIX } from '@gestocolecciones/contracts';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { provideAuth } from './core/auth/auth.providers';
import { problemDetailsInterceptor } from './core/http/problem-details.interceptor';
import { provideI18n } from './core/i18n/i18n';
import { provideApiConfiguration } from './data-access/api/generated/api-configuration';
import { AuthSessionService } from './data-access/auth/auth-session.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    // Orden: problemDetails envuelve a auth, que ve el 401 original y decide si renovar.
    provideHttpClient(withInterceptors([problemDetailsInterceptor, authInterceptor])),
    providePrimeNG({ theme: { preset: Aura }, ripple: false }),
    provideI18n(),
    // Cliente generado desde OpenAPI: mismas rutas que API_BASE_URL.
    provideApiConfiguration(API_PREFIX),
    provideAuth(AuthSessionService),
  ],
};
