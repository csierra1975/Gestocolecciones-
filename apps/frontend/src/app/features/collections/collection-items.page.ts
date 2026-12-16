import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import { AppraisalApi } from '../../data-access/appraisal/appraisal-api.service';
import type { ItemQuery } from '../../data-access/collections/collections-api.service';
import { toneClass, toneFor } from '../../shared/ui/tone';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { CollectionItemsStore } from './collection-items.store';
import { errorKey, isNotFound } from './feedback';
import { customFieldDefinitions } from './item-form-model';
import { ItemFiltersComponent } from './ui/item-filters.component';
import { ItemListComponent } from '../../shared/ui/item-list.component';

/** Una colección y sus ítems, con filtros y paginación por cursor («Cargar más»). */
@Component({
  selector: 'app-collection-items-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    LoadErrorComponent,
    ItemFiltersComponent,
    ItemListComponent,
  ],
  providers: [CollectionItemsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      @switch (store.status()) {
        @case ('loading') {
          <div class="list-skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
            <p-skeleton width="50%" height="2rem" />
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
          <a routerLink="/collections">{{ 'collections.backToList' | transloco }}</a>
        }
        @case ('ready') {
          @if (store.collection(); as collection) {
            <nav [attr.aria-label]="'common.breadcrumb' | transloco">
              <a class="back-link" routerLink="/collections">{{
                'collections.backToList' | transloco
              }}</a>
            </nav>
            <header [class]="'page-header tone-hero gc-rise ' + toneOf(collection.id)">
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
                    <a [routerLink]="['/c', collection.id]">{{
                      'collections.visibility.viewPublic' | transloco
                    }}</a>
                  </p>
                }
              </div>
              <div class="page-actions">
                <a
                  pButton
                  [text]="true"
                  severity="contrast"
                  [routerLink]="['/collections', collection.id, 'edit']"
                  >{{ 'collections.items.editCollection' | transloco }}</a
                >
                <a
                  pButton
                  [text]="true"
                  severity="contrast"
                  [routerLink]="['/collections', collection.id, 'import']"
                  >{{ 'collections.items.import' | transloco }}</a
                >
                <a
                  pButton
                  [text]="true"
                  severity="contrast"
                  [routerLink]="['/collections', collection.id, 'export']"
                  >{{ 'collections.items.export' | transloco }}</a
                >
                <p-button
                  [text]="true"
                  severity="contrast"
                  [label]="'collections.items.report' | transloco"
                  [loading]="reporting()"
                  (onClick)="downloadReport()"
                />
                <a
                  pButton
                  [text]="true"
                  severity="contrast"
                  [routerLink]="['/collections', collection.id, 'stats']"
                  >{{ 'collections.items.stats' | transloco }}</a
                >
                <a
                  pButton
                  [text]="true"
                  severity="contrast"
                  [routerLink]="['/collections', collection.id, 'fields']"
                  >{{ 'collections.items.customFields' | transloco }}</a
                >
                <a pButton [routerLink]="['/collections', collection.id, 'items', 'new']">{{
                  'collections.items.addItem' | transloco
                }}</a>
                @if (reportFailed()) {
                  <p-message severity="error" role="alert">{{
                    'collections.items.reportFailed' | transloco
                  }}</p-message>
                }
              </div>
            </header>

            <app-item-filters
              class="panel"
              [kinds]="store.type()?.kinds ?? []"
              [customFields]="customFields()"
              [platforms]="store.platforms()"
              [query]="store.query()"
              (queryChange)="search($event)"
            />

            <div class="visually-hidden" aria-live="polite">
              @if (store.itemsStatus() === 'ready') {
                {{ 'collections.items.count' | transloco: { count: store.items().length } }}
              }
            </div>

            @switch (store.itemsStatus()) {
              @case ('loading') {
                <div
                  class="list-skeleton"
                  role="status"
                  [attr.aria-label]="'common.loading' | transloco"
                >
                  <p-skeleton height="3rem" />
                  <p-skeleton height="3rem" />
                  <p-skeleton height="3rem" />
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
                        [label]="'items.filters.clear' | transloco"
                        [outlined]="true"
                        (onClick)="search({})"
                      />
                    } @else {
                      <p>{{ 'collections.items.empty' | transloco }}</p>
                      <a pButton [routerLink]="['/collections', collection.id, 'items', 'new']">{{
                        'collections.items.addFirst' | transloco
                      }}</a>
                    }
                  </div>
                } @else {
                  <app-item-list
                    [items]="store.items()"
                    [kinds]="store.type()?.kinds ?? []"
                    [platformNames]="store.platformNames()"
                  />
                  @if (store.errorCode(); as code) {
                    <p-message severity="error">{{ errorKey(code) | transloco }}</p-message>
                  }
                  @if (store.hasMore()) {
                    <p-button
                      class="load-more"
                      [label]="'collections.items.loadMore' | transloco"
                      [outlined]="true"
                      [loading]="store.loadingMore()"
                      (onClick)="store.loadMore()"
                    />
                  }
                }
              }
            }
          }
        }
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: 72rem;
      margin-inline: auto;
    }
    .page-header__text {
      min-width: 0;
    }
    .page-description {
      margin: 0.5rem 0 0;
      overflow-wrap: break-word;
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
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .share a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
    .page-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .back-link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
    .list-skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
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
  protected readonly reporting = signal(false);
  protected readonly reportFailed = signal(false);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    void this.store.load(this.collectionId());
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

  protected search(query: ItemQuery): void {
    void this.store.search(query);
  }
}
