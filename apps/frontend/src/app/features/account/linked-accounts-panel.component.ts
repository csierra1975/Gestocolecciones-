import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { LinkedAccountsStore } from './linked-accounts.store';

const LINKED_ACCOUNT_ERRORS = new Set([
  'oauth_already_linked',
  'oauth_identity_not_found',
  'oauth_provider_not_found',
  'too_many_requests',
  'network_error',
]);

/** Cuentas de Google (y futuros proveedores) para entrar sin contraseña (ADR 076). */
@Component({
  selector: 'app-linked-accounts-panel',
  imports: [TranslocoPipe, ButtonModule, MessageModule, SkeletonModule],
  providers: [LinkedAccountsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Sin proveedores configurados en el despliegue, el panel no ocupa sitio.
  host: { '[style.display]': "hidden() ? 'none' : null" },
  template: `
    @switch (store.status()) {
      @case ('loading') {
        <p-skeleton height="3rem" />
      }
      @case ('error') {
        <h2 class="section-title">{{ 'account.security.linked.title' | transloco }}</h2>
        <p-message severity="error">{{ 'account.security.loadError' | transloco }}</p-message>
        <div>
          <p-button
            icon="pi pi-refresh"
            [label]="'account.retry' | transloco"
            [outlined]="true"
            (onClick)="store.load()"
          />
        </div>
      }
      @case ('ready') {
        @if (store.providers().length > 0) {
          <h2 class="section-title">{{ 'account.security.linked.title' | transloco }}</h2>
          <p class="intro">{{ 'account.security.linked.intro' | transloco }}</p>

          <div aria-live="polite">
            @if (store.errorCode(); as code) {
              <p-message severity="error">{{ errorKey(code) | transloco }}</p-message>
            }
            @if (store.unlinked()) {
              <p-message severity="success">{{
                'account.security.linked.unlinked' | transloco
              }}</p-message>
            }
          </div>

          <ul class="accounts">
            @for (provider of store.providers(); track provider) {
              @let name = 'account.security.linked.providers.' + provider | transloco;
              <li class="account">
                <i [class]="'pi pi-' + provider" aria-hidden="true"></i>
                <div class="account-text">
                  <strong>{{ name }}</strong>
                  @if (store.identityOf(provider); as identity) {
                    <span class="account-meta">
                      {{
                        'account.security.linked.linkedAt'
                          | transloco
                            : { email: identity.email ?? '', date: formatDate(identity.linkedAt) }
                      }}
                    </span>
                  } @else {
                    <span class="account-meta">{{
                      'account.security.linked.notLinked' | transloco
                    }}</span>
                  }
                </div>
                @if (store.identityOf(provider)) {
                  <p-button
                    severity="danger"
                    [text]="true"
                    [label]="'account.security.linked.unlink' | transloco"
                    [ariaLabel]="'account.security.linked.unlinkNamed' | transloco: { name }"
                    [loading]="store.busy() === provider"
                    (onClick)="store.unlink(provider)"
                  />
                } @else {
                  <p-button
                    [outlined]="true"
                    [label]="'account.security.linked.link' | transloco"
                    [ariaLabel]="'account.security.linked.linkNamed' | transloco: { name }"
                    [loading]="store.busy() === provider"
                    (onClick)="store.link(provider)"
                  />
                }
              </li>
            }
          </ul>
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .section-title {
      margin: 0;
      font-size: 1.35rem;
    }
    .intro {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .accounts {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .account {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 0.75rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
    }
    .account-text {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .account-meta {
      color: var(--p-text-muted-color);
      font-size: 0.9rem;
    }
  `,
})
export class LinkedAccountsPanelComponent {
  protected readonly store = inject(LinkedAccountsStore);
  private readonly transloco = inject(TranslocoService);
  protected readonly hidden = computed(
    () => this.store.status() === 'ready' && this.store.providers().length === 0,
  );

  constructor() {
    void this.store.load();
  }

  protected errorKey(code: string): string {
    return `errors.${LINKED_ACCOUNT_ERRORS.has(code) ? code : 'unexpected_error'}`;
  }

  protected formatDate(iso: string): string {
    return new Intl.DateTimeFormat(this.transloco.getActiveLang(), { dateStyle: 'medium' }).format(
      new Date(iso),
    );
  }
}
