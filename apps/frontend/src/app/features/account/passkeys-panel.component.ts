import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { SkeletonModule } from 'primeng/skeleton';
import { required } from '../../shared/forms/validators';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import { PasskeysStore } from './passkeys.store';

const PASSKEY_ERRORS = new Set([
  'invalid_password',
  'passkey_cancelled',
  'passkey_limit_reached',
  'passkey_already_registered',
  'invalid_passkey',
  'too_many_requests',
  'network_error',
]);

/** Passkeys de la cuenta: lista, alta con la contraseña y borrado (ADR 064). */
@Component({
  selector: 'app-passkeys-panel',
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
  providers: [PasskeysStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="section-title">{{ 'account.security.passkeys.title' | transloco }}</h2>
    <p class="intro">{{ 'account.security.passkeys.intro' | transloco }}</p>

    <div aria-live="polite">
      @if (store.errorCode(); as code) {
        <p-message severity="error">{{ errorKey(code) | transloco }}</p-message>
      }
      @if (store.added()) {
        <p-message severity="success">{{
          'account.security.passkeys.added' | transloco
        }}</p-message>
      }
    </div>

    @if (!supported) {
      <p-message severity="info">{{
        'account.security.passkeys.unsupported' | transloco
      }}</p-message>
    }

    @switch (store.status()) {
      @case ('loading') {
        <p-skeleton height="3rem" />
      }
      @case ('error') {
        <p-message severity="error">{{ 'account.security.loadError' | transloco }}</p-message>
        <p-button
          icon="pi pi-refresh"
          [label]="'account.retry' | transloco"
          [outlined]="true"
          (onClick)="store.load()"
        />
      }
      @case ('ready') {
        @if (store.passkeys().length === 0) {
          <p class="empty">{{ 'account.security.passkeys.empty' | transloco }}</p>
        } @else {
          <ul class="passkeys">
            @for (passkey of store.passkeys(); track passkey.id) {
              <li class="passkey">
                <i class="pi pi-key" aria-hidden="true"></i>
                <div class="passkey-text">
                  <strong>{{
                    passkey.name || ('account.security.passkeys.unnamed' | transloco)
                  }}</strong>
                  <span class="passkey-meta">
                    {{
                      'account.security.passkeys.createdAt'
                        | transloco: { date: formatDate(passkey.createdAt) }
                    }}
                    ·
                    @if (passkey.lastUsedAt; as used) {
                      {{
                        'account.security.passkeys.lastUsedAt'
                          | transloco: { date: formatDate(used) }
                      }}
                    } @else {
                      {{ 'account.security.passkeys.neverUsed' | transloco }}
                    }
                  </span>
                </div>
                <p-button
                  icon="pi pi-trash"
                  severity="danger"
                  [text]="true"
                  [loading]="store.removing() === passkey.id"
                  [ariaLabel]="
                    'account.security.passkeys.remove'
                      | transloco
                        : {
                            name: passkey.name || ('account.security.passkeys.unnamed' | transloco),
                          }
                  "
                  (onClick)="store.remove(passkey.id)"
                />
              </li>
            }
          </ul>
        }

        @if (store.adding()) {
          <form class="form-stack" [formGroup]="form" (ngSubmit)="add()">
            <div class="form-field">
              <label for="passkey-name">{{ 'account.security.passkeys.name' | transloco }}</label>
              <input
                pInputText
                id="passkey-name"
                formControlName="name"
                maxlength="60"
                autocomplete="off"
                [placeholder]="'account.security.passkeys.namePlaceholder' | transloco"
              />
            </div>
            <div class="form-field">
              <label for="passkey-password">{{ 'auth.fields.password' | transloco }}</label>
              <p-password
                inputId="passkey-password"
                formControlName="password"
                autocomplete="current-password"
                [feedback]="false"
                [toggleMask]="true"
                [fluid]="true"
              />
              @if (passwordError()) {
                <app-field-error id="passkey-password-error" messageKey="fieldErrors.required" />
              }
            </div>
            <div class="actions">
              <p-button
                type="submit"
                [label]="'account.security.passkeys.create' | transloco"
                [loading]="store.pending()"
              />
              <p-button
                [label]="'account.security.cancel' | transloco"
                [text]="true"
                (onClick)="cancel()"
              />
            </div>
          </form>
        } @else if (supported) {
          <div>
            <p-button
              icon="pi pi-plus"
              [label]="'account.security.passkeys.add' | transloco"
              [outlined]="true"
              (onClick)="store.openAdd()"
            />
          </div>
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
    .intro,
    .empty {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .passkeys {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .passkey {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 0.75rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
    }
    .passkey-text {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .passkey-meta {
      color: var(--p-text-muted-color);
      font-size: 0.9rem;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
  `,
})
export class PasskeysPanelComponent {
  protected readonly store = inject(PasskeysStore);
  private readonly transloco = inject(TranslocoService);
  protected readonly supported = this.store.supported();
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [''],
    password: ['', required],
  });
  private readonly submitted = signal(false);

  constructor() {
    void this.store.load();
  }

  protected errorKey(code: string): string {
    return `errors.${PASSKEY_ERRORS.has(code) ? code : 'unexpected_error'}`;
  }

  protected formatDate(iso: string): string {
    return new Intl.DateTimeFormat(this.transloco.getActiveLang(), { dateStyle: 'medium' }).format(
      new Date(iso),
    );
  }

  protected passwordError(): boolean {
    const control = this.form.controls.password;
    return control.invalid && (control.touched || this.submitted());
  }

  protected async add(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { password, name } = this.form.getRawValue();
    if (await this.store.add(password, name)) {
      this.reset();
    } else {
      this.form.controls.password.reset();
    }
  }

  protected cancel(): void {
    this.reset();
    this.store.cancelAdd();
  }

  private reset(): void {
    this.submitted.set(false);
    this.form.reset();
  }
}
