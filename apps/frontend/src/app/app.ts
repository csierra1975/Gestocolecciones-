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
          ><span></span><span></span><span></span><span></span
        ></span>
        {{ 'app.name' | transloco }}
      </a>
      <nav class="app-nav" [attr.aria-label]="'app.accountNav' | transloco">
        @if (session.isAuthenticated()) {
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
      margin: 0.75rem;
      padding: 0.5rem 1rem 0.5rem 1.25rem;
      border-radius: var(--gc-radius-card);
      background: var(--p-content-background);
      box-shadow: var(--gc-shadow-soft);
    }
    .app-brand {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
      font-size: 1.375rem;
      font-weight: 800;
      color: var(--p-primary-color);
      text-decoration: none;
    }
    .app-brand__mark {
      display: inline-grid;
      grid-template-columns: repeat(2, 0.5rem);
      gap: 0.1875rem;
    }
    .app-brand__mark span {
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 999px;
    }
    .app-brand__mark span:nth-child(1) {
      background: var(--gc-lilac-accent);
    }
    .app-brand__mark span:nth-child(2) {
      background: var(--gc-coral-accent);
    }
    .app-brand__mark span:nth-child(3) {
      background: var(--gc-mint-accent);
    }
    .app-brand__mark span:nth-child(4) {
      background: var(--gc-sun-accent);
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
      border-radius: 999px;
      color: var(--p-text-color);
      font-weight: 600;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    .app-nav__link:hover {
      background: var(--p-content-hover-background);
    }
    .app-nav__link--active {
      background: var(--gc-lilac-bg);
      color: var(--gc-lilac-fg);
    }
    .app-main {
      padding: 1rem 1rem 2rem;
    }
    @media (min-width: 600px) {
      .app-main {
        padding: 1.5rem 1.5rem 3rem;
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
