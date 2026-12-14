import { ChangeDetectionStrategy, Component, inject, type OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import type { Collection } from '../../data-access/api/generated/models/collection';
import { toneClass, toneFor } from '../../shared/ui/tone';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { CollectionsListStore } from './collections-list.store';
import { errorKey } from './feedback';

/** Mis colecciones: lista, alta, edición y borrado. */
@Component({
  selector: 'app-collections-list-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    ConfirmDialogModule,
    MessageModule,
    SkeletonModule,
    LoadErrorComponent,
  ],
  providers: [CollectionsListStore, ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-header">
        <h1 class="page-title">{{ 'collections.list.title' | transloco }}</h1>
        @if (store.status() === 'ready' && !store.isEmpty()) {
          <a pButton routerLink="/collections/new">{{ 'collections.list.create' | transloco }}</a>
        }
      </header>

      <div aria-live="polite">
        @if (store.deleteErrorCode(); as code) {
          <p-message severity="error">{{ errorKey(code) | transloco }}</p-message>
        }
      </div>

      @switch (store.status()) {
        @case ('loading') {
          <ul
            class="collection-grid"
            role="status"
            [attr.aria-label]="'collections.list.loading' | transloco"
          >
            @for (placeholder of [1, 2, 3]; track placeholder) {
              <li class="collection-card collection-card--placeholder">
                <p-skeleton width="60%" height="1.5rem" />
                <p-skeleton width="40%" height="1rem" />
              </li>
            }
          </ul>
        }
        @case ('error') {
          <app-load-error [messageKey]="errorKey(store.errorCode() ?? '')" (retry)="store.load()" />
        }
        @case ('ready') {
          @if (store.isEmpty()) {
            <div class="empty-state panel">
              <p>{{ 'collections.list.empty' | transloco }}</p>
              <a pButton routerLink="/collections/new">{{
                'collections.list.createFirst' | transloco
              }}</a>
            </div>
          } @else {
            <ul class="collection-grid">
              @for (collection of store.collections(); track collection.id) {
                <li [class]="'collection-card ' + toneOf(collection.id)">
                  <div class="collection-card__head">
                    <span class="collection-card__monogram" aria-hidden="true">{{
                      collection.name.charAt(0)
                    }}</span>
                    <span class="collection-card__type">
                      {{ 'collectionTypes.' + collection.typeId + '.label' | transloco }}
                    </span>
                  </div>
                  <h2 class="collection-card__title">
                    <a [routerLink]="['/collections', collection.id]">{{ collection.name }}</a>
                  </h2>
                  @if (collection.description) {
                    <p class="collection-card__description">{{ collection.description }}</p>
                  }
                  <div class="collection-card__actions">
                    <a
                      pButton
                      [text]="true"
                      [routerLink]="['/collections', collection.id, 'edit']"
                      [attr.aria-label]="
                        'collections.list.editNamed' | transloco: { name: collection.name }
                      "
                      >{{ 'common.edit' | transloco }}</a
                    >
                    <p-button
                      [label]="'common.delete' | transloco"
                      severity="secondary"
                      [text]="true"
                      [ariaLabel]="
                        'collections.list.deleteNamed' | transloco: { name: collection.name }
                      "
                      (onClick)="confirmDelete(collection)"
                    />
                  </div>
                </li>
              }
            </ul>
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
      max-width: 72rem;
      margin-inline: auto;
    }
    .page-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
    }
    .page-title {
      margin: 0;
      font-size: 2rem;
    }
    .collection-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .collection-card {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-width: 0;
      padding: 1.25rem 1.25rem 0.75rem;
      border-radius: var(--gc-radius-card);
      background: var(--tone-bg);
      color: var(--tone-fg);
      transition: transform 150ms ease-out;
    }
    .collection-card:hover {
      transform: translateY(-2px);
    }
    .collection-card__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .collection-card__monogram {
      display: inline-grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border: 3px solid var(--tone-accent);
      border-radius: 999px;
      background: var(--p-content-background);
      font-size: 1.25rem;
      font-weight: 800;
      text-transform: uppercase;
    }
    .collection-card__type {
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      background: color-mix(in srgb, var(--p-content-background) 65%, transparent);
      font-size: 0.875rem;
      font-weight: 700;
    }
    .collection-card__title {
      margin: 0.25rem 0 0;
      font-size: 1.375rem;
      overflow-wrap: break-word;
    }
    .collection-card__title a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      text-decoration: none;
    }
    .collection-card__title a:hover {
      text-decoration: underline;
    }
    .collection-card__description {
      margin: 0;
      overflow-wrap: break-word;
    }
    .collection-card__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      margin-top: auto;
      padding-top: 0.5rem;
    }
    .collection-card--placeholder {
      background: var(--p-content-background);
    }
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
    .empty-state p {
      margin: 0;
      font-size: 1.125rem;
    }
    @media (prefers-reduced-motion: reduce) {
      .collection-card:hover {
        transform: none;
      }
    }
  `,
})
export class CollectionsListPage implements OnInit {
  protected readonly store = inject(CollectionsListStore);
  private readonly confirmation = inject(ConfirmationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly errorKey = errorKey;
  protected readonly toneOf = (id: string): string => toneClass(toneFor(id));

  ngOnInit(): void {
    void this.store.load();
  }

  protected confirmDelete(collection: Collection): void {
    this.confirmation.confirm({
      header: this.transloco.translate('collections.delete.title'),
      message: this.transloco.translate('collections.delete.message', { name: collection.name }),
      acceptLabel: this.transloco.translate('common.delete'),
      rejectLabel: this.transloco.translate('common.cancel'),
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { text: true },
      accept: () => void this.store.remove(collection.id),
    });
  }
}
