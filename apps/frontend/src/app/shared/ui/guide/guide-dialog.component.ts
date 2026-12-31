import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { GuideFlowComponent } from './guide-flow.component';
import { GUIDES } from './guides';

/** Ventana con el dibujo de una guía; se abre mientras `guideId` no sea `null`. */
@Component({
  selector: 'app-guide-dialog',
  imports: [RouterLink, TranslocoPipe, ButtonModule, DialogModule, GuideFlowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (guide(); as guide) {
      <p-dialog
        [header]="'guide.flows.' + guide.id + '.title' | transloco"
        [modal]="true"
        [dismissableMask]="true"
        [draggable]="false"
        [resizable]="false"
        [visible]="true"
        (visibleChange)="guideId.set(null)"
        [style]="{ width: 'min(62rem, 94vw)' }"
      >
        <p>{{ 'guide.flows.' + guide.id + '.intro' | transloco }}</p>
        <app-guide-flow [guide]="guide" />
        @if (guide.hasNote) {
          <p>{{ 'guide.flows.' + guide.id + '.note' | transloco }}</p>
        }
        @if (showLink()) {
          <div class="actions">
            <a pButton [routerLink]="guide.link" (click)="guideId.set(null)"
              ><i class="pi pi-arrow-right" aria-hidden="true"></i>{{ 'guide.go' | transloco }}</a
            >
          </div>
        }
      </p-dialog>
    }
  `,
  styles: `
    :host ::ng-deep .p-dialog {
      border: var(--gc-outline);
      box-shadow: var(--gc-shadow-pop-lg);
    }
    :host ::ng-deep .p-dialog-title {
      font-family: var(--gc-font-display);
      font-size: 1.6rem;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
})
export class GuideDialogComponent {
  readonly guideId = model<string | null>(null);
  /** Fuera de la página «Guía» ya se está en la pantalla: el enlace sobra. */
  readonly showLink = input(true);
  protected readonly guide = computed(() => GUIDES.find((guide) => guide.id === this.guideId()));
}
