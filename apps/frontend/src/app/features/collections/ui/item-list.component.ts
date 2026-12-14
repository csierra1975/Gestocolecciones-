import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ItemKindDefinition } from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { TagModule } from 'primeng/tag';
import type { Item } from '../../../data-access/api/generated/models/item';

/** Lista de ítems de una colección: título, clase, plataforma, estado y conservación. */
@Component({
  selector: 'app-item-list',
  imports: [RouterLink, TranslocoPipe, TagModule],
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
            <p-tag [value]="'items.status.' + item.status | transloco" severity="secondary" />
            @if (item.condition) {
              <p-tag [value]="'items.grades.' + item.condition.grade | transloco" severity="info" />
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
      padding: 0.75rem 0;
      border-bottom: 1px solid var(--p-content-border-color);
    }
    .item-row__main {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
    }
    .item-row__title {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      font-size: 1.125rem;
      overflow-wrap: anywhere;
      color: inherit;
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
  `,
})
export class ItemListComponent {
  readonly items = input.required<readonly Item[]>();
  readonly kinds = input.required<readonly ItemKindDefinition[]>();
  readonly platformNames = input.required<ReadonlyMap<string, string>>();

  protected kindLabelKey(kind: string): string {
    return this.kinds().find((k) => k.kind === kind)?.labelKey ?? kind;
  }
}
