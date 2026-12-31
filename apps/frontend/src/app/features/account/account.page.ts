import { ChangeDetectionStrategy, Component, inject, type OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { AgentToolsSettings } from '../../core/agent/agent-tools-settings';
import { AccountStore } from './account.store';

/** Zona privada mínima: comprueba de punta a punta la sesión y el interceptor. */
@Component({
  selector: 'app-account-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    CardModule,
    CheckboxModule,
    MessageModule,
    SkeletonModule,
  ],
  providers: [AccountStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-card>
      <h1 class="account-title">{{ 'account.title' | transloco }}</h1>
      @switch (account.status()) {
        @case ('loading') {
          <div
            class="account-skeleton"
            [attr.aria-label]="'account.loading' | transloco"
            role="status"
          >
            <p-skeleton width="16rem" height="1.25rem" />
            <p-skeleton width="10rem" height="1.25rem" />
          </div>
        }
        @case ('error') {
          <p-message severity="error">{{ 'account.error' | transloco }}</p-message>
          <p-button
            class="account-retry"
            [label]="'account.retry' | transloco"
            icon="pi pi-refresh"
            (onClick)="account.load()"
          />
        }
        @case ('ready') {
          @if (account.user(); as user) {
            <dl class="account-details">
              <dt>{{ 'auth.fields.email' | transloco }}</dt>
              <dd>{{ user.email }}</dd>
              <dt>{{ 'account.role' | transloco }}</dt>
              <dd>{{ 'account.roles.' + user.role | transloco }}</dd>
              <dt>{{ 'account.locale' | transloco }}</dt>
              <dd>{{ 'account.locales.' + user.locale | transloco }}</dd>
            </dl>
            <nav class="account-links" [attr.aria-label]="'account.title' | transloco">
              <a pButton routerLink="/account/profile"
                ><i class="pi pi-user" aria-hidden="true"></i
                >{{ 'account.publicProfile' | transloco }}</a
              >
              <a pButton [outlined]="true" routerLink="/account/security"
                ><i class="pi pi-shield" aria-hidden="true"></i
                >{{ 'account.security.link' | transloco }}</a
              >
              <a pButton [outlined]="true" routerLink="/account/blocks"
                ><i class="pi pi-ban" aria-hidden="true"></i
                >{{ 'moderation.blocks.link' | transloco }}</a
              >
            </nav>

            <section class="account-agents" aria-labelledby="account-agents-title">
              <h2 id="account-agents-title">{{ 'agent.title' | transloco }}</h2>
              <p>{{ 'agent.intro' | transloco }}</p>
              <div class="account-agents__switch">
                <p-checkbox
                  inputId="agent-tools"
                  [binary]="true"
                  [ngModel]="agentTools.enabled()"
                  (ngModelChange)="agentTools.setEnabled($event)"
                />
                <label for="agent-tools">{{ 'agent.enable' | transloco }}</label>
              </div>
              <p class="account-agents__hint">{{ 'agent.screenWarning' | transloco }}</p>
              @if (!agentTools.supported) {
                <p class="account-agents__hint">{{ 'agent.unsupported' | transloco }}</p>
              }
            </section>
          }
        }
      }
    </p-card>
  `,
  styles: `
    .account-links {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin-block: 1.25rem;
    }
    .account-title {
      margin: 0 0 1.5rem;
      font-size: 1.5rem;
    }
    .account-skeleton {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .account-details {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.5rem 1.5rem;
      margin: 0;
    }
    .account-details dt {
      color: var(--p-text-muted-color);
    }
    .account-details dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .account-agents {
      margin-top: 2rem;
    }
    .account-agents h2 {
      font-size: 1.25rem;
    }
    .account-agents__switch {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
    }
    .account-agents__hint {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .account-retry {
      display: inline-block;
      margin-top: 1rem;
    }
  `,
})
export class AccountPage implements OnInit {
  protected readonly account = inject(AccountStore);
  protected readonly agentTools = inject(AgentToolsSettings);

  ngOnInit(): void {
    void this.account.load();
  }
}
