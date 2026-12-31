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
          <a pButton routerLink="/collections/new"
            ><i class="pi pi-plus" aria-hidden="true"></i
            >{{ 'collections.list.create' | transloco }}</a
          >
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
            <div class="empty-state panel gc-rise">
              <p>{{ 'collections.list.empty' | transloco }}</p>
              <a pButton routerLink="/collections/new"
                ><i class="pi pi-plus" aria-hidden="true"></i
                >{{ 'collections.list.createFirst' | transloco }}</a
              >
            </div>
          } @else {
            <ul class="collection-grid">
              @for (collection of store.collections(); track collection.id; let i = $index) {
                <li
                  [id]="'collection-' + collection.id"
                  [class]="'collection-card gc-rise ' + toneOf(collection.id)"
                  [style.--i]="i"
                >
                  <div class="collection-card__head">
                    <span class="collection-card__monogram" aria-hidden="true">{{
                      collection.name.charAt(0)
                    }}</span>
                    <span class="collection-card__type">
                      {{ 'collectionTypes.' + collection.typeId + '.label' | transloco }}
                    </span>
                  </div>
                  <h2 class="collection-card__title">
                    <a
                      [routerLink]="['/collections', collection.id]"
                      [state]="{ name: collection.name }"
                      >{{ collection.name }}</a
                    >
                  </h2>
                  @if (collection.description) {
                    <p class="collection-card__description">{{ collection.description }}</p>
                  }
                  <div class="collection-card__actions">
                    <a
                      pButton
                      [outlined]="true"
                      severity="contrast"
                      [routerLink]="['/collections', collection.id, 'edit']"
                      [attr.aria-label]="
                        'collections.list.editNamed' | transloco: { name: collection.name }
                      "
                      ><i class="pi pi-pencil" aria-hidden="true"></i
                      >{{ 'common.edit' | transloco }}</a
                    >
                    <p-button
                      icon="pi pi-trash"
                      [label]="'common.delete' | transloco"
                      severity="contrast"
                      [outlined]="true"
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
      max-width: var(--gc-page-wide);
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
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .collection-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
      gap: 1.75rem 1.5rem;
      margin: 0;
      padding: 0.5rem 0.5rem 0 0;
      list-style: none;
    }
    /*
     * Tarjeta de colección como una pila de cromos: la del frente en el color de la
     * colección y otra asomando detrás, girada. Al pasar por encima, la pila se abre.
     */
    .collection-card {
      position: relative;
      isolation: isolate;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-width: 0;
      min-height: 13rem;
      padding: 1.25rem 1.25rem 0.75rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-card);
      background: var(--tone);
      color: var(--gc-on-color);
      box-shadow: var(--gc-shadow-pop-lg);
    }
    .collection-card::before {
      content: '';
      position: absolute;
      inset: -2px;
      z-index: -1;
      border: var(--gc-outline);
      border-radius: inherit;
      background: var(--tone-tint);
      transform: rotate(3deg) translate(6px, 2px);
      transition: transform 260ms var(--gc-ease-pop);
    }
    /* Cara delantera en el color de la colección, por encima de la carta de detrás. */
    .collection-card::after {
      content: '';
      position: absolute;
      inset: -2px;
      z-index: -1;
      border: var(--gc-outline);
      border-radius: inherit;
      background:
        var(--brush-figure) right -1.5rem top 1.25rem / 9.5rem 9.5rem no-repeat,
        var(--brush-sweep) right -4.5rem bottom -1rem / 15rem 5.5rem no-repeat,
        var(--tone);
    }
    .collection-card--placeholder::after {
      background: var(--gc-card);
    }
    /* translate y rotate son independientes de transform: no chocan con la entrada. */
    .collection-card {
      transition:
        translate 220ms var(--gc-ease-pop),
        rotate 220ms var(--gc-ease-pop);
    }
    .collection-card:hover,
    .collection-card:focus-within {
      translate: 0 -4px;
      rotate: -0.75deg;
    }
    /* Al levantarse, el borde se saldría de debajo del ratón y el hover parpadearía. */
    .collection-card:hover .collection-card__title a::after {
      inset: -10px;
    }
    .collection-card:hover::before,
    .collection-card:focus-within::before {
      transform: rotate(6deg) translate(12px, 4px);
    }
    .collection-card--placeholder {
      background: var(--gc-card);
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
      width: 3rem;
      height: 3rem;
      border: var(--gc-outline);
      border-radius: 14px;
      background: var(--gc-card);
      color: var(--p-text-color);
      font-family: var(--gc-font-display);
      font-size: 1.5rem;
      font-weight: 800;
      text-transform: uppercase;
      transform: rotate(-6deg);
      transition: transform 260ms var(--gc-ease-pop);
    }
    .collection-card:hover .collection-card__monogram {
      transform: rotate(4deg) scale(1.06);
    }
    .collection-card__type {
      padding: 0.25rem 0.75rem;
      border: 1.5px solid var(--gc-on-color);
      border-radius: 999px;
      background: rgb(255 255 255 / 55%);
      font-size: 0.8125rem;
      font-weight: 800;
    }
    .collection-card__title {
      margin: 0.5rem 0 0;
      font-size: 1.625rem;
      overflow-wrap: break-word;
    }
    .collection-card__title a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      text-decoration: none;
      background: url('/brush/swash-ink.svg') left bottom / 100% 0.65rem no-repeat;
    }
    /* Toda la tarjeta es el enlace a la colección; las acciones quedan por encima. */
    .collection-card__title a::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
    }
    .collection-card__description {
      margin: 0;
      font-weight: 600;
      overflow-wrap: break-word;
    }
    .collection-card__actions {
      position: relative;
      z-index: 1;
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      margin-top: auto;
      padding-top: 0.5rem;
    }
    .empty-state {
      background:
        url('/brush/swash-sun.svg') right -2rem bottom 1rem / 16rem 2.5rem no-repeat,
        var(--gc-card);
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
    .empty-state p {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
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
      rejectButtonProps: { outlined: true },
      accept: () => void this.store.remove(collection.id),
    });
  }
}
