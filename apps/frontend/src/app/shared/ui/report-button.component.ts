import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';

export const REPORT_REASON_LIST = [
  'spam',
  'harassment',
  'inappropriate',
  'illegal',
  'other',
] as const;
export type ReportReasonValue = (typeof REPORT_REASON_LIST)[number];
export type ReportKindValue = 'comment' | 'collection' | 'item' | 'user';

/**
 * Botón «Denunciar» con su diálogo. No habla con la API: quien lo usa le pasa `submit`, que
 * devuelve `null` si se envió o la clave de traducción del error.
 */
@Component({
  selector: 'app-report-button',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    DialogModule,
    MessageModule,
    TextareaModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-button
      [label]="label() | transloco"
      icon="pi pi-flag"
      [outlined]="true"
      severity="secondary"
      (onClick)="show()"
    />
    <p-dialog
      [header]="'moderation.report.title' | transloco"
      [modal]="true"
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      [style]="{ width: 'min(30rem, 94vw)' }"
    >
      @if (sent()) {
        <p-message severity="success">{{ 'moderation.report.thanks' | transloco }}</p-message>
        <div class="actions">
          <p-button
            icon="pi pi-times"
            [label]="'moderation.report.close' | transloco"
            (onClick)="visible.set(false)"
          />
        </div>
      } @else {
        <form class="form" (ngSubmit)="send()">
          <fieldset class="reasons">
            <legend>{{ 'moderation.report.reason' | transloco }}</legend>
            @for (option of reasons; track option) {
              <label class="reason">
                <input type="radio" name="reason" [value]="option" [(ngModel)]="reason" />
                {{ 'moderation.reasons.' + option | transloco }}
              </label>
            }
          </fieldset>
          <label class="field" for="report-details">{{
            'moderation.report.details' | transloco
          }}</label>
          <textarea
            pTextarea
            id="report-details"
            name="details"
            rows="3"
            [maxlength]="max"
            [(ngModel)]="details"
          ></textarea>
          <small>
            <a routerLink="/rules" target="_blank">{{ 'moderation.report.rules' | transloco }}</a>
          </small>
          @if (error(); as key) {
            <p-message severity="error">{{ key | transloco }}</p-message>
          }
          <div class="actions">
            <p-button
              icon="pi pi-flag"
              type="submit"
              [label]="'moderation.report.send' | transloco"
              [loading]="busy()"
              [disabled]="reason === null"
            />
          </div>
        </form>
      }
    </p-dialog>
  `,
  styles: `
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .reasons {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .reasons legend {
      margin-bottom: 0.25rem;
      font-weight: 700;
    }
    .reason {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
    }
    .field {
      font-weight: 700;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 0.5rem;
    }
  `,
})
export class ReportButtonComponent {
  readonly kind = input.required<ReportKindValue>();
  readonly target = input.required<string>();
  /** Envía la denuncia: `null` si salió bien, o la clave de traducción del error. */
  readonly submit =
    input.required<
      (
        kind: ReportKindValue,
        target: string,
        reason: ReportReasonValue,
        details: string | null,
      ) => Promise<string | null>
    >();
  readonly label = input('moderation.report.button');

  protected readonly reasons = REPORT_REASON_LIST;
  protected readonly max = 500;
  protected readonly visible = signal(false);
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);
  protected reason: ReportReasonValue | null = null;
  protected details = '';

  protected show(): void {
    this.sent.set(false);
    this.error.set(null);
    this.visible.set(true);
  }

  protected async send(): Promise<void> {
    if (this.reason === null || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const failure = await this.submit()(
      this.kind(),
      this.target(),
      this.reason,
      this.details.trim() || null,
    );
    this.busy.set(false);
    if (failure) {
      this.error.set(failure);
      return;
    }
    this.sent.set(true);
    this.reason = null;
    this.details = '';
  }
}
