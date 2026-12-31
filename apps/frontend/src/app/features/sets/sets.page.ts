import { ChangeDetectionStrategy, Component, inject, signal, type OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import { featureErrorKey } from '../../core/http/feature-error-key';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import {
  MAX_SET_ENTRIES,
  SET_NAME_MAX_LENGTH,
  SetsApi,
  type SaveSetRequest,
  type SetDetail,
  type SetSummary,
} from '../../data-access/sets/sets-api.service';

interface CollectionOption {
  readonly id: string;
  readonly name: string;
}

/**
 * Mis sets por completar (`/sets`): una lista de lo que quiero reunir dentro de una colección
 * (un título por línea) y cuánto llevo. Al abrir un set se ve qué entradas ya tengo.
 */
@Component({
  selector: 'app-sets-page',
  imports: [
    FormsModule,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    ProgressBarModule,
    SkeletonModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <h1 class="page-title">{{ 'sets.title' | transloco }}</h1>
      <p class="page-intro">{{ 'sets.intro' | transloco }}</p>

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }

      <form class="form panel" (ngSubmit)="save()">
        <h2>
          {{ (editingId() ? 'sets.form.editTitle' : 'sets.form.newTitle') | transloco }}
        </h2>
        <label for="set-name">{{ 'sets.form.name' | transloco }}</label>
        <input
          id="set-name"
          name="name"
          type="text"
          [maxlength]="nameMax"
          [ngModel]="name()"
          (ngModelChange)="name.set($event)"
        />
        @if (!editingId()) {
          <label for="set-collection">{{ 'sets.form.collection' | transloco }}</label>
          <select
            id="set-collection"
            name="collection"
            [ngModel]="collectionId()"
            (ngModelChange)="collectionId.set($event)"
          >
            @for (c of collections(); track c.id) {
              <option [value]="c.id">{{ c.name }}</option>
            }
          </select>
        }
        <label for="set-entries">{{ 'sets.form.entries' | transloco: { max: entriesMax } }}</label>
        <textarea
          id="set-entries"
          name="entries"
          rows="8"
          aria-describedby="set-entries-hint"
          [ngModel]="entriesText()"
          (ngModelChange)="entriesText.set($event)"
        ></textarea>
        <p id="set-entries-hint" class="form__hint">{{ 'sets.form.entriesHint' | transloco }}</p>
        <div class="actions">
          <p-button
            data-icon
            [icon]="editingId() ? 'pi pi-check' : 'pi pi-plus'"
            type="submit"
            [label]="(editingId() ? 'sets.form.saveChanges' : 'sets.form.create') | transloco"
            [disabled]="!canSave()"
            [loading]="sending()"
          />
          @if (editingId()) {
            <p-button
              icon="pi pi-times"
              type="button"
              [outlined]="true"
              [label]="'common.cancel' | transloco"
              (onClick)="reset()"
            />
          }
        </div>
      </form>

      @if (sets(); as list) {
        @if (list.length === 0) {
          <p class="panel">{{ 'sets.empty' | transloco }}</p>
        }
        <ul class="entries">
          @for (set of list; track set.id) {
            <li class="entry gc-card">
              <p class="entry__head">
                <strong>{{ set.name }}</strong>
                <span>{{
                  'sets.progress'
                    | transloco: { owned: set.progress.owned, total: set.progress.total }
                }}</span>
              </p>
              <p-progressbar
                [value]="set.progress.percent"
                [attr.aria-label]="'sets.progressLabel' | transloco: { name: set.name }"
              />
              <div class="actions">
                <p-button
                  data-icon
                  [icon]="openId() === set.id ? 'pi pi-chevron-up' : 'pi pi-list'"
                  [outlined]="true"
                  [label]="(openId() === set.id ? 'sets.hide' : 'sets.show') | transloco"
                  (onClick)="toggle(set)"
                />
                <p-button
                  icon="pi pi-pencil"
                  [outlined]="true"
                  [label]="'sets.edit' | transloco"
                  (onClick)="edit(set)"
                />
                <p-button
                  icon="pi pi-trash"
                  severity="danger"
                  [outlined]="true"
                  [label]="'sets.remove' | transloco"
                  [loading]="busy() === set.id"
                  (onClick)="remove(set)"
                />
              </div>
              @if (openId() === set.id && detail(); as d) {
                <ul class="checklist">
                  @for (entry of d.entries; track $index) {
                    <li [class.checklist__done]="entry.owned">
                      <span aria-hidden="true">{{ entry.owned ? '✓' : '○' }}</span>
                      {{ entry.title }}
                      <span class="visually-hidden">{{
                        (entry.owned ? 'sets.owned' : 'sets.missing') | transloco
                      }}</span>
                    </li>
                  }
                </ul>
              }
            </li>
          }
        </ul>
      } @else if (!errorKey()) {
        <p-skeleton height="6rem" />
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: var(--gc-page-narrow);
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
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      align-items: stretch;
    }
    .form h2 {
      margin: 0;
    }
    .form label {
      font-weight: 700;
    }
    .form input,
    .form select {
      min-height: 44px;
    }
    .form__hint {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .form textarea {
      font: inherit;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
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
      overflow-wrap: anywhere;
    }
    .entry__head {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      margin: 0;
    }
    .checklist {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .checklist__done {
      color: var(--p-text-muted-color);
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class SetsPage implements OnInit {
  private readonly api = inject(SetsApi);
  private readonly collectionsApi = inject(CollectionsApi);

  protected readonly nameMax = SET_NAME_MAX_LENGTH;
  protected readonly entriesMax = MAX_SET_ENTRIES;
  protected readonly sets = signal<SetSummary[] | null>(null);
  protected readonly collections = signal<CollectionOption[]>([]);
  protected readonly name = signal('');
  protected readonly collectionId = signal('');
  protected readonly entriesText = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly openId = signal<string | null>(null);
  protected readonly detail = signal<SetDetail | null>(null);
  protected readonly sending = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly errorKey = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected canSave(): boolean {
    return this.name().trim() !== '' && (this.editingId() !== null || this.collectionId() !== '');
  }

  private async load(): Promise<void> {
    try {
      const [sets, collections] = await Promise.all([
        firstValueFrom(this.api.list()),
        firstValueFrom(this.collectionsApi.listCollections()),
      ]);
      this.sets.set(sets);
      this.collections.set(collections.map((c) => ({ id: c.id, name: c.name })));
      this.collectionId.set(collections[0]?.id ?? '');
    } catch {
      this.sets.set([]);
      this.errorKey.set('sets.errors.load_failed');
    }
  }

  protected reset(): void {
    this.editingId.set(null);
    this.name.set('');
    this.entriesText.set('');
  }

  private parseEntries(): SaveSetRequest['entries'] {
    const known = new Map(
      (this.detail()?.entries ?? []).flatMap((e) =>
        e.catalogEntryId ? [[e.title, e.catalogEntryId] as const] : [],
      ),
    );
    return this.entriesText()
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '')
      .map((title) => {
        const catalogEntryId = this.editingId() ? known.get(title) : undefined;
        return catalogEntryId ? { title, catalogEntryId } : { title };
      });
  }

  protected async toggle(set: SetSummary): Promise<void> {
    if (this.openId() === set.id) {
      this.openId.set(null);
      this.detail.set(null);
      return;
    }
    this.errorKey.set(null);
    try {
      this.detail.set(await firstValueFrom(this.api.get(set.id)));
      this.openId.set(set.id);
    } catch {
      this.errorKey.set('sets.errors.action_failed');
    }
  }

  protected async edit(set: SetSummary): Promise<void> {
    this.errorKey.set(null);
    try {
      const detail = await firstValueFrom(this.api.get(set.id));
      this.detail.set(detail);
      this.openId.set(set.id);
      this.editingId.set(set.id);
      this.name.set(detail.name);
      this.entriesText.set(detail.entries.map((e) => e.title).join('\n'));
    } catch {
      this.errorKey.set('sets.errors.action_failed');
    }
  }

  protected async save(): Promise<void> {
    if (this.sending() || !this.canSave()) return;
    this.sending.set(true);
    this.errorKey.set(null);
    try {
      const editing = this.editingId();
      const collectionId = editing ? (this.detail()?.collectionId ?? '') : this.collectionId();
      const body: SaveSetRequest = {
        collectionId,
        name: this.name().trim(),
        entries: this.parseEntries(),
      };
      const saved = await firstValueFrom(
        editing ? this.api.replace(editing, body) : this.api.create(body),
      );
      this.sets.set(await firstValueFrom(this.api.list()));
      this.detail.set(saved);
      this.openId.set(saved.id);
      this.reset();
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
    } finally {
      this.sending.set(false);
    }
  }

  protected async remove(set: SetSummary): Promise<void> {
    this.busy.set(set.id);
    this.errorKey.set(null);
    try {
      await firstValueFrom(this.api.remove(set.id));
      this.sets.update((list) => (list ?? []).filter((s) => s.id !== set.id));
      if (this.openId() === set.id) {
        this.openId.set(null);
        this.detail.set(null);
      }
      if (this.editingId() === set.id) this.reset();
    } catch {
      this.errorKey.set('sets.errors.action_failed');
    } finally {
      this.busy.set(null);
    }
  }
}

/** Un error de campo da su motivo concreto; si no, el código del problema. */
function errorKeyOf(error: unknown): string {
  return featureErrorKey('sets', error);
}
