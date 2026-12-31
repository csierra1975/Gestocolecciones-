import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { AuthFlowStore } from './auth-flow.store';
import { errorKey } from './form-feedback';
import { AuthCardComponent } from './ui/auth-card.component';
import { ButtonModule } from 'primeng/button';

/** Página de vuelta del login social (ADR 078): el resultado llega en el fragmento. */
@Component({
  selector: 'app-oauth-callback-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    MessageModule,
    ProgressSpinnerModule,
    AuthCardComponent,
    ButtonModule,
  ],
  providers: [AuthFlowStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .working {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
  `,
  template: `
    <app-auth-card [heading]="'auth.oauth.title' | transloco">
      <div aria-live="polite">
        @if (failure(); as code) {
          <p-message severity="error" styleClass="form-message">{{
            errorKey(code) | transloco
          }}</p-message>
          <nav class="form-links" [attr.aria-label]="'auth.links' | transloco">
            @if (intent() === 'link') {
              <a pButton severity="contrast" [outlined]="true" routerLink="/account/security"
                ><i class="pi pi-arrow-left" aria-hidden="true"></i
                >{{ 'auth.oauth.backToSecurity' | transloco }}</a
              >
            } @else {
              <a pButton severity="contrast" [outlined]="true" routerLink="/auth/login"
                ><i class="pi pi-arrow-left" aria-hidden="true"></i
                >{{ 'auth.oauth.backToLogin' | transloco }}</a
              >
            }
          </nav>
        } @else {
          <div class="working">
            <p-progress-spinner [style]="spinnerSize" strokeWidth="6" aria-hidden="true" />
            <p>{{ 'auth.oauth.working' | transloco }}</p>
          </div>
        }
      </div>
    </app-auth-card>
  `,
})
export class OAuthCallbackPage {
  private readonly flow = inject(AuthFlowStore);
  private readonly router = inject(Router);
  protected readonly errorKey = errorKey;
  protected readonly spinnerSize = { width: '2rem', height: '2rem' };
  protected readonly failure = signal<string | null>(null);
  protected readonly intent = signal<'login' | 'link'>('login');

  constructor() {
    const params = new URLSearchParams(inject(ActivatedRoute).snapshot.fragment ?? '');
    // El ticket no se queda en el historial ni en la barra de direcciones.
    inject(Location).replaceState('/auth/oauth');
    void this.handle(params);
  }

  private async handle(params: URLSearchParams): Promise<void> {
    const ticket = params.get('ticket');
    if (params.get('linked')) {
      await this.router.navigateByUrl('/account/security');
    } else if (ticket) {
      const outcome = await this.flow.completeOAuth(ticket);
      if (outcome === 'session') {
        await this.router.navigateByUrl('/');
      } else if (outcome === 'mfa') {
        await this.router.navigateByUrl('/auth/login', {
          state: { mfaToken: this.flow.mfaToken() },
        });
      } else {
        this.failure.set(this.flow.errorCode() ?? 'oauth_failed');
      }
    } else {
      this.intent.set(params.get('intent') === 'link' ? 'link' : 'login');
      this.failure.set(params.get('error') ?? 'oauth_failed');
    }
  }
}
