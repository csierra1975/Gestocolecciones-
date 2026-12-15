import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { DetailSection } from '../format/display-value';

/** Secciones de una ficha (campos y valores), las mismas en la vista propia y en la pública. */
@Component({
  selector: 'app-detail-sections',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (section of sections(); track section.titleKey) {
      <section class="detail-section panel gc-rise" [style.--i]="$index + 1">
        <h2 class="detail-section__title">{{ section.titleKey | transloco }}</h2>
        @if (section.rows.length === 0) {
          <p class="detail-empty">{{ 'items.detail.nothing' | transloco }}</p>
        } @else {
          <dl class="detail-list">
            @for (row of section.rows; track $index) {
              <dt>{{ row.literal ? row.labelKey : (row.labelKey | transloco) }}</dt>
              <dd>
                @if (row.value.keys; as keys) {
                  @for (key of keys; track $index; let last = $last) {
                    {{ key | transloco }}{{ last ? '' : ', ' }}
                  }
                } @else if (row.value.href; as href) {
                  <a [href]="href" rel="noopener noreferrer" target="_blank">{{ href }}</a>
                } @else {
                  {{ row.value.text }}
                }
              </dd>
            }
          </dl>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .detail-section__title {
      margin: 0 0 1rem;
      font-size: 1.25rem;
    }
    .detail-list {
      display: grid;
      grid-template-columns: minmax(8rem, max-content) minmax(0, 1fr);
      gap: 0.5rem 1.5rem;
      margin: 0;
    }
    .detail-list dt {
      color: var(--p-text-muted-color);
    }
    .detail-list dd {
      margin: 0;
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
    .detail-empty {
      margin: 0;
      color: var(--p-text-muted-color);
    }
  `,
})
export class DetailSectionsComponent {
  readonly sections = input.required<readonly DetailSection[]>();
}
