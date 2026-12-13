import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TagModule } from 'primeng/tag';

export type StatusBadgeValue = 'idle' | 'loading' | 'up' | 'down';

const SEVERITY = {
  idle: 'secondary',
  loading: 'info',
  up: 'success',
  down: 'danger',
} as const;

/** Componente de presentación: solo input(), sin servicios inyectados. */
@Component({
  selector: 'app-status-badge',
  imports: [TagModule, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p-tag [severity]="severity()" [value]="'status.' + status() | transloco" />`,
})
export class StatusBadgeComponent {
  readonly status = input.required<StatusBadgeValue>();
  protected readonly severity = computed(() => SEVERITY[this.status()]);
}
