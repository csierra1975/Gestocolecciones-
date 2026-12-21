import type { Routes } from '@angular/router';
import { guestGuard } from '../../core/auth/auth.guards';

/**
 * Pantallas de cuenta sin sesión. Verificar el email y restablecer la contraseña llegan desde
 * enlaces de email y funcionan con o sin sesión abierta.
 */
export const AUTH_ROUTES: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./login.page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'forgot-password',
    canActivate: [guestGuard],
    loadComponent: () => import('./forgot-password.page').then((m) => m.ForgotPasswordPage),
  },
  {
    path: 'verify-email',
    loadComponent: () => import('./verify-email.page').then((m) => m.VerifyEmailPage),
  },
  {
    path: 'reset-password',
    loadComponent: () => import('./reset-password.page').then((m) => m.ResetPasswordPage),
  },
  {
    // Vuelta del login social: con sesión (vincular) o sin ella (entrar).
    path: 'oauth',
    loadComponent: () => import('./oauth-callback.page').then((m) => m.OAuthCallbackPage),
  },
  { path: '', pathMatch: 'full', redirectTo: 'login' },
];
