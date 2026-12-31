import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { FieldDefinition } from '@gestocolecciones/contracts';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { injectActiveLang } from '../../core/i18n/active-lang';
import type { Item } from '../../data-access/api/generated/models/item';
import { toneClass, toneFor } from '../../shared/ui/tone';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { errorKey, isNotFound } from './feedback';
import { ItemDetailStore } from './item-detail.store';
import {
  customFieldDefinitions,
  itemValues,
  NOTES_FIELDS,
  PURCHASE_FIELDS,
} from './item-form-model';
import { CatalogEntryCardComponent } from './ui/catalog-entry-card.component';
import { ItemPhotosComponent } from './ui/item-photos.component';
import { MarketValuePanelComponent } from './ui/market-value-panel.component';
import { statusToneClass } from '../../shared/ui/status-tone';
import {
  conditionRows,
  displayValue,
  type DetailRow,
  type DetailSection,
  type DisplayContext,
} from '../../shared/format/display-value';
import { DetailSectionsComponent } from '../../shared/ui/detail-sections.component';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

/** Ficha de un ítem (`/collections/:collectionId/items/:itemId`). */
@Component({
  selector: 'app-item-detail-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    ConfirmDialogModule,
    MessageModule,
    SkeletonModule,
    LoadErrorComponent,
    CatalogEntryCardComponent,
    ItemPhotosComponent,
    DetailSectionsComponent,
    MarketValuePanelComponent,
    BackLinkComponent,
  ],
  providers: [ItemDetailStore, ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="page">
      <nav [attr.aria-label]="'common.breadcrumb' | transloco">
        <app-back-link
          [link]="['/collections', collectionId()]"
          [label]="
            store.collection()?.name
              ? ('common.backTo' | transloco: { name: store.collection()?.name })
              : ('collections.items.back' | transloco)
          "
        />
      </nav>
      @switch (store.status()) {
        @case ('loading') {
          <div
            class="detail-skeleton"
            role="status"
            [attr.aria-label]="'common.loading' | transloco"
          >
            <p-skeleton width="60%" height="2rem" />
            <p-skeleton height="1.25rem" />
            <p-skeleton height="1.25rem" />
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
          @if (store.item(); as item) {
            <header [class]="'page-header tone-hero gc-rise ' + toneOf(item.collectionId)">
              <div class="page-header__text">
                <h1 class="page-title">{{ item.title }}</h1>
                <div class="page-tags">
                  @if (store.kind(); as kind) {
                    <span class="page-kind">{{ kind.labelKey | transloco }}</span>
                  }
                  <span [class]="statusClass(item.status)">{{
                    'items.status.' + item.status | transloco
                  }}</span>
                  @if (item.hidden) {
                    <span class="page-kind">{{ 'items.hiddenBadge' | transloco }}</span>
                  }
                </div>
              </div>
              <div class="page-actions">
                @if (item.catalogEntryId) {
                  <a
                    pButton
                    [outlined]="true"
                    severity="contrast"
                    routerLink="/board/new"
                    [queryParams]="{ entry: item.catalogEntryId, title: item.title }"
                    ><i class="pi pi-megaphone" aria-hidden="true"></i
                    >{{ 'board.publishItem' | transloco }}</a
                  >
                }
                @if (item.lockedByAgreementId) {
                  <a pButton [outlined]="true" severity="contrast" routerLink="/agreements"
                    ><i class="pi pi-lock" aria-hidden="true"></i
                    >{{ 'agreements.lockedItem' | transloco }}</a
                  >
                } @else if (item.status === 'owned') {
                  <a
                    pButton
                    [outlined]="true"
                    severity="contrast"
                    routerLink="/loans"
                    [queryParams]="{ item: item.id, title: item.title }"
                    ><i class="pi pi-users" aria-hidden="true"></i
                    >{{ 'loans.lendFromItem' | transloco }}</a
                  >
                  <a
                    pButton
                    [outlined]="true"
                    severity="contrast"
                    routerLink="/agreements/new"
                    [queryParams]="{ collection: item.collectionId, item: item.id }"
                    ><i class="pi pi-file-edit" aria-hidden="true"></i
                    >{{ 'agreements.fromItem' | transloco }}</a
                  >
                }
                <a
                  pButton
                  [outlined]="true"
                  severity="contrast"
                  [routerLink]="['/collections', item.collectionId, 'items', item.id, 'edit']"
                  ><i class="pi pi-pencil" aria-hidden="true"></i>{{ 'common.edit' | transloco }}</a
                >
                <p-button
                  icon="pi pi-trash"
                  [label]="'common.delete' | transloco"
                  severity="contrast"
                  [outlined]="true"
                  (onClick)="confirmDelete(item)"
                />
              </div>
            </header>
            <div aria-live="polite">
              @if (store.deleteErrorCode(); as code) {
                <p-message severity="error">{{ errorKey(code) | transloco }}</p-message>
              }
            </div>

            @if (store.entry(); as entry) {
              <app-catalog-entry-card
                [entry]="entry"
                [typeId]="store.type()?.id ?? ''"
                [work]="store.type()?.work ?? null"
              />
            }

            <app-item-photos
              [collectionId]="item.collectionId"
              [itemId]="item.id"
              [itemTitle]="item.title"
              [components]="store.kind()?.condition?.components ?? []"
              [defects]="store.kind()?.condition?.defects ?? []"
            />

            <app-detail-sections [sections]="sections()" />

            @if (store.type()?.marketEstimate) {
              <app-market-value-panel
                [collectionId]="item.collectionId"
                [itemId]="item.id"
                [paid]="item.purchasePrice"
              />
            }
          }
        }
      }
    </article>
    <p-confirmdialog />
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: var(--gc-page-medium);
      margin-inline: auto;
    }
    .page-header__text {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-width: 0;
    }
    .page-tags {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
    }
    .page-kind {
      font-weight: 700;
    }
    .page-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .detail-skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
  `,
})
export class ItemDetailPage implements OnInit {
  readonly collectionId = input.required<string>();
  readonly itemId = input.required<string>();

  protected readonly store = inject(ItemDetailStore);
  private readonly confirmation = inject(ConfirmationService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly lang = injectActiveLang();
  protected readonly errorKey = errorKey;
  protected readonly statusClass = statusToneClass;
  protected readonly toneOf = (id: string): string => toneClass(toneFor(id));
  protected readonly isNotFound = isNotFound;

  protected readonly sections = computed<DetailSection[]>(() => {
    const item = this.store.item();
    const kind = this.store.kind();
    if (!item) return [];
    const context: DisplayContext = {
      locale: this.lang(),
      platformNames: new Map(this.store.platforms().map((p) => [p.id, p.name])),
    };
    const rowsOf = (
      fields: readonly FieldDefinition[],
      values: Readonly<Record<string, unknown>>,
    ): DetailRow[] =>
      fields.flatMap((field) => {
        const value = displayValue(field, values[field.key], context);
        return value ? [{ labelKey: field.labelKey, value }] : [];
      });
    const componentLabels = new Map(
      [...(kind?.condition.components ?? []), ...(kind?.condition.defects ?? [])].map((o) => [
        o.value,
        o.labelKey,
      ]),
    );
    return [
      { titleKey: 'items.form.attributes', rows: rowsOf(kind?.fields ?? [], item.attributes) },
      { titleKey: 'items.form.condition', rows: conditionRows(item.condition, componentLabels) },
      ...this.customSection(item, context),
      {
        titleKey: 'items.form.purchase',
        rows: [
          {
            labelKey: 'items.fields.quantity',
            value: { text: new Intl.NumberFormat(this.lang()).format(item.quantity) },
          },
          ...rowsOf(PURCHASE_FIELDS, itemValues(item)),
        ],
      },
      { titleKey: 'items.form.notes', rows: rowsOf(NOTES_FIELDS, itemValues(item)) },
    ];
  });

  /** Campos propios que la colección define hoy; los valores de campos borrados no se ven. */
  private customSection(item: Item, context: DisplayContext): DetailSection[] {
    const fields = customFieldDefinitions(this.store.collection());
    if (fields.length === 0) return [];
    const rows = fields.flatMap((field): DetailRow[] => {
      const value = displayValue(field, item.customValues[field.key], context);
      if (!value) return [];
      // Las opciones de un campo propio son texto literal; el sí/no sí se traduce.
      const literalOptions = field.dataType === 'select' || field.dataType === 'multiselect';
      return [
        {
          labelKey: field.labelKey,
          literal: true,
          value: literalOptions && value.keys ? { text: value.keys.join(', ') } : value,
        },
      ];
    });
    return [{ titleKey: 'items.form.customFields', rows }];
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    void this.store.load(this.collectionId(), this.itemId());
  }

  protected confirmDelete(item: Item): void {
    this.confirmation.confirm({
      header: this.transloco.translate('items.delete.title'),
      message: this.transloco.translate('items.delete.message', { title: item.title }),
      acceptLabel: this.transloco.translate('common.delete'),
      rejectLabel: this.transloco.translate('common.cancel'),
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { outlined: true },
      accept: () => {
        void this.remove(item);
      },
    });
  }

  private async remove(item: Item): Promise<void> {
    if (await this.store.remove()) {
      await this.router.navigate(['/collections', item.collectionId]);
    }
  }
}
