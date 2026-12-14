import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import type { FieldDefinition, ItemKindDefinition, ItemStatus } from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { debounceTime, distinctUntilChanged, Subject } from 'rxjs';
import type { ItemQuery, Platform } from '../../../data-access/collections/collections-api.service';
import { ITEM_STATUSES } from '../item-form-model';

export const SEARCH_DEBOUNCE_MS = 300;

interface SortOption {
  readonly value: string;
  readonly sort: NonNullable<ItemQuery['sort']>;
  readonly order: NonNullable<ItemQuery['order']>;
}

const SORT_OPTIONS: readonly SortOption[] = [
  { value: 'newest', sort: 'createdAt', order: 'desc' },
  { value: 'oldest', sort: 'createdAt', order: 'asc' },
  { value: 'title', sort: 'title', order: 'asc' },
  { value: 'updated', sort: 'updatedAt', order: 'desc' },
];

/** Campos específicos por los que se puede filtrar desde la lista: cerrados y sí/no. */
const isFilterable = (field: FieldDefinition): boolean =>
  field.dataType === 'select' || field.dataType === 'boolean';

/** Campos propios con filtro de lista: opciones, sí/no y valoración. */
const isChoiceFilter = (field: FieldDefinition): boolean =>
  isFilterable(field) || field.dataType === 'multiselect' || field.dataType === 'rating';

/** Campos propios con filtro de texto exacto. */
const isTextFilter = (field: FieldDefinition): boolean =>
  field.dataType === 'text' || field.dataType === 'number';

const RATINGS = ['1', '2', '3', '4', '5'];

/**
 * Filtros del listado de ítems: búsqueda (con espera de 300 ms), clase, plataforma, estado,
 * orden, con una clase elegida sus campos de lista cerrada y los campos propios de la colección
 * (cuyas etiquetas son texto literal). Solo emite la consulta nueva.
 */
@Component({
  selector: 'app-item-filters',
  imports: [FormsModule, TranslocoPipe, ButtonModule, InputTextModule, SelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="filters" role="search" (submit)="$event.preventDefault()">
      <div class="filter filter--search">
        <label for="filter-q">{{ 'items.filters.search' | transloco }}</label>
        <input
          pInputText
          id="filter-q"
          type="search"
          name="q"
          maxlength="100"
          [ngModel]="query().q ?? ''"
          (ngModelChange)="searchText.next($event)"
          [fluid]="true"
        />
      </div>
      <div class="filter">
        <label id="filter-kind-label" for="filter-kind">{{
          'items.fields.kind' | transloco
        }}</label>
        <p-select
          inputId="filter-kind"
          name="kind"
          [options]="kinds()"
          optionValue="kind"
          optionLabel="labelKey"
          [ngModel]="query().kind ?? null"
          (ngModelChange)="changeKind($event)"
          [showClear]="true"
          [placeholder]="'items.filters.all' | transloco"
          ariaLabelledBy="filter-kind-label"
          [fluid]="true"
        >
          <ng-template #selectedItem let-option>{{ option.labelKey | transloco }}</ng-template>
          <ng-template #item let-option>{{ option.labelKey | transloco }}</ng-template>
        </p-select>
      </div>
      <div class="filter">
        <label id="filter-platform-label" for="filter-platform">{{
          'items.fields.platform' | transloco
        }}</label>
        <p-select
          inputId="filter-platform"
          name="platform"
          [options]="platforms()"
          optionValue="id"
          optionLabel="name"
          [filter]="true"
          [ngModel]="query().platform ?? null"
          (ngModelChange)="patch({ platform: $event ?? undefined })"
          [showClear]="true"
          [placeholder]="'items.filters.all' | transloco"
          ariaLabelledBy="filter-platform-label"
          [fluid]="true"
        />
      </div>
      <div class="filter">
        <label id="filter-status-label" for="filter-status">{{
          'items.fields.status' | transloco
        }}</label>
        <p-select
          inputId="filter-status"
          name="status"
          [options]="statuses"
          [ngModel]="query().status ?? null"
          (ngModelChange)="patch({ status: $event ?? undefined })"
          [showClear]="true"
          [placeholder]="'items.filters.all' | transloco"
          ariaLabelledBy="filter-status-label"
          [fluid]="true"
        >
          <ng-template #selectedItem let-status>{{
            'items.status.' + status | transloco
          }}</ng-template>
          <ng-template #item let-status>{{ 'items.status.' + status | transloco }}</ng-template>
        </p-select>
      </div>
      <div class="filter">
        <label id="filter-sort-label" for="filter-sort">{{
          'items.filters.sort' | transloco
        }}</label>
        <p-select
          inputId="filter-sort"
          name="sort"
          [options]="sortOptions"
          optionValue="value"
          [ngModel]="sortValue()"
          (ngModelChange)="changeSort($event)"
          ariaLabelledBy="filter-sort-label"
          [fluid]="true"
        >
          <ng-template #selectedItem let-option>{{
            'items.sort.' + option.value | transloco
          }}</ng-template>
          <ng-template #item let-option>{{ 'items.sort.' + option.value | transloco }}</ng-template>
        </p-select>
      </div>
      @for (field of attributeFields(); track field.key) {
        <div class="filter">
          <label [id]="'filter-attr-' + field.key + '-label'" [for]="'filter-attr-' + field.key">{{
            field.labelKey | transloco
          }}</label>
          <p-select
            [inputId]="'filter-attr-' + field.key"
            [name]="'attr-' + field.key"
            [options]="optionsOf(field)"
            optionValue="value"
            optionLabel="labelKey"
            [ngModel]="query().attributes?.[field.key] ?? null"
            (ngModelChange)="changeAttribute(field.key, $event)"
            [showClear]="true"
            [placeholder]="'items.filters.all' | transloco"
            [ariaLabelledBy]="'filter-attr-' + field.key + '-label'"
            [fluid]="true"
          >
            <ng-template #selectedItem let-option>{{ option.labelKey | transloco }}</ng-template>
            <ng-template #item let-option>{{ option.labelKey | transloco }}</ng-template>
          </p-select>
        </div>
      }
      @for (field of customFields(); track field.key) {
        <div class="filter">
          <label [id]="'filter-cf-' + field.key + '-label'" [for]="'filter-cf-' + field.key">{{
            field.labelKey
          }}</label>
          @if (isTextFilter(field)) {
            <input
              pInputText
              [id]="'filter-cf-' + field.key"
              [type]="field.dataType === 'number' ? 'number' : 'text'"
              [name]="'cf-' + field.key"
              maxlength="100"
              [placeholder]="'items.filters.exact' | transloco"
              [ngModel]="query().customValues?.[field.key] ?? ''"
              (change)="changeCustomText(field.key, $event)"
              [fluid]="true"
            />
          } @else {
            <p-select
              [inputId]="'filter-cf-' + field.key"
              [name]="'cf-' + field.key"
              [options]="customOptionsOf(field)"
              optionValue="value"
              optionLabel="label"
              [ngModel]="query().customValues?.[field.key] ?? null"
              (ngModelChange)="changeCustom(field.key, $event)"
              [showClear]="true"
              [placeholder]="'items.filters.all' | transloco"
              [ariaLabelledBy]="'filter-cf-' + field.key + '-label'"
              [fluid]="true"
            >
              <ng-template #selectedItem let-option>{{
                option.translate ? (option.label | transloco) : option.label
              }}</ng-template>
              <ng-template #item let-option>{{
                option.translate ? (option.label | transloco) : option.label
              }}</ng-template>
            </p-select>
          }
        </div>
      }
    </form>
  `,
  styles: `
    .filters {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 8rem), 1fr));
      gap: 1rem;
      align-items: end;
    }
    .filter {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      min-width: 0;
    }
    .filter--search {
      grid-column: 1 / -1;
    }
  `,
})
export class ItemFiltersComponent {
  readonly kinds = input.required<ItemKindDefinition[]>();
  readonly platforms = input.required<Platform[]>();
  /** Campos propios de la colección, con la etiqueta literal en `labelKey`. */
  readonly customFields = input<readonly FieldDefinition[], readonly FieldDefinition[]>([], {
    transform: (fields) => fields.filter((f) => isChoiceFilter(f) || isTextFilter(f)),
  });
  readonly query = input.required<ItemQuery>();
  readonly queryChange = output<ItemQuery>();

  protected readonly statuses: ItemStatus[] = [...ITEM_STATUSES];
  protected readonly sortOptions = [...SORT_OPTIONS];
  protected readonly searchText = new Subject<string>();
  protected readonly isTextFilter = isTextFilter;

  protected readonly sortValue = computed(() => {
    const { sort = 'createdAt', order = 'desc' } = this.query();
    return SORT_OPTIONS.find((o) => o.sort === sort && o.order === order)?.value ?? 'newest';
  });

  protected readonly attributeFields = computed(() => {
    const kind = this.kinds().find((k) => k.kind === this.query().kind);
    return (kind?.fields ?? []).filter(isFilterable);
  });

  constructor() {
    this.searchText
      .pipe(
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((q) => {
        this.patch({ q: q.trim() || undefined });
      });
  }

  protected optionsOf(field: FieldDefinition): { value: string; labelKey: string }[] {
    if (field.dataType === 'boolean') {
      return [
        { value: 'true', labelKey: 'common.yes' },
        { value: 'false', labelKey: 'common.no' },
      ];
    }
    return [...(field.options ?? [])];
  }

  /** Opciones de un campo propio: las suyas (literales), sí/no o las estrellas (traducidas). */
  protected customOptionsOf(
    field: FieldDefinition,
  ): { value: string; label: string; translate: boolean }[] {
    if (field.dataType === 'boolean') {
      return this.optionsOf(field).map((o) => ({
        value: o.value,
        label: o.labelKey,
        translate: true,
      }));
    }
    if (field.dataType === 'rating') {
      return RATINGS.map((value) => ({ value, label: `${value} / 5`, translate: false }));
    }
    return (field.options ?? []).map((o) => ({
      value: o.value,
      label: o.labelKey,
      translate: false,
    }));
  }

  protected patch(change: Partial<ItemQuery>): void {
    this.queryChange.emit({ ...this.query(), ...change });
  }

  /** Los filtros por campos dependen de la clase: al cambiarla se descartan. */
  protected changeKind(kind: string | null): void {
    this.patch({ kind: kind ?? undefined, attributes: {} });
  }

  protected changeSort(value: string): void {
    const option = SORT_OPTIONS.find((o) => o.value === value) ?? SORT_OPTIONS[0];
    this.patch({ sort: option.sort, order: option.order });
  }

  protected changeCustom(key: string, value: string | null): void {
    const entries = Object.entries({ ...this.query().customValues, [key]: value?.trim() ?? '' });
    this.patch({ customValues: Object.fromEntries(entries.filter(([, v]) => v)) });
  }

  protected changeCustomText(key: string, event: Event): void {
    if (event.target instanceof HTMLInputElement) this.changeCustom(key, event.target.value);
  }

  protected changeAttribute(key: string, value: string | null): void {
    const entries = Object.entries({ ...this.query().attributes, [key]: value ?? '' });
    this.patch({ attributes: Object.fromEntries(entries.filter(([, v]) => v)) });
  }
}
