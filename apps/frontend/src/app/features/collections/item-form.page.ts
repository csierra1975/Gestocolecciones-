import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  type OnInit,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { FieldDefinition, ItemKindDefinition } from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import type { CreateItemRequest } from '../../data-access/api/generated/models/create-item-request';
import type { Item } from '../../data-access/api/generated/models/item';
import {
  DynamicFormBuilder,
  type DynamicFormGroup,
  type DynamicFormMode,
} from '../../shared/dynamic-form/dynamic-form-builder';
import { DynamicFormComponent } from '../../shared/dynamic-form/dynamic-form.component';
import type { DynamicFormLookups } from '../../shared/dynamic-form/field-type';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { errorKey, fieldErrorsAt, isNotFound } from './feedback';
import { ItemEditorStore } from './item-editor.store';
import {
  conditionFields,
  conditionFromForm,
  conditionToForm,
  GENERAL_FIELDS,
  itemValues,
  kindField,
  NOTES_FIELDS,
  PURCHASE_FIELDS,
} from './item-form-model';

/** Un bloque del formulario: sus campos y su grupo de controles. */
interface Section {
  readonly fields: readonly FieldDefinition[];
  readonly form: DynamicFormGroup;
}

/** Bloques que dependen de la clase: los campos específicos y el estado de conservación. */
interface KindSections {
  readonly kind: ItemKindDefinition;
  readonly attributes: Section;
  readonly condition: Section;
}

/**
 * Alta manual (`/collections/:collectionId/items/new`) y edición
 * (`.../items/:itemId/edit`) de un ítem. Todo el formulario se pinta con app-dynamic-form: los
 * campos comunes con un esquema propio y los específicos con el del tipo de la colección.
 */
@Component({
  selector: 'app-item-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    DynamicFormComponent,
    LoadErrorComponent,
  ],
  providers: [ItemEditorStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <h1 class="page-title">
        {{ (itemId() ? 'items.form.editTitle' : 'items.form.createTitle') | transloco }}
      </h1>

      @switch (store.status()) {
        @case ('loading') {
          <div class="form-skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
            <p-skeleton height="2.75rem" />
            <p-skeleton height="2.75rem" />
            <p-skeleton height="2.75rem" />
          </div>
        }
        @case ('error') {
          <app-load-error
            [messageKey]="errorKey(store.loadErrorCode() ?? '')"
            [retryable]="!isNotFound(store.loadErrorCode())"
            (retry)="load()"
          />
          <a [routerLink]="cancelLink()">{{ 'common.back' | transloco }}</a>
        }
        @case ('ready') {
          @if (general(); as general) {
            <form class="item-form" [formGroup]="general.form" (ngSubmit)="submit()" novalidate>
              <div aria-live="polite">
                @if (store.saveError(); as error) {
                  <p-message severity="error">{{ errorKey(error.code) | transloco }}</p-message>
                }
              </div>

              <fieldset class="form-section gc-rise">
                <legend class="form-section__title">{{ 'items.form.general' | transloco }}</legend>
                @if (kindPicker(); as picker) {
                  <app-dynamic-form
                    idPrefix="item-kind"
                    [fields]="picker.fields"
                    [form]="picker.form"
                    [submitted]="submitted()"
                    [serverErrors]="serverErrors()"
                  />
                }
                <app-dynamic-form
                  idPrefix="item"
                  [fields]="general.fields"
                  [form]="general.form"
                  [submitted]="submitted()"
                  [serverErrors]="serverErrors()"
                />
              </fieldset>

              @if (kindSections(); as sections) {
                <fieldset class="form-section gc-rise">
                  <legend class="form-section__title">
                    {{
                      'items.form.details'
                        | transloco: { kind: (sections.kind.labelKey | transloco) }
                    }}
                  </legend>
                  <app-dynamic-form
                    idPrefix="item-attr"
                    [fields]="sections.attributes.fields"
                    [form]="sections.attributes.form"
                    [lookups]="lookups()"
                    [submitted]="submitted()"
                    [serverErrors]="attributeErrors()"
                  />
                </fieldset>
                <fieldset class="form-section gc-rise">
                  <legend class="form-section__title">
                    {{ 'items.form.condition' | transloco }}
                  </legend>
                  <app-dynamic-form
                    idPrefix="item-condition"
                    [fields]="sections.condition.fields"
                    [form]="sections.condition.form"
                    [submitted]="submitted()"
                    [serverErrors]="conditionErrors()"
                  />
                </fieldset>
              }

              <fieldset class="form-section gc-rise">
                <legend class="form-section__title">{{ 'items.form.purchase' | transloco }}</legend>
                <app-dynamic-form
                  idPrefix="item-purchase"
                  [fields]="purchase().fields"
                  [form]="purchase().form"
                  [lookups]="lookups()"
                  [submitted]="submitted()"
                  [serverErrors]="serverErrors()"
                />
              </fieldset>

              <fieldset class="form-section gc-rise">
                <legend class="form-section__title">{{ 'items.form.notes' | transloco }}</legend>
                <app-dynamic-form
                  idPrefix="item-notes"
                  [fields]="notes().fields"
                  [form]="notes().form"
                  [submitted]="submitted()"
                  [serverErrors]="serverErrors()"
                />
              </fieldset>

              <div class="form-actions">
                <p-button
                  type="submit"
                  [label]="'common.save' | transloco"
                  [loading]="store.saving()"
                />
                <a pButton [text]="true" [routerLink]="cancelLink()">{{
                  'common.cancel' | transloco
                }}</a>
              </div>
            </form>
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
      max-width: 56rem;
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .item-form {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .form-section {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-width: 0;
      margin: 0;
      padding: 1.25rem 1.5rem 1.5rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
    }
    .form-section__title {
      float: left;
      width: 100%;
      margin-bottom: 0.25rem;
      padding: 0;
      font-family: var(--gc-font-display);
      font-size: 1.375rem;
      font-weight: 800;
    }
    .form-skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .form-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
})
export class ItemFormPage implements OnInit {
  readonly collectionId = input.required<string>();
  /** Ausente en el alta. */
  readonly itemId = input<string>();

  protected readonly store = inject(ItemEditorStore);
  private readonly builder = inject(DynamicFormBuilder);
  private readonly router = inject(Router);
  protected readonly errorKey = errorKey;
  protected readonly isNotFound = isNotFound;
  protected readonly submitted = signal(false);

  protected readonly lookups = computed<DynamicFormLookups>(() => ({
    platforms: this.store.platforms().map(({ id, name }) => ({ id, name })),
    currency: this.store.collection()?.currency ?? 'EUR',
  }));

  /** Ítem cargado una vez: los bloques se construyen con sus valores. */
  private readonly loadedItem = computed<Item | null | undefined>(() =>
    this.store.status() === 'ready' ? this.store.item() : undefined,
  );

  private readonly initialValues = computed(() => {
    const item = this.loadedItem();
    return item ? itemValues(item) : {};
  });

  protected readonly general = computed<Section | null>(() => {
    const item = this.loadedItem();
    if (item === undefined) return null;
    return this.section(GENERAL_FIELDS, item ? itemValues(item) : { status: 'owned', quantity: 1 });
  });

  protected readonly purchase = computed<Section>(() =>
    this.section(PURCHASE_FIELDS, this.initialValues()),
  );

  protected readonly notes = computed<Section>(() =>
    this.section(NOTES_FIELDS, this.initialValues()),
  );

  /** En el alta se elige la clase; en la edición no se puede cambiar. */
  protected readonly kindPicker = computed<Section | null>(() => {
    const kinds = this.store.type()?.kinds ?? [];
    if (this.loadedItem() !== null || kinds.length === 0) return null;
    const first = kinds.length === 1 ? kinds[0]?.kind : undefined;
    return this.section([kindField(kinds)], { kind: first });
  });

  /** Clase elegida: la del ítem o la del selector, que se sigue como signal. */
  private readonly selectedKind = linkedSignal<string | null>(() => {
    const item = this.loadedItem();
    if (item) return item.kind;
    const control = this.kindPicker()?.form.get('kind');
    return typeof control?.value === 'string' ? control.value : null;
  });

  protected readonly kindSections = computed<KindSections | null>(() => {
    const kind = this.store.type()?.kinds.find((k) => k.kind === this.selectedKind());
    if (!kind) return null;
    const item = this.loadedItem() ?? null;
    return {
      kind,
      attributes: this.section(kind.fields, item?.attributes ?? {}),
      condition: this.section(conditionFields(kind), conditionToForm(item?.condition ?? null)),
    };
  });

  protected readonly serverErrors = computed(() => fieldErrorsAt(this.store.saveError()));
  protected readonly attributeErrors = computed(() =>
    fieldErrorsAt(this.store.saveError(), 'attributes.'),
  );
  protected readonly conditionErrors = computed(() =>
    fieldErrorsAt(this.store.saveError(), 'condition.'),
  );

  protected readonly cancelLink = computed(() => {
    const itemId = this.itemId();
    return itemId
      ? ['/collections', this.collectionId(), 'items', itemId]
      : ['/collections', this.collectionId()];
  });

  constructor() {
    // El selector de clase es un control reactivo: su cambio reconstruye los bloques de la clase.
    effect((onCleanup) => {
      const picker = this.kindPicker();
      if (!picker) return;
      const subscription = picker.form.valueChanges.subscribe((value: Record<string, unknown>) => {
        this.selectedKind.set(typeof value['kind'] === 'string' ? value['kind'] : null);
      });
      onCleanup(() => {
        subscription.unsubscribe();
      });
    });
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    void this.store.load(this.collectionId(), this.itemId());
  }

  private section(
    fields: readonly FieldDefinition[],
    initial: Readonly<Record<string, unknown>>,
  ): Section {
    return { fields, form: this.builder.build(fields, initial, this.lookups()) };
  }

  private valueOf(section: Section, mode: DynamicFormMode): Record<string, unknown> {
    return this.builder.value(section.fields, section.form, mode, this.lookups());
  }

  async submit(): Promise<void> {
    const general = this.general();
    if (!general) return;
    this.submitted.set(true);
    const kindSections = this.kindSections();
    const sections = [
      this.kindPicker(),
      general,
      kindSections?.attributes,
      kindSections?.condition,
      this.purchase(),
      this.notes(),
    ].filter((s): s is Section => s !== null && s !== undefined);
    if (!kindSections || sections.some((s) => s.form.invalid)) {
      for (const s of sections) s.form.markAllAsTouched();
      return;
    }

    const item = this.store.item();
    const mode: DynamicFormMode = item ? 'patch' : 'create';
    const notes = this.valueOf(this.notes(), mode);
    // Las etiquetas no admiten null: vaciarlas es enviar una lista vacía.
    if (notes['tags'] === null) notes['tags'] = [];
    const common = {
      ...this.valueOf(general, mode),
      ...this.valueOf(this.purchase(), mode),
      ...notes,
      attributes: this.valueOf(kindSections.attributes, mode),
      condition: conditionFromForm(
        kindSections.condition.form.getRawValue(),
        item?.condition ?? null,
      ),
    };

    const saved = item
      ? await this.store.update(common)
      : await this.store.create({ ...common, kind: kindSections.kind.kind } as CreateItemRequest);
    if (saved) {
      await this.router.navigate(['/collections', saved.collectionId, 'items', saved.id]);
    }
  }
}
