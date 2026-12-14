import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { required, email } from '../../shared/forms/validators';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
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
  template: `
    <app-auth-card [heading]="'auth.login.title' | transloco">
      <div aria-live="polite">
        @if (flow.errorCode(); as code) {
          <p-message severity="error" styleClass="form-message">
            <span>{{ errorKey(code) | transloco }}</span>
            @if (code === 'email_not_verified') {
              @if (flow.verificationResent()) {
                <span> {{ 'auth.login.verificationResent' | transloco }}</span>
              } @else {
                <p-button
                  [label]="'auth.login.resendVerification' | transloco"
                  [link]="true"
                  (onClick)="resendVerification()"
                />
              }
            }
          </p-message>
        }
      </div>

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
          type="submit"
          [label]="'auth.login.submit' | transloco"
          [loading]="flow.pending()"
          [fluid]="true"
        />
      </form>

      <nav class="form-links" [attr.aria-label]="'auth.links' | transloco">
        <a routerLink="/auth/forgot-password">{{ 'auth.login.forgot' | transloco }}</a>
        <a routerLink="/auth/register">{{ 'auth.login.register' | transloco }}</a>
      </nav>
    </app-auth-card>
  `,
})
export class LoginPage {
  /** Ruta a la que volver tras iniciar sesión (query param que pone el guard). */
  readonly returnUrl = input<string>();

  protected readonly flow = inject(AuthFlowStore);
  private readonly router = inject(Router);
  protected readonly errorKey = errorKey;
  private readonly submitted = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [required, email]],
    password: ['', required],
  });

  protected emailError(): string | null {
    return fieldErrorKey(this.form.controls.email, this.submitted(), undefined);
  }

  protected passwordError(): string | null {
    return fieldErrorKey(this.form.controls.password, this.submitted(), undefined);
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (await this.flow.logIn(this.form.getRawValue())) {
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    }
  }

  async resendVerification(): Promise<void> {
    await this.flow.resendVerification({ email: this.form.controls.email.value });
  }
}
