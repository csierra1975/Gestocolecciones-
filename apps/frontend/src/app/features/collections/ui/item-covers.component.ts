import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { WorkDefinition } from '@gestocolecciones/contracts';
import { cardFacts, type CardField, type ListedItem } from '../collection-view-model';
import { ItemCoverComponent } from './item-cover.component';
import { ItemFactsComponent } from './item-facts.component';

/**
 * Cuadrícula de portadas. Los datos y el enlace a la ficha salen encima de la portada al pasar
 * el ratón o, sin ratón, al tocarla o pulsar Intro sobre ella.
 */
@Component({
  selector: 'app-item-covers',
  imports: [RouterLink, ItemCoverComponent, ItemFactsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="covers">
      @for (cover of covers(); track cover.item.id; let i = $index) {
        @let open = openId() === cover.item.id;
        <li class="cover gc-rise" [class.cover--open]="open" [style.--i]="i % 24">
          <button
            type="button"
            class="cover__toggle"
            [attr.aria-label]="cover.item.title"
            [attr.aria-expanded]="open"
            [attr.aria-controls]="'cover-' + cover.item.id"
            (keydown.escape)="openId.set(null)"
            (click)="openId.set(open ? null : cover.item.id)"
          >
            <app-item-cover
              [itemId]="cover.item.id"
              [title]="cover.item.title"
              [url]="cover.item.work?.coverUrl ?? null"
              [cover]="this.cover()"
            />
          </button>
          <div class="cover__info" [id]="'cover-' + cover.item.id">
            <a
              class="cover__title"
              (keydown.escape)="openId.set(null)"
              [routerLink]="['/collections', cover.item.collectionId, 'items', cover.item.id]"
              >{{ cover.item.title }}</a
            >
            <app-item-facts [facts]="cover.facts" />
          </div>
        </li>
      }
    </ul>
  `,
  styles: `
    .covers {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 6.25rem), 1fr));
      gap: 0.75rem;
      margin: 0;
      padding: 0 0.25rem 0.25rem 0;
      list-style: none;
    }
    .cover {
      position: relative;
      min-width: 0;
      border: var(--gc-outline);
      border-radius: 12px;
      background: var(--gc-ink);
      box-shadow: var(--gc-shadow-pop);
    }
    .cover--open {
      z-index: 1;
    }
    .cover:has(:focus-visible) {
      outline: 3px solid var(--p-primary-400);
      outline-offset: 2px;
    }
    .cover__toggle {
      display: block;
      width: 100%;
      padding: 0;
      border: 0;
      border-radius: 10px;
      overflow: hidden;
      background: none;
      font: inherit;
      text-align: start;
      cursor: pointer;
      outline: none;
    }
    .cover__info {
      /* Tapa la portada con su contorno y, si los datos no caben, crece por debajo. */
      position: absolute;
      inset: -2px -2px auto;
      box-sizing: border-box;
      min-height: calc(100% + 4px);
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      padding: 0.625rem;
      border: var(--gc-outline);
      border-radius: 12px;
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      visibility: hidden;
      opacity: 0;
      transition: opacity 150ms var(--gc-ease-out);
    }
    .cover--open .cover__info {
      visibility: visible;
      opacity: 1;
    }
    /* Solo con ratón: en táctil el navegador imita el hover y el primer toque abriría la ficha. */
    @media (hover: hover) {
      .cover:hover {
        z-index: 1;
      }
      .cover:hover .cover__info {
        visibility: visible;
        opacity: 1;
      }
    }
    .cover__title {
      font-family: var(--gc-font-display);
      font-size: 1rem;
      font-weight: 800;
      line-height: 1.15;
      overflow-wrap: anywhere;
      color: inherit;
      outline: none;
    }
    .cover__title::after {
      content: '';
      position: absolute;
      inset: 0;
    }
    @media (min-width: 600px) {
      .covers {
        grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
        gap: 1rem;
      }
    }
  `,
})
export class ItemCoversComponent {
  readonly items = input.required<readonly ListedItem[]>();
  readonly fields = input.required<readonly CardField[]>();
  readonly platformNames = input.required<ReadonlyMap<string, string>>();
  readonly locale = input.required<string>();
  readonly cover = input.required<WorkDefinition['cover']>();

  /** Portada con los datos a la vista; solo una a la vez. */
  protected readonly openId = signal<string | null>(null);

  protected readonly covers = computed(() =>
    this.items().map((item) => ({
      item,
      facts: cardFacts(item, this.fields(), {
        locale: this.locale(),
        platformNames: this.platformNames(),
      }),
    })),
  );
}
