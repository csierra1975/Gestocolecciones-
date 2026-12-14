import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { DynamicFieldBase } from './dynamic-field-base';

/** Texto corto. */
@Component({
  selector: 'app-text-field',
  imports: [ReactiveFormsModule, InputTextModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<input
    pInputText
    type="text"
    [id]="inputId()"
    [formControl]="control()"
    [attr.maxlength]="field().constraints?.maxLength ?? null"
    [attr.aria-invalid]="invalid()"
    [attr.aria-describedby]="describedBy()"
    [attr.aria-required]="field().required"
    [fluid]="true"
  />`,
})
export class TextFieldComponent extends DynamicFieldBase<string> {}

/** Texto largo. */
@Component({
  selector: 'app-long-text-field',
  imports: [ReactiveFormsModule, TextareaModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<textarea
    pTextarea
    rows="4"
    [id]="inputId()"
    [formControl]="control()"
    [autoResize]="true"
    [attr.aria-invalid]="invalid()"
    [attr.aria-describedby]="describedBy()"
    [attr.aria-required]="field().required"
    [fluid]="true"
  ></textarea>`,
})
export class LongTextFieldComponent extends DynamicFieldBase<string> {}

/** URL (http o https). */
@Component({
  selector: 'app-url-field',
  imports: [ReactiveFormsModule, InputTextModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<input
    pInputText
    type="url"
    inputmode="url"
    [id]="inputId()"
    [formControl]="control()"
    [attr.aria-invalid]="invalid()"
    [attr.aria-describedby]="describedBy()"
    [attr.aria-required]="field().required"
    [fluid]="true"
  />`,
})
export class UrlFieldComponent extends DynamicFieldBase<string> {}

/** Fecha sin hora con el selector nativo del navegador (accesible y localizado). */
@Component({
  selector: 'app-date-field',
  imports: [ReactiveFormsModule, InputTextModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<input
    pInputText
    type="date"
    [id]="inputId()"
    [formControl]="control()"
    [attr.aria-invalid]="invalid()"
    [attr.aria-describedby]="describedBy()"
    [attr.aria-required]="field().required"
    [fluid]="true"
  />`,
})
export class DateFieldComponent extends DynamicFieldBase<string> {}

/** Lista de textos: una entrada por línea. */
@Component({
  selector: 'app-text-list-field',
  imports: [ReactiveFormsModule, TextareaModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<textarea
    pTextarea
    rows="3"
    [id]="inputId()"
    [formControl]="control()"
    [autoResize]="true"
    [attr.aria-invalid]="invalid()"
    [attr.aria-describedby]="describedBy()"
    [attr.aria-required]="field().required"
    [fluid]="true"
  ></textarea>`,
})
export class TextListFieldComponent extends DynamicFieldBase<string> {}
