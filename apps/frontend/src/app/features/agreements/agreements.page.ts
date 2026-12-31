import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import type {
  Agreement,
  AgreementAction,
  AgreementParty,
  AgreementStatus,
} from '../../data-access/agreements/agreements-api.service';
import { AgreementsStore } from '../../data-access/agreements/agreements.store';
import { formatMoney, type MinorMoney } from '../../shared/format/money';
import { relativeTime } from '../../shared/format/relative-time';

const FILTERS: readonly (AgreementStatus | 'all')[] = [
  'all',
  'proposed',
  'accepted',
  'fulfilled',
  'rejected',
  'cancelled',
];

const SEVERITY = {
  proposed: 'info',
  accepted: 'warn',
  fulfilled: 'success',
  rejected: 'danger',
  cancelled: 'secondary',
} as const;

/**
 * Mis acuerdos (`/agreements`): la constancia de cada compraventa o intercambio con sus términos,
 * y qué puedo hacer con cada uno.
 */
@Component({
  selector: 'app-agreements-page',
  imports: [RouterLink, TranslocoPipe, ButtonModule, MessageModule, SkeletonModule, TagModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-head">
        <div>
          <h1 class="page-title">{{ 'agreements.title' | transloco }}</h1>
          <p class="page-intro">{{ 'agreements.intro' | transloco }}</p>
        </div>
        <a class="new-link" routerLink="/agreements/new">{{ 'agreements.new.link' | transloco }}</a>
      </header>
      <nav class="tabs" [attr.aria-label]="'agreements.filters' | transloco">
        @for (f of filters; track f) {
          <button
            type="button"
            class="tab"
            [class.tab--active]="(store.status() ?? 'all') === f"
            [attr.aria-pressed]="(store.status() ?? 'all') === f"
            (click)="filter(f)"
          >
            {{ 'agreements.status.' + f | transloco }}
          </button>
        }
      </nav>

      @if (store.errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }

      @if (store.agreements(); as list) {
        @if (list.length === 0) {
          <div class="panel">
            <p>{{ 'agreements.empty' | transloco }}</p>
            <a routerLink="/agreements/new">{{ 'agreements.new.link' | transloco }}</a>
          </div>
        }
        <ol class="entries gc-refreshable" [attr.aria-busy]="store.refreshing()">
          @for (a of list; track a.id) {
            <li class="entry">
              <p class="entry__head">
                <strong>{{
                  'agreements.kind.' + a.kind | transloco: { handle: other(a).handle }
                }}</strong>
                <p-tag
                  [severity]="severity(a.status)"
                  [value]="'agreements.status.' + a.status | transloco"
                />
                <time [attr.datetime]="a.updatedAt">{{ when(a.updatedAt) }}</time>
              </p>

              <dl class="terms">
                <dt>{{ 'agreements.gives' | transloco: { who: who(a, 'proposer') } }}</dt>
                <dd>{{ titles(a.proposerItems) }}</dd>
                <dt>{{ 'agreements.gives' | transloco: { who: who(a, 'counterparty') } }}</dt>
                <dd>{{ titles(a.counterpartyItems) }}</dd>
                @if (a.price; as price) {
                  <dt>{{ 'agreements.price' | transloco }}</dt>
                  <dd>
                    {{
                      'agreements.paidBy'
                        | transloco: { amount: money(price), who: who(a, a.pricePaidBy) }
                    }}
                  </dd>
                }
                <dt>{{ 'agreements.delivery' | transloco }}</dt>
                <dd>
                  {{ 'agreements.deliveryMethod.' + a.delivery | transloco }}
                  @if (a.shippingCost; as cost) {
                    ·
                    {{
                      'agreements.shippingPaidBy'
                        | transloco: { amount: money(cost), who: who(a, a.shippingPaidBy) }
                    }}
                  }
                </dd>
                @if (a.shippingDetails) {
                  <dt>{{ 'agreements.shippingDetails' | transloco }}</dt>
                  <dd class="text">{{ a.shippingDetails }}</dd>
                }
                @if (a.terms) {
                  <dt>{{ 'agreements.terms' | transloco }}</dt>
                  <dd class="text">{{ a.terms }}</dd>
                }
                <dt>{{ 'agreements.history' | transloco }}</dt>
                <dd>
                  {{ 'agreements.registered' | transloco: { date: date(a.createdAt) } }}
                  @if (a.acceptedAt) {
                    · {{ 'agreements.acceptedOn' | transloco: { date: date(a.acceptedAt) } }}
                  }
                  @if (a.fulfilledAt) {
                    · {{ 'agreements.fulfilledOn' | transloco: { date: date(a.fulfilledAt) } }}
                  }
                </dd>
              </dl>

              @if (a.status === 'accepted') {
                <p class="entry__confirm">
                  {{
                    'agreements.confirmation'
                      | transloco: { me: a.confirmedByMe ? 1 : 0, them: a.confirmedByThem ? 1 : 0 }
                  }}
                </p>
              }
              <div class="actions">
                @for (action of a.actions; track action) {
                  <p-button
                    [label]="'agreements.actions.' + action | transloco"
                    [severity]="danger(action) ? 'danger' : 'primary'"
                    [outlined]="danger(action)"
                    [loading]="store.busyId() === a.id"
                    (onClick)="store.act(a, action)"
                  />
                }
                <a [routerLink]="['/messages']" [queryParams]="{ to: other(a).handle }">{{
                  'agreements.talk' | transloco
                }}</a>
              </div>
            </li>
          }
        </ol>
        @if (store.cursor()) {
          <p-button
            [label]="'collections.items.loadMore' | transloco"
            [outlined]="true"
            [loading]="store.loadingMore()"
            (onClick)="store.loadMore()"
          />
        }
        <p class="disclaimer">{{ 'agreements.disclaimer' | transloco }}</p>
      } @else {
        <p-skeleton height="8rem" />
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: 48rem;
      margin-inline: auto;
    }
    .page-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-intro {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .new-link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding-inline: 1rem;
      border: var(--gc-outline);
      border-radius: 999px;
      background: var(--gc-sun);
      box-shadow: var(--gc-shadow-pop);
      color: var(--gc-on-color);
      font-weight: 700;
      text-decoration: none;
    }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .tab {
      min-height: 44px;
      padding-inline: 1rem;
      border: var(--gc-outline);
      border-radius: 999px;
      background: var(--gc-card);
      color: inherit;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .tab--active {
      color: var(--gc-on-color);
      background: var(--gc-sun);
      box-shadow: var(--gc-shadow-pop);
    }
    .panel {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .panel p {
      margin: 0;
    }
    .entries {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .entry {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      overflow-wrap: anywhere;
    }
    .entry__head,
    .entry__confirm {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
    }
    .entry__head time {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .terms {
      display: grid;
      grid-template-columns: minmax(8rem, max-content) 1fr;
      gap: 0.25rem 1rem;
      margin: 0;
    }
    .terms dt {
      font-weight: 700;
    }
    .terms dd {
      margin: 0;
    }
    .text {
      white-space: pre-wrap;
    }
    @media (max-width: 30rem) {
      .terms {
        grid-template-columns: 1fr;
      }
      .terms dd {
        margin-block-end: 0.5rem;
      }
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .disclaimer {
      margin: 0;
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
  `,
})
export class AgreementsPage {
  protected readonly store = inject(AgreementsStore);
  private readonly transloco = inject(TranslocoService);

  protected readonly filters = FILTERS;

  constructor() {
    void this.store.load(null);
  }

  protected severity(status: AgreementStatus) {
    return SEVERITY[status];
  }

  protected danger(action: AgreementAction): boolean {
    return action === 'reject' || action === 'cancel';
  }

  /** La otra parte, vista desde quien consulta. */
  protected other(a: Agreement) {
    return a.role === 'proposer' ? a.counterparty : a.proposer;
  }

  /** «Tú» o «@persona» para una de las dos partes. */
  protected who(a: Agreement, party: AgreementParty | null): string {
    if (party === a.role) return this.transloco.translate('agreements.you');
    const person = party === 'proposer' ? a.proposer : a.counterparty;
    return `@${person.handle}`;
  }

  protected titles(items: readonly { title: string }[]): string {
    if (items.length === 0) return this.transloco.translate('agreements.nothing');
    return items.map((i) => `«${i.title}»`).join(', ');
  }

  protected money(value: MinorMoney): string {
    return formatMoney(value, this.transloco.getActiveLang());
  }

  protected date(iso: string): string {
    return new Intl.DateTimeFormat(this.transloco.getActiveLang(), { dateStyle: 'medium' }).format(
      new Date(iso),
    );
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  protected filter(f: AgreementStatus | 'all'): void {
    void this.store.refresh(f === 'all' ? null : f);
  }
}
