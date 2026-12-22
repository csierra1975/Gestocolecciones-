import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ConditionGrade, ItemKindDefinition, ItemStatus } from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { statusTone, statusToneClass } from './status-tone';

/** Lo que la lista necesita de un ítem: vale para el propio y para el de la vista pública. */
export interface ListedItem {
  readonly id: string;
  readonly collectionId: string;
  readonly title: string;
  readonly kind: string;
  readonly status: ItemStatus;
  readonly quantity: number;
  readonly platformId: string | null;
  readonly condition: { readonly grade: ConditionGrade } | null;
  readonly work?: { readonly subtitle: string | null } | null;
}

/** Lista de ítems de una colección: título, clase, plataforma, estado y conservación. */
@Component({
  selector: 'app-item-list',
  imports: [RouterLink, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="item-list">
      @for (item of items(); track item.id; let i = $index) {
        <li [class]="'item-row gc-rise ' + spineClass(item.status)" [style.--i]="i % 24">
          <div class="item-row__main">
            <a
              class="item-row__title"
              [routerLink]="[linkBase(), item.collectionId, 'items', item.id]"
              >{{ item.title }}</a
            >
            <span class="item-row__meta">
              @if (subtitles() && item.work?.subtitle; as subtitle) {
                <span>{{ subtitle }}</span>
              } @else {
                <span>{{ kindLabelKey(item.kind) | transloco }}</span>
              }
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
      gap: 0.75rem;
      margin: 0;
      padding: 0 0.25rem 0.25rem 0;
      list-style: none;
    }
    /*
     * Cada ítem como el lomo de una caja en la estantería: franja del color de su estado a
     * la izquierda y la fila entera como enlace. Al pasar por encima, se adelanta un poco.
     */
    .item-row {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem 1rem;
      padding: 0.5rem 1rem 0.75rem 2.25rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      transition: translate 180ms var(--gc-ease-pop);
    }
    .item-row::before {
      content: '';
      position: absolute;
      inset: 0 auto 0 0;
      width: 1.625rem;
      border-radius: calc(var(--gc-radius-panel) - 2px) 0 0 calc(var(--gc-radius-panel) - 2px);
      background: var(--tone);
      mask: url('/brush/spine.svg') left / 100% 100% no-repeat;
    }
    .item-row:hover,
    .item-row:focus-within {
      translate: -2px -2px;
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
      font-family: var(--gc-font-display);
      font-size: 1.25rem;
      font-weight: 800;
      letter-spacing: -0.01em;
      overflow-wrap: anywhere;
      color: inherit;
      text-decoration: none;
    }
    .item-row__title::after {
      content: '';
      position: absolute;
      inset: 0;
    }
    /* Al levantarse, el borde se saldría de debajo del ratón y el hover parpadearía. */
    .item-row:hover .item-row__title::after {
      inset: -5px;
    }
    .item-row__title:hover {
      text-decoration: underline;
      text-decoration-thickness: 2px;
    }
    .item-row__meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
      color: var(--p-text-muted-color);
      font-weight: 600;
    }
    .item-row__tags {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .grade-chip {
      padding: 0.25rem 0.75rem;
      border: 1.5px dashed var(--gc-ink);
      border-radius: 999px;
      font-size: 0.875rem;
      font-weight: 800;
      white-space: nowrap;
    }
  `,
})
export class ItemListComponent {
  readonly items = input.required<readonly ListedItem[]>();
  /** Ruta base de la ficha: la propia (`/collections`) o la pública (`/c`). */
  readonly linkBase = input('/collections');
  readonly kinds = input.required<readonly ItemKindDefinition[]>();
  /** Enseña lo que distingue a ítems del mismo nombre (expansión y número) en vez de la clase. */
  readonly subtitles = input(false);
  readonly platformNames = input.required<ReadonlyMap<string, string>>();

  protected readonly statusClass = statusToneClass;
  protected readonly spineClass = statusTone;

  protected kindLabelKey(kind: string): string {
    return this.kinds().find((k) => k.kind === kind)?.labelKey ?? kind;
  }
}
