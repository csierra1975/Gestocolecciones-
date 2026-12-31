import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { required, email } from '../../shared/forms/validators';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import type { OAuthProvider } from '../../data-access/auth/oauth.service';
import { AuthFlowStore } from './auth-flow.store';
import { errorKey, fieldErrorKey, safeReturnUrl } from './form-feedback';
import { AuthCardComponent } from './ui/auth-card.component';

@Component({
  selector: 'app-login-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    PasswordModule,
    AuthCardComponent,
    FieldErrorComponent,
  ],
  providers: [AuthFlowStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .mfa-hint {
      margin: 0 0 1rem;
    }
    .passkey-divider {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin: 1.25rem 0 1rem;
      color: var(--p-text-muted-color);
    }
    .alternatives {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .passkey-divider::before,
    .passkey-divider::after {
      content: '';
      flex: 1;
      border-top: 1px solid var(--gc-ink-soft);
    }
  `,
  template: `
    <app-auth-card
      [heading]="(flow.mfaToken() ? 'auth.login.mfa.title' : 'auth.login.title') | transloco"
    >
      <div aria-live="polite">
        @if (flow.errorCode(); as code) {
          <p-message severity="error" styleClass="form-message">
            <span>{{ errorKey(code) | transloco }}</span>
            @if (code === 'email_not_verified') {
              @if (flow.verificationResent()) {
                <span> {{ 'auth.login.verificationResent' | transloco }}</span>
              } @else {
                <p-button
                  icon="pi pi-envelope"
                  [label]="'auth.login.resendVerification' | transloco"
                  [outlined]="true"
                  (onClick)="resendVerification()"
                />
              }
            }
          </p-message>
        }
      </div>

      @if (flow.mfaToken()) {
        <p class="mfa-hint">
          {{
            (useRecoveryCode() ? 'auth.login.mfa.recoveryHint' : 'auth.login.mfa.hint') | transloco
          }}
        </p>
        <form class="form-stack" [formGroup]="mfaForm" (ngSubmit)="submitCode()" novalidate>
          <div class="form-field">
            <label for="login-code">{{
              (useRecoveryCode() ? 'auth.login.mfa.recoveryCode' : 'auth.login.mfa.code')
                | transloco
            }}</label>
            <input
              pInputText
              id="login-code"
              formControlName="code"
              autocomplete="one-time-code"
              [attr.inputmode]="useRecoveryCode() ? 'text' : 'numeric'"
              [attr.maxlength]="useRecoveryCode() ? 32 : 6"
              [fluid]="true"
              [attr.aria-invalid]="codeError() !== null"
              [attr.aria-describedby]="codeError() ? 'login-code-error' : null"
            />
            @if (codeError(); as key) {
              <app-field-error id="login-code-error" [messageKey]="key" />
            }
          </div>
          <p-button
            icon="pi pi-sign-in"
            type="submit"
            [label]="'auth.login.mfa.submit' | transloco"
            [loading]="flow.pending()"
            [fluid]="true"
          />
        </form>
        <div class="form-links">
          <p-button
            icon="pi pi-key"
            [label]="
              (useRecoveryCode() ? 'auth.login.mfa.useApp' : 'auth.login.mfa.useRecovery')
                | transloco
            "
            [outlined]="true"
            (onClick)="toggleRecoveryCode()"
          />
          <p-button
            icon="pi pi-arrow-left"
            [label]="'auth.login.mfa.back' | transloco"
            [outlined]="true"
            (onClick)="backToPassword()"
          />
        </div>
      } @else {
        <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="form-field">
            <label for="login-email">{{ 'auth.fields.email' | transloco }}</label>
            <input
              pInputText
              id="login-email"
              type="email"
              formControlName="email"
              autocomplete="email"
              [fluid]="true"
              [attr.aria-invalid]="emailError() !== null"
              [attr.aria-describedby]="emailError() ? 'login-email-error' : null"
            />
            @if (emailError(); as key) {
              <app-field-error id="login-email-error" [messageKey]="key" />
            }
          </div>

          <div class="form-field">
            <label for="login-password">{{ 'auth.fields.password' | transloco }}</label>
            <p-password
              inputId="login-password"
              formControlName="password"
              autocomplete="current-password"
              [feedback]="false"
              [toggleMask]="true"
              [fluid]="true"
            />
            @if (passwordError(); as key) {
              <app-field-error id="login-password-error" [messageKey]="key" />
            }
          </div>

          <p-button
            icon="pi pi-sign-in"
            type="submit"
            [label]="'auth.login.submit' | transloco"
            [loading]="flow.pending()"
            [fluid]="true"
          />
        </form>

        @if (passkeysSupported || flow.oauthProviders().length > 0) {
          <div class="passkey-divider" aria-hidden="true">
            <span>{{ 'auth.login.or' | transloco }}</span>
          </div>
          <div class="alternatives">
            @if (passkeysSupported) {
              <p-button
                icon="pi pi-key"
                [label]="'auth.login.passkey' | transloco"
                [outlined]="true"
                [fluid]="true"
                [disabled]="flow.pending()"
                (onClick)="logInWithPasskey()"
              />
            }
            @for (provider of flow.oauthProviders(); track provider) {
              <p-button
                data-icon
                [icon]="'pi pi-' + provider"
                [label]="'auth.login.oauth.' + provider | transloco"
                [outlined]="true"
                [fluid]="true"
                [disabled]="flow.pending()"
                (onClick)="logInWithOAuth(provider)"
              />
            }
          </div>
        }

        <nav class="form-links" [attr.aria-label]="'auth.links' | transloco">
          <a pButton severity="contrast" [outlined]="true" routerLink="/auth/forgot-password"
            ><i class="pi pi-key" aria-hidden="true"></i>{{ 'auth.login.forgot' | transloco }}</a
          >
          <a pButton severity="contrast" [outlined]="true" routerLink="/auth/register"
            ><i class="pi pi-user-plus" aria-hidden="true"></i
            >{{ 'auth.login.register' | transloco }}</a
          >
        </nav>
      }
    </app-auth-card>
  `,
})
export class LoginPage {
  /** Ruta a la que volver tras iniciar sesión (query param que pone el guard). */
  readonly returnUrl = input<string>();

  protected readonly flow = inject(AuthFlowStore);
  private readonly focusFirstError = injectFocusFirstError();
  private readonly router = inject(Router);
  protected readonly errorKey = errorKey;
  private readonly submitted = signal(false);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    email: ['', [required, email]],
    password: ['', required],
  });
  protected readonly mfaForm = this.formBuilder.group({ code: ['', required] });
  protected readonly useRecoveryCode = signal(false);
  protected readonly passkeysSupported = this.flow.passkeysSupported();
  private readonly codeSubmitted = signal(false);
  private readonly transloco = inject(TranslocoService);

  constructor() {
    void this.flow.loadOAuthProviders();
    // La vuelta del login social trae el reto si la cuenta tiene verificación en dos pasos.
    const mfaToken: unknown = this.router.currentNavigation()?.extras.state?.['mfaToken'];
    if (typeof mfaToken === 'string') {
      this.flow.resumeMfa(mfaToken);
    }
  }

  protected emailError(): string | null {
    return fieldErrorKey(this.form.controls.email, this.submitted(), undefined);
  }

  protected passwordError(): string | null {
    return fieldErrorKey(this.form.controls.password, this.submitted(), undefined);
  }

  protected codeError(): string | null {
    return fieldErrorKey(this.mfaForm.controls.code, this.codeSubmitted(), undefined);
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    const outcome = await this.flow.logIn(this.form.getRawValue());
    if (outcome === 'session') {
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } else if (outcome === 'mfa') {
      this.form.controls.password.reset();
      this.submitted.set(false);
    }
  }

  async submitCode(): Promise<void> {
    this.codeSubmitted.set(true);
    if (this.mfaForm.invalid) {
      this.mfaForm.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    if (await this.flow.completeMfa(this.mfaForm.controls.code.value)) {
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } else {
      this.mfaForm.controls.code.reset();
      this.codeSubmitted.set(false);
    }
  }

  async logInWithPasskey(): Promise<void> {
    if (await this.flow.logInWithPasskey()) {
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    }
  }

  async logInWithOAuth(provider: OAuthProvider): Promise<void> {
    await this.flow.logInWithOAuth(provider, this.transloco.getActiveLang() === 'en' ? 'en' : 'es');
  }

  protected toggleRecoveryCode(): void {
    this.useRecoveryCode.update((value) => !value);
    this.mfaForm.controls.code.reset();
  }

  protected backToPassword(): void {
    this.flow.reset();
    this.useRecoveryCode.set(false);
    this.mfaForm.reset();
    this.codeSubmitted.set(false);
  }

  async resendVerification(): Promise<void> {
    await this.flow.resendVerification({ email: this.form.controls.email.value });
  }
}
