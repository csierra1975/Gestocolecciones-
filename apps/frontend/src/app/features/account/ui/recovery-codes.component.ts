import { CdkCopyToClipboard } from '@angular/cdk/clipboard';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';

/** Lista de códigos de recuperación, con copiar y descargar. Solo se ven una vez. */
@Component({
  selector: 'app-recovery-codes',
  imports: [CdkCopyToClipboard, TranslocoPipe, ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="codes" [attr.aria-label]="'account.security.codes.listLabel' | transloco">
      @for (code of codes(); track code) {
        <li>
          <code>{{ code }}</code>
        </li>
      }
    </ol>
    <div class="actions">
      <p-button
        icon="pi pi-copy"
        [label]="'account.security.codes.copy' | transloco"
        [outlined]="true"
        [cdkCopyToClipboard]="text()"
        (cdkCopyToClipboardCopied)="copied.set($event)"
      />
      <a
        pButton
        [outlined]="true"
        [href]="downloadHref()"
        download="gestocolecciones-recovery-codes.txt"
      >
        <i class="pi pi-download" aria-hidden="true"></i>
        <span>{{ 'account.security.codes.download' | transloco }}</span>
      </a>
    </div>
    <p class="copied" aria-live="polite">
      @if (copied()) {
        {{ 'account.security.codes.copied' | transloco }}
      }
    </p>
  `,
  styles: `
    .codes {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
      gap: 0.5rem 1.5rem;
      margin: 0;
      padding-left: 1.5rem;
    }
    .codes code {
      font-size: 1.05rem;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.04em;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin-top: 1rem;
    }
    .copied {
      min-height: 1.5rem;
      margin: 0.5rem 0 0;
      color: var(--p-text-muted-color);
    }
  `,
})
export class RecoveryCodesComponent {
  readonly codes = input.required<readonly string[]>();

  protected readonly copied = signal(false);
  protected readonly text = computed(() => this.codes().join('\n'));
  protected readonly downloadHref = computed(
    () => `data:text/plain;charset=utf-8,${encodeURIComponent(`${this.text()}\n`)}`,
  );
}
