import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { InputNumberModule } from 'primeng/inputnumber';
import { RatingModule } from 'primeng/rating';
import { DynamicFieldBase } from './dynamic-field-base';

/** Número, entero o decimal según las restricciones del campo. */
@Component({
  selector: 'app-number-field',
  imports: [ReactiveFormsModule, InputNumberModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p-inputnumber
    [inputId]="inputId()"
    [formControl]="control()"
    [min]="field().constraints?.min ?? null"
    [max]="field().constraints?.max ?? null"
    [useGrouping]="field().numberFormat !== 'year'"
    [maxFractionDigits]="field().constraints?.integer ? 0 : 2"
    [ariaLabelledBy]="inputId() + '-label'"
    [invalid]="invalid()"
    [fluid]="true"
  />`,
})
export class NumberFieldComponent extends DynamicFieldBase<number | null> {}

/** Importe en la moneda de la colección; el control guarda unidades principales (12,50 €). */
@Component({
  selector: 'app-money-field',
  imports: [ReactiveFormsModule, InputNumberModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p-inputnumber
    [inputId]="inputId()"
    [formControl]="control()"
    mode="currency"
    [currency]="lookups().currency"
    [min]="0"
    [ariaLabelledBy]="inputId() + '-label'"
    [invalid]="invalid()"
    [fluid]="true"
  />`,
})
export class MoneyFieldComponent extends DynamicFieldBase<number | null> {}

/** Valoración de 1 a 5. */
@Component({
  selector: 'app-rating-field',
  imports: [ReactiveFormsModule, TranslocoPipe, RatingModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div
    role="group"
    [id]="inputId()"
    [attr.aria-labelledby]="inputId() + '-label'"
    [attr.aria-describedby]="describedBy()"
  >
    <p-rating [formControl]="control()" [stars]="5" />
    <span class="rating-value" aria-live="polite">{{
      'dynamicForm.ratingValue' | transloco: { value: control().value ?? 0 }
    }}</span>
  </div>`,
  styles: `
    .rating-value {
      margin-inline-start: 0.75rem;
      color: var(--p-text-muted-color);
    }
  `,
})
export class RatingFieldComponent extends DynamicFieldBase<number | null> {}
