import { ChangeDetectionStrategy, Component, inject, type OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { AccountStore } from './account.store';

/** Zona privada mínima: comprueba de punta a punta la sesión y el interceptor. */
@Component({
  selector: 'app-account-page',
  imports: [RouterLink, TranslocoPipe, ButtonModule, CardModule, MessageModule, SkeletonModule],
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
            <a pButton class="account-profile" routerLink="/account/profile">{{
              'account.publicProfile' | transloco
            }}</a>
            <a pButton [outlined]="true" routerLink="/account/security">{{
              'account.security.link' | transloco
            }}</a>
            <a pButton [outlined]="true" routerLink="/account/blocks">{{
              'moderation.blocks.link' | transloco
            }}</a>
          }
        }
      }
    </p-card>
  `,
  styles: `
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
    .account-profile {
      margin-top: 1.5rem;
    }
    .account-retry {
      display: inline-block;
      margin-top: 1rem;
    }
  `,
})
export class AccountPage implements OnInit {
  protected readonly account = inject(AccountStore);

  ngOnInit(): void {
    void this.account.load();
  }
}
