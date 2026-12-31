import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionStore } from '../../core/auth/session.store';
import type { CollectionType, FieldDefinition } from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import { injectActiveLang } from '../../core/i18n/active-lang';
import {
  CollectionsApi,
  type Platform,
} from '../../data-access/collections/collections-api.service';
import {
  ShowcaseApi,
  type PublicCollection,
  type PublicItem,
} from '../../data-access/showcase/showcase-api.service';
import {
  conditionRows,
  displayValue,
  type DetailRow,
  type DetailSection,
  type DisplayContext,
} from '../../shared/format/display-value';
import { DetailSectionsComponent } from '../../shared/ui/detail-sections.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { ShareButtonComponent } from '../../shared/ui/share-button.component';
import { statusToneClass } from '../../shared/ui/status-tone';
import { toneClass, toneFor } from '../../shared/ui/tone';
import { SocialPanelComponent } from './ui/social-panel.component';
import { isNotFound, showcaseErrorKey, toApiError } from './showcase-feedback';
import { BackLinkComponent } from '../../shared/ui/back-link.component';
import { ButtonModule } from 'primeng/button';

interface Loaded {
  readonly collection: PublicCollection;
  readonly item: PublicItem;
  readonly type: CollectionType;
  readonly platforms: readonly Platform[];
}

/** Ficha pública de un ítem (`/c/:collectionId/items/:itemId`), sin datos privados. */
@Component({
  selector: 'app-public-item-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    SkeletonModule,
    DetailSectionsComponent,
    LoadErrorComponent,
    ShareButtonComponent,
    SocialPanelComponent,
    BackLinkComponent,
    ButtonModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="page">
      @if (loaded(); as data) {
        <nav [attr.aria-label]="'common.breadcrumb' | transloco">
          <app-back-link
            [link]="['/c', data.collection.id]"
            [label]="'common.backTo' | transloco: { name: data.collection.name }"
          />
        </nav>
        <header [class]="'page-header tone-hero gc-rise ' + toneOf(data.collection.id)">
          <div class="page-header__text">
            <h1 class="page-title">{{ data.item.title }}</h1>
            <div class="page-tags">
              @if (kindLabel(); as label) {
                <span class="page-kind">{{ label | transloco }}</span>
              }
              <span [class]="statusClass(data.item.status)">{{
                'items.status.' + data.item.status | transloco
              }}</span>
            </div>
            <app-share-button
              [path]="'/c/' + data.collection.id + '/i/' + data.item.id"
              [title]="data.item.title"
            />
          </div>
        </header>
        @if (session.isAuthenticated()) {
          <div class="actions">
            @if (data.item.status === 'owned') {
              <a
                pButton
                routerLink="/trades/new"
                [queryParams]="{ collection: data.collection.id, item: data.item.id }"
                ><i class="pi pi-arrow-right-arrow-left" aria-hidden="true"></i
                >{{ 'trading.propose' | transloco }}</a
              >
              @if (data.collection.owner; as owner) {
                <a
                  pButton
                  severity="contrast"
                  [outlined]="true"
                  routerLink="/agreements/new"
                  [queryParams]="{
                    with: owner.handle,
                    theirCollection: data.collection.id,
                    theirItem: data.item.id,
                  }"
                  ><i class="pi pi-file-edit" aria-hidden="true"></i
                  >{{ 'agreements.fromPublicItem' | transloco }}</a
                >
              }
            }
            @if (data.item.catalogEntryId) {
              <a
                pButton
                severity="contrast"
                [outlined]="true"
                routerLink="/wishlist"
                [queryParams]="{ entry: data.item.catalogEntryId, title: data.item.title }"
                ><i class="pi pi-heart" aria-hidden="true"></i
                >{{ 'wishlist.addFromItem' | transloco }}</a
              >
            }
          </div>
        }
        <app-detail-sections [sections]="sections()" />
        <app-social-panel kind="items" [targetId]="data.item.id" />
      } @else if (error(); as error) {
        <app-load-error
          [messageKey]="errorKey(error.code)"
          [retryable]="!isNotFound(error.code)"
          (retry)="load()"
        />
      } @else {
        <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
          <p-skeleton width="60%" height="2rem" />
          <p-skeleton height="1.25rem" />
          <p-skeleton height="1.25rem" />
        </div>
      }
    </article>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: var(--gc-page-medium);
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
      overflow-wrap: anywhere;
    }
    .page-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }
    .page-kind {
      font-weight: 700;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
    .actions:empty {
      display: none;
    }
    .skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
  `,
})
export class PublicItemPage {
  readonly collectionId = input.required<string>();
  readonly itemId = input.required<string>();

  protected readonly session = inject(SessionStore);
  private readonly showcase = inject(ShowcaseApi);
  private readonly collections = inject(CollectionsApi);
  private readonly lang = injectActiveLang();
  protected readonly loaded = signal<Loaded | null>(null);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly errorKey = showcaseErrorKey;
  protected readonly isNotFound = isNotFound;
  protected readonly statusClass = statusToneClass;
  protected readonly toneOf = (id: string): string => toneClass(toneFor(id));

  private readonly kind = computed(() => {
    const data = this.loaded();
    return data?.type.kinds.find((k) => k.kind === data.item.kind) ?? null;
  });

  protected readonly kindLabel = computed(() => this.kind()?.labelKey ?? null);

  protected readonly sections = computed<DetailSection[]>(() => {
    const data = this.loaded();
    if (!data) return [];
    const { item, collection } = data;
    const kind = this.kind();
    const context: DisplayContext = {
      locale: this.lang(),
      platformNames: new Map(data.platforms.map((p) => [p.id, p.name])),
    };
    const rowsOf = (
      fields: readonly FieldDefinition[],
      values: Readonly<Record<string, unknown>>,
      literal = false,
    ): DetailRow[] =>
      fields.flatMap((field) => {
        const value = displayValue(field, values[field.key], context);
        return value ? [{ labelKey: field.labelKey, value, ...(literal ? { literal } : {}) }] : [];
      });
    const componentLabels = new Map(
      [...(kind?.condition.components ?? []), ...(kind?.condition.defects ?? [])].map((o) => [
        o.value,
        o.labelKey,
      ]),
    );
    const customFields: FieldDefinition[] = collection.customFields.map((field) => ({
      key: field.key,
      labelKey: field.label,
      dataType: field.dataType,
      required: false,
      ...(field.options
        ? { options: field.options.map(({ value, label }) => ({ value, labelKey: label })) }
        : {}),
    }));
    const customRows = rowsOf(customFields, item.customValues, true);
    return [
      { titleKey: 'items.form.attributes', rows: rowsOf(kind?.fields ?? [], item.attributes) },
      { titleKey: 'items.form.condition', rows: conditionRows(item.condition, componentLabels) },
      ...(customRows.length > 0 ? [{ titleKey: 'showcase.customFields', rows: customRows }] : []),
      {
        titleKey: 'items.form.notes',
        rows: [
          {
            labelKey: 'items.fields.quantity',
            value: { text: new Intl.NumberFormat(this.lang()).format(item.quantity) },
          },
          ...(item.description
            ? [{ labelKey: 'items.fields.description', value: { text: item.description } }]
            : []),
          ...(item.tags.length > 0
            ? [{ labelKey: 'showcase.tags', value: { text: item.tags.join(', ') } }]
            : []),
        ],
      },
    ];
  });

  constructor() {
    effect(() => {
      void this.fetch(this.collectionId(), this.itemId());
    });
  }

  protected load(): void {
    void this.fetch(this.collectionId(), this.itemId());
  }

  private async fetch(collectionId: string, itemId: string): Promise<void> {
    this.loaded.set(null);
    this.error.set(null);
    try {
      const [collection, item, platforms] = await Promise.all([
        firstValueFrom(this.showcase.collection(collectionId)),
        firstValueFrom(this.showcase.item(collectionId, itemId)),
        firstValueFrom(this.collections.listPlatforms()),
      ]);
      const type = await firstValueFrom(this.collections.getCollectionType(collection.typeId));
      this.loaded.set({ collection, item, type, platforms });
    } catch (error) {
      this.error.set(toApiError(error));
    }
  }
}
