import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  linkedSignal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { filter, firstValueFrom, map } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { AgentToolsSettings } from './core/agent/agent-tools-settings';
import { SessionStore } from './core/auth/session.store';
import { AVAILABLE_LANGS } from './core/i18n/i18n';
import { AuthSessionService } from './data-access/auth/auth-session.service';
import { MessagingStore } from './data-access/messaging/messaging.store';
import { NotificationsStore } from './data-access/notifications/notifications.store';
import { GuideDialogComponent } from './shared/ui/guide/guide-dialog.component';
import { guideForUrl } from './shared/ui/guide/guide-for-url';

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
    GuideDialogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.app-restoring]': "session.status() === 'unknown'" },
  template: `
    <a class="app-skip" href="#contenido" (click)="skipToContent($event, content)">{{
      'app.skipToContent' | transloco
    }}</a>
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
          routerLink="/guide"
          routerLinkActive="app-nav__link--active"
          ariaCurrentWhenActive="page"
          ><i class="pi pi-question-circle app-nav__icon" aria-hidden="true"></i
          >{{ 'guide.nav' | transloco }}</a
        >
        <a
          class="app-nav__link"
          routerLink="/portal"
          routerLinkActive="app-nav__link--active"
          ariaCurrentWhenActive="page"
          >{{ 'app.portal' | transloco }}</a
        >
        <a
          class="app-nav__link"
          routerLink="/board"
          routerLinkActive="app-nav__link--active"
          ariaCurrentWhenActive="page"
          >{{ 'app.board' | transloco }}</a
        >
        <a
          class="app-nav__link"
          routerLink="/news"
          routerLinkActive="app-nav__link--active"
          ariaCurrentWhenActive="page"
          >{{ 'app.news' | transloco }}</a
        >
        <a
          class="app-nav__link"
          routerLink="/challenges"
          routerLinkActive="app-nav__link--active"
          ariaCurrentWhenActive="page"
          >{{ 'app.challenges' | transloco }}</a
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
            routerLink="/wishlist"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.wishlist' | transloco }}</a
          >
          <a
            class="app-nav__link"
            routerLink="/sets"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.sets' | transloco }}</a
          >
          <a
            class="app-nav__link"
            routerLink="/loans"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.loans' | transloco }}</a
          >
          <a
            class="app-nav__link"
            routerLink="/agreements"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.agreements' | transloco }}</a
          >
          <a
            class="app-nav__link"
            routerLink="/achievements"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.achievements' | transloco }}</a
          >
          <a
            class="app-nav__link"
            routerLink="/collections"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.collections' | transloco }}</a
          >
          <a
            class="app-nav__link"
            routerLink="/messages"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.messages' | transloco }}</a
          >
          <a
            class="app-nav__link"
            routerLink="/trades"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            >{{ 'app.trades' | transloco }}</a
          >
          @if (session.isSuperAdmin()) {
            <a
              class="app-nav__link"
              routerLink="/admin/access"
              routerLinkActive="app-nav__link--active"
              ariaCurrentWhenActive="page"
              >{{ 'app.access' | transloco }}</a
            >
          }
          @if (session.isModerator()) {
            <a
              class="app-nav__link"
              routerLink="/moderation"
              routerLinkActive="app-nav__link--active"
              ariaCurrentWhenActive="page"
              >{{ 'app.moderation' | transloco }}</a
            >
          }
          <a
            class="app-nav__link app-nav__bell"
            routerLink="/notifications"
            routerLinkActive="app-nav__link--active"
            ariaCurrentWhenActive="page"
            [attr.aria-label]="
              notifications.unread() > 0
                ? ('notifications.bell' | transloco: { count: notifications.unread() })
                : ('notifications.bellNone' | transloco)
            "
          >
            <i class="pi pi-bell" aria-hidden="true"></i>
            @if (notifications.unread() > 0) {
              <!-- Se vuelve a crear al cambiar el número, y así repite su salto. -->
              @for (count of [notifications.unread()]; track count) {
                <span class="app-nav__badge gc-hop" aria-hidden="true">{{
                  count > 99 ? '99+' : count
                }}</span>
              }
            }
          </a>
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
    <main class="app-main" id="contenido" tabindex="-1" #content>
      @if (pageGuide(); as id) {
        <div class="app-help">
          <button
            type="button"
            class="app-help__button"
            aria-haspopup="dialog"
            (click)="openGuide.set(id)"
          >
            <i class="pi pi-question-circle" aria-hidden="true"></i>
            <span class="app-help__label">{{ 'guide.help' | transloco }}</span>
          </button>
        </div>
      }
      <router-outlet />
      @defer (when openGuide() !== null) {
        <app-guide-dialog [(guideId)]="openGuide" [showLink]="false" />
      }
    </main>
  `,
  styles: `
    /*
     * Mientras se restaura la sesión no se sabe qué menú toca: se espera para pintarlo una sola
     * vez, sin que crezca y empuje la página. Si tarda más de un segundo, se enseña lo que haya.
     */
    :host(.app-restoring) {
      animation: app-restoring 1s step-end;
    }
    @keyframes app-restoring {
      from {
        visibility: hidden;
      }
      to {
        visibility: visible;
      }
    }
    .app-skip {
      position: absolute;
      left: -999rem;
    }
    .app-skip:focus {
      left: 0.75rem;
      top: 0.75rem;
      z-index: 10;
      padding: 0.75rem 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-card);
      background: var(--gc-card);
      color: var(--p-text-color);
    }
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
      background: var(--gc-sun);
      color: var(--gc-on-color);
    }
    .app-nav__link--active:hover {
      background: var(--gc-sun);
    }
    .app-nav__icon {
      margin-right: 0.375rem;
    }
    .app-help {
      display: flex;
      justify-content: flex-end;
      max-width: var(--gc-page-wide);
      margin: 0 auto var(--gc-help-gap);
    }
    .app-help__button {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      min-height: 44px;
      padding: 0 1rem;
      border: var(--gc-outline);
      border-radius: 999px;
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-button);
      color: var(--p-text-color);
      font: inherit;
      font-weight: 800;
      cursor: pointer;
      transition: translate 120ms var(--gc-ease-out);
    }
    .app-help__button:active {
      translate: 2px 2px;
    }
    /* En el móvil solo se ve el icono, para que quepa junto a «Volver». */
    @media (max-width: 599px) {
      .app-help__button {
        justify-content: center;
        min-width: 44px;
        padding: 0;
      }
      .app-help__label {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }
    .app-nav__bell {
      position: relative;
    }
    .app-nav__badge {
      position: absolute;
      top: 2px;
      right: 0;
      min-width: 1.25rem;
      padding: 0 0.25rem;
      border: 2px solid var(--gc-ink);
      border-radius: 999px;
      background: var(--gc-coral);
      color: var(--gc-on-color);
      font-size: 0.75rem;
      line-height: 1rem;
      text-align: center;
    }
    .app-main {
      --gc-help-gap: 1rem;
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
  protected readonly notifications = inject(NotificationsStore);
  private readonly messaging = inject(MessagingStore);
  protected readonly langs = [...AVAILABLE_LANGS];
  private readonly agentTools = inject(AgentToolsSettings);
  private readonly injector = inject(Injector);
  private agentToolsLoaded = false;
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Guía de la pantalla en la que se está; `null` si no tiene. */
  protected readonly pageGuide = computed(() => guideForUrl(this.url()));
  protected readonly openGuide = linkedSignal<string, string | null>({
    source: this.url,
    computation: () => null,
  });

  constructor() {
    // El flujo de avisos vive mientras haya sesión.
    effect(() => {
      const signedIn = this.session.isAuthenticated();
      untracked(() => {
        if (signedIn) this.notifications.connect();
        else {
          this.notifications.disconnect();
          this.messaging.clear();
        }
      });
    });
    // Herramientas para agentes (ADR 088): apagadas por defecto; su código ni se descarga.
    effect(() => {
      const enabled = this.agentTools.enabled();
      if (!this.agentTools.supported || (!enabled && !this.agentToolsLoaded)) return;
      this.agentToolsLoaded = true;
      void import('./features/agent/agent-tools').then(({ AgentTools }) => {
        untracked(() => {
          this.injector.get(AgentTools).sync();
        });
      });
    });
  }

  /** Con `<base href="/">`, el ancla llevaría a la portada: se mueve el foco a mano. */
  protected skipToContent(event: Event, content: HTMLElement): void {
    event.preventDefault();
    content.focus();
  }

  async logOut(): Promise<void> {
    await firstValueFrom(this.auth.logOut());
    await this.router.navigateByUrl('/');
  }
}
