import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { required, email } from '../../shared/forms/validators';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import { AuthFlowStore } from './auth-flow.store';
import { errorKey, fieldErrorKey } from './form-feedback';
import { AuthCardComponent } from './ui/auth-card.component';

/** Destino del enlace del email de verificación (`?token=`). Si falla, permite pedir otro. */
@Component({
  selector: 'app-verify-email-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    ProgressSpinnerModule,
    AuthCardComponent,
    FieldErrorComponent,
  ],
  providers: [AuthFlowStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-card [heading]="'auth.verifyEmail.title' | transloco">
      <div aria-live="polite">
        @if (flow.pending()) {
          <p class="verify-pending">
            <p-progress-spinner [style]="spinnerSize" strokeWidth="6" aria-hidden="true" />
            {{ 'auth.verifyEmail.pending' | transloco }}
          </p>
        } @else if (verified()) {
          <p-message severity="success">{{ 'auth.verifyEmail.done' | transloco }}</p-message>
        } @else if (resent()) {
          <p-message severity="success">
            {{ 'auth.verifyEmail.resent' | transloco }}
          </p-message>
        } @else if (failureKey(); as key) {
          <p-message severity="error">{{ key | transloco }}</p-message>
        }
      </div>

      @if (verified()) {
        <nav class="form-links" [attr.aria-label]="'auth.links' | transloco">
          <a pButton severity="contrast" [outlined]="true" routerLink="/auth/login"
            ><i class="pi pi-sign-in" aria-hidden="true"></i
            >{{ 'auth.verifyEmail.login' | transloco }}</a
          >
        </nav>
      } @else if (!flow.pending() && !resent()) {
        <form class="form-stack resend-form" [formGroup]="form" (ngSubmit)="resend()" novalidate>
          <p>{{ 'auth.verifyEmail.resendIntro' | transloco }}</p>
          <div class="form-field">
            <label for="verify-email">{{ 'auth.fields.email' | transloco }}</label>
            <input
              pInputText
              id="verify-email"
              type="email"
              formControlName="email"
              autocomplete="email"
              [fluid]="true"
              [attr.aria-invalid]="emailError() !== null"
              [attr.aria-describedby]="emailError() ? 'verify-email-error' : null"
            />
            @if (emailError(); as key) {
              <app-field-error id="verify-email-error" [messageKey]="key" />
            }
          </div>
          <p-button
            icon="pi pi-envelope"
            type="submit"
            [label]="'auth.verifyEmail.resend' | transloco"
            [fluid]="true"
          />
        </form>
      }
    </app-auth-card>
  `,
  styles: `
    .verify-pending {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .resend-form {
      margin-top: 1rem;
    }
  `,
})
export class VerifyEmailPage implements OnInit {
  readonly token = input<string>();

  protected readonly flow = inject(AuthFlowStore);
  private readonly focusFirstError = injectFocusFirstError();
  protected readonly spinnerSize = { width: '2rem', height: '2rem' };
  private readonly submitted = signal(false);
  protected readonly verified = signal(false);
  protected readonly resent = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [required, email]],
  });

  ngOnInit(): void {
    void this.verify();
  }

  private async verify(): Promise<void> {
    const token = this.token();
    if (token) {
      this.verified.set(await this.flow.verifyEmail({ token }));
    }
  }

  /** Sin token en la URL es lo mismo que un enlace inválido. */
  protected failureKey(): string | null {
    const code = this.flow.errorCode();
    if (code) return errorKey(code);
    return this.token() ? null : errorKey('invalid_token');
  }

  protected emailError(): string | null {
    return fieldErrorKey(this.form.controls.email, this.submitted(), undefined);
  }

  async resend(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    this.resent.set(await this.flow.requestVerificationEmail(this.form.getRawValue()));
  }
}
