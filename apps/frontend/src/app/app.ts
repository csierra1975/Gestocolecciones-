import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SessionStore } from './core/auth/session.store';
import { AVAILABLE_LANGS } from './core/i18n/i18n';
import { AuthSessionService } from './data-access/auth/auth-session.service';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TranslocoPipe,
    ButtonModule,
    SelectButtonModule,
    FormsModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="app-header">
      <a class="app-brand" routerLink="/">
        <span class="app-brand__mark" aria-hidden="true"
          ><span></span><span></span><span></span
        ></span>
        {{ 'app.name' | transloco }}
      </a>
      <nav class="app-nav" [attr.aria-label]="'app.accountNav' | transloco">
        <a
          class="app-nav__link"
          routerLink="/portal"
          routerLinkActive="app-nav__link--active"
          ariaCurrentWhenActive="page"
          >{{ 'app.portal' | transloco }}</a
        >
        @if (session.isAuthenticated()) {
          <a
            class="app-nav__link"
            routerLink="/feed"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.feed' | transloco }}</a
          >
          <a
            class="app-nav__link"
            routerLink="/collections"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.collections' | transloco }}</a
          >
          <a class="app-nav__link" routerLink="/account">{{ session.email() }}</a>
          <p-button
            [label]="'app.logout' | transloco"
            icon="pi pi-sign-out"
            [text]="true"
            (onClick)="logOut()"
          />
        } @else if (session.status() === 'anonymous') {
          <a class="app-nav__link" routerLink="/auth/login">{{ 'app.login' | transloco }}</a>
          <a class="app-nav__link" routerLink="/auth/register">{{ 'app.register' | transloco }}</a>
        }
        <p-selectbutton
          [options]="langs"
          [ngModel]="transloco.getActiveLang()"
          (ngModelChange)="transloco.setActiveLang($event)"
          [allowEmpty]="false"
          [attr.aria-label]="'app.language' | transloco"
        />
      </nav>
    </header>
    <main class="app-main">
      <router-outlet />
    </main>
  `,
  styles: `
    .app-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem 1rem;
      max-width: 75rem;
      margin: 0.75rem auto 0;
      padding: 0.5rem 0.75rem 0.5rem 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-card);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
    }
    @media (max-width: 76.5rem) {
      .app-header {
        margin-inline: 0.75rem;
      }
    }
    .app-brand {
      display: inline-flex;
      align-items: center;
      gap: 0.625rem;
      min-height: 44px;
      font-family: var(--gc-font-display);
      font-size: 1.5rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--p-text-color);
      text-decoration: none;
    }
    /* Marca: una pila de tres cartas de colores que se abre al pasar por encima. */
    .app-brand__mark {
      position: relative;
      width: 1.75rem;
      height: 1.75rem;
    }
    .app-brand__mark span {
      position: absolute;
      inset: 0.125rem 0.25rem;
      border: 2px solid var(--gc-ink);
      border-radius: 6px;
      transition: transform 220ms var(--gc-ease-pop);
    }
    .app-brand__mark span:nth-child(1) {
      background: var(--gc-sky);
      transform: rotate(-14deg) translateX(-3px);
    }
    .app-brand__mark span:nth-child(2) {
      background: var(--gc-sun);
      transform: rotate(4deg);
    }
    .app-brand__mark span:nth-child(3) {
      background: var(--gc-coral);
      transform: rotate(16deg) translateX(4px);
    }
    .app-brand:hover .app-brand__mark span:nth-child(1) {
      transform: rotate(-24deg) translateX(-6px);
    }
    .app-brand:hover .app-brand__mark span:nth-child(3) {
      transform: rotate(26deg) translateX(7px);
    }
    .app-nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 0.5rem;
    }
    .app-nav__link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 0.875rem;
      border: 2px solid transparent;
      border-radius: 999px;
      color: var(--p-text-color);
      font-weight: 700;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    .app-nav__link:hover {
      background: var(--p-content-hover-background);
    }
    .app-nav__link--active {
      border-color: var(--gc-ink);
      background: var(--gc-grape);
      color: var(--gc-on-color);
    }
    .app-nav__link--active:hover {
      background: var(--gc-grape);
    }
    .app-main {
      max-width: 75rem;
      margin-inline: auto;
      padding: 1.25rem 0.75rem 3rem;
    }
    @media (min-width: 600px) {
      .app-main {
        padding: 2rem 1.5rem 4rem;
      }
    }
  `,
})
export class App {
  protected readonly transloco = inject(TranslocoService);
  protected readonly session = inject(SessionStore);
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  protected readonly langs = [...AVAILABLE_LANGS];

  async logOut(): Promise<void> {
    await firstValueFrom(this.auth.logOut());
    await this.router.navigateByUrl('/');
  }
}
