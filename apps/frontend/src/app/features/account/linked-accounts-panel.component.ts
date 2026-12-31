import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { SkeletonModule } from 'primeng/skeleton';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { required } from '../../shared/forms/validators';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import { LinkedAccountsStore } from './linked-accounts.store';

const LINKED_ACCOUNT_ERRORS = new Set([
  'invalid_password',
  'invalid_code',
  'two_factor_code_required',
  'login_locked',
  'oauth_already_linked',
  'oauth_identity_not_found',
  'oauth_provider_not_found',
  'too_many_requests',
  'network_error',
]);

/** Cuentas de Google (y futuros proveedores) para entrar sin contraseña (ADR 078). */
@Component({
  selector: 'app-linked-accounts-panel',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    PasswordModule,
    SkeletonModule,
    FieldErrorComponent,
  ],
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
                    icon="pi pi-times"
                    severity="danger"
                    [outlined]="true"
                    [label]="'account.security.linked.unlink' | transloco"
                    [ariaLabel]="'account.security.linked.unlinkNamed' | transloco: { name }"
                    [loading]="store.busy() === provider"
                    (onClick)="store.unlink(provider)"
                  />
                } @else {
                  <p-button
                    icon="pi pi-link"
                    [outlined]="true"
                    [label]="'account.security.linked.link' | transloco"
                    [ariaLabel]="'account.security.linked.linkNamed' | transloco: { name }"
                    (onClick)="openLink(provider)"
                  />
                }
                @if (store.linking() === provider && !store.identityOf(provider)) {
                  <form class="form-stack link-form" [formGroup]="form" (ngSubmit)="link(provider)">
                    <div class="form-field">
                      <label for="link-password">{{ 'auth.fields.password' | transloco }}</label>
                      <p-password
                        inputId="link-password"
                        formControlName="password"
                        autocomplete="current-password"
                        [feedback]="false"
                        [toggleMask]="true"
                        [fluid]="true"
                      />
                      @if (passwordError()) {
                        <app-field-error
                          id="link-password-error"
                          messageKey="fieldErrors.required"
                        />
                      }
                    </div>
                    @if (twoFactorEnabled()) {
                      <div class="form-field">
                        <label for="link-code">{{
                          'account.security.codeLabel' | transloco
                        }}</label>
                        <input
                          pInputText
                          id="link-code"
                          formControlName="code"
                          autocomplete="one-time-code"
                          maxlength="32"
                        />
                        @if (codeError()) {
                          <app-field-error id="link-code-error" messageKey="fieldErrors.required" />
                        }
                      </div>
                    }
                    <div class="actions">
                      <p-button
                        icon="pi pi-arrow-right"
                        type="submit"
                        [label]="'account.security.linked.continue' | transloco: { name }"
                        [loading]="store.busy() === provider"
                      />
                      <p-button
                        icon="pi pi-times"
                        [label]="'account.security.cancel' | transloco"
                        [outlined]="true"
                        (onClick)="store.cancelLink()"
                      />
                    </div>
                  </form>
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
    .link-form {
      flex-basis: 100%;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
    .account-meta {
      color: var(--p-text-muted-color);
      font-size: 0.9rem;
    }
  `,
})
export class LinkedAccountsPanelComponent {
  /** Con la verificación en dos pasos activa, vincular pide también un código. */
  readonly twoFactorEnabled = input(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    password: ['', required],
    code: [''],
  });
  private readonly submitted = signal(false);
  protected readonly store = inject(LinkedAccountsStore);
  private readonly focusFirstError = injectFocusFirstError();
  private readonly transloco = inject(TranslocoService);
  protected readonly hidden = computed(
    () => this.store.status() === 'ready' && this.store.providers().length === 0,
  );

  constructor() {
    void this.store.load();
  }

  protected openLink(provider: string): void {
    this.submitted.set(false);
    this.form.reset();
    this.store.openLink(provider);
  }

  protected passwordError(): boolean {
    const control = this.form.controls.password;
    return control.invalid && (control.touched || this.submitted());
  }

  protected codeError(): boolean {
    const control = this.form.controls.code;
    return (
      this.twoFactorEnabled() &&
      control.value.trim() === '' &&
      (control.touched || this.submitted())
    );
  }

  protected async link(provider: string): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid || this.codeError()) {
      this.form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    const { password, code } = this.form.getRawValue();
    await this.store.link(provider, password, this.twoFactorEnabled() ? code.trim() : undefined);
    // Si sigue aquí es que no se pudo: se vuelven a pedir.
    this.submitted.set(false);
    this.form.reset();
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
