import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  type AbstractControl,
  type ValidationErrors,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { required, minLength, maxLength } from '../../shared/forms/validators';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import { AuthFlowStore } from './auth-flow.store';
import { errorKey, fieldErrorKey } from './form-feedback';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password-rules';
import { AuthCardComponent } from './ui/auth-card.component';

/** La confirmación debe coincidir con la contraseña nueva. */
function matchesPassword(control: AbstractControl): ValidationErrors | null {
  const password = control.parent?.get('password')?.value as string | undefined;
  return control.value === password ? null : { passwordsMismatch: true };
}

/** Destino del enlace del email de restablecimiento (`?token=`). */
@Component({
  selector: 'app-reset-password-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    PasswordModule,
    AuthCardComponent,
    FieldErrorComponent,
  ],
  providers: [AuthFlowStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-card [heading]="'auth.resetPassword.title' | transloco">
      <div aria-live="polite">
        @if (flow.done()) {
          <p-message severity="success">{{ 'auth.resetPassword.done' | transloco }}</p-message>
        } @else if (generalErrorKey(); as key) {
          <p-message severity="error">{{ key | transloco }}</p-message>
        }
      </div>

      @if (flow.done()) {
        <nav class="form-links" [attr.aria-label]="'auth.links' | transloco">
          <a pButton severity="contrast" [outlined]="true" routerLink="/auth/login"
            ><i class="pi pi-sign-in" aria-hidden="true"></i
            >{{ 'auth.resetPassword.login' | transloco }}</a
          >
        </nav>
      } @else if (linkInvalid()) {
        <nav class="form-links" [attr.aria-label]="'auth.links' | transloco">
          <a pButton severity="contrast" [outlined]="true" routerLink="/auth/forgot-password"
            ><i class="pi pi-refresh" aria-hidden="true"></i
            >{{ 'auth.resetPassword.requestNew' | transloco }}</a
          >
        </nav>
      } @else {
        <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="form-field">
            <label for="reset-password">{{ 'auth.fields.newPassword' | transloco }}</label>
            <p-password
              inputId="reset-password"
              formControlName="password"
              autocomplete="new-password"
              [feedback]="false"
              [toggleMask]="true"
              [fluid]="true"
            />
            <small class="form-hint">
              {{ 'auth.fields.passwordHint' | transloco: { min: minLength } }}
            </small>
            @if (passwordError(); as key) {
              <app-field-error id="reset-password-error" [messageKey]="key" />
            }
          </div>

          <div class="form-field">
            <label for="reset-confirm">{{ 'auth.fields.confirmPassword' | transloco }}</label>
            <p-password
              inputId="reset-confirm"
              formControlName="confirmation"
              autocomplete="new-password"
              [feedback]="false"
              [toggleMask]="true"
              [fluid]="true"
            />
            @if (confirmationError(); as key) {
              <app-field-error id="reset-confirm-error" [messageKey]="key" />
            }
          </div>

          <p-button
            icon="pi pi-check"
            type="submit"
            [label]="'auth.resetPassword.submit' | transloco"
            [loading]="flow.pending()"
            [fluid]="true"
          />
        </form>
      }
    </app-auth-card>
  `,
})
export class ResetPasswordPage {
  readonly token = input<string>();

  protected readonly flow = inject(AuthFlowStore);
  private readonly focusFirstError = injectFocusFirstError();
  protected readonly minLength = PASSWORD_MIN_LENGTH;
  private readonly submitted = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    password: ['', [required, minLength(PASSWORD_MIN_LENGTH), maxLength(PASSWORD_MAX_LENGTH)]],
    confirmation: ['', [required, matchesPassword]],
  });

  constructor() {
    // Si cambia la contraseña, la confirmación se vuelve a comprobar.
    this.form.controls.password.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() =>
        this.form.controls.confirmation.updateValueAndValidity({ emitEvent: false }),
      );
  }

  /** Enlace sin token, caducado o ya usado: solo cabe pedir otro. */
  protected linkInvalid(): boolean {
    return !this.token() || this.flow.errorCode() === 'invalid_token';
  }

  protected generalErrorKey(): string | null {
    if (!this.token()) return errorKey('invalid_token');
    const code = this.flow.errorCode();
    return code ? errorKey(code) : null;
  }

  protected passwordError(): string | null {
    return fieldErrorKey(
      this.form.controls.password,
      this.submitted(),
      this.flow.fieldErrors()['password'],
    );
  }

  protected confirmationError(): string | null {
    return fieldErrorKey(this.form.controls.confirmation, this.submitted(), undefined);
  }

  async submit(): Promise<void> {
    const token = this.token();
    this.submitted.set(true);
    if (!token || this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    await this.flow.resetPassword({ token, password: this.form.controls.password.value });
  }
}
