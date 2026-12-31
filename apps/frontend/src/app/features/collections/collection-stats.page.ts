import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { injectActiveLang } from '../../core/i18n/active-lang';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { statsView, type StatsView } from './collection-stats-model';
import { CollectionStatsStore } from './collection-stats.store';
import { errorKey, isNotFound } from './feedback';

/**
 * Estadísticas de una colección (`/collections/:collectionId/stats`): cifras destacadas,
 * importes por moneda con su total en la moneda de la colección (convertido con los tipos de
 * referencia del BCE, que se enseñan), desgloses en barras de un solo color y las altas de los
 * últimos 12 meses. Cada gráfico tiene
 * sus valores escritos al lado (o en una tabla), así que nada depende solo del color.
 */
import { ValueHistoryPanelComponent } from './ui/value-history-panel.component';
import { BackLinkComponent } from '../../shared/ui/back-link.component';
@Component({
  selector: 'app-collection-stats-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    SkeletonModule,
    LoadErrorComponent,
    ValueHistoryPanelComponent,
    BackLinkComponent,
  ],
  providers: [CollectionStatsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <nav [attr.aria-label]="'common.breadcrumb' | transloco">
        <app-back-link
          [link]="['/collections', collectionId()]"
          [label]="'collections.items.back' | transloco"
        />
      </nav>
      <header class="page-intro">
        <h1 class="page-title">{{ 'stats.title' | transloco }}</h1>
        @if (store.context(); as context) {
          <p class="page-subtitle">{{ context.collection.name }}</p>
        }
      </header>

      @switch (store.status()) {
        @case ('loading') {
          <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
            <p-skeleton height="6rem" />
            <p-skeleton height="12rem" />
          </div>
        }
        @case ('error') {
          <app-load-error
            [messageKey]="errorKey(store.loadErrorCode() ?? '')"
            [retryable]="!isNotFound(store.loadErrorCode())"
            (retry)="load()"
          />
        }
        @case ('ready') {
          @if (view(); as view) {
            @if (view.itemCount === 0) {
              <div class="panel empty gc-rise">
                <p>{{ 'stats.empty' | transloco }}</p>
                <a pButton [routerLink]="['/collections', collectionId(), 'items', 'new']"
                  ><i class="pi pi-plus" aria-hidden="true"></i
                  >{{ 'collections.items.addFirst' | transloco }}</a
                >
              </div>
            } @else {
              <ul class="tiles" [attr.aria-label]="'stats.summary' | transloco">
                <li class="tile tile--count gc-rise">
                  <span class="tile__label">{{ 'stats.items' | transloco }}</span>
                  <span class="tile__value">{{ number(view.itemCount) }}</span>
                </li>
                <li class="tile tile--count gc-rise">
                  <span class="tile__label">{{ 'stats.units' | transloco }}</span>
                  <span class="tile__value">{{ number(view.unitCount) }}</span>
                </li>
                @for (tile of view.money; track tile.label) {
                  <li class="tile gc-rise">
                    <span class="tile__label">{{
                      tile.literal ? tile.label : (tile.label | transloco)
                    }}</span>
                    @for (amount of tile.amounts; track amount) {
                      <span class="tile__value tile__value--money">{{ amount }}</span>
                    }
                    @if (tile.total) {
                      <span class="tile__total"
                        >{{ 'stats.conversion.total' | transloco }}
                        <strong>{{ tile.total }}</strong></span
                      >
                    }
                  </li>
                }
              </ul>
              @if (view.conversion; as conversion) {
                <div class="hint conversion">
                  <p>{{ conversion.noteKey | transloco: { date: conversion.date } }}</p>
                  @if (conversion.rates.length > 0) {
                    <ul
                      class="conversion__rates"
                      [attr.aria-label]="'stats.conversion.rates' | transloco"
                    >
                      @for (rate of conversion.rates; track rate) {
                        <li>{{ rate }}</li>
                      }
                    </ul>
                  }
                  @if (conversion.missing.length > 0) {
                    <p>
                      {{
                        'stats.conversion.missing'
                          | transloco: { currencies: conversion.missing.join(', ') }
                      }}
                    </p>
                  }
                </div>
              } @else if (hasMixedCurrencies(view)) {
                <p class="hint">{{ 'stats.currencyNote' | transloco }}</p>
              }

              <div class="breakdowns">
                @for (breakdown of view.breakdowns; track breakdown.id) {
                  <section
                    class="panel chart gc-rise"
                    [attr.aria-labelledby]="'stats-' + breakdown.id"
                  >
                    <h2 class="chart__title" [id]="'stats-' + breakdown.id">
                      {{ breakdown.titleKey | transloco }}
                    </h2>
                    <ul class="bars">
                      @for (bar of breakdown.bars; track bar.label) {
                        @let label = bar.literal ? bar.label : (bar.label | transloco);
                        <li class="bar" [title]="label + ': ' + number(bar.count)">
                          <span class="bar__label">{{ label }}</span>
                          <span class="bar__track" aria-hidden="true">
                            <span class="bar__fill" [style.width.%]="bar.percent"></span>
                          </span>
                          <span class="bar__value"
                            ><span class="visually-hidden">: </span>{{ number(bar.count) }}</span
                          >
                        </li>
                      }
                    </ul>
                  </section>
                }
              </div>

              <section class="panel chart gc-rise" aria-labelledby="stats-months">
                <h2 class="chart__title" id="stats-months">
                  {{ 'stats.addedByMonth' | transloco }}
                </h2>
                <div class="columns" aria-hidden="true">
                  @for (month of view.months; track month.month) {
                    <div class="column" [title]="month.label + ': ' + number(month.count)">
                      <span class="column__value">{{
                        month.count > 0 ? number(month.count) : ''
                      }}</span>
                      <span class="column__track">
                        <span class="column__fill" [style.height.%]="month.percent"></span>
                      </span>
                      <span class="column__label">{{ month.label }}</span>
                    </div>
                  }
                </div>
                <details class="table-view">
                  <summary>{{ 'stats.showTable' | transloco }}</summary>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">{{ 'stats.month' | transloco }}</th>
                        <th scope="col">{{ 'stats.added' | transloco }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (month of view.months; track month.month) {
                        <tr>
                          <th scope="row">{{ month.label }}</th>
                          <td>{{ number(month.count) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </details>
              </section>

              @if (store.context()?.type?.marketEstimate) {
                <app-value-history-panel [collectionId]="collectionId()" />
              }
            }
          }
        }
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: var(--gc-page-wide);
      margin-inline: auto;
    }
    .page-intro {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-subtitle {
      margin: 0;
      font-family: var(--gc-font-display);
      font-weight: 800;
    }
    .hint {
      margin: -0.75rem 0 0;
      color: var(--p-text-muted-color);
    }
    .conversion {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .conversion p {
      margin: 0;
    }
    .conversion__rates {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
      font-variant-numeric: tabular-nums;
    }
    .skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .empty {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
    .empty p {
      margin: 0;
    }
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr));
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .tile {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 1rem 1.25rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
    }
    .tile--count {
      background: var(--gc-grape-tint);
    }
    .tile__label {
      font-weight: 700;
      color: var(--p-text-muted-color);
    }
    .tile__value {
      font-family: var(--gc-font-display);
      font-size: 2rem;
      font-weight: 800;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }
    .tile__value--money {
      font-size: 1.375rem;
    }
    .tile__total {
      margin-top: 0.25rem;
      color: var(--p-text-muted-color);
      font-variant-numeric: tabular-nums;
    }
    .tile__total strong {
      color: var(--p-text-color);
    }
    .breakdowns {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
      gap: 1.5rem;
    }
    .chart {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-width: 0;
    }
    .chart__title {
      margin: 0;
      font-size: 1.25rem;
    }
    .bars {
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .bar {
      display: grid;
      grid-template-columns: minmax(6rem, 9rem) 1fr auto;
      align-items: center;
      gap: 0.75rem;
    }
    .bar__label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bar__track {
      height: 0.875rem;
    }
    .bar__fill {
      display: block;
      min-width: 4px;
      height: 100%;
      border-radius: 0 4px 4px 0;
      background: var(--gc-grape);
      box-shadow: inset 0 0 0 1.5px var(--gc-ink);
      transform-origin: left;
      animation: grow-x 520ms var(--gc-ease-out) backwards;
    }
    .bar:hover .bar__fill {
      filter: saturate(1.3);
    }
    .bar__value,
    .column__value {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .columns {
      display: grid;
      grid-template-columns: repeat(12, minmax(0, 1fr));
      gap: 0.375rem;
      height: 12rem;
    }
    .column {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.25rem;
      min-width: 0;
    }
    .column__track {
      display: flex;
      flex: 1;
      align-items: flex-end;
      width: 100%;
      max-width: 2.5rem;
      border-bottom: 2px solid var(--gc-ink);
    }
    .column__fill {
      display: block;
      width: 100%;
      border-radius: 4px 4px 0 0;
      background: var(--gc-grape);
      box-shadow: inset 0 0 0 1.5px var(--gc-ink);
      transform-origin: bottom;
      animation: grow-y 520ms var(--gc-ease-out) backwards;
    }
    .column:hover .column__fill {
      filter: saturate(1.3);
    }
    .column__value {
      min-height: 1.25rem;
      font-size: 0.875rem;
    }
    .column__label {
      overflow: hidden;
      max-width: 100%;
      font-size: 0.75rem;
      color: var(--p-text-muted-color);
      text-overflow: clip;
      white-space: nowrap;
    }
    .table-view summary {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      cursor: pointer;
      font-weight: 700;
    }
    .table-view table {
      border-collapse: collapse;
    }
    .table-view th,
    .table-view td {
      padding: 0.25rem 1rem 0.25rem 0;
      text-align: left;
      font-variant-numeric: tabular-nums;
    }
    @keyframes grow-x {
      from {
        transform: scaleX(0);
      }
    }
    @keyframes grow-y {
      from {
        transform: scaleY(0);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bar__fill,
      .column__fill {
        animation: none;
      }
    }
  `,
})
export class CollectionStatsPage implements OnInit {
  readonly collectionId = input.required<string>();

  protected readonly store = inject(CollectionStatsStore);
  private readonly lang = injectActiveLang();
  protected readonly errorKey = errorKey;
  protected readonly isNotFound = isNotFound;

  protected readonly view = computed(() => {
    const context = this.store.context();
    const stats = this.store.stats();
    if (!context || !stats) return null;
    return statsView({ ...context, stats, locale: this.lang() });
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    void this.store.load(this.collectionId());
  }

  protected hasMixedCurrencies(view: StatsView): boolean {
    return view.money.some((tile) => tile.amounts.length > 1);
  }

  protected number(value: number): string {
    return new Intl.NumberFormat(this.lang()).format(value);
  }
}
