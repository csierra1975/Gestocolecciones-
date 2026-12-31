import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  type OnInit,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type {
  CollectionType,
  CollectionVisibility,
  FieldDefinition,
} from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { AgentDrafts, type AgentDraft, type DraftResult } from '../../core/agent/agent-drafts';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { DynamicFormBuilder } from '../../shared/dynamic-form/dynamic-form-builder';
import { DynamicFormComponent } from '../../shared/dynamic-form/dynamic-form.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { CollectionFormStore } from './collection-form.store';
import { errorKey, fieldErrorsAt, isNotFound } from './feedback';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

/** Monedas que se ofrecen; la API acepta cualquier ISO 4217. */
export const CURRENCIES = [
  'EUR',
  'USD',
  'GBP',
  'JPY',
  'CHF',
  'CAD',
  'AUD',
  'MXN',
  'ARS',
  'CLP',
  'COP',
  'BRL',
] as const;

/** Quién ve la colección; las nuevas nacen privadas y se comparten al editarlas. */
export const VISIBILITIES: readonly CollectionVisibility[] = ['private', 'unlisted', 'public'];

const isVisibility = (value: unknown): value is CollectionVisibility =>
  VISIBILITIES.includes(value as CollectionVisibility);

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

function collectionFields(types: readonly CollectionType[], isEdit: boolean): FieldDefinition[] {
  const fields: FieldDefinition[] = [
    {
      key: 'name',
      labelKey: 'collections.fields.name',
      dataType: 'text',
      required: true,
      constraints: { maxLength: 100 },
    },
    {
      key: 'currency',
      labelKey: 'collections.fields.currency',
      dataType: 'select',
      required: true,
      options: CURRENCIES.map((code) => ({ value: code, labelKey: `currencies.${code}` })),
    },
    {
      key: 'description',
      labelKey: 'collections.fields.description',
      dataType: 'longText',
      required: false,
      constraints: { maxLength: 2000 },
    },
  ];
  if (isEdit) {
    return [
      ...fields,
      {
        key: 'visibility',
        labelKey: 'collections.fields.visibility',
        dataType: 'select',
        required: true,
        options: VISIBILITIES.map((value) => ({
          value,
          labelKey: `collections.visibility.${value}`,
        })),
      },
    ];
  }
  return [
    {
      key: 'typeId',
      labelKey: 'collections.fields.type',
      dataType: 'select',
      required: true,
      options: types.map(({ id, labelKey }) => ({ value: id, labelKey })),
    },
    ...fields,
  ];
}

/** Alta (`/collections/new`) y edición (`/collections/:collectionId/edit`) de una colección. */
@Component({
  selector: 'app-collection-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    DynamicFormComponent,
    LoadErrorComponent,
    BackLinkComponent,
  ],
  providers: [CollectionFormStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <h1 class="page-title">
        {{
          (collectionId() ? 'collections.form.editTitle' : 'collections.form.createTitle')
            | transloco
        }}
      </h1>

      @switch (store.status()) {
        @case ('loading') {
          <div class="form-skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
            <p-skeleton height="2.75rem" />
            <p-skeleton height="2.75rem" />
            <p-skeleton height="6rem" />
          </div>
        }
        @case ('error') {
          <app-load-error
            [messageKey]="errorKey(store.loadErrorCode() ?? '')"
            [retryable]="!isNotFound(store.loadErrorCode())"
            (retry)="load()"
          />
          <app-back-link link="/collections" [label]="'collections.backToList' | transloco" />
        }
        @case ('ready') {
          @if (agentFilled()) {
            <p-message severity="info">{{ 'agent.filled' | transloco }}</p-message>
          }
          @if (editor(); as editor) {
            <form
              class="form-stack panel gc-rise"
              [formGroup]="editor.form"
              (ngSubmit)="submit()"
              novalidate
            >
              <div aria-live="polite">
                @if (store.saveError(); as error) {
                  <p-message severity="error">{{ errorKey(error.code) | transloco }}</p-message>
                }
              </div>
              <app-dynamic-form
                idPrefix="collection"
                [fields]="editor.fields"
                [form]="editor.form"
                [submitted]="submitted()"
                [serverErrors]="serverErrors()"
              />
              @if (store.isEdit()) {
                <p class="visibility-hint">{{ 'collections.visibility.hint' | transloco }}</p>
              }
              <div class="form-actions">
                <p-button
                  icon="pi pi-check"
                  type="submit"
                  [label]="'common.save' | transloco"
                  [loading]="store.saving()"
                />
                <a pButton [outlined]="true" [routerLink]="cancelLink()"
                  ><i class="pi pi-times" aria-hidden="true"></i
                  >{{ 'common.cancel' | transloco }}</a
                >
              </div>
            </form>
          }
        }
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: var(--gc-page-narrow);
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .form-skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .visibility-hint {
      margin: 0;
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .form-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
})
export class CollectionFormPage implements OnInit {
  /** Parámetro de ruta; ausente en el alta. */
  readonly collectionId = input<string>();

  protected readonly store = inject(CollectionFormStore);
  private readonly focusFirstError = injectFocusFirstError();
  private readonly builder = inject(DynamicFormBuilder);
  private readonly router = inject(Router);
  protected readonly errorKey = errorKey;
  protected readonly isNotFound = isNotFound;
  protected readonly submitted = signal(false);

  /** El formulario se crea una vez cargados los tipos (alta) o la colección (edición). */
  protected readonly editor = computed(() => {
    if (this.store.status() !== 'ready') return null;
    const collection = this.store.collection();
    const fields = collectionFields(this.store.types(), collection !== null);
    const types = this.store.types();
    const initial: Readonly<Record<string, unknown>> = collection
      ? {
          name: collection.name,
          currency: collection.currency,
          description: collection.description,
          visibility: collection.visibility,
        }
      : { typeId: types.length === 1 ? types[0]?.id : undefined, currency: 'EUR' };
    return { fields, form: this.builder.build(fields, initial) };
  });

  protected readonly serverErrors = computed(() => fieldErrorsAt(this.store.saveError()));

  protected readonly cancelLink = computed(() => {
    const id = this.collectionId();
    return id ? ['/collections', id] : ['/collections'];
  });

  protected readonly agentFilled = signal(false);
  private readonly agentDrafts = inject(AgentDrafts);

  constructor() {
    // Borrador de un agente (ADR 088): se rellena el alta y no se envía.
    effect(() => {
      const pending = this.agentDrafts.pending();
      const editor = this.editor();
      if (!editor || this.collectionId() || pending?.draft.form !== 'collection') return;
      const { draft } = pending;
      untracked(() => {
        pending.done(this.applyDraft(editor, draft));
        this.agentFilled.set(true);
      });
    });
  }

  ngOnInit(): void {
    this.load();
  }

  private applyDraft(
    { fields, form }: NonNullable<ReturnType<typeof this.editor>>,
    draft: Extract<AgentDraft, { form: 'collection' }>,
  ): DraftResult {
    const filled: string[] = [];
    const rejected: string[] = [];
    for (const key of ['typeId', 'name', 'currency', 'description'] as const) {
      const value = draft[key];
      if (value === undefined) continue;
      const field = fields.find((f) => f.key === key);
      // Al crear no hay todos los campos (ni al revés): solo los que pinta el formulario.
      if (!field || (field.options && !field.options.some((o) => o.value === value))) {
        rejected.push(key);
        continue;
      }
      form.controls[key].setValue(value);
      form.controls[key].markAsDirty();
      filled.push(key);
    }
    return { filled, rejected };
  }

  protected load(): void {
    void this.store.load(this.collectionId());
  }

  async submit(): Promise<void> {
    const editor = this.editor();
    if (!editor) return;
    this.submitted.set(true);
    if (editor.form.invalid) {
      editor.form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    const isEdit = this.store.isEdit();
    const value = this.builder.value(editor.fields, editor.form, isEdit ? 'patch' : 'create');
    const saved = await this.store.save({
      typeId: asString(value['typeId']) || (this.store.collection()?.typeId ?? ''),
      name: asString(value['name']),
      currency: asString(value['currency']),
      description: typeof value['description'] === 'string' ? value['description'] : null,
      ...(isVisibility(value['visibility']) ? { visibility: value['visibility'] } : {}),
    });
    if (saved) await this.router.navigate(['/collections', saved.id]);
    else this.focusFirstError();
  }
}
