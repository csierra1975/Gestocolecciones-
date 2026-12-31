import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { required, email, minLength, maxLength } from '../../shared/forms/validators';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import { AuthFlowStore } from './auth-flow.store';
import { errorKey, fieldErrorKey } from './form-feedback';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password-rules';
import { AuthCardComponent } from './ui/auth-card.component';

@Component({
  selector: 'app-register-page',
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
  template: `
    <app-auth-card [heading]="'auth.register.title' | transloco">
      <div aria-live="polite">
        @if (flow.done()) {
          <p-message severity="success">
            {{ 'auth.register.checkEmail' | transloco: { email: form.controls.email.value } }}
          </p-message>
        } @else if (flow.errorCode(); as code) {
          <p-message severity="error">{{ errorKey(code) | transloco }}</p-message>
        }
      </div>

      @if (!flow.done()) {
        <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="form-field">
            <label for="register-email">{{ 'auth.fields.email' | transloco }}</label>
            <input
              pInputText
              id="register-email"
              type="email"
              formControlName="email"
              autocomplete="email"
              [fluid]="true"
              [attr.aria-invalid]="emailError() !== null"
              [attr.aria-describedby]="emailError() ? 'register-email-error' : null"
            />
            @if (emailError(); as key) {
              <app-field-error id="register-email-error" [messageKey]="key" />
            }
          </div>

          <div class="form-field">
            <label for="register-password">{{ 'auth.fields.newPassword' | transloco }}</label>
            <p-password
              inputId="register-password"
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
              <app-field-error id="register-password-error" [messageKey]="key" />
            }
          </div>

          <p-button
            icon="pi pi-user-plus"
            type="submit"
            [label]="'auth.register.submit' | transloco"
            [loading]="flow.pending()"
            [fluid]="true"
          />
        </form>
      }

      <nav class="form-links" [attr.aria-label]="'auth.links' | transloco">
        <a pButton severity="contrast" [outlined]="true" routerLink="/auth/login"
          ><i class="pi pi-sign-in" aria-hidden="true"></i
          >{{ 'auth.register.login' | transloco }}</a
        >
      </nav>
    </app-auth-card>
  `,
})
export class RegisterPage {
  protected readonly flow = inject(AuthFlowStore);
  private readonly focusFirstError = injectFocusFirstError();
  private readonly transloco = inject(TranslocoService);
  protected readonly errorKey = errorKey;
  protected readonly minLength = PASSWORD_MIN_LENGTH;
  private readonly submitted = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [required, email]],
    password: ['', [required, minLength(PASSWORD_MIN_LENGTH), maxLength(PASSWORD_MAX_LENGTH)]],
  });

  protected emailError(): string | null {
    return fieldErrorKey(
      this.form.controls.email,
      this.submitted(),
      this.flow.fieldErrors()['email'],
    );
  }

  protected passwordError(): string | null {
    return fieldErrorKey(
      this.form.controls.password,
      this.submitted(),
      this.flow.fieldErrors()['password'],
    );
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    const locale = this.transloco.getActiveLang() === 'en' ? 'en' : 'es';
    await this.flow.register({ ...this.form.getRawValue(), locale });
  }
}
