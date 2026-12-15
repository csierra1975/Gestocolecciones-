import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { CheckboxModule } from 'primeng/checkbox';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { DynamicFieldBase } from './dynamic-field-base';

/** Una opción de una lista cerrada; las etiquetas son claves de traducción o texto literal. */
@Component({
  selector: 'app-select-field',
  imports: [ReactiveFormsModule, TranslocoPipe, SelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p-select
    [inputId]="inputId()"
    [formControl]="control()"
    [options]="field().options ?? []"
    optionValue="value"
    optionLabel="labelKey"
    [showClear]="!field().required"
    [placeholder]="'dynamicForm.choose' | transloco"
    [ariaLabelledBy]="inputId() + '-label'"
    [invalid]="invalid()"
    [fluid]="true"
  >
    <ng-template #selectedItem let-option>{{
      lookups().literalLabels ? option.labelKey : (option.labelKey | transloco)
    }}</ng-template>
    <ng-template #item let-option>{{
      lookups().literalLabels ? option.labelKey : (option.labelKey | transloco)
    }}</ng-template>
  </p-select>`,
})
export class SelectFieldComponent extends DynamicFieldBase<string | null> {}

/** Varias opciones de una lista cerrada. */
@Component({
  selector: 'app-multi-select-field',
  imports: [ReactiveFormsModule, TranslocoPipe, MultiSelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p-multiselect
    [inputId]="inputId()"
    [formControl]="control()"
    [options]="field().options ?? []"
    optionValue="value"
    optionLabel="labelKey"
    display="chip"
    [filter]="false"
    [showToggleAll]="false"
    [placeholder]="'dynamicForm.choose' | transloco"
    [ariaLabelledBy]="inputId() + '-label'"
    [invalid]="invalid()"
    [fluid]="true"
  >
    <ng-template #item let-option>{{
      lookups().literalLabels ? option.labelKey : (option.labelKey | transloco)
    }}</ng-template>
    <ng-template #selecteditems let-values>
      @for (value of values; track value; let last = $last) {
        {{ lookups().literalLabels ? labelKeyOf(value) : (labelKeyOf(value) | transloco)
        }}{{ last ? '' : ', ' }}
      }
    </ng-template>
  </p-multiselect>`,
})
export class MultiSelectFieldComponent extends DynamicFieldBase<string[]> {
  protected labelKeyOf(value: string): string {
    return this.field().options?.find((o) => o.value === value)?.labelKey ?? value;
  }
}

/** Sí o no. La etiqueta del formulario va detrás de la casilla. */
@Component({
  selector: 'app-boolean-field',
  imports: [ReactiveFormsModule, CheckboxModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p-checkbox
    [inputId]="inputId()"
    [formControl]="control()"
    [binary]="true"
    [ariaLabelledBy]="inputId() + '-label'"
    [invalid]="invalid()"
  />`,
})
export class BooleanFieldComponent extends DynamicFieldBase<boolean | null> {}

/** Plataforma del catálogo (nombres propios, no se traducen), con búsqueda. */
@Component({
  selector: 'app-platform-field',
  imports: [ReactiveFormsModule, TranslocoPipe, SelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p-select
    [inputId]="inputId()"
    [formControl]="control()"
    [options]="lookups().platforms"
    optionValue="id"
    optionLabel="name"
    [filter]="true"
    filterBy="name"
    [showClear]="!field().required"
    [placeholder]="'dynamicForm.choosePlatform' | transloco"
    [ariaLabelledBy]="inputId() + '-label'"
    [invalid]="invalid()"
    [fluid]="true"
  />`,
})
export class PlatformFieldComponent extends DynamicFieldBase<string | null> {}
