import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { statusToneClass } from '../../../shared/ui/status-tone';
import type { CardFacts } from '../collection-view-model';

/** Los datos elegidos de un ítem, en su tarjeta o sobre su portada. */
@Component({
  selector: 'app-item-facts',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = facts();
    @if (f.setName) {
      <span>{{ f.setName }}</span>
    }
    @if (f.authors) {
      <span>{{ f.authors }}</span>
    }
    @if (f.platform) {
      <span>{{ f.platform }}</span>
    }
    @if (f.releaseYear) {
      <span>{{ f.releaseYear }}</span>
    }
    @if (f.edition) {
      <span>{{ f.edition }}</span>
    }
    @if (f.condition) {
      <span>{{ 'items.grades.' + f.condition | transloco }}</span>
    }
    @if (f.quantity) {
      <span>{{ 'items.list.quantity' | transloco: { count: f.quantity } }}</span>
    }
    @if (f.value) {
      <span class="value">{{ f.value }}</span>
    }
    @if (f.status) {
      <span [class]="statusClass(f.status)">{{ 'items.status.' + f.status | transloco }}</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.25rem;
      min-width: 0;
      font-size: 0.875rem;
      font-weight: 600;
      line-height: 1.3;
      overflow-wrap: anywhere;
    }
    .value {
      font-size: 1rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .tone-chip {
      margin-top: 0.25rem;
      padding-inline: 0.5rem;
      font-size: 0.8125rem;
      white-space: normal;
      overflow-wrap: normal;
    }
  `,
})
export class ItemFactsComponent {
  readonly facts = input.required<CardFacts>();
  protected readonly statusClass = statusToneClass;
}
