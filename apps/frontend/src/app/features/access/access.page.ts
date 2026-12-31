import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import { featureErrorKey } from '../../core/http/feature-error-key';
import {
  AccessApi,
  type AccessOverview,
  type GrantRoleRequest,
} from '../../data-access/access/access-api.service';
import { TwoFactorApi } from '../../data-access/auth/two-factor-api.service';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';

type Role = GrantRoleRequest['role'];
const ROLES: readonly Role[] = ['admin', 'moderator', 'user'];

/**
 * Permisos (`/admin/access`): solo el súper administrador. Cada cambio pide su código de
 * verificación en dos pasos (ADR 090).
 */
@Component({
  selector: 'app-access-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    LoadErrorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <h1 class="page-title">{{ 'access.title' | transloco }}</h1>
      <p class="page-intro">{{ 'access.intro' | transloco }}</p>

      @if (failed()) {
        <app-load-error messageKey="access.loadFailed" (retry)="load()" />
      }

      @if (twoFactor() === false) {
        <div class="panel">
          <p>{{ 'access.needsTwoFactor' | transloco }}</p>
          <a pButton severity="contrast" [outlined]="true" routerLink="/account/security"
            ><i class="pi pi-shield" aria-hidden="true"></i
            >{{ 'access.enableTwoFactor' | transloco }}</a
          >
        </div>
      }

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }
      @if (notice(); as text) {
        <p-message severity="success" role="status">{{ text }}</p-message>
      }

      @if (twoFactor()) {
        <form class="form panel" (ngSubmit)="grant()">
          <label for="access-email">{{ 'access.email' | transloco }}</label>
          <input
            id="access-email"
            name="email"
            type="email"
            maxlength="254"
            autocomplete="off"
            required
            [ngModel]="email()"
            (ngModelChange)="email.set($event)"
          />
          <label for="access-role">{{ 'access.role' | transloco }}</label>
          <select
            id="access-role"
            name="role"
            [ngModel]="role()"
            (ngModelChange)="role.set($event)"
          >
            @for (option of roles; track option) {
              <option [value]="option">{{ 'access.roles.' + option | transloco }}</option>
            }
          </select>
          <p class="hint">{{ 'access.roleHint.' + role() | transloco }}</p>
          <label for="access-code">{{ 'access.code' | transloco }}</label>
          <input
            id="access-code"
            name="code"
            type="text"
            maxlength="32"
            autocomplete="one-time-code"
            required
            [ngModel]="code()"
            (ngModelChange)="code.set($event)"
          />
          <p-button
            icon="pi pi-check"
            type="submit"
            [label]="'access.apply' | transloco"
            [loading]="sending()"
            [disabled]="!email().trim() || code().trim().length < 6"
          />
        </form>
      }

      @if (overview(); as data) {
        <section aria-labelledby="access-members">
          <h2 id="access-members">{{ 'access.members' | transloco }}</h2>
          <ul class="entries">
            @for (member of data.members; track member.email) {
              <li class="entry gc-card">
                <strong>{{ member.email }}</strong>
                <span>{{ 'access.roles.' + member.role | transloco }}</span>
                @if (member.role !== 'superadmin' && twoFactor()) {
                  <p-button
                    icon="pi pi-pencil"
                    [outlined]="true"
                    [label]="'access.change' | transloco"
                    [ariaLabel]="'access.changeFor' | transloco: { email: member.email }"
                    (onClick)="select(member.email)"
                  />
                }
              </li>
            }
          </ul>
        </section>

        <section aria-labelledby="access-history">
          <h2 id="access-history">{{ 'access.history' | transloco }}</h2>
          @if (data.history.length === 0) {
            <p class="panel">{{ 'access.historyEmpty' | transloco }}</p>
          }
          <ul class="entries">
            @for (entry of data.history; track entry.id) {
              <li class="entry gc-card">
                <strong>{{ 'access.actions.' + entry.action | transloco }}</strong>
                @if (entry.targetEmail; as target) {
                  <span>{{ target }}</span>
                }
                <span>{{ entry.detail }}</span>
                <span class="hint">
                  {{ entry.actorEmail ?? ('access.server' | transloco) }} ·
                  <time [attr.datetime]="entry.createdAt">{{ date(entry.createdAt) }}</time>
                </span>
              </li>
            }
          </ul>
        </section>
      } @else if (!failed()) {
        <div role="status" [attr.aria-label]="'common.loading' | transloco">
          <p-skeleton height="8rem" />
        </div>
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: var(--gc-page-medium);
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-intro,
    .hint {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .form input,
    .form select {
      min-height: 44px;
    }
    .entries {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .entry {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.375rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      overflow-wrap: anywhere;
    }
  `,
})
export class AccessPage {
  private readonly api = inject(AccessApi);
  private readonly twoFactorApi = inject(TwoFactorApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly roles = ROLES;
  protected readonly overview = signal<AccessOverview | null>(null);
  protected readonly twoFactor = signal<boolean | null>(null);
  protected readonly failed = signal(false);
  protected readonly email = signal('');
  protected readonly role = signal<Role>('admin');
  protected readonly code = signal('');
  protected readonly sending = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      const [status, overview] = await Promise.all([
        firstValueFrom(this.twoFactorApi.status()),
        firstValueFrom(this.api.overview()),
      ]);
      this.twoFactor.set(status.totpEnabled);
      this.overview.set(overview);
    } catch {
      this.failed.set(true);
    }
  }

  protected select(email: string): void {
    this.email.set(email);
    document.getElementById('access-email')?.focus();
  }

  protected date(iso: string): string {
    return new Intl.DateTimeFormat(this.transloco.getActiveLang(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  }

  protected async grant(): Promise<void> {
    this.sending.set(true);
    this.errorKey.set(null);
    this.notice.set(null);
    try {
      const member = await firstValueFrom(
        this.api.grant({
          email: this.email().trim(),
          role: this.role(),
          code: this.code().trim(),
        }),
      );
      this.notice.set(this.transloco.translate('access.done', { email: member.email }));
      this.email.set('');
      await this.load();
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
    } finally {
      // Un código ya usado no vale otra vez.
      this.code.set('');
      this.sending.set(false);
    }
  }
}

function errorKeyOf(error: unknown): string {
  return featureErrorKey('access', error);
}
