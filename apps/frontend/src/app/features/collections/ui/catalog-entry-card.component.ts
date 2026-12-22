import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { FieldDefinition, WorkDefinition } from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { injectActiveLang } from '../../../core/i18n/active-lang';
import type { CatalogEntry } from '../../../data-access/catalog/catalog-api.service';
import { providerName } from '../metadata-providers';
import { DEFAULT_COVER } from './item-cover.component';

interface Fact {
  readonly labelKey: string;
  /** Textos ya escritos o claves de las opciones del campo (`rarity`, `color`). */
  readonly text?: string;
  readonly keys?: readonly string[];
}

/**
 * Datos de la ficha compartida (portada, sinopsis, lanzamiento...) con la atribución a su
 * proveedor siempre visible y enlazada (ADR 028). La portada se sirve desde la CDN del
 * proveedor, nunca se copia.
 */
@Component({
  selector: 'app-catalog-entry-card',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let shown = entry();
    <section class="work panel gc-rise" aria-labelledby="work-title">
      @if (shown.coverUrl) {
        <img
          class="work__cover"
          [src]="shown.coverUrl"
          alt=""
          loading="lazy"
          width="132"
          [style.aspect-ratio]="cover().ratio"
          [style.object-fit]="cover().crop ? 'cover' : 'contain'"
        />
      }
      <div class="work__body">
        <h2 id="work-title" class="work__title">{{ titleKey() | transloco }}</h2>
        @if (facts().length > 0) {
          <dl class="work__facts">
            @for (fact of facts(); track fact.labelKey) {
              <div>
                <dt>{{ fact.labelKey | transloco }}</dt>
                <dd>
                  @for (key of fact.keys ?? []; track key; let last = $last) {
                    {{ key | transloco }}{{ last ? '' : ', ' }}
                  } @empty {
                    {{ fact.text }}
                  }
                </dd>
              </div>
            }
          </dl>
        }
        @if (shown.summary) {
          <p class="work__summary">{{ shown.summary }}</p>
        }
        <p class="work__attribution">
          @for (source of shown.sources; track source.provider; let last = $last) {
            @if (source.url) {
              <a [href]="source.url" target="_blank" rel="noopener noreferrer">{{
                'items.catalog.attribution' | transloco: { provider: nameOf(source.provider) }
              }}</a>
            } @else {
              {{ 'items.catalog.attribution' | transloco: { provider: nameOf(source.provider) } }}
            }
            {{ last ? '' : ' · ' }}
          }
          @if (updated(); as date) {
            <span class="work__updated">{{
              'items.catalog.updated' | transloco: { date: date }
            }}</span>
          }
        </p>
      </div>
    </section>
  `,
  styles: `
    .work {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 1.25rem;
      align-items: start;
    }
    .work__cover {
      width: 8.25rem;
      height: auto;
      border-radius: 12px;
      border: var(--gc-outline);
      box-shadow: var(--gc-shadow-pop);
      transform: rotate(-2deg);
    }
    .work__body {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-width: 0;
    }
    .work__title {
      margin: 0;
      font-size: 1.25rem;
    }
    .work__facts {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.5rem;
      margin: 0;
    }
    .work__facts dt {
      font-size: 0.8125rem;
      color: var(--p-text-muted-color);
    }
    .work__facts dd {
      margin: 0;
      font-weight: 600;
    }
    .work__summary {
      margin: 0;
      display: -webkit-box;
      -webkit-line-clamp: 5;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .work__attribution {
      margin: 0;
      font-size: 0.875rem;
      color: var(--p-text-muted-color);
    }
    .work__updated::before {
      content: ' · ';
    }
    @media (max-width: 599px) {
      .work {
        grid-template-columns: minmax(0, 1fr);
      }
      .work__cover {
        width: 6.5rem;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .work__cover {
        transform: none;
      }
    }
  `,
})
export class CatalogEntryCardComponent {
  readonly entry = input.required<CatalogEntry>();
  readonly typeId = input.required<string>();
  /** Definición de la obra del tipo: qué datos se enseñan y con qué etiqueta. */
  readonly work = input<WorkDefinition | null>(null);

  protected readonly cover = computed(() => this.work()?.cover ?? DEFAULT_COVER);

  private readonly lang = injectActiveLang();
  protected readonly nameOf = providerName;
  /** «Sobre el juego», «Sobre la película»... */
  protected readonly titleKey = computed(() => `collectionTypes.${this.typeId()}.about`);

  /** La fecha, común a todos los tipos, y los datos propios en el orden de la definición. */
  protected readonly facts = computed<Fact[]>(() => {
    const { releaseDate, facts } = this.entry();
    const common: Fact[] = releaseDate
      ? [
          {
            labelKey: 'items.catalog.releaseDate',
            text: new Intl.DateTimeFormat(this.lang(), {
              dateStyle: 'long',
              timeZone: 'UTC',
            }).format(new Date(`${releaseDate}T00:00:00Z`)),
          },
        ]
      : [];
    const own = (this.work()?.facts ?? []).flatMap((field): Fact[] => {
      if (field.options) {
        const keys = [facts[field.key]].flat().flatMap((value) => {
          const option = field.options?.find((o) => o.value === value);
          return option ? [option.labelKey] : [];
        });
        return keys.length > 0 ? [{ labelKey: field.labelKey, keys }] : [];
      }
      const text = this.textOf(field, facts[field.key]);
      return text === '' ? [] : [{ labelKey: field.labelKey, text }];
    });
    return [...common, ...own];
  });

  private textOf(field: FieldDefinition, value: unknown): string {
    if (Array.isArray(value)) {
      return new Intl.ListFormat(this.lang(), { type: 'conjunction' }).format(value.map(String));
    }
    if (typeof value === 'number') {
      if (field.numberFormat === 'year') return String(value);
      return new Intl.NumberFormat(
        this.lang(),
        field.numberFormat === 'minutes'
          ? { style: 'unit', unit: 'minute', unitDisplay: 'long' }
          : {},
      ).format(value);
    }
    return typeof value === 'string' ? value : '';
  }

  protected readonly updated = computed(() => {
    const fetchedAt = this.entry().fetchedAt;
    return fetchedAt
      ? new Intl.DateTimeFormat(this.lang(), { dateStyle: 'medium' }).format(new Date(fetchedAt))
      : null;
  });
}
