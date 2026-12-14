import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ItemKindDefinition } from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { statusToneClass } from './status-tone';
import type { Item } from '../../../data-access/api/generated/models/item';

/** Lista de ítems de una colección: título, clase, plataforma, estado y conservación. */
@Component({
  selector: 'app-item-list',
  imports: [RouterLink, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="item-list">
      @for (item of items(); track item.id) {
        <li class="item-row">
          <div class="item-row__main">
            <a
              class="item-row__title"
              [routerLink]="['/collections', item.collectionId, 'items', item.id]"
              >{{ item.title }}</a
            >
            <span class="item-row__meta">
              {{ kindLabelKey(item.kind) | transloco }}
              @if (item.platformId && platformNames().get(item.platformId); as platform) {
                <span>{{ platform }}</span>
              }
              @if (item.quantity > 1) {
                <span>{{ 'items.list.quantity' | transloco: { count: item.quantity } }}</span>
              }
            </span>
          </div>
          <div class="item-row__tags">
            <span [class]="statusClass(item.status)">{{
              'items.status.' + item.status | transloco
            }}</span>
            @if (item.condition) {
              <span class="grade-chip">{{
                'items.grades.' + item.condition.grade | transloco
              }}</span>
            }
          </div>
        </li>
      }
    </ul>
  `,
  styles: `
    .item-list {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem 1rem;
      padding: 0.5rem 1rem 0.75rem 1.25rem;
      border-radius: var(--gc-radius-panel);
      background: var(--p-content-background);
      box-shadow: var(--gc-shadow-soft);
    }
    .item-row__main {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .item-row__title {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      font-size: 1.125rem;
      font-weight: 700;
      overflow-wrap: anywhere;
      color: inherit;
      text-decoration: none;
    }
    .item-row__title:hover {
      color: var(--p-primary-color);
      text-decoration: underline;
    }
    .item-row__meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
      color: var(--p-text-muted-color);
    }
    .item-row__tags {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .grade-chip {
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      background: var(--p-content-hover-background);
      font-size: 0.875rem;
      font-weight: 700;
    }
  `,
})
export class ItemListComponent {
  readonly items = input.required<readonly Item[]>();
  readonly kinds = input.required<readonly ItemKindDefinition[]>();
  readonly platformNames = input.required<ReadonlyMap<string, string>>();

  protected readonly statusClass = statusToneClass;

  protected kindLabelKey(kind: string): string {
    return this.kinds().find((k) => k.kind === kind)?.labelKey ?? kind;
  }
}
