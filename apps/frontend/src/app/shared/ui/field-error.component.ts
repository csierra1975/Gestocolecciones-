import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Mensaje de error de un campo de formulario. `id` permite enlazarlo con `aria-describedby`. */
@Component({
  selector: 'app-field-error',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<small class="field-error" [id]="id()">{{ messageKey() | transloco }}</small>`,
  styles: `
    .field-error {
      color: var(--p-form-field-invalid-border-color);
    }
  `,
})
export class FieldErrorComponent {
  readonly id = input.required<string>();
  readonly messageKey = input.required<string>();
}
