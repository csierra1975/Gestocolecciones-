import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  type OnInit,
} from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { FieldDefinition, ItemKindDefinition } from '@gestocolecciones/contracts';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { injectActiveLang } from '../../core/i18n/active-lang';
import { AgentDrafts, type AgentDraft, type DraftResult } from '../../core/agent/agent-drafts';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { merge } from 'rxjs';
import type { CreateItemRequest } from '../../data-access/api/generated/models/create-item-request';
import type { Item } from '../../data-access/api/generated/models/item';
import {
  DynamicFormBuilder,
  type DynamicFormGroup,
  type DynamicFormMode,
} from '../../shared/dynamic-form/dynamic-form-builder';
import { DynamicFormComponent } from '../../shared/dynamic-form/dynamic-form.component';
import type { DynamicFormLookups } from '../../shared/dynamic-form/field-type';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { errorKey, fieldErrorsAt, isNotFound } from './feedback';
import type { WorkDetails } from '../../data-access/metadata/work-metadata-api.service';
import { GameSearchComponent, type PickedGame } from './game-search.component';
import { providerName } from './metadata-providers';
import { WorkSearchComponent, workSearchKey } from './work-search.component';
import { ItemEditorStore } from './item-editor.store';
import {
  conditionFields,
  conditionFromForm,
  conditionToForm,
  recheckGrading,
  requireCompleteGrading,
  customFieldDefinitions,
  definedCustomValues,
  GENERAL_FIELDS,
  itemValues,
  kindField,
  NOTES_FIELDS,
  SHARING_FIELDS,
  PURCHASE_FIELDS,
} from './item-form-model';

/** Tipo con buscador propio (plataformas, etiquetas, foto y voz); los demás usan el común. */
const GAMES_TYPE_ID = 'videogames';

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
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    CheckboxModule,
    MessageModule,
    SkeletonModule,
    DynamicFormComponent,
    LoadErrorComponent,
    GameSearchComponent,
    WorkSearchComponent,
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
          <a pButton severity="contrast" [outlined]="true" [routerLink]="cancelLink()"
            ><i class="pi pi-arrow-left" aria-hidden="true"></i>{{ 'common.back' | transloco }}</a
          >
        }
        @case ('ready') {
          @if (agentFilled()) {
            <p-message severity="info">{{ 'agent.filled' | transloco }}</p-message>
          }
          @if (assisted(); as type) {
            @if (pickedWork(); as game) {
              <div class="picked panel gc-rise" aria-live="polite">
                <p class="picked__text">
                  {{ pickedKey() | transloco: { title: game.title } }}
                  <a [href]="game.sourceUrl" target="_blank" rel="noopener noreferrer">{{
                    'items.search.attribution' | transloco: { provider: game.providerName }
                  }}</a>
                </p>
                <p-button
                  icon="pi pi-times"
                  [outlined]="true"
                  severity="contrast"
                  [label]="'items.search.unlink' | transloco"
                  (onClick)="unlink()"
                />
                @if (pickedPhoto()) {
                  <div class="picked__photo">
                    <p-checkbox
                      inputId="picked-save-photo"
                      [binary]="true"
                      [ngModel]="savePhoto()"
                      (ngModelChange)="savePhoto.set($event)"
                    />
                    <label for="picked-save-photo">{{
                      'items.search.cover.savePhoto' | transloco
                    }}</label>
                  </div>
                }
              </div>
            } @else if (type.id === gamesTypeId) {
              <app-game-search [platforms]="store.platforms()" (picked)="applyPick($event)" />
            } @else {
              <app-work-search
                [typeId]="type.id"
                [work]="type.work"
                (picked)="applyWorkPick($event)"
              />
            }
          }
          @if (general(); as general) {
            <form class="item-form" [formGroup]="general.form" (ngSubmit)="submit()" novalidate>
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

              @if (custom(); as custom) {
                <fieldset class="form-section gc-rise">
                  <legend class="form-section__title">
                    {{ 'items.form.customFields' | transloco }}
                  </legend>
                  <app-dynamic-form
                    idPrefix="item-custom"
                    [fields]="custom.fields"
                    [form]="custom.form"
                    [lookups]="customLookups()"
                    [submitted]="submitted()"
                    [serverErrors]="customErrors()"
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

              <div class="form-feedback" aria-live="polite">
                @if (invalidFields(); as labels) {
                  <p-message severity="error">{{
                    'items.form.invalidFields' | transloco: { fields: labels }
                  }}</p-message>
                } @else if (store.saveError(); as error) {
                  <p-message severity="error">{{ errorKey(error.code) | transloco }}</p-message>
                }
              </div>
              <div class="form-actions">
                <p-button
                  icon="pi pi-check"
                  type="submit"
                  [label]="'common.save' | transloco"
                  [loading]="store.saving()"
                />
                <a pButton [outlined]="true" [routerLink]="cancelLink()"
                  ><i class="pi pi-times" aria-hidden="true"></i
                  >{{ 'common.cancel' | transloco }}</a
                >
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
      max-width: var(--gc-page-medium);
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
    .picked {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 1rem 1.25rem;
      border-radius: var(--gc-radius-panel);
      background: var(--gc-mint-tint);
    }
    .picked__photo {
      display: flex;
      flex-basis: 100%;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
    }
    .picked__text {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0;
      font-weight: 700;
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
  private readonly transloco = inject(TranslocoService);
  private readonly lang = injectActiveLang();
  private readonly focusFirstError = injectFocusFirstError();
  protected readonly errorKey = errorKey;
  protected readonly isNotFound = isNotFound;
  protected readonly submitted = signal(false);

  protected readonly lookups = computed<DynamicFormLookups>(() => ({
    platforms: this.store.platforms().map(({ id, name }) => ({ id, name })),
    currency: this.store.collection()?.currency ?? 'EUR',
    literalLabels: false,
  }));

  /** Los campos propios llevan etiquetas escritas por la persona, no claves de traducción. */
  protected readonly customLookups = computed<DynamicFormLookups>(() => ({
    ...this.lookups(),
    literalLabels: true,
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
    this.section([...NOTES_FIELDS, ...SHARING_FIELDS], this.initialValues()),
  );

  /** Campos propios de la colección; null si no tiene ninguno. */
  protected readonly custom = computed<Section | null>(() => {
    const item = this.loadedItem();
    if (item === undefined) return null;
    const fields = customFieldDefinitions(this.store.collection());
    if (fields.length === 0) return null;
    return this.section(fields, definedCustomValues(fields, item?.customValues));
  });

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
    const condition = this.section(conditionFields(kind), conditionToForm(item?.condition ?? null));
    requireCompleteGrading(condition.form);
    return {
      kind,
      attributes: this.section(kind.fields, item?.attributes ?? {}),
      condition,
    };
  });

  protected readonly gamesTypeId = GAMES_TYPE_ID;

  /** Tipo con alta asistida y la definición de su obra: solo al crear y si el tipo la tiene. */
  protected readonly assisted = computed(() => {
    const type = this.store.type();
    return this.loadedItem() === null && type?.work ? { id: type.id, work: type.work } : null;
  });

  /** «Juego elegido» o «Película elegida». */
  protected readonly pickedKey = computed(() =>
    workSearchKey(this.assisted()?.id ?? GAMES_TYPE_ID, 'picked'),
  );

  /** Obra elegida en el buscador: el ítem se enlazará con su ficha al guardar. */
  protected readonly pickedWork = signal<{
    readonly provider: string;
    readonly providerName: string;
    readonly externalId: string;
    readonly title: string;
    readonly sourceUrl: string;
  } | null>(null);

  /** Foto de la portada con la que se identificó el juego; solo se guarda si se pide. */
  protected readonly pickedPhoto = signal<Blob | null>(null);
  protected readonly savePhoto = signal(false);

  protected readonly serverErrors = computed(() => fieldErrorsAt(this.store.saveError()));
  protected readonly attributeErrors = computed(() =>
    fieldErrorsAt(this.store.saveError(), 'attributes.'),
  );
  protected readonly customErrors = computed(() =>
    fieldErrorsAt(this.store.saveError(), 'customValues.'),
  );
  protected readonly conditionErrors = computed(() =>
    fieldErrorsAt(this.store.saveError(), 'condition.'),
  );

  /** Todos los bloques del formulario, en el orden en que se pintan. */
  private readonly sections = computed<Section[]>(() =>
    [
      this.kindPicker(),
      this.general(),
      this.kindSections()?.attributes,
      this.kindSections()?.condition,
      this.custom(),
      this.purchase(),
      this.notes(),
    ].filter((s): s is Section => s !== null && s !== undefined),
  );

  /** Cambia con cada validación: la validez de los controles no es una signal. */
  private readonly validated = signal(0);

  /** Tras enviar, los nombres de los campos que faltan por corregir; null si no hay ninguno. */
  protected readonly invalidFields = computed<string | null>(() => {
    this.validated();
    const lang = this.lang();
    if (!this.submitted()) return null;
    const labels = this.sections().flatMap((section) =>
      section.fields
        .filter(({ key }) => section.form.get(key)?.invalid)
        .map(({ labelKey }) =>
          section === this.custom() ? labelKey : this.transloco.translate(labelKey, {}, lang),
        ),
    );
    return labels.length > 0 ? labels.join(', ') : null;
  });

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
    effect((onCleanup) => {
      const subscription = merge(...this.sections().map((s) => s.form.statusChanges)).subscribe(
        () => {
          this.validated.update((n) => n + 1);
        },
      );
      onCleanup(() => {
        subscription.unsubscribe();
      });
    });
    // Borrador de un agente (ADR 088): solo en el alta de esta colección, y no se envía.
    effect(() => {
      const pending = this.agentDrafts.pending();
      if (pending?.draft.form !== 'item' || !this.general() || this.itemId()) return;
      const { draft } = pending;
      if (
        draft.collectionId !== this.collectionId() ||
        this.store.collection()?.id !== draft.collectionId
      ) {
        return;
      }
      untracked(() => {
        pending.done(this.applyDraft(draft));
        this.agentFilled.set(true);
      });
    });
  }

  protected readonly agentFilled = signal(false);
  private readonly agentDrafts = inject(AgentDrafts);

  private applyDraft(draft: Extract<AgentDraft, { form: 'item' }>): DraftResult {
    const filled: string[] = [];
    const rejected: string[] = [];
    const report = (key: string, done: boolean) => (done ? filled : rejected).push(key);
    if (draft.work) {
      this.pickedPhoto.set(null);
      this.savePhoto.set(false);
      this.applyWork(draft.work);
      filled.push('work');
    }
    if (draft.title) {
      // Otro título sin ficha: la que hubiera enlazada era de otra obra.
      if (!draft.work) this.unlink();
      this.general()?.form.get('title')?.setValue(draft.title);
      report('title', true);
    }
    if (draft.kind) {
      const known = this.store.type()?.kinds.some((k) => k.kind === draft.kind) ?? false;
      if (known) {
        this.kindPicker()?.form.get('kind')?.setValue(draft.kind);
        this.selectedKind.set(draft.kind);
      }
      report('kind', known);
    }
    if (draft.platformId) {
      const control = this.kindSections()?.attributes.form.get('platform');
      const known = this.store.platforms().some((p) => p.id === draft.platformId);
      if (known) control?.setValue(draft.platformId);
      report('platformId', known && control !== undefined && control !== null);
    }
    return { filled, rejected };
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

  /**
   * Precarga el formulario con la ficha elegida: título, clase y plataforma. El resto son
   * datos de la copia (estado, precio, conservación) y se quedan para la persona.
   */
  protected unlink(): void {
    this.pickedWork.set(null);
    this.pickedPhoto.set(null);
    this.savePhoto.set(false);
  }

  protected applyPick({ details, platformId, photo, copy }: PickedGame): void {
    this.pickedPhoto.set(photo);
    this.savePhoto.set(false);
    this.applyWork(details);
    const known = new Set(this.store.platforms().map((p) => p.id));
    const platform = platformId ?? details.platformIds.find((id) => known.has(id)) ?? null;
    const attributes = this.kindSections()?.attributes.form;
    if (platform) attributes?.get('platform')?.setValue(platform);
    // Lo que se dijo de la copia al dictar el juego (ADR 072); lo no dicho se queda como está.
    if (copy?.format) attributes?.get('format')?.setValue(copy.format);
    if (copy?.completeness) attributes?.get('completeness')?.setValue(copy.completeness);
    if (copy?.edition) attributes?.get('edition')?.setValue(copy.edition);
  }

  /** Obra del buscador común: título y clase; lo demás son datos de la copia. */
  protected applyWorkPick(details: WorkDetails): void {
    this.pickedPhoto.set(null);
    this.savePhoto.set(false);
    this.applyWork(details);
  }

  private applyWork(details: {
    readonly provider: string;
    readonly externalId: string;
    readonly title: string;
    readonly sourceUrl: string;
  }): void {
    this.general()?.form.get('title')?.setValue(details.title);
    const kind = this.assisted()?.work.kind;
    const kinds = this.store.type()?.kinds ?? [];
    if (kind && kinds.some((k) => k.kind === kind)) {
      this.kindPicker()?.form.get('kind')?.setValue(kind);
      this.selectedKind.set(kind);
    }
    this.pickedWork.set({
      provider: details.provider,
      providerName: providerName(details.provider),
      externalId: details.externalId,
      title: details.title,
      sourceUrl: details.sourceUrl,
    });
  }

  async submit(): Promise<void> {
    const general = this.general();
    if (!general) return;
    this.submitted.set(true);
    const kindSections = this.kindSections();
    if (kindSections) recheckGrading(kindSections.condition.form);
    const sections = this.sections();
    if (!kindSections || sections.some((s) => s.form.invalid)) {
      for (const s of sections) s.form.markAllAsTouched();
      this.validated.update((n) => n + 1);
      this.focusFirstError();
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
      ...this.customValuesOf(mode),
    };

    const saved = item
      ? await this.store.update(common)
      : await this.store.create({
          ...common,
          kind: kindSections.kind.kind,
          ...this.metadataLink(),
        } as CreateItemRequest);
    const photo = this.pickedPhoto();
    if (saved && !item && photo && this.savePhoto()) {
      await this.store.attachPhoto(saved, photo);
    }
    if (saved) {
      await this.router.navigate(['/collections', saved.collectionId, 'items', saved.id]);
    } else {
      this.focusFirstError();
    }
  }

  private customValuesOf(mode: DynamicFormMode): Pick<CreateItemRequest, 'customValues'> {
    const custom = this.custom();
    return custom ? { customValues: this.valueOf(custom, mode) } : {};
  }

  private metadataLink(): Pick<CreateItemRequest, 'metadata'> {
    const work = this.pickedWork();
    return work ? { metadata: { provider: work.provider, externalId: work.externalId } } : {};
  }
}
