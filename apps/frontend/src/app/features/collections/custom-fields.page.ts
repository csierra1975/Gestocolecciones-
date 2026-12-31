import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { FieldDefinition } from '@gestocolecciones/contracts';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { injectActiveLang } from '../../core/i18n/active-lang';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import {
  CUSTOM_FIELD_DATA_TYPES,
  customFieldGroup,
  customFieldsForm,
  customFieldsRequest,
  draftFromTemplate,
  isChoice,
  MAX_CUSTOM_FIELDS,
  MAX_CUSTOM_LABEL_LENGTH,
  MAX_CUSTOM_OPTIONS,
  optionGroup,
  type CustomFieldGroup,
  type CustomFieldsForm,
} from './custom-fields-model';
import { CustomFieldsStore } from './custom-fields.store';
import { errorKey, isNotFound } from './feedback';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

/** Códigos de error de campos propios con traducción en `customFields.errors.*`. */
const CUSTOM_FIELD_ERRORS = new Set([
  'required',
  'too_long',
  'duplicate_label',
  'too_many_fields',
  'too_many_options',
  'data_type_change',
  'unexpected_options',
  'unknown_option',
  'unknown_field',
  'invalid_constraints',
  'invalid_data_type',
]);

const customErrorKey = (code: string): string =>
  `customFields.errors.${CUSTOM_FIELD_ERRORS.has(code) ? code : 'invalid'}`;

/**
 * Campos propios de una colección (`/collections/:collectionId/fields`): la persona añade los
 * datos que quiera guardar en sus ítems, desde cero o partiendo de una plantilla del tipo.
 */
@Component({
  selector: 'app-custom-fields-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    CheckboxModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    SkeletonModule,
    FieldErrorComponent,
    LoadErrorComponent,
    BackLinkComponent,
  ],
  providers: [CustomFieldsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <nav [attr.aria-label]="'common.breadcrumb' | transloco">
        <app-back-link [link]="backLink()" [label]="'collections.items.back' | transloco" />
      </nav>
      <header class="page-intro">
        <h1 class="page-title">{{ 'customFields.title' | transloco }}</h1>
        @if (store.collection(); as collection) {
          <p class="page-subtitle">{{ collection.name }}</p>
        }
        <p class="page-description">{{ 'customFields.intro' | transloco }}</p>
      </header>

      @switch (store.status()) {
        @case ('loading') {
          <div class="form-skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
            <p-skeleton height="6rem" />
            <p-skeleton height="6rem" />
          </div>
        }
        @case ('error') {
          <app-load-error
            [messageKey]="errorKey(store.loadErrorCode() ?? '')"
            [retryable]="!isNotFound(store.loadErrorCode())"
            (retry)="load()"
          />
        }
        @case ('ready') {
          @if (form(); as form) {
            @if (templates().length > 0) {
              <div class="templates panel gc-rise">
                <label class="templates__label" id="custom-template-label" for="custom-template">{{
                  'customFields.fromTemplate' | transloco
                }}</label>
                <div class="templates__row">
                  <p-select
                    inputId="custom-template"
                    class="templates__select"
                    [formControl]="templatePick"
                    [options]="templates()"
                    optionValue="key"
                    optionLabel="labelKey"
                    [placeholder]="'customFields.templatePlaceholder' | transloco"
                    ariaLabelledBy="custom-template-label"
                  >
                    <ng-template #selectedItem let-t>{{ t.labelKey | transloco }}</ng-template>
                    <ng-template #item let-t>{{ t.labelKey | transloco }}</ng-template>
                  </p-select>
                  <p-button
                    icon="pi pi-plus"
                    [label]="'customFields.addTemplate' | transloco"
                    [outlined]="true"
                    [disabled]="!templatePick.value || full()"
                    (onClick)="addTemplate()"
                  />
                </div>
              </div>
            }

            <form class="fields" [formGroup]="root()" (ngSubmit)="submit()" novalidate>
              <div aria-live="polite">
                @if (store.saveError(); as error) {
                  <p-message severity="error">{{ saveErrorKey() | transloco }}</p-message>
                }
              </div>

              @for (group of form.controls; track group; let i = $index; let last = $last) {
                <fieldset class="field-card panel" [formGroup]="group">
                  <legend class="visually-hidden">
                    {{ 'customFields.fieldNumber' | transloco: { n: i + 1 } }}
                  </legend>
                  <div class="field-card__main">
                    <div class="control">
                      <label [for]="'cf-label-' + i">{{ 'customFields.label' | transloco }}</label>
                      <input
                        pInputText
                        type="text"
                        [id]="'cf-label-' + i"
                        formControlName="label"
                        [attr.maxlength]="maxLabel"
                        [attr.aria-invalid]="labelError(group, i) !== null"
                        [attr.aria-describedby]="
                          labelError(group, i) ? 'cf-label-' + i + '-error' : null
                        "
                        [fluid]="true"
                      />
                      @if (labelError(group, i); as key) {
                        <app-field-error [id]="'cf-label-' + i + '-error'" [messageKey]="key" />
                      }
                    </div>
                    <div class="control">
                      <label [id]="'cf-type-' + i + '-label'" [for]="'cf-type-' + i">{{
                        'customFields.dataType' | transloco
                      }}</label>
                      <p-select
                        [inputId]="'cf-type-' + i"
                        formControlName="dataType"
                        [options]="dataTypes"
                        [ariaLabelledBy]="'cf-type-' + i + '-label'"
                        [fluid]="true"
                      >
                        <ng-template #selectedItem let-t>{{
                          'customFields.dataTypes.' + t | transloco
                        }}</ng-template>
                        <ng-template #item let-t>{{
                          'customFields.dataTypes.' + t | transloco
                        }}</ng-template>
                      </p-select>
                      @if (group.controls.key.value) {
                        <small class="hint">{{ 'customFields.typeLocked' | transloco }}</small>
                      }
                    </div>
                    <div class="control control--inline">
                      <p-checkbox
                        [inputId]="'cf-required-' + i"
                        formControlName="required"
                        [binary]="true"
                      />
                      <label [for]="'cf-required-' + i">{{
                        'customFields.required' | transloco
                      }}</label>
                    </div>
                    <div class="control control--inline">
                      <p-checkbox
                        [inputId]="'cf-public-' + i"
                        formControlName="public"
                        [binary]="true"
                      />
                      <label [for]="'cf-public-' + i">{{
                        'customFields.public' | transloco
                      }}</label>
                    </div>
                  </div>

                  @if (isChoice(group.controls.dataType.value)) {
                    <div class="options">
                      <p class="options__title">{{ 'customFields.options' | transloco }}</p>
                      @for (
                        option of group.controls.options.controls;
                        track option;
                        let j = $index
                      ) {
                        <div class="option" [formGroup]="option">
                          <input
                            pInputText
                            type="text"
                            formControlName="label"
                            [attr.maxlength]="maxLabel"
                            [attr.aria-label]="
                              'customFields.optionNumber' | transloco: { n: j + 1 }
                            "
                            [attr.aria-invalid]="optionInvalid(option.controls.label)"
                          />
                          <p-button
                            icon="pi pi-times"
                            [text]="true"
                            severity="secondary"
                            [ariaLabel]="'customFields.removeOption' | transloco: { n: j + 1 }"
                            (onClick)="removeOption(group, j)"
                          />
                        </div>
                      } @empty {
                        <p class="hint">{{ 'customFields.noOptions' | transloco }}</p>
                      }
                      @if (optionsError(group, i); as key) {
                        <app-field-error [id]="'cf-options-' + i + '-error'" [messageKey]="key" />
                      }
                      <p-button
                        icon="pi pi-plus"
                        [outlined]="true"
                        [label]="'customFields.addOption' | transloco"
                        [disabled]="group.controls.options.length >= maxOptions"
                        (onClick)="addOption(group)"
                      />
                    </div>
                  }

                  <div class="field-card__actions">
                    <p-button
                      icon="pi pi-arrow-up"
                      [text]="true"
                      severity="secondary"
                      [disabled]="i === 0"
                      [ariaLabel]="'customFields.moveUp' | transloco: { n: i + 1 }"
                      (onClick)="move(i, -1)"
                    />
                    <p-button
                      icon="pi pi-arrow-down"
                      [text]="true"
                      severity="secondary"
                      [disabled]="last"
                      [ariaLabel]="'customFields.moveDown' | transloco: { n: i + 1 }"
                      (onClick)="move(i, 1)"
                    />
                    <p-button
                      icon="pi pi-trash"
                      [outlined]="true"
                      severity="danger"
                      [label]="'customFields.remove' | transloco"
                      (onClick)="remove(i)"
                    />
                  </div>
                </fieldset>
              } @empty {
                <p class="empty panel">{{ 'customFields.empty' | transloco }}</p>
              }

              @if (hasSavedRemovals()) {
                <p-message severity="warn">{{
                  'customFields.removalWarning' | transloco
                }}</p-message>
              }

              <div class="form-actions">
                <p-button
                  icon="pi pi-plus"
                  [outlined]="true"
                  [label]="'customFields.add' | transloco"
                  [disabled]="full()"
                  (onClick)="add()"
                />
                <span class="form-actions__spacer"></span>
                <a pButton [outlined]="true" [routerLink]="backLink()"
                  ><i class="pi pi-times" aria-hidden="true"></i
                  >{{ 'common.cancel' | transloco }}</a
                >
                <p-button
                  icon="pi pi-check"
                  type="submit"
                  [label]="'common.save' | transloco"
                  [loading]="store.saving()"
                />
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
    .page-intro {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-subtitle {
      margin: 0;
      font-family: var(--gc-font-display);
      font-weight: 800;
    }
    .page-description,
    .hint,
    .empty {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .templates {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 1rem 1.25rem;
      background: var(--gc-mint-tint);
    }
    .templates__label {
      font-weight: 700;
    }
    .templates__row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .templates__select {
      flex: 1 1 14rem;
    }
    .fields {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .field-card {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-width: 0;
      margin: 0;
      padding: 1.25rem 1.5rem;
      border: var(--gc-outline);
      transition:
        transform 160ms ease-out,
        box-shadow 160ms ease-out;
    }
    .field-card:focus-within {
      box-shadow: var(--gc-shadow-pop);
    }
    .field-card__main {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
      gap: 1rem 1.25rem;
      align-items: start;
    }
    .control {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      min-width: 0;
    }
    .control--inline {
      flex-direction: row;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
      align-self: end;
    }
    .options {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .options__title {
      margin: 0;
      font-weight: 700;
    }
    .option {
      display: flex;
      gap: 0.25rem;
      align-items: center;
    }
    .option input {
      flex: 1;
      min-width: 0;
    }
    .field-card__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.25rem;
    }
    .empty {
      padding: 1.5rem;
      text-align: center;
    }
    .form-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .form-actions__spacer {
      flex: 1;
    }
    .form-skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    @media (prefers-reduced-motion: reduce) {
      .field-card {
        transition: none;
      }
    }
  `,
})
export class CustomFieldsPage implements OnInit {
  readonly collectionId = input.required<string>();

  protected readonly store = inject(CustomFieldsStore);
  private readonly focusFirstError = injectFocusFirstError();
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = injectActiveLang();
  protected readonly errorKey = errorKey;
  protected readonly isNotFound = isNotFound;
  protected readonly isChoice = isChoice;
  protected readonly dataTypes = CUSTOM_FIELD_DATA_TYPES;
  protected readonly maxLabel = MAX_CUSTOM_LABEL_LENGTH;
  protected readonly maxOptions = MAX_CUSTOM_OPTIONS;
  protected readonly submitted = signal(false);
  protected readonly templatePick = new FormControl<string | null>(null);
  /** Cambia con cada alta, baja o reordenación, para recalcular lo que depende de la lista. */
  private readonly revision = signal(0);

  protected readonly backLink = computed(() => ['/collections', this.collectionId()]);

  /** El formulario se crea una vez cargada la colección. */
  protected readonly form = computed<CustomFieldsForm | null>(() =>
    this.store.status() === 'ready' ? customFieldsForm(this.store.collection()) : null,
  );

  /** Raíz del formulario, para que el envío pase por Angular (ngSubmit). */
  protected readonly root = computed(
    () => new FormGroup({ fields: this.form() ?? new FormArray<CustomFieldGroup>([]) }),
  );

  protected readonly full = computed(() => {
    this.revision();
    return (this.form()?.length ?? 0) >= MAX_CUSTOM_FIELDS;
  });

  /** Plantillas del tipo cuya etiqueta (traducida) aún no está entre los campos. */
  protected readonly templates = computed<FieldDefinition[]>(() => {
    this.revision();
    this.lang();
    const used = new Set(
      (this.form()?.controls ?? []).map((g) => g.controls.label.value.trim().toLowerCase()),
    );
    return (this.store.type()?.customFieldTemplates ?? []).filter(
      (t) => !used.has(this.transloco.translate(t.labelKey).trim().toLowerCase()),
    );
  });

  /** Hay campos guardados que se van a borrar: sus valores en los ítems dejarán de verse. */
  protected readonly hasSavedRemovals = computed(() => {
    this.revision();
    const kept = new Set((this.form()?.controls ?? []).map((g) => g.controls.key.value));
    return (this.store.collection()?.customFields ?? []).some((f) => !kept.has(f.key));
  });

  /** Errores del backend por ruta (`customFields.<i>.label`...). */
  private readonly serverErrors = computed<ReadonlyMap<string, string>>(
    () =>
      new Map(
        (this.store.saveError()?.problem?.errors ?? []).map((e) => [e.path, e.code] as const),
      ),
  );

  protected readonly saveErrorKey = computed(() => {
    const error = this.store.saveError();
    if (!error) return '';
    const general = this.serverErrors().get('customFields');
    if (general) return customErrorKey(general);
    return errorKey(error.code);
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    void this.store.load(this.collectionId());
  }

  protected labelError(group: CustomFieldGroup, index: number): string | null {
    const control = group.controls.label;
    if (control.errors && (control.touched || this.submitted())) {
      return customErrorKey(control.hasError('required') ? 'required' : 'too_long');
    }
    const server =
      this.serverErrors().get(`customFields.${String(index)}.label`) ??
      this.serverErrors().get(`customFields.${String(index)}.dataType`);
    return server ? customErrorKey(server) : null;
  }

  protected optionsError(group: CustomFieldGroup, index: number): string | null {
    const options = group.controls.options;
    if (this.submitted() && options.length === 0) return customErrorKey('required');
    if (options.invalid && (options.touched || this.submitted())) {
      return customErrorKey('optionLabel');
    }
    const prefix = `customFields.${String(index)}.options`;
    const server = [...this.serverErrors()].find(([path]) => path.startsWith(prefix));
    return server ? customErrorKey(server[1]) : null;
  }

  protected optionInvalid(control: FormControl<string>): boolean {
    return control.invalid && (control.touched || this.submitted());
  }

  protected add(): void {
    this.form()?.push(customFieldGroup({ label: '', dataType: 'text' }));
    this.changed();
  }

  protected addTemplate(): void {
    const key = this.templatePick.value;
    const template = this.store.type()?.customFieldTemplates.find((t) => t.key === key);
    const draft = template ? draftFromTemplate(template, (k) => this.transloco.translate(k)) : null;
    if (!draft) return;
    this.form()?.push(customFieldGroup(draft));
    this.templatePick.setValue(null);
    this.changed();
  }

  protected remove(index: number): void {
    this.form()?.removeAt(index);
    this.changed();
  }

  protected move(index: number, delta: -1 | 1): void {
    const form = this.form();
    const group = form?.at(index);
    if (!form || !group) return;
    form.removeAt(index);
    form.insert(index + delta, group);
    this.changed();
  }

  protected addOption(group: CustomFieldGroup): void {
    group.controls.options.push(optionGroup());
  }

  protected removeOption(group: CustomFieldGroup, index: number): void {
    group.controls.options.removeAt(index);
  }

  private changed(): void {
    this.revision.update((n) => n + 1);
    // Las rutas de los errores del backend son posiciones: tras mover o borrar ya no valen.
    this.store.clearSaveError();
  }

  async submit(): Promise<void> {
    const form = this.form();
    if (!form) return;
    this.submitted.set(true);
    const missingOptions = form.controls.some(
      (g) => isChoice(g.controls.dataType.value) && g.controls.options.length === 0,
    );
    if (form.invalid || missingOptions) {
      form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    const saved = await this.store.save(customFieldsRequest(form));
    if (saved) await this.router.navigate(['/collections', saved.id]);
  }
}
