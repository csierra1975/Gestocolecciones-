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
      <a class="app-brand" routerLink="/">{{ 'app.name' | transloco }}</a>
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
      padding: 1rem 1.5rem;
    }
    .app-brand {
      font-size: 1.375rem;
      font-weight: 500;
      color: inherit;
      text-decoration: none;
    }
    .app-nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
    }
    .app-nav__link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      overflow-wrap: anywhere;
    }
    .app-nav__link--active {
      font-weight: 500;
    }
    .app-main {
      padding: 0 1.5rem 1.5rem;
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
