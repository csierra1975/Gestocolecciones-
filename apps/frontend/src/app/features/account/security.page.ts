import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, type AbstractControl } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { SkeletonModule } from 'primeng/skeleton';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { required } from '../../shared/forms/validators';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import { LinkedAccountsPanelComponent } from './linked-accounts-panel.component';
import { PasskeysPanelComponent } from './passkeys-panel.component';
import { TwoFactorStore } from './two-factor.store';
import { QrCodeComponent } from './ui/qr-code.component';
import { RecoveryCodesComponent } from './ui/recovery-codes.component';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

/** Errores de esta pantalla con traducción propia en `errors.*`; el resto, genérico. */
const SECURITY_ERRORS = new Set([
  'invalid_code',
  'invalid_password',
  'login_locked',
  'too_many_requests',
  'totp_already_enabled',
  'totp_not_enabled',
  'totp_enrollment_missing',
  'network_error',
]);

const errorKey = (code: string): string =>
  `errors.${SECURITY_ERRORS.has(code) ? code : 'unexpected_error'}`;

/** Seguridad de la cuenta (`/account/security`): la verificación en dos pasos (ADR 063). */
@Component({
  selector: 'app-security-page',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    PasswordModule,
    SkeletonModule,
    FieldErrorComponent,
    QrCodeComponent,
    RecoveryCodesComponent,
    PasskeysPanelComponent,
    LinkedAccountsPanelComponent,
    BackLinkComponent,
  ],
  providers: [TwoFactorStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <app-back-link link="/account" [label]="'account.security.back' | transloco" />
      <h1 class="page-title">{{ 'account.security.title' | transloco }}</h1>

      <div class="panel">
        <h2 class="section-title">{{ 'account.security.twoFactor.title' | transloco }}</h2>
        <p class="intro">{{ 'account.security.twoFactor.intro' | transloco }}</p>

        <div aria-live="polite">
          @if (store.errorCode(); as code) {
            <p-message severity="error" styleClass="form-message">{{
              errorKey(code) | transloco
            }}</p-message>
          }
        </div>

        @switch (store.status()) {
          @case ('loading') {
            <div role="status" [attr.aria-label]="'account.loading' | transloco">
              <p-skeleton width="14rem" height="1.25rem" />
            </div>
          }
          @case ('error') {
            <p-message severity="error">{{ 'account.security.loadError' | transloco }}</p-message>
            <p-button
              class="retry"
              icon="pi pi-refresh"
              [label]="'account.retry' | transloco"
              (onClick)="store.load()"
            />
          }
          @case ('ready') {
            @if (codePromptStep(); as step) {
              <form class="form-stack" [formGroup]="codeForm" (ngSubmit)="submitCode()">
                <p>{{ 'account.security.' + step + '.hint' | transloco }}</p>
                <div class="form-field">
                  <label for="security-code">{{ 'account.security.codeLabel' | transloco }}</label>
                  <input
                    pInputText
                    id="security-code"
                    formControlName="code"
                    autocomplete="one-time-code"
                    maxlength="32"
                    [attr.aria-invalid]="codeError() !== null"
                    [attr.aria-describedby]="codeError() ? 'security-code-error' : null"
                  />
                  @if (codeError(); as key) {
                    <app-field-error id="security-code-error" [messageKey]="key" />
                  }
                </div>
                <div class="actions">
                  <p-button
                    data-icon
                    [icon]="step === 'disable' ? 'pi pi-times' : 'pi pi-check'"
                    type="submit"
                    [severity]="step === 'disable' ? 'danger' : undefined"
                    [label]="'account.security.' + step + '.confirm' | transloco"
                    [loading]="store.pending()"
                  />
                  <p-button
                    icon="pi pi-times"
                    [label]="'account.security.cancel' | transloco"
                    [outlined]="true"
                    (onClick)="cancel()"
                  />
                </div>
              </form>
            } @else {
              @switch (store.step()) {
                @case ('password') {
                  <form class="form-stack" [formGroup]="passwordForm" (ngSubmit)="startSetup()">
                    <p>{{ 'account.security.setup.passwordHint' | transloco }}</p>
                    <div class="form-field">
                      <label for="security-password">{{
                        'auth.fields.password' | transloco
                      }}</label>
                      <p-password
                        inputId="security-password"
                        formControlName="password"
                        autocomplete="current-password"
                        [feedback]="false"
                        [toggleMask]="true"
                        [fluid]="true"
                      />
                      @if (passwordError(); as key) {
                        <app-field-error id="security-password-error" [messageKey]="key" />
                      }
                    </div>
                    <div class="actions">
                      <p-button
                        icon="pi pi-arrow-right"
                        type="submit"
                        [label]="'account.security.setup.continue' | transloco"
                        [loading]="store.pending()"
                      />
                      <p-button
                        icon="pi pi-times"
                        [label]="'account.security.cancel' | transloco"
                        [outlined]="true"
                        (onClick)="cancel()"
                      />
                    </div>
                  </form>
                }
                @case ('scan') {
                  @if (store.setup(); as setup) {
                    <ol class="steps">
                      <li>
                        <p>{{ 'account.security.setup.scan' | transloco }}</p>
                        <app-qr-code
                          [value]="setup.provisioningUri"
                          [label]="'account.security.setup.qrLabel' | transloco"
                        />
                      </li>
                      <li>
                        <p>{{ 'account.security.setup.manual' | transloco }}</p>
                        <code class="secret">{{ groupSecret(setup.secret) }}</code>
                      </li>
                      <li>
                        <form class="form-stack" [formGroup]="codeForm" (ngSubmit)="confirmSetup()">
                          <div class="form-field">
                            <label for="security-setup-code">{{
                              'account.security.setup.code' | transloco
                            }}</label>
                            <input
                              pInputText
                              id="security-setup-code"
                              formControlName="code"
                              autocomplete="one-time-code"
                              inputmode="numeric"
                              maxlength="6"
                              [attr.aria-invalid]="codeError() !== null"
                              [attr.aria-describedby]="codeError() ? 'security-code-error' : null"
                            />
                            @if (codeError(); as key) {
                              <app-field-error id="security-code-error" [messageKey]="key" />
                            }
                          </div>
                          <div class="actions">
                            <p-button
                              icon="pi pi-check"
                              type="submit"
                              [label]="'account.security.setup.activate' | transloco"
                              [loading]="store.pending()"
                            />
                            <p-button
                              icon="pi pi-times"
                              [label]="'account.security.cancel' | transloco"
                              [outlined]="true"
                              (onClick)="cancel()"
                            />
                          </div>
                        </form>
                      </li>
                    </ol>
                  }
                }
                @case ('codes') {
                  @if (store.recoveryCodes(); as codes) {
                    <p-message severity="warn">{{
                      'account.security.codes.warning' | transloco
                    }}</p-message>
                    <app-recovery-codes [codes]="codes" />
                    <p-button
                      icon="pi pi-check"
                      [label]="'account.security.codes.done' | transloco"
                      (onClick)="store.finishCodes()"
                    />
                  }
                }
                @default {
                  @if (store.enabled()) {
                    <p class="state state--on">
                      <i class="pi pi-shield" aria-hidden="true"></i>
                      {{ 'account.security.twoFactor.on' | transloco }}
                    </p>
                    <p>
                      {{
                        'account.security.codes.remaining'
                          | transloco: { count: store.twoFactor()?.recoveryCodesRemaining ?? 0 }
                      }}
                    </p>
                    @if (store.lowOnCodes()) {
                      <p-message severity="warn">{{
                        'account.security.codes.low' | transloco
                      }}</p-message>
                    }
                    <div class="actions">
                      <p-button
                        icon="pi pi-refresh"
                        [label]="'account.security.codes.regenerate' | transloco"
                        [outlined]="true"
                        (onClick)="open('regenerate')"
                      />
                      <p-button
                        icon="pi pi-shield"
                        severity="danger"
                        [label]="'account.security.disable.action' | transloco"
                        [outlined]="true"
                        (onClick)="open('disable')"
                      />
                    </div>
                  } @else {
                    <p class="state">{{ 'account.security.twoFactor.off' | transloco }}</p>
                    <p-button
                      icon="pi pi-shield"
                      [label]="'account.security.setup.start' | transloco"
                      (onClick)="open('password')"
                    />
                  }
                }
              }
            }
          }
        }
      </div>

      <app-passkeys-panel
        class="panel"
        [twoFactorEnabled]="store.twoFactor()?.totpEnabled ?? false"
      />

      <app-linked-accounts-panel
        class="panel"
        [twoFactorEnabled]="store.twoFactor()?.totpEnabled ?? false"
      />
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: var(--gc-page-narrow);
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .section-title {
      margin: 0 0 0.5rem;
      font-size: 1.35rem;
    }
    .intro {
      margin: 0 0 1rem;
      color: var(--p-text-muted-color);
    }
    .panel {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .panel p {
      margin: 0;
    }
    .steps {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      margin: 0;
      padding-left: 1.5rem;
    }
    .steps li > p {
      margin-bottom: 0.75rem;
    }
    .secret {
      display: inline-block;
      font-size: 1.05rem;
      letter-spacing: 0.04em;
      overflow-wrap: anywhere;
    }
    .state {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-weight: 700;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
    .retry {
      display: inline-block;
    }
  `,
})
export class SecurityPage {
  protected readonly store = inject(TwoFactorStore);
  private readonly focusFirstError = injectFocusFirstError();
  protected readonly errorKey = errorKey;
  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly passwordForm = this.formBuilder.group({ password: ['', required] });
  protected readonly codeForm = this.formBuilder.group({ code: ['', required] });
  private readonly submitted = signal(false);
  /** Las dos acciones que piden un código comparten formulario. */
  protected readonly codePromptStep = computed(() => {
    const step = this.store.step();
    return step === 'disable' || step === 'regenerate' ? step : null;
  });

  constructor() {
    void this.store.load();
  }

  protected passwordError(): string | null {
    return this.requiredError(this.passwordForm.controls.password);
  }

  protected codeError(): string | null {
    return this.requiredError(this.codeForm.controls.code);
  }

  /** Los dos campos solo se validan como obligatorios; lo demás lo dice el backend. */
  private requiredError(control: AbstractControl): string | null {
    return control.invalid && (control.touched || this.submitted()) ? 'fieldErrors.required' : null;
  }

  /** Grupos de cuatro, más fáciles de teclear en la app de autenticación. */
  protected groupSecret(secret: string): string {
    return secret.match(/.{1,4}/g)?.join(' ') ?? secret;
  }

  protected open(step: 'password' | 'disable' | 'regenerate'): void {
    this.resetForms();
    this.store.open(step);
  }

  protected cancel(): void {
    this.resetForms();
    this.store.cancel();
  }

  protected async startSetup(): Promise<void> {
    if (!this.valid(this.passwordForm)) return;
    await this.store.startSetup(this.passwordForm.controls.password.value);
    this.resetForms();
  }

  protected async confirmSetup(): Promise<void> {
    if (!this.valid(this.codeForm)) return;
    await this.store.confirmSetup(this.codeForm.controls.code.value);
    this.resetForms();
  }

  protected async submitCode(): Promise<void> {
    if (!this.valid(this.codeForm)) return;
    const code = this.codeForm.controls.code.value;
    if (this.store.step() === 'disable') {
      await this.store.disable(code);
    } else {
      await this.store.regenerate(code);
    }
    this.resetForms();
  }

  private valid(form: { invalid: boolean; markAllAsTouched(): void }): boolean {
    this.submitted.set(true);
    if (form.invalid) {
      form.markAllAsTouched();
      this.focusFirstError();
      return false;
    }
    return true;
  }

  private resetForms(): void {
    this.submitted.set(false);
    this.passwordForm.reset();
    this.codeForm.reset();
  }
}
