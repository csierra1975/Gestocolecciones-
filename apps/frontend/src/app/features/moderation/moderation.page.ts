import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import {
  type AuditPage,
  ModerationApi,
  type Report,
  type ReportStatus,
} from '../../data-access/moderation/moderation-api.service';
import { relativeTime } from '../../shared/format/relative-time';

type Tab = NonNullable<ReportStatus> | 'audit';
const TABS: readonly Tab[] = ['open', 'dismissed', 'actioned'];

/** Cola de moderación (`/moderation`) y, para administración, el diario de accesos. */
@Component({
  selector: 'app-moderation-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    TextareaModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header>
        <h1 class="page-title">{{ 'moderation.title' | transloco }}</h1>
        <p class="page-intro">{{ 'moderation.intro' | transloco }}</p>
      </header>
      <nav class="gc-tabs" [attr.aria-label]="'moderation.tabs' | transloco">
        @for (t of tabs(); track t) {
          <button
            type="button"
            class="gc-tab"
            [class.gc-tab--active]="t === tab()"
            [attr.aria-pressed]="t === tab()"
            (click)="select(t)"
          >
            {{ 'moderation.tab.' + t | transloco }}
          </button>
        }
      </nav>

      @if (failed()) {
        <p-message severity="error">{{ 'errors.network_error' | transloco }}</p-message>
      }

      @if (tab() === 'audit') {
        @if (audit(); as page) {
          <ol class="entries">
            @for (e of page.items; track e.id) {
              <li class="entry gc-card">
                <strong>{{ 'moderation.audit.' + e.action | transloco }}</strong>
                {{ e.actor ? '@' + e.actor.handle : '—' }}
                <time [attr.datetime]="e.createdAt">{{ when(e.createdAt) }}</time>
              </li>
            }
          </ol>
          @if (page.nextCursor) {
            <p-button
              icon="pi pi-chevron-down"
              [label]="'collections.items.loadMore' | transloco"
              [outlined]="true"
              (onClick)="moreAudit(page.nextCursor)"
            />
          }
        } @else if (!failed()) {
          <p-skeleton height="4rem" />
        }
      } @else {
        @if (reports(); as list) {
          @if (list.length === 0) {
            <p class="panel">{{ 'moderation.empty' | transloco }}</p>
          }
          <ol class="entries gc-refreshable" [attr.aria-busy]="refreshing()">
            @for (r of list; track r.id) {
              <li class="entry gc-card report">
                <p class="report__head">
                  <strong>{{ 'moderation.kinds.' + r.kind | transloco }}</strong>
                  · {{ 'moderation.reasons.' + r.reason | transloco }}
                  <time [attr.datetime]="r.createdAt">{{ when(r.createdAt) }}</time>
                </p>
                <blockquote class="report__label">{{ r.label }}</blockquote>
                @if (r.details) {
                  <p class="report__details">{{ r.details }}</p>
                }
                <p class="report__who">
                  {{ 'moderation.reporter' | transloco }}:
                  {{ r.reporter ? '@' + r.reporter.handle : '—' }} ·
                  {{ 'moderation.owner' | transloco }}: {{ r.owner ? '@' + r.owner.handle : '—' }}
                </p>
                <p class="report__links">
                  @if (r.context.itemId && r.context.collectionId) {
                    <a
                      pButton
                      severity="contrast"
                      [outlined]="true"
                      [routerLink]="['/c', r.context.collectionId, 'items', r.context.itemId]"
                      ><i class="pi pi-eye" aria-hidden="true"></i
                      >{{ 'moderation.view' | transloco }}</a
                    >
                  } @else if (r.context.collectionId) {
                    <a
                      pButton
                      severity="contrast"
                      [outlined]="true"
                      [routerLink]="['/c', r.context.collectionId]"
                      ><i class="pi pi-eye" aria-hidden="true"></i
                      >{{ 'moderation.view' | transloco }}</a
                    >
                  } @else if (r.context.handle) {
                    <a
                      pButton
                      severity="contrast"
                      [outlined]="true"
                      [routerLink]="['/u', r.context.handle]"
                      ><i class="pi pi-eye" aria-hidden="true"></i
                      >{{ 'moderation.view' | transloco }}</a
                    >
                  }
                </p>
                @if (r.status === 'open') {
                  <label class="note-label" [for]="'note-' + r.id">{{
                    'moderation.note' | transloco
                  }}</label>
                  <textarea
                    pTextarea
                    [id]="'note-' + r.id"
                    rows="2"
                    maxlength="500"
                    [ngModel]="notes()[r.id] ?? ''"
                    (ngModelChange)="setNote(r.id, $event)"
                  ></textarea>
                  <div class="actions">
                    <p-button
                      icon="pi pi-times"
                      [label]="'moderation.dismiss' | transloco"
                      [outlined]="true"
                      [loading]="busy() === r.id"
                      (onClick)="resolve(r, 'dismissed')"
                    />
                    <p-button
                      icon="pi pi-trash"
                      severity="danger"
                      [label]="
                        (r.kind === 'comment' ? 'moderation.actionComment' : 'moderation.action')
                          | transloco
                      "
                      [loading]="busy() === r.id"
                      (onClick)="resolve(r, 'actioned')"
                    />
                  </div>
                } @else if (r.resolution) {
                  <p class="report__resolution">
                    {{ 'moderation.resolvedBy' | transloco }}
                    {{ r.resolution.by ? '@' + r.resolution.by.handle : '—' }}
                    · {{ when(r.resolution.at) }}
                    @if (r.resolution.note) {
                      — {{ r.resolution.note }}
                    }
                  </p>
                }
              </li>
            }
          </ol>
          @if (nextCursor(); as cursor) {
            <p-button
              icon="pi pi-chevron-down"
              [label]="'collections.items.loadMore' | transloco"
              [outlined]="true"
              (onClick)="more(cursor)"
            />
          }
        } @else if (!failed()) {
          <p-skeleton height="6rem" />
        }
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: var(--gc-page-medium);
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-intro {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .entries {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .entry {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      overflow-wrap: anywhere;
    }
    .report__head,
    .report__who,
    .report__links,
    .report__details,
    .report__resolution {
      margin: 0;
    }
    .report__head time {
      margin-inline-start: 0.5rem;
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .report__label {
      margin: 0;
      padding-inline-start: 0.75rem;
      border-inline-start: 4px solid var(--gc-coral);
      white-space: pre-wrap;
    }
    .report__who {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .note-label {
      font-weight: 700;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
})
export class ModerationPage {
  private readonly api = inject(ModerationApi);
  private readonly transloco = inject(TranslocoService);
  private readonly session = inject(SessionStore);

  protected readonly tab = signal<Tab>('open');
  protected readonly reports = signal<Report[] | null>(null);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly audit = signal<AuditPage | null>(null);
  protected readonly failed = signal(false);
  /** Se cambia de pestaña con la lista anterior todavía a la vista. */
  protected readonly refreshing = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly notes = signal<Record<string, string>>({});

  constructor() {
    void this.load('open');
  }

  protected tabs(): readonly Tab[] {
    return this.session.isAdmin() ? [...TABS, 'audit'] : TABS;
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  protected select(tab: Tab): void {
    this.tab.set(tab);
    void this.load(tab);
  }

  protected setNote(id: string, value: string): void {
    this.notes.update((current) => ({ ...current, [id]: value }));
  }

  private async load(tab: Tab): Promise<void> {
    this.failed.set(false);
    this.refreshing.set(true);
    try {
      if (tab === 'audit') {
        const page = await firstValueFrom(this.api.audit());
        if (tab !== this.tab()) return;
        this.audit.set(page);
      } else {
        const page = await firstValueFrom(this.api.queue(tab));
        if (tab !== this.tab()) return;
        this.reports.set(page.items);
        this.nextCursor.set(page.nextCursor);
      }
    } catch {
      if (tab !== this.tab()) return;
      this.reports.set(null);
      this.audit.set(null);
      this.failed.set(true);
    }
    this.refreshing.set(false);
  }

  protected async more(cursor: string): Promise<void> {
    const tab = this.tab();
    if (tab === 'audit' || this.refreshing()) return;
    try {
      const page = await firstValueFrom(this.api.queue(tab, cursor));
      this.reports.update((current) => [...(current ?? []), ...page.items]);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.failed.set(true);
    }
  }

  protected async moreAudit(cursor: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.audit(cursor));
      this.audit.update((current) => ({
        items: [...(current?.items ?? []), ...page.items],
        nextCursor: page.nextCursor,
      }));
    } catch {
      this.failed.set(true);
    }
  }

  protected async resolve(report: Report, resolution: 'dismissed' | 'actioned'): Promise<void> {
    if (this.busy()) return;
    this.busy.set(report.id);
    this.failed.set(false);
    try {
      await firstValueFrom(
        this.api.resolve(report.id, resolution, (this.notes()[report.id] ?? '').trim() || null),
      );
      this.reports.update((current) => (current ?? []).filter((r) => r.id !== report.id));
    } catch {
      this.failed.set(true);
    } finally {
      this.busy.set(null);
    }
  }
}
