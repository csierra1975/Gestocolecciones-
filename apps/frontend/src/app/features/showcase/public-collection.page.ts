import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { ItemListComponent } from '../../shared/ui/item-list.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { ShareButtonComponent } from '../../shared/ui/share-button.component';
import { toneClass, toneFor } from '../../shared/ui/tone';
import { PublicCollectionStore } from './public-collection.store';
import { isNotFound, showcaseErrorKey } from './showcase-feedback';
import { SocialPanelComponent } from './ui/social-panel.component';

/** Colección compartida (`/c/:collectionId`), también para visitantes sin cuenta. */
@Component({
  selector: 'app-public-collection-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    ItemListComponent,
    LoadErrorComponent,
    ShareButtonComponent,
    SocialPanelComponent,
  ],
  providers: [PublicCollectionStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      @switch (store.status()) {
        @case ('loading') {
          <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
            <p-skeleton height="8rem" />
            <p-skeleton height="4rem" />
            <p-skeleton height="4rem" />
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
            <header [class]="'page-header tone-hero gc-rise ' + toneOf(collection.id)">
              <div class="page-header__text">
                <p class="eyebrow">
                  @if (collection.owner; as owner) {
                    <a [routerLink]="['/u', owner.handle]">{{
                      'showcase.sharedBy'
                        | transloco: { name: owner.displayName || '@' + owner.handle }
                    }}</a>
                  } @else {
                    {{ 'showcase.sharedAnonymously' | transloco }}
                  }
                </p>
                <h1 class="page-title">{{ collection.name }}</h1>
                @if (collection.description) {
                  <p class="page-description">{{ collection.description }}</p>
                }
                <p class="count">
                  {{ 'showcase.itemCount' | transloco: { count: collection.itemCount } }}
                </p>
                <app-share-button [path]="'/c/' + collection.id" [title]="collection.name" />
              </div>
            </header>

            @if (store.isEmpty()) {
              <p class="panel empty">{{ 'showcase.empty' | transloco }}</p>
            } @else {
              <app-item-list
                linkBase="/c"
                [items]="store.items()"
                [kinds]="store.kinds()"
                [platformNames]="store.platformNames()"
              />
            }
            @if (store.loadMoreFailed()) {
              <p-message severity="error">{{ 'errors.network_error' | transloco }}</p-message>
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
            <app-social-panel kind="collections" [targetId]="collection.id" />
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
      max-width: var(--gc-page-wide);
      margin-inline: auto;
    }
    .page-header__text {
      min-width: 0;
    }
    .eyebrow {
      margin: 0 0 0.25rem;
      font-weight: 700;
    }
    .eyebrow a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
      overflow-wrap: anywhere;
    }
    .page-description {
      margin: 0.5rem 0 0;
      overflow-wrap: break-word;
    }
    .count {
      margin: 0.75rem 0 0;
      font-weight: 700;
    }
    .empty {
      margin: 0;
    }
    .load-more {
      align-self: center;
    }
    .skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
  `,
})
export class PublicCollectionPage {
  readonly collectionId = input.required<string>();

  protected readonly store = inject(PublicCollectionStore);
  protected readonly errorKey = showcaseErrorKey;
  protected readonly isNotFound = isNotFound;
  protected readonly toneOf = (id: string): string => toneClass(toneFor(id));

  constructor() {
    effect(() => {
      void this.store.load(this.collectionId());
    });
  }

  protected load(): void {
    void this.store.load(this.collectionId());
  }
}
