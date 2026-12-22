import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { translateObjectSignal, TranslocoPipe } from '@jsverse/transloco';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import {
  CARD_FIELDS,
  GROUPINGS,
  offeredBy,
  SORT_OPTIONS,
  type CardField,
  type CollectionView,
  type ItemArrangement,
  type TypeTraits,
} from '../collection-view-model';

/** Cómo se ve la colección: vista, orden, grupo y qué datos acompañan a cada portada. */
@Component({
  selector: 'app-collection-view-bar',
  imports: [FormsModule, TranslocoPipe, MultiSelectModule, SelectModule, SelectButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bar__field bar__field--view">
      <span id="view-label" class="bar__label">{{ 'items.view.label' | transloco }}</span>
      <p-selectbutton
        [options]="[
          { value: 'list', label: 'items.view.list' | transloco },
          { value: 'cards', label: 'items.view.cards' | transloco },
          { value: 'covers', label: 'items.view.covers' | transloco },
        ]"
        optionValue="value"
        optionLabel="label"
        [allowEmpty]="false"
        [ngModel]="view()"
        (ngModelChange)="viewChange.emit($event)"
        ariaLabelledBy="view-label"
      >
      </p-selectbutton>
    </div>
    <div class="bar__field">
      <label id="view-sort-label" class="bar__label" for="view-sort">{{
        'items.filters.sort' | transloco
      }}</label>
      <p-select
        inputId="view-sort"
        [options]="sortOptions()"
        optionValue="value"
        [ngModel]="sortValue()"
        (ngModelChange)="changeSort($event)"
        ariaLabelledBy="view-sort-label"
        scrollHeight="20rem"
        [fluid]="true"
      >
        <ng-template #selectedItem let-option>{{
          'items.sort.' + option.value | transloco
        }}</ng-template>
        <ng-template #item let-option>{{ 'items.sort.' + option.value | transloco }}</ng-template>
      </p-select>
    </div>
    <div class="bar__field">
      <label id="view-group-label" class="bar__label" for="view-group">{{
        'items.groups.label' | transloco
      }}</label>
      <p-select
        inputId="view-group"
        [options]="groupings()"
        [ngModel]="arrangement().group ?? null"
        (ngModelChange)="changeGroup($event)"
        [showClear]="true"
        [placeholder]="'items.groups.ungrouped' | transloco"
        ariaLabelledBy="view-group-label"
        [fluid]="true"
      >
        <ng-template #selectedItem let-option>{{
          'items.groups.by.' + option | transloco
        }}</ng-template>
        <ng-template #item let-option>{{ 'items.groups.by.' + option | transloco }}</ng-template>
      </p-select>
    </div>
    @if (view() !== 'list') {
      <div class="bar__field">
        <label id="view-fields-label" class="bar__label" for="view-fields">{{
          'items.view.fields' | transloco
        }}</label>
        <p-multiselect
          inputId="view-fields"
          [options]="cardFields()"
          optionValue="value"
          optionLabel="label"
          [ngModel]="shownFields()"
          (ngModelChange)="changeFields($event)"
          [showHeader]="false"
          [maxSelectedLabels]="cardFields().length"
          [placeholder]="'items.view.onlyTitle' | transloco"
          ariaLabelledBy="view-fields-label"
          scrollHeight="20rem"
          [fluid]="true"
        >
        </p-multiselect>
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      align-items: flex-end;
    }
    .bar__field {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      flex: 1 1 11rem;
      min-width: 0;
    }
    .bar__field--view {
      flex: 0 0 auto;
    }
    @media (max-width: 599px) {
      .bar__field {
        flex-basis: 8.5rem;
      }
      .bar__field--view {
        flex-basis: 100%;
      }
    }
  `,
})
export class CollectionViewBarComponent {
  readonly view = input.required<CollectionView>();
  readonly fields = input.required<readonly CardField[]>();
  readonly arrangement = input.required<ItemArrangement>();
  /** Si el tipo de colección tiene plataformas o expansiones por las que agrupar. */
  readonly traits = input.required<TypeTraits>();
  readonly viewChange = output<CollectionView>();
  readonly fieldsChange = output<CardField[]>();
  readonly arrangementChange = output<ItemArrangement>();

  private readonly offered = computed(() => offeredBy(this.traits()));
  protected readonly sortOptions = computed(() =>
    SORT_OPTIONS.filter((o) => this.offered()(o.sort)),
  );
  protected readonly groupings = computed(() => GROUPINGS.filter(this.offered()));
  protected readonly fieldLabels = translateObjectSignal('items.view.field');
  protected readonly labelOf = (field: CardField): string =>
    (this.fieldLabels() as Partial<Record<string, string>>)[field] ?? field;
  protected readonly cardFields = computed(() =>
    CARD_FIELDS.filter(this.offered()).map((value) => ({
      value,
      label: this.labelOf(value),
    })),
  );
  protected readonly shownFields = computed(() => this.fields().filter(this.offered()));
  protected readonly sortValue = computed(() => {
    const { sort = 'createdAt', order = 'desc' } = this.arrangement();
    return SORT_OPTIONS.find((o) => o.sort === sort && o.order === order)?.value ?? 'newest';
  });

  protected changeSort(value: string): void {
    const option = SORT_OPTIONS.find((o) => o.value === value);
    if (!option) return;
    this.arrangementChange.emit({
      ...this.arrangement(),
      sort: option.sort,
      order: option.order,
    });
  }

  protected changeGroup(group: ItemArrangement['group'] | null): void {
    this.arrangementChange.emit({ ...this.arrangement(), group: group ?? undefined });
  }

  /**
   * Siempre en el orden de la tarjeta, se elijan en el que se elijan. Los datos que este tipo no
   * tiene se conservan: la elección vale para todas las colecciones.
   */
  protected changeFields(chosen: readonly CardField[]): void {
    this.fieldsChange.emit(
      CARD_FIELDS.filter((f) => (this.offered()(f) ? chosen : this.fields()).includes(f)),
    );
  }
}
