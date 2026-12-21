import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { injectActiveLang } from '../../../core/i18n/active-lang';
import type { CatalogEntry } from '../../../data-access/catalog/catalog-api.service';
import { providerName } from '../game-search.store';

interface Fact {
  readonly labelKey: string;
  readonly text: string;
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
    @let work = entry();
    <section class="work panel gc-rise" aria-labelledby="work-title">
      @if (work.coverUrl) {
        <img
          class="work__cover"
          [src]="work.coverUrl"
          alt=""
          loading="lazy"
          width="132"
          height="176"
        />
      }
      <div class="work__body">
        <h2 id="work-title" class="work__title">{{ titleKey() | transloco }}</h2>
        @if (facts().length > 0) {
          <dl class="work__facts">
            @for (fact of facts(); track fact.labelKey) {
              <div>
                <dt>{{ fact.labelKey | transloco }}</dt>
                <dd>{{ fact.text }}</dd>
              </div>
            }
          </dl>
        }
        @if (work.summary) {
          <p class="work__summary">{{ work.summary }}</p>
        }
        <p class="work__attribution">
          @for (source of work.sources; track source.provider; let last = $last) {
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
      aspect-ratio: 3 / 4;
      object-fit: cover;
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

  private readonly lang = injectActiveLang();
  protected readonly nameOf = providerName;
  /** «Sobre el juego» o «Sobre la película», según la clase de la obra. */
  protected readonly titleKey = computed(() =>
    this.entry().kind === 'movie' ? 'items.catalog.movieTitle' : 'items.catalog.title',
  );

  protected readonly facts = computed<Fact[]>(() => {
    const work = this.entry();
    const list = (values: readonly string[]): string =>
      new Intl.ListFormat(this.lang(), { type: 'conjunction' }).format(values);
    const facts: Fact[] = [];
    if (work.releaseDate) {
      facts.push({
        labelKey: 'items.catalog.releaseDate',
        text: new Intl.DateTimeFormat(this.lang(), { dateStyle: 'long', timeZone: 'UTC' }).format(
          new Date(`${work.releaseDate}T00:00:00Z`),
        ),
      });
    }
    if (work.originalTitle) {
      facts.push({ labelKey: 'items.catalog.originalTitle', text: work.originalTitle });
    }
    if (work.runtimeMinutes) {
      facts.push({
        labelKey: 'items.catalog.runtime',
        text: new Intl.NumberFormat(this.lang(), {
          style: 'unit',
          unit: 'minute',
          unitDisplay: 'long',
        }).format(work.runtimeMinutes),
      });
    }
    if (work.directors.length > 0) {
      facts.push({ labelKey: 'items.catalog.directors', text: list(work.directors) });
    }
    if (work.cast.length > 0) {
      facts.push({ labelKey: 'items.catalog.cast', text: list(work.cast) });
    }
    if (work.developers.length > 0) {
      facts.push({ labelKey: 'items.catalog.developers', text: list(work.developers) });
    }
    if (work.publishers.length > 0) {
      facts.push({ labelKey: 'items.catalog.publishers', text: list(work.publishers) });
    }
    if (work.genres.length > 0) {
      facts.push({ labelKey: 'items.catalog.genres', text: list(work.genres) });
    }
    return facts;
  });

  protected readonly updated = computed(() => {
    const fetchedAt = this.entry().fetchedAt;
    return fetchedAt
      ? new Intl.DateTimeFormat(this.lang(), { dateStyle: 'medium' }).format(new Date(fetchedAt))
      : null;
  });
}
