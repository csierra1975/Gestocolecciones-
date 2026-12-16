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
  type CollectionValueHistory,
} from '../../../data-access/valuation/valuation-api.service';
import { formatMoney } from '../../../shared/format/money';
import { ValueChartComponent } from '../../../shared/ui/value-chart.component';

/** Valor estimado de la colección frente a lo pagado, semana a semana (ADR 062). */
@Component({
  selector: 'app-value-history-panel',
  imports: [TranslocoPipe, ValueChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel history" aria-labelledby="value-history-title">
      <h2 class="history__title" id="value-history-title">
        {{ 'valuation.collection.title' | transloco }}
      </h2>
      @if (failed()) {
        <p class="hint">{{ 'valuation.errors.load_failed' | transloco }}</p>
      } @else if (history(); as h) {
        @if (latest(); as l) {
          <div class="tiles">
            <p class="tile">
              <span class="tile__label">{{ 'valuation.series.value' | transloco }}</span>
              <span class="tile__number">{{ l.value }}</span>
              <span class="tile__badge">{{ 'valuation.estimate' | transloco }}</span>
            </p>
            <p class="tile">
              <span class="tile__label">{{ 'valuation.series.paid' | transloco }}</span>
              <span class="tile__number">{{ l.paid }}</span>
            </p>
            <p class="tile">
              <span class="tile__label">{{
                (l.down ? 'valuation.collection.loss' : 'valuation.collection.gain') | transloco
              }}</span>
              <span class="tile__number">{{ l.difference }}</span>
            </p>
          </div>
          <p class="hint">
            {{
              'valuation.collection.coverage'
                | transloco: { valued: l.valuedItems, held: h.heldItems }
            }}
          </p>
          <app-value-chart [points]="h.points" [currency]="h.currency" [locale]="lang()" />
        } @else if (h.cataloguedItems === 0) {
          <p class="hint">{{ 'valuation.collection.noneCatalogued' | transloco }}</p>
        } @else {
          <p class="hint">{{ 'valuation.collection.noData' | transloco }}</p>
        }
      } @else {
        <p class="hint" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    .history {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .history p,
    .history__title {
      margin: 0;
    }
    .history__title {
      font-size: 1.25rem;
    }
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr));
      gap: 0.75rem;
    }
    .tile {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }
    .tile__label {
      font-weight: 700;
      color: var(--p-text-muted-color);
    }
    .tile__number {
      font-size: 1.75rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .tile__badge {
      align-self: flex-start;
      padding: 0 0.5rem;
      border: var(--gc-outline);
      border-radius: 999px;
      font-size: 0.8125rem;
    }
    .hint {
      color: var(--p-text-muted-color);
    }
  `,
})
export class ValueHistoryPanelComponent {
  readonly collectionId = input.required<string>();

  private readonly api = inject(ValuationApi);
  protected readonly lang = injectActiveLang();
  protected readonly history = signal<CollectionValueHistory | null>(null);
  protected readonly failed = signal(false);

  protected readonly latest = computed(() => {
    const h = this.history();
    const last = h?.points.at(-1);
    if (!h || !last) return null;
    const money = (amountMinor: number) =>
      formatMoney({ amountMinor, currency: h.currency }, this.lang());
    const diff = last.valueMinor - last.paidMinor;
    return {
      value: money(last.valueMinor),
      paid: money(last.paidMinor),
      difference: money(Math.abs(diff)),
      down: diff < 0,
      valuedItems: last.valuedItems,
    };
  });

  constructor() {
    effect(() => {
      const id = this.collectionId();
      untracked(() => void this.load(id));
    });
  }

  private async load(collectionId: string): Promise<void> {
    this.history.set(null);
    this.failed.set(false);
    try {
      this.history.set(await firstValueFrom(this.api.collectionHistory(collectionId)));
    } catch {
      this.failed.set(true);
    }
  }
}
