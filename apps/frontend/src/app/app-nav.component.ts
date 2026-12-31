import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { filter, firstValueFrom, map } from 'rxjs';
import { SelectButtonModule } from 'primeng/selectbutton';
import { AuthSessionService } from './data-access/auth/auth-session.service';
import { NotificationsStore } from './data-access/notifications/notifications.store';
import { SessionStore } from './core/auth/session.store';
import { AVAILABLE_LANGS } from './core/i18n/i18n';
import { menuGroups, type MenuGroup } from './menu';

/** Desde este ancho los cuatro grupos caben en la cabecera; por debajo van en la barra inferior. */
const WIDE = '(min-width: 64rem)';

/** Menú principal: grupos que se despliegan, con Mensajes y Avisos siempre a la vista. */
@Component({
  selector: 'app-nav',
  imports: [
    RouterLink,
    RouterLinkActive,
    TranslocoPipe,
    SelectButtonModule,
    FormsModule,
    NgTemplateOutlet,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeAndRefocus()',
    '(document:click)': 'closeIfOutside($event)',
    '(focusout)': 'closeIfFocusLeaves($event)',
  },
  template: `
    <nav class="nav" [attr.aria-label]="'app.menu.label' | transloco">
      @if (wide()) {
        <ul class="groups">
          @for (group of mainGroups(); track group.id) {
            <li class="slot">
              <ng-container *ngTemplateOutlet="trigger; context: { $implicit: group }" />
            </li>
          }
        </ul>
      }
      @if (session.isAuthenticated()) {
        <a
          class="icon"
          routerLink="/messages"
          routerLinkActive="icon--active"
          ariaCurrentWhenActive="page"
          [attr.aria-label]="'app.messages' | transloco"
          ><i class="pi pi-envelope" aria-hidden="true"></i
        ></a>
        <a
          class="icon"
          routerLink="/notifications"
          routerLinkActive="icon--active"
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
              <span class="badge gc-hop" aria-hidden="true">{{ count > 99 ? '99+' : count }}</span>
            }
          }
        </a>
      } @else if (session.status() === 'anonymous') {
        <a class="plain" routerLink="/auth/login">{{ 'app.login' | transloco }}</a>
        <a class="plain plain--register" routerLink="/auth/register">{{
          'app.register' | transloco
        }}</a>
      }
      <ul class="groups" [class.groups--bar]="!wide()">
        @for (group of wide() ? lastGroups() : groups(); track group.id) {
          <li class="slot" [class.slot--end]="group.id === 'account'">
            <ng-container *ngTemplateOutlet="trigger; context: { $implicit: group }" />
          </li>
        }
      </ul>
    </nav>

    <ng-template #trigger let-group>
      <button
        type="button"
        class="group"
        [id]="'menu-button-' + group.id"
        [class.group--active]="current() === group.id"
        [attr.aria-current]="current() === group.id ? 'true' : null"
        [attr.aria-expanded]="open() === group.id"
        [attr.aria-controls]="open() === group.id ? 'menu-' + group.id : null"
        (click)="toggle(group.id)"
      >
        <i [class]="'pi pi-' + group.icon" aria-hidden="true"></i>
        <span>{{ (wide() ? group.label : group.short) | transloco }}</span>
        @if (wide()) {
          <i class="pi pi-chevron-down chevron" aria-hidden="true"></i>
        }
      </button>
      @if (open() === group.id) {
        <div class="panel-menu" [id]="'menu-' + group.id">
          <ul class="options">
            @for (option of group.options; track option.link) {
              <li>
                <a
                  class="option"
                  [routerLink]="option.link"
                  routerLinkActive="option--active"
                  ariaCurrentWhenActive="page"
                  [attr.aria-labelledby]="'menu-title-' + option.icon"
                  [attr.aria-describedby]="'menu-hint-' + option.icon"
                  (click)="closeAndRefocus()"
                >
                  <span [class]="'bubble bubble--' + ($index % 4)" aria-hidden="true"
                    ><i [class]="'pi pi-' + option.icon"></i
                  ></span>
                  <span>
                    <span class="title" [id]="'menu-title-' + option.icon">{{
                      option.label | transloco
                    }}</span>
                    <span class="hint" [id]="'menu-hint-' + option.icon">{{
                      option.hint | transloco
                    }}</span>
                  </span>
                </a>
              </li>
            }
          </ul>
          @if (group.id === 'account') {
            <div class="extras">
              <p-selectbutton
                [options]="langs"
                [ngModel]="transloco.getActiveLang()"
                (ngModelChange)="transloco.setActiveLang($event)"
                [allowEmpty]="false"
                [attr.aria-label]="'app.language' | transloco"
              />
              @if (session.isAuthenticated()) {
                <button type="button" class="option" (click)="logOut()">
                  <span class="bubble" aria-hidden="true"><i class="pi pi-sign-out"></i></span>
                  <span class="title">{{ 'app.logout' | transloco }}</span>
                </button>
                <span class="hint email">{{ session.email() }}</span>
              }
            </div>
          }
        </div>
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .nav,
    .groups {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }
    .slot {
      position: relative;
    }
    .group,
    .icon,
    .plain {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      min-width: 44px;
      min-height: 44px;
      border: 2px solid transparent;
      border-radius: 999px;
      background: none;
      color: var(--p-text-color);
      font: inherit;
      font-weight: 800;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
    }
    .group,
    .plain {
      padding: 0 0.875rem;
    }
    .group:hover,
    .icon:hover,
    .plain:hover {
      background: var(--p-content-hover-background);
    }
    .group--active,
    .group--active:hover,
    .icon--active,
    .icon--active:hover {
      border-color: var(--gc-ink);
      background: var(--gc-sun);
      color: var(--gc-on-color);
    }
    .group[aria-expanded='true'] {
      border-color: var(--gc-ink);
    }
    .chevron {
      font-size: 0.7rem;
      transition: rotate 200ms var(--gc-ease-out);
    }
    .group[aria-expanded='true'] .chevron {
      rotate: 180deg;
    }
    .icon {
      position: relative;
    }
    .badge {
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
    .panel-menu {
      position: absolute;
      z-index: 20;
      top: calc(100% + 0.75rem);
      left: 0;
      width: 19rem;
      max-height: calc(100dvh - 7rem);
      overflow-y: auto;
      padding: 0.5rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-card);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      animation: menu-in 200ms var(--gc-ease-out);
    }
    .slot--end .panel-menu {
      right: 0;
      left: auto;
    }
    @keyframes menu-in {
      from {
        opacity: 0;
        translate: 0 -6px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .panel-menu {
        animation: none;
      }
    }
    .option {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      width: 100%;
      min-height: 44px;
      padding: 0.5rem;
      border: 2px solid transparent;
      border-radius: var(--gc-radius-panel);
      background: none;
      color: var(--p-text-color);
      font: inherit;
      text-align: left;
      text-decoration: none;
      cursor: pointer;
    }
    .option:hover {
      background: var(--p-content-hover-background);
    }
    .option--active {
      border-color: var(--gc-ink);
    }
    .bubble {
      display: grid;
      flex: none;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      border: var(--gc-outline);
      border-radius: 50%;
      background: var(--gc-card);
    }
    .bubble--0,
    .bubble--1,
    .bubble--2,
    .bubble--3 {
      color: var(--gc-on-color);
    }
    .bubble--0 {
      background: var(--gc-sun);
    }
    .bubble--1 {
      background: var(--gc-sky);
    }
    .bubble--2 {
      background: var(--gc-bubblegum);
    }
    .bubble--3 {
      background: var(--gc-mint);
    }
    .title,
    .hint {
      display: block;
      line-height: 1.3;
    }
    .title {
      font-weight: 800;
    }
    .hint {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .extras {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.25rem;
      margin-top: 0.5rem;
      padding: 0.5rem 0.5rem 0;
      border-top: 2px dashed var(--gc-ink-soft);
    }
    .extras .option {
      padding-inline: 0;
    }
    .email {
      overflow-wrap: anywhere;
    }
    /* Móvil y tableta: los grupos, en una barra inferior al alcance del pulgar. */
    .groups--bar {
      position: fixed;
      z-index: 20;
      right: 0.75rem;
      bottom: calc(0.75rem + env(safe-area-inset-bottom));
      left: 0.75rem;
      justify-content: space-around;
      padding: 0.25rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-card);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
    }
    .groups--bar .slot {
      position: static;
      flex: 1;
    }
    .groups--bar .group {
      flex-direction: column;
      gap: 0.125rem;
      width: 100%;
      padding: 0.375rem 0;
      border-radius: var(--gc-radius-panel);
      font-size: 0.8rem;
    }
    .groups--bar .panel-menu {
      top: auto;
      right: 0;
      bottom: calc(100% + 0.75rem);
      left: 0;
      width: auto;
      max-height: calc(100dvh - 12rem);
    }
    @media (max-width: 23.99rem) {
      .plain {
        padding: 0 0.5rem;
        font-size: 0.875rem;
      }
    }
  `,
})
export class AppNavComponent {
  protected readonly session = inject(SessionStore);
  protected readonly notifications = inject(NotificationsStore);
  protected readonly transloco = inject(TranslocoService);
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly langs = [...AVAILABLE_LANGS];
  protected readonly wide = wideScreen();
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly groups = computed(() =>
    menuGroups({
      signedIn: this.session.isAuthenticated(),
      moderator: this.session.isModerator(),
      superAdmin: this.session.isSuperAdmin(),
    }),
  );
  /** En la cabecera ancha, «Cuenta» va después de Mensajes y Avisos. */
  protected readonly mainGroups = computed(() => this.groups().filter((g) => g.id !== 'account'));
  protected readonly lastGroups = computed(() => this.groups().filter((g) => g.id === 'account'));
  /** Grupo de la pantalla en la que se está. */
  protected readonly current = computed(() => {
    const path = this.url().split(/[?#]/)[0] ?? '';
    const within = (link: string): boolean => path === link || path.startsWith(`${link}/`);
    return this.groups().find((g) => g.options.some((o) => within(o.link)))?.id ?? null;
  });
  /** Grupo desplegado; se cierra al cambiar de pantalla. */
  protected readonly open = linkedSignal<string, MenuGroup['id'] | null>({
    source: this.url,
    computation: () => null,
  });

  protected toggle(id: MenuGroup['id']): void {
    this.open.update((open) => (open === id ? null : id));
  }

  protected close(): void {
    this.open.set(null);
  }

  protected closeAndRefocus(): void {
    const id = this.open();
    if (!id) return;
    this.close();
    this.host.nativeElement.querySelector<HTMLElement>(`#menu-button-${id}`)?.focus();
  }

  protected closeIfOutside(event: Event): void {
    // `composedPath` sigue valiendo aunque el elemento pulsado ya no esté en la página.
    if (!event.composedPath().includes(this.host.nativeElement)) this.close();
  }

  protected closeIfFocusLeaves(event: FocusEvent): void {
    const next = event.relatedTarget;
    if (next instanceof Node && !this.host.nativeElement.contains(next)) this.close();
  }

  protected async logOut(): Promise<void> {
    this.closeAndRefocus();
    await firstValueFrom(this.auth.logOut());
    await this.router.navigateByUrl('/');
  }
}

/** Sin `matchMedia` (pruebas) se toma la cabecera ancha. */
function wideScreen() {
  const query = typeof matchMedia === 'function' ? matchMedia(WIDE) : null;
  const wide = signal(query?.matches ?? true);
  if (query) {
    const update = (event: MediaQueryListEvent): void => wide.set(event.matches);
    query.addEventListener('change', update);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
  }
  return wide.asReadonly();
}
