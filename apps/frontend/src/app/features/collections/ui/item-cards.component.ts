import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { WorkDefinition } from '@gestocolecciones/contracts';
import { cardFacts, type CardField, type ListedItem } from '../collection-view-model';
import { ItemCoverComponent } from './item-cover.component';
import { ItemFactsComponent } from './item-facts.component';

/** Vista de tarjetas: la portada grande, el título y los datos elegidos. */
@Component({
  selector: 'app-item-cards',
  imports: [RouterLink, ItemCoverComponent, ItemFactsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="cards">
      @for (card of cards(); track card.item.id; let i = $index) {
        <li class="card gc-card gc-rise" [style.--i]="i % 24">
          <app-item-cover
            class="card__cover"
            [itemId]="card.item.id"
            [title]="card.item.title"
            [url]="card.item.work?.coverUrl ?? null"
            [cover]="cover()"
          />
          <div class="card__body">
            <a
              class="card__title"
              [routerLink]="['/collections', card.item.collectionId, 'items', card.item.id]"
              >{{ card.item.title }}</a
            >
            <app-item-facts [facts]="card.facts" />
          </div>
        </li>
      }
    </ul>
  `,
  styles: `
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr));
      gap: 1.25rem 1rem;
      margin: 0;
      padding: 0 0.25rem 0.25rem 0;
      list-style: none;
    }
    .card {
      position: relative;
      display: flex;
      flex-direction: column;
      min-width: 0;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      transition: translate 180ms var(--gc-ease-pop);
    }
    .card:hover,
    .card:focus-within {
      translate: -2px -3px;
    }
    /* El foco rodea la tarjeta entera: es toda ella el enlace. */
    .card:has(.card__title:focus-visible) {
      outline: 3px solid var(--p-primary-400);
      outline-offset: 2px;
    }
    .card__cover {
      border-radius: calc(var(--gc-radius-panel) - 2px) calc(var(--gc-radius-panel) - 2px) 0 0;
      border-bottom: var(--gc-outline);
    }
    .card__body {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 0.75rem;
      min-width: 0;
    }
    .card__title {
      font-family: var(--gc-font-display);
      font-size: 1.125rem;
      font-weight: 800;
      line-height: 1.15;
      letter-spacing: -0.01em;
      overflow-wrap: anywhere;
      color: inherit;
      text-decoration: none;
      outline: none;
    }
    .card__title::after {
      content: '';
      position: absolute;
      inset: 0;
    }
    /* Al levantarse, el borde se saldría de debajo del ratón y el hover parpadearía. */
    .card:hover .card__title::after {
      inset: -6px;
    }
    @media (min-width: 600px) {
      .cards {
        grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
        gap: 1.5rem;
      }
      .card__body {
        padding: 1rem;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .card:hover,
      .card:focus-within {
        translate: none;
      }
    }
  `,
})
export class ItemCardsComponent {
  readonly items = input.required<readonly ListedItem[]>();
  readonly fields = input.required<readonly CardField[]>();
  readonly platformNames = input.required<ReadonlyMap<string, string>>();
  readonly locale = input.required<string>();
  readonly cover = input.required<WorkDefinition['cover']>();

  protected readonly cards = computed(() =>
    this.items().map((item) => ({
      item,
      facts: cardFacts(item, this.fields(), {
        locale: this.locale(),
        platformNames: this.platformNames(),
      }),
    })),
  );
}
