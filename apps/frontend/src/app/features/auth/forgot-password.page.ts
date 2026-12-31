import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { required, email } from '../../shared/forms/validators';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import { AuthFlowStore } from './auth-flow.store';
import { errorKey, fieldErrorKey } from './form-feedback';
import { AuthCardComponent } from './ui/auth-card.component';

/** Pide el enlace de restablecimiento. La respuesta es la misma exista o no la cuenta. */
@Component({
  selector: 'app-forgot-password-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    AuthCardComponent,
    FieldErrorComponent,
  ],
  providers: [AuthFlowStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-card [heading]="'auth.forgotPassword.title' | transloco">
      <div aria-live="polite">
        @if (flow.done()) {
          <p-message severity="success">
            {{ 'auth.forgotPassword.done' | transloco: { email: form.controls.email.value } }}
          </p-message>
        } @else if (flow.errorCode(); as code) {
          <p-message severity="error">{{ errorKey(code) | transloco }}</p-message>
        }
      </div>

      @if (!flow.done()) {
        <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <p>{{ 'auth.forgotPassword.intro' | transloco }}</p>
          <div class="form-field">
            <label for="forgot-email">{{ 'auth.fields.email' | transloco }}</label>
            <input
              pInputText
              id="forgot-email"
              type="email"
              formControlName="email"
              autocomplete="email"
              [fluid]="true"
              [attr.aria-invalid]="emailError() !== null"
              [attr.aria-describedby]="emailError() ? 'forgot-email-error' : null"
            />
            @if (emailError(); as key) {
              <app-field-error id="forgot-email-error" [messageKey]="key" />
            }
          </div>
          <p-button
            icon="pi pi-envelope"
            type="submit"
            [label]="'auth.forgotPassword.submit' | transloco"
            [loading]="flow.pending()"
            [fluid]="true"
          />
        </form>
      }

      <nav class="form-links" [attr.aria-label]="'auth.links' | transloco">
        <a pButton severity="contrast" [outlined]="true" routerLink="/auth/login"
          ><i class="pi pi-sign-in" aria-hidden="true"></i
          >{{ 'auth.forgotPassword.login' | transloco }}</a
        >
      </nav>
    </app-auth-card>
  `,
})
export class ForgotPasswordPage {
  protected readonly flow = inject(AuthFlowStore);
  private readonly focusFirstError = injectFocusFirstError();
  protected readonly errorKey = errorKey;
  private readonly submitted = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [required, email]],
  });

  protected emailError(): string | null {
    return fieldErrorKey(
      this.form.controls.email,
      this.submitted(),
      this.flow.fieldErrors()['email'],
    );
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    await this.flow.requestPasswordReset(this.form.getRawValue());
  }
}
