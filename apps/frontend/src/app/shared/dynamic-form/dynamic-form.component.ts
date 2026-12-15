import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type Type,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { FieldDefinition } from '@gestocolecciones/contracts';
import { FieldErrorComponent } from '../ui/field-error.component';
import type { DynamicFormGroup } from './dynamic-form-builder';
import { dynamicFieldError } from './field-errors';
import { EMPTY_LOOKUPS, type DynamicFormLookups } from './field-type';
import { FIELD_TYPE_REGISTRY } from './field-type-registry';

interface FieldView {
  readonly field: FieldDefinition;
  readonly component: Type<unknown>;
  readonly inputId: string;
  readonly inline: boolean;
}

/**
 * Pinta los campos de un esquema sobre un grupo creado con DynamicFormBuilder. Cada campo se
 * dibuja con el componente registrado para su tipo de dato; la etiqueta es una clave de
 * traducción (o texto literal si `lookups.literalLabels`) y el error combina la validación local con la del backend.
 */
@Component({
  selector: 'app-dynamic-form',
  imports: [NgComponentOutlet, TranslocoPipe, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dynamic-form">
      @for (view of views(); track view.field.key) {
        <div class="dynamic-field" [class.dynamic-field--inline]="view.inline">
          <label
            class="dynamic-field__label"
            [id]="view.inputId + '-label'"
            [attr.for]="view.inputId"
          >
            {{ lookups().literalLabels ? view.field.labelKey : (view.field.labelKey | transloco) }}
            @if (view.field.required) {
              <span class="dynamic-field__required">
                <span aria-hidden="true">*</span>
                <span class="visually-hidden">{{ 'dynamicForm.required' | transloco }}</span>
              </span>
            }
          </label>
          <ng-container
            *ngComponentOutlet="
              view.component;
              inputs: {
                field: view.field,
                control: form().controls[view.field.key],
                inputId: view.inputId,
                describedBy: errorOf(view.field.key) ? view.inputId + '-error' : null,
                invalid: errorOf(view.field.key) !== null,
                lookups: lookups(),
              }
            "
          />
          @if (errorOf(view.field.key); as key) {
            <app-field-error [id]="view.inputId + '-error'" [messageKey]="key" />
          }
        </div>
      }
    </div>
  `,
  styles: `
    .dynamic-form {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
      gap: 1rem 1.5rem;
    }
    .dynamic-field {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      min-width: 0;
    }
    .dynamic-field--inline {
      flex-direction: row-reverse;
      justify-content: flex-end;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
      min-height: 44px;
    }
    .dynamic-field--inline app-field-error {
      flex-basis: 100%;
    }
    .dynamic-field__required {
      color: var(--p-text-muted-color);
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class DynamicFormComponent {
  readonly fields = input.required<readonly FieldDefinition[]>();
  readonly form = input.required<DynamicFormGroup>();
  readonly lookups = input<DynamicFormLookups>(EMPTY_LOOKUPS);
  /** Prefijo de los ids, para que dos formularios en la misma página no choquen. */
  readonly idPrefix = input('field');
  readonly submitted = input(false);
  /** Códigos de error del backend por clave de campo. */
  readonly serverErrors = input<Readonly<Record<string, string>>>({});

  private readonly registry = inject(FIELD_TYPE_REGISTRY);

  protected readonly views = computed<FieldView[]>(() =>
    this.fields().map((field) => ({
      field,
      component: this.registry.get(field.dataType).component,
      inputId: `${this.idPrefix()}-${field.key}`,
      inline: field.dataType === 'boolean',
    })),
  );

  protected errorOf(key: string): string | null {
    const control = this.form().get(key);
    return control !== null
      ? dynamicFieldError(control, this.submitted(), this.serverErrors()[key])
      : null;
  }
}
