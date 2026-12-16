import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { injectActiveLang } from '../../../core/i18n/active-lang';
import {
  ValuationApi,
  type ItemMarketValue,
} from '../../../data-access/valuation/valuation-api.service';
import { formatMoney, type MinorMoney } from '../../../shared/format/money';

/**
 * Valor de mercado estimado de un ítem propio (ADR 062): siempre como estimación, con su
 * fuente y su número de datos, y comparado con lo que se pagó si es en la misma moneda.
 */
@Component({
  selector: 'app-market-value-panel',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel market" aria-labelledby="market-value-title">
      <h2 class="market__title" id="market-value-title">
        {{ 'valuation.item.title' | transloco }}
      </h2>
      @if (failed()) {
        <p class="hint">{{ 'valuation.errors.load_failed' | transloco }}</p>
      } @else if (value(); as v) {
        @if (!v.catalogued) {
          <p class="hint">{{ 'valuation.item.notCatalogued' | transloco }}</p>
        } @else if (v.estimate; as e) {
          <p class="market__value">
            {{ money({ amountMinor: e.valueMinor, currency: e.currency }) }}
            <span class="market__badge">{{ 'valuation.estimate' | transloco }}</span>
          </p>
          <p class="hint">
            {{
              'valuation.item.basis'
                | transloco
                  : {
                      count: e.sampleSize,
                      community: e.sources.community,
                      board: e.sources.board,
                    }
            }}
            {{ 'valuation.item.scope.' + e.scope | transloco }}
            {{ 'valuation.item.week' | transloco: { date: day(e.takenAt) } }}
          </p>
          @if (comparison(); as c) {
            <p class="market__delta" [class.market__delta--down]="c.down">
              {{
                (c.down ? 'valuation.item.below' : 'valuation.item.above')
                  | transloco: { paid: c.paid, difference: c.difference }
              }}
            </p>
          }
        } @else {
          <p class="hint">{{ 'valuation.item.noData' | transloco }}</p>
        }
      } @else {
        <p class="hint" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    .market {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .market p,
    .market__title {
      margin: 0;
    }
    .market__title {
      font-size: 1.25rem;
    }
    .market__value {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.5rem;
      font-size: 2rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .market__badge {
      padding: 0.125rem 0.625rem;
      border: var(--gc-outline);
      border-radius: 999px;
      font-size: 0.875rem;
    }
    .hint {
      color: var(--p-text-muted-color);
    }
    .market__delta {
      font-weight: 700;
    }
  `,
})
export class MarketValuePanelComponent {
  readonly collectionId = input.required<string>();
  readonly itemId = input.required<string>();
  /** Lo que se pagó por unidad, si se apuntó. */
  readonly paid = input<MinorMoney | null>(null);

  private readonly api = inject(ValuationApi);
  private readonly lang = injectActiveLang();
  protected readonly value = signal<ItemMarketValue | null>(null);
  protected readonly failed = signal(false);

  protected readonly comparison = computed(() => {
    const estimate = this.value()?.estimate;
    const paid = this.paid();
    if (!estimate || paid?.currency !== estimate.currency) return null;
    const diff = estimate.valueMinor - paid.amountMinor;
    return {
      down: diff < 0,
      paid: this.money(paid),
      difference: this.money({ amountMinor: Math.abs(diff), currency: paid.currency }),
    };
  });

  constructor() {
    effect(() => {
      const collectionId = this.collectionId();
      const itemId = this.itemId();
      untracked(() => void this.load(collectionId, itemId));
    });
  }

  protected money(money: MinorMoney): string {
    return formatMoney(money, this.lang());
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleDateString(this.lang(), { timeZone: 'UTC' });
  }

  private async load(collectionId: string, itemId: string): Promise<void> {
    this.value.set(null);
    this.failed.set(false);
    try {
      this.value.set(await firstValueFrom(this.api.itemValue(collectionId, itemId)));
    } catch {
      this.failed.set(true);
    }
  }
}
