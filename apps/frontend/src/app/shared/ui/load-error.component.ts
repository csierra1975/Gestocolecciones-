import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';

/** Estado de error de una pantalla: mensaje traducido y, si se puede, reintentar. */
@Component({
  selector: 'app-load-error',
  imports: [TranslocoPipe, ButtonModule, MessageModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="load-error" role="alert">
      <p-message severity="error">{{ messageKey() | transloco }}</p-message>
      @if (retryable()) {
        <p-button
          [label]="'common.retry' | transloco"
          icon="pi pi-refresh"
          [outlined]="true"
          (onClick)="retry.emit()"
        />
      }
    </div>
  `,
  styles: `
    .load-error {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
  `,
})
export class LoadErrorComponent {
  readonly messageKey = input.required<string>();
  readonly retryable = input(true);
  readonly retry = output();
}
