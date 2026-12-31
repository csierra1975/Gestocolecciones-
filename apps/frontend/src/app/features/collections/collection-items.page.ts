import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { Router, RouterLink, type Navigation } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import { AppraisalApi } from '../../data-access/appraisal/appraisal-api.service';
import { injectActiveLang } from '../../core/i18n/active-lang';
import type { ItemQuery } from '../../data-access/collections/collections-api.service';
import { toneClass, toneFor } from '../../shared/ui/tone';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { CollectionItemsStore } from './collection-items.store';
import {
  arrangementOf,
  creditsOf,
  DEFAULT_CARD_FIELDS,
  groupLabel,
  offeredBy,
  type CardField,
  type CollectionView,
  type ItemArrangement,
} from './collection-view-model';
import { CollectionViewPreferencesService } from './collection-view.preferences';
import { errorKey, isNotFound } from './feedback';
import { providerName } from './metadata-providers';
import { customFieldDefinitions } from './item-form-model';
import { CollectionViewBarComponent } from './ui/collection-view-bar.component';
import { DEFAULT_COVER } from './ui/item-cover.component';
import { ItemCardsComponent } from './ui/item-cards.component';
import { ItemCoversComponent } from './ui/item-covers.component';
import { ItemFiltersComponent } from './ui/item-filters.component';
import { ItemListComponent } from '../../shared/ui/item-list.component';
import { ShareButtonComponent } from '../../shared/ui/share-button.component';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

/** Una colección y sus ítems, con filtros y paginación por cursor («Cargar más»). */
@Component({
  selector: 'app-collection-items-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    ConfirmDialogModule,
    MessageModule,
    SkeletonModule,
    LoadErrorComponent,
    ItemFiltersComponent,
    CollectionViewBarComponent,
    ItemCardsComponent,
    ItemCoversComponent,
    ItemListComponent,
    ShareButtonComponent,
    BackLinkComponent,
  ],
  providers: [CollectionItemsStore, ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <nav [attr.aria-label]="'common.breadcrumb' | transloco">
        <app-back-link link="/collections" [label]="'collections.backToList' | transloco" />
      </nav>
      @switch (store.status()) {
        @case ('loading') {
          <div class="list-skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
            @if (openingName) {
              <!-- Se llega desde su tarjeta: la cabecera ya tiene nombre y color. -->
              <div [class]="'page-header page-header--opening tone-hero ' + toneOf(collectionId())">
                <p class="opening-title">{{ openingName }}</p>
              </div>
            } @else {
              <p-skeleton width="50%" height="2rem" />
            }
            <p-skeleton height="3rem" />
            <p-skeleton height="3rem" />
          </div>
        }
        @case ('error') {
          <app-load-error
            [messageKey]="errorKey(store.errorCode() ?? '')"
            [retryable]="!isNotFound(store.errorCode())"
            (retry)="load()"
          />
        }
        @case ('ready') {
          @if (store.collection(); as collection) {
            <header
              [class]="'page-header tone-hero ' + toneOf(collection.id)"
              [class.gc-rise]="!openingName"
            >
              <div class="page-header__text">
                <h1 class="page-title">{{ collection.name }}</h1>
                @if (collection.description) {
                  <p class="page-description">{{ collection.description }}</p>
                }
                @if (collection.visibility !== 'private') {
                  <p class="share">
                    <span class="share__badge">{{
                      'collections.visibility.' + collection.visibility | transloco
                    }}</span>
                    <a
                      pButton
                      severity="contrast"
                      [outlined]="true"
                      [routerLink]="['/c', collection.shareId]"
                      ><i class="pi pi-eye" aria-hidden="true"></i
                      >{{ 'collections.visibility.viewPublic' | transloco }}</a
                    >
                  </p>
                  @if (collection.visibility === 'unlisted') {
                    <div class="share">
                      <app-share-button
                        [path]="'/c/' + collection.shareId"
                        [title]="collection.name"
                      />
                      <p-button
                        icon="pi pi-refresh"
                        [outlined]="true"
                        severity="contrast"
                        [label]="'collections.shareLink.renew' | transloco"
                        [loading]="store.renewingLink()"
                        (onClick)="confirmRenewLink()"
                      />
                    </div>
                  }
                  <div class="share-status" aria-live="polite">
                    @if (store.linkRenewed()) {
                      <p-message severity="success">{{
                        'collections.shareLink.renewed' | transloco
                      }}</p-message>
                    } @else if (store.linkErrorCode(); as code) {
                      <p-message severity="error">{{ errorKey(code) | transloco }}</p-message>
                    }
                  </div>
                }
              </div>
              <div class="page-actions">
                <a pButton [routerLink]="['/collections', collection.id, 'items', 'new']"
                  ><i class="pi pi-plus" aria-hidden="true"></i
                  >{{ 'collections.items.addItem' | transloco }}</a
                >
                <a
                  pButton
                  [outlined]="true"
                  severity="contrast"
                  [routerLink]="['/collections', collection.id, 'edit']"
                  ><i class="pi pi-pencil" aria-hidden="true"></i
                  >{{ 'collections.items.editCollection' | transloco }}</a
                >
                <a
                  pButton
                  [outlined]="true"
                  severity="contrast"
                  [routerLink]="['/collections', collection.id, 'stats']"
                  ><i class="pi pi-chart-bar" aria-hidden="true"></i
                  >{{ 'collections.items.stats' | transloco }}</a
                >
                <button
                  pButton
                  type="button"
                  class="page-actions__toggle"
                  severity="contrast"
                  [outlined]="true"
                  [attr.aria-expanded]="moreActions()"
                  (click)="moreActions.set(!moreActions())"
                >
                  <i class="pi pi-ellipsis-h" aria-hidden="true"></i>
                  {{ 'collections.items.more' | transloco }}
                </button>
                <div class="page-actions__more" [class.page-actions__more--open]="moreActions()">
                  <a
                    pButton
                    [outlined]="true"
                    severity="contrast"
                    [routerLink]="['/collections', collection.id, 'import']"
                    ><i class="pi pi-upload" aria-hidden="true"></i
                    >{{ 'collections.items.import' | transloco }}</a
                  >
                  <a
                    pButton
                    [outlined]="true"
                    severity="contrast"
                    [routerLink]="['/collections', collection.id, 'export']"
                    ><i class="pi pi-download" aria-hidden="true"></i
                    >{{ 'collections.items.export' | transloco }}</a
                  >
                  <p-button
                    icon="pi pi-file-pdf"
                    [outlined]="true"
                    severity="contrast"
                    [label]="'collections.items.report' | transloco"
                    [loading]="reporting()"
                    (onClick)="downloadReport()"
                  />
                  <a
                    pButton
                    [outlined]="true"
                    severity="contrast"
                    [routerLink]="['/collections', collection.id, 'fields']"
                    ><i class="pi pi-sliders-h" aria-hidden="true"></i
                    >{{ 'collections.items.customFields' | transloco }}</a
                  >
                </div>
                @if (reportFailed()) {
                  <p-message severity="error" role="alert">{{
                    'collections.items.reportFailed' | transloco
                  }}</p-message>
                }
              </div>
            </header>

            <div class="panel controls">
              <app-item-filters
                [kinds]="store.type()?.kinds ?? []"
                [customFields]="customFields()"
                [platforms]="store.traits().platforms ? store.platforms() : []"
                [query]="store.query()"
                (queryChange)="search($event)"
              />

              <app-collection-view-bar
                [view]="view()"
                [fields]="fields()"
                [arrangement]="store.query()"
                [traits]="store.traits()"
                (viewChange)="changeView($event)"
                (fieldsChange)="changeFields($event)"
                (arrangementChange)="arrange($event)"
              />
            </div>

            <div class="visually-hidden" aria-live="polite">
              @if (store.itemsStatus() === 'ready' && !store.refreshing()) {
                {{ 'collections.items.count' | transloco: { count: store.items().length } }}
              }
            </div>

            @switch (store.itemsStatus()) {
              @case ('loading') {
                <div
                  [class]="view() === 'list' ? 'list-skeleton' : 'cover-skeleton'"
                  role="status"
                  [attr.aria-label]="'common.loading' | transloco"
                >
                  @for (
                    placeholder of view() === 'list' ? [1, 2, 3] : [1, 2, 3, 4, 5, 6];
                    track $index
                  ) {
                    <p-skeleton [height]="view() === 'list' ? '3rem' : '14rem'" />
                  }
                </div>
              }
              @case ('error') {
                <app-load-error
                  [messageKey]="errorKey(store.errorCode() ?? '')"
                  (retry)="store.reloadItems()"
                />
              }
              @case ('ready') {
                @if (store.isEmpty()) {
                  <div class="empty-state panel">
                    @if (store.filtered()) {
                      <p>{{ 'collections.items.noResults' | transloco }}</p>
                      <p-button
                        icon="pi pi-filter-slash"
                        [label]="'items.filters.clear' | transloco"
                        [outlined]="true"
                        (onClick)="clearFilters()"
                      />
                    } @else {
                      <p>{{ 'collections.items.empty' | transloco }}</p>
                      <a pButton [routerLink]="['/collections', collection.id, 'items', 'new']"
                        ><i class="pi pi-plus" aria-hidden="true"></i
                        >{{ 'collections.items.addFirst' | transloco }}</a
                      >
                    }
                  </div>
                } @else {
                  @for (section of sections(); track section.key) {
                    <section
                      class="group gc-refreshable"
                      [class.gc-still]="store.refreshed()"
                      [attr.aria-busy]="store.refreshing()"
                      [attr.aria-labelledby]="section.headingId"
                    >
                      @if (section.label; as label) {
                        <h2 class="group__title" [id]="section.headingId">
                          {{
                            'key' in label
                              ? (label.key | transloco: label.params ?? {})
                              : label.text
                          }}
                          <span class="group__count">{{
                            'items.groups.count' | transloco: { count: section.count }
                          }}</span>
                        </h2>
                      }
                      @switch (view()) {
                        @case ('list') {
                          <app-item-list
                            [items]="section.items"
                            [kinds]="store.type()?.kinds ?? []"
                            [platformNames]="store.platformNames()"
                            [subtitles]="showsSubtitles()"
                          />
                        }
                        @case ('cards') {
                          <app-item-cards
                            [items]="section.items"
                            [fields]="shownFields()"
                            [platformNames]="store.platformNames()"
                            [cover]="cover()"
                            [locale]="lang()"
                          />
                        }
                        @case ('covers') {
                          <app-item-covers
                            [items]="section.items"
                            [fields]="shownFields()"
                            [platformNames]="store.platformNames()"
                            [cover]="cover()"
                            [locale]="lang()"
                          />
                        }
                      }
                    </section>
                  }
                  @if (store.errorCode(); as code) {
                    <p-message severity="error">{{ errorKey(code) | transloco }}</p-message>
                  }
                  @if (store.hasMore()) {
                    <p-button
                      icon="pi pi-chevron-down"
                      class="load-more"
                      [label]="'collections.items.loadMore' | transloco"
                      [outlined]="true"
                      [loading]="store.loadingMore()"
                      (onClick)="store.loadMore()"
                    />
                  }
                  @if (credits().length > 0) {
                    <p class="credits">
                      @for (credit of credits(); track credit.provider) {
                        @if (credit.url) {
                          <a [href]="credit.url" target="_blank" rel="noopener noreferrer">{{
                            'items.catalog.attribution'
                              | transloco: { provider: providerName(credit.provider) }
                          }}</a>
                        } @else {
                          <span>{{
                            'items.catalog.attribution'
                              | transloco: { provider: providerName(credit.provider) }
                          }}</span>
                        }
                      }
                    </p>
                  }
                }
              }
            }
          }
        }
      }
    </section>
    <p-confirmdialog />
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: var(--gc-page-wide);
      margin-inline: auto;
    }
    .page-header__text {
      min-width: 0;
    }
    .page-description {
      margin: 0.5rem 0 0;
      overflow-wrap: break-word;
    }
    .page-header {
      view-transition-name: gc-collection;
    }
    /* Reserva el sitio de la cabecera completa mientras llega la colección. */
    .page-header--opening {
      min-height: 11rem;
      align-items: flex-start;
    }
    .opening-title {
      margin: 0;
      font-family: var(--gc-font-display);
      font-size: clamp(2rem, 5vw, 2.75rem);
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1.1;
    }
    .controls app-collection-view-bar {
      margin-top: 1.25rem;
      padding-top: 1.25rem;
      border-top: 2px dashed var(--gc-ink-soft);
    }
    .page-actions__more {
      display: contents;
    }
    .page-actions__toggle {
      display: none;
    }
    @media (max-width: 599px) {
      .page-actions__toggle {
        display: inline-flex;
      }
      .page-actions__more {
        display: none;
      }
      .page-actions__more--open {
        display: contents;
      }
    }
    .share {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      margin: 0.75rem 0 0;
    }
    .share__badge {
      padding: 0.125rem 0.625rem;
      border-radius: 999px;
      background: var(--tone-tint);
      color: var(--gc-ink);
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .share a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
    .share-status:not(:empty) {
      margin-top: 0.75rem;
    }
    .page-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .list-skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .cover-skeleton {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr));
      gap: 1rem;
    }
    .group__title {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.25rem 0.75rem;
      margin: 0 0 1rem;
      font-size: 1.5rem;
      overflow-wrap: anywhere;
    }
    .group__count {
      color: var(--p-text-muted-color);
      font-family: var(--gc-font-body);
      font-size: 1rem;
      font-weight: 700;
      letter-spacing: 0;
    }
    .credits {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1.5rem;
      margin: 0;
      font-size: 0.875rem;
    }
    .credits > * {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
    .empty-state p {
      margin: 0;
    }
    .load-more {
      align-self: center;
    }
    app-item-filters {
      display: block;
    }
  `,
})
export class CollectionItemsPage implements OnInit {
  readonly collectionId = input.required<string>();

  protected readonly store = inject(CollectionItemsStore);
  protected readonly customFields = computed(() => customFieldDefinitions(this.store.collection()));
  protected readonly errorKey = errorKey;
  protected readonly toneOf = (id: string): string => toneClass(toneFor(id));
  protected readonly isNotFound = isNotFound;
  private readonly appraisal = inject(AppraisalApi);
  private readonly transloco = inject(TranslocoService);
  private readonly confirmation = inject(ConfirmationService);
  protected readonly reporting = signal(false);
  protected readonly reportFailed = signal(false);
  /** En el móvil, las acciones menos usadas van detrás de «Más». */
  protected readonly moreActions = signal(false);
  /** Nombre que trae la navegación desde la tarjeta, para la cabecera mientras se carga. */
  protected readonly openingName = openingNameOf(inject(Router).currentNavigation());

  private readonly preferences = inject(CollectionViewPreferencesService);
  private readonly remembered = this.preferences.read();
  protected readonly lang = injectActiveLang();
  protected readonly providerName = providerName;
  protected readonly view = signal<CollectionView>(
    this.remembered.view ?? (this.preferences.isCompact() ? 'cards' : 'list'),
  );
  protected readonly fields = signal<readonly CardField[]>(
    this.remembered.fields ?? DEFAULT_CARD_FIELDS,
  );

  protected readonly sections = computed(() => {
    const groupBy = this.store.listedQuery().group;
    const context = {
      locale: this.lang(),
      currency: this.store.collection()?.currency ?? 'EUR',
      platformNames: this.store.platformNames(),
    };
    return this.store.sections().map(({ group, items }, i) => ({
      key: group?.key ?? '',
      headingId: group ? `group-${String(i)}` : null,
      label: group && groupBy ? groupLabel(groupBy, group.key, context) : null,
      count: group?.count ?? items.length,
      items,
    }));
  });

  /** Los datos elegidos que tiene este tipo: la elección vale para todas las colecciones. */
  protected readonly shownFields = computed(() =>
    this.fields().filter(offeredBy(this.store.traits())),
  );
  /** Si la lista dice junto al título la expansión de la carta o el autor del libro. */
  protected readonly showsSubtitles = computed(() => this.store.traits().groupings.length > 0);

  /** Proporción de las portadas del tipo; las cajas de juego si no la dice. */
  protected readonly cover = computed(() => this.store.type()?.work?.cover ?? DEFAULT_COVER);

  /** La lista solo enseña datos del proveedor si agrupa por el año o dice la expansión o el autor. */
  protected readonly credits = computed(() =>
    this.view() === 'list' &&
    this.store.listedQuery().group !== 'releaseYear' &&
    !this.showsSubtitles()
      ? []
      : creditsOf(this.store.items()),
  );

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    void this.store.load(this.collectionId(), arrangementOf(this.preferences.read()));
  }

  protected confirmRenewLink(): void {
    this.confirmation.confirm({
      header: this.transloco.translate('collections.shareLink.title'),
      message: this.transloco.translate('collections.shareLink.message'),
      acceptLabel: this.transloco.translate('collections.shareLink.renew'),
      rejectLabel: this.transloco.translate('common.cancel'),
      rejectButtonProps: { outlined: true },
      accept: () => void this.store.renewShareLink(),
    });
  }

  /** Descarga el informe en PDF en el idioma de la interfaz. */
  protected async downloadReport(): Promise<void> {
    this.reporting.set(true);
    this.reportFailed.set(false);
    try {
      const lang = this.transloco.getActiveLang() === 'en' ? 'en' : 'es';
      const blob = await firstValueFrom(this.appraisal.file(this.collectionId(), lang));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `informe-${this.collectionId()}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      this.reportFailed.set(true);
    } finally {
      this.reporting.set(false);
    }
  }

  protected changeView(view: CollectionView): void {
    this.view.set(view);
    this.preferences.save({ view });
  }

  protected changeFields(fields: CardField[]): void {
    this.fields.set(fields);
    this.preferences.save({ fields });
  }

  protected arrange({ sort, order, group }: ItemArrangement): void {
    this.preferences.save({ sort, order, group });
    this.search({ ...this.store.query(), sort, order, group });
  }

  /** Quita los filtros, pero no el orden ni el grupo. */
  protected clearFilters(): void {
    this.search(arrangementOf(this.store.query()));
  }

  protected search(query: ItemQuery): void {
    void this.store.search(query);
  }
}

function openingNameOf(navigation: Navigation | null): string | null {
  // Al volver por el historial, el nombre guardado puede haber cambiado.
  if (navigation?.trigger === 'popstate') return null;
  const name: unknown = navigation?.extras.state?.['name'];
  return typeof name === 'string' ? name : null;
}
