import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { injectFocusFirstError } from '../../shared/forms/focus-first-error';
import { maxLength, minLength, required } from '../../shared/forms/validators';
import { RouterLink } from '@angular/router';
import {
  BIO_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  HANDLE_MAX_LENGTH,
  HANDLE_MIN_LENGTH,
  HANDLE_PATTERN,
} from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { injectActiveLang } from '../../core/i18n/active-lang';
import { countryOptions } from '../../shared/countries';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { FieldErrorComponent } from '../../shared/ui/field-error.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { ProfileEditStore } from './profile-edit.store';
import { profileErrorKey, profileFieldErrorKey } from './profile-feedback';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

type FieldName = 'handle' | 'displayName' | 'bio' | 'country';

/** Editar el perfil público propio (`/account/profile`); la primera vez, crearlo. */
@Component({
  selector: 'app-profile-edit-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    SkeletonModule,
    TextareaModule,
    AvatarComponent,
    FieldErrorComponent,
    LoadErrorComponent,
    BackLinkComponent,
  ],
  providers: [ProfileEditStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <nav [attr.aria-label]="'common.breadcrumb' | transloco">
        <app-back-link link="/account" [label]="'profile.backToAccount' | transloco" />
      </nav>
      <header class="page-intro">
        <h1 class="page-title">
          {{ (store.profile() ? 'profile.editTitle' : 'profile.createTitle') | transloco }}
        </h1>
        <p class="page-description">{{ 'profile.intro' | transloco }}</p>
      </header>

      @switch (store.status()) {
        @case ('loading') {
          <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
            <p-skeleton height="2.75rem" />
            <p-skeleton height="2.75rem" />
            <p-skeleton height="6rem" />
          </div>
        }
        @case ('error') {
          <app-load-error
            [messageKey]="profileErrorKey(store.loadError()?.code ?? '')"
            (retry)="store.load()"
          />
        }
        @case ('ready') {
          <form class="panel form gc-rise" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="preview">
              <app-avatar
                [handle]="form.controls.handle.value || '?'"
                [name]="form.controls.displayName.value"
                size="4rem"
              />
              <div>
                <p class="preview__name">
                  {{ form.controls.displayName.value || form.controls.handle.value || '…' }}
                </p>
                @if (form.controls.handle.value) {
                  <p class="preview__handle">&#64;{{ form.controls.handle.value }}</p>
                }
              </div>
            </div>

            <div aria-live="polite">
              @if (store.saveError(); as error) {
                @if (error.code !== 'validation_failed') {
                  <p-message severity="error">{{
                    profileErrorKey(error.code) | transloco
                  }}</p-message>
                }
              }
              @if (store.saved()) {
                <p-message severity="success">
                  {{ 'profile.saved' | transloco }}
                  <a
                    pButton
                    severity="contrast"
                    [outlined]="true"
                    [routerLink]="['/u', store.profile()?.handle]"
                    ><i class="pi pi-eye" aria-hidden="true"></i
                    >{{ 'profile.viewPublic' | transloco }}</a
                  >
                </p-message>
              }
            </div>

            <div class="field">
              <label for="profile-handle">{{ 'profile.fields.handle' | transloco }}</label>
              <span class="handle-input">
                <span class="handle-input__at" aria-hidden="true">&#64;</span>
                <input
                  pInputText
                  id="profile-handle"
                  formControlName="handle"
                  autocomplete="username"
                  autocapitalize="none"
                  spellcheck="false"
                  [attr.maxlength]="handleMax"
                  [attr.aria-invalid]="!!errorOf('handle')"
                  [attr.aria-describedby]="
                    errorOf('handle') ? 'profile-handle-error' : 'profile-handle-hint'
                  "
                  [fluid]="true"
                />
              </span>
              @if (errorOf('handle'); as key) {
                <app-field-error id="profile-handle-error" [messageKey]="key" />
              } @else {
                <small id="profile-handle-hint" class="hint">{{
                  'profile.handleHint' | transloco
                }}</small>
              }
            </div>

            <div class="field">
              <label for="profile-name">{{ 'profile.fields.displayName' | transloco }}</label>
              <input
                pInputText
                id="profile-name"
                formControlName="displayName"
                autocomplete="nickname"
                [attr.maxlength]="nameMax"
                [attr.aria-invalid]="!!errorOf('displayName')"
                [attr.aria-describedby]="errorOf('displayName') ? 'profile-name-error' : null"
                [fluid]="true"
              />
              @if (errorOf('displayName'); as key) {
                <app-field-error id="profile-name-error" [messageKey]="key" />
              }
            </div>

            <div class="field">
              <label for="profile-bio">{{ 'profile.fields.bio' | transloco }}</label>
              <textarea
                pTextarea
                id="profile-bio"
                rows="4"
                formControlName="bio"
                [autoResize]="true"
                [attr.maxlength]="bioMax"
                [attr.aria-invalid]="!!errorOf('bio')"
                [attr.aria-describedby]="errorOf('bio') ? 'profile-bio-error' : 'profile-bio-count'"
                [fluid]="true"
              ></textarea>
              @if (errorOf('bio'); as key) {
                <app-field-error id="profile-bio-error" [messageKey]="key" />
              } @else {
                <small id="profile-bio-count" class="hint">
                  {{ 'profile.bioCount' | transloco: { count: bioLength(), max: bioMax } }}
                </small>
              }
            </div>

            <div class="field">
              <label id="profile-country-label" for="profile-country">{{
                'profile.fields.country' | transloco
              }}</label>
              <p-select
                inputId="profile-country"
                formControlName="country"
                [options]="countries()"
                optionValue="value"
                optionLabel="label"
                [filter]="true"
                filterBy="label"
                [showClear]="true"
                [placeholder]="'profile.noCountry' | transloco"
                ariaLabelledBy="profile-country-label"
                [fluid]="true"
              />
            </div>

            <div class="actions">
              <p-button
                icon="pi pi-check"
                type="submit"
                [label]="'common.save' | transloco"
                [loading]="store.saving()"
              />
            </div>
          </form>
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
    .page-intro {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-description,
    .hint {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .skeleton,
    .form {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .preview {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .preview p {
      margin: 0;
    }
    .preview__name {
      font-family: var(--gc-font-display);
      font-size: 1.25rem;
      font-weight: 800;
      overflow-wrap: anywhere;
    }
    .preview__handle {
      color: var(--p-text-muted-color);
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    .field label {
      font-weight: 700;
    }
    .handle-input {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .handle-input__at {
      font-weight: 800;
      color: var(--p-text-muted-color);
    }
    .actions {
      display: flex;
      gap: 0.5rem;
    }
  `,
})
export class ProfileEditPage {
  protected readonly store = inject(ProfileEditStore);
  private readonly focusFirstError = injectFocusFirstError();
  private readonly lang = injectActiveLang();
  protected readonly profileErrorKey = profileErrorKey;
  protected readonly handleMax = HANDLE_MAX_LENGTH;
  protected readonly nameMax = DISPLAY_NAME_MAX_LENGTH;
  protected readonly bioMax = BIO_MAX_LENGTH;
  protected readonly submitted = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    handle: [
      '',
      [
        required,
        minLength(HANDLE_MIN_LENGTH),
        maxLength(HANDLE_MAX_LENGTH),
        Validators.pattern(new RegExp(HANDLE_PATTERN)),
      ],
    ],
    displayName: ['', maxLength(DISPLAY_NAME_MAX_LENGTH)],
    bio: ['', maxLength(BIO_MAX_LENGTH)],
    country: [null as string | null],
  });

  protected readonly countries = computed(() => countryOptions(this.lang()));
  private readonly bio = signal('');
  protected readonly bioLength = computed(() => this.bio().length);

  constructor() {
    void this.store.load();
    // Al cargar el perfil, se rellena el formulario una vez.
    effect(() => {
      const profile = this.store.profile();
      if (this.store.status() !== 'ready' || !profile || this.form.dirty) return;
      this.form.setValue({
        handle: profile.handle,
        displayName: profile.displayName ?? '',
        bio: profile.bio ?? '',
        country: profile.country,
      });
      this.bio.set(profile.bio ?? '');
    });
    // El alias se escribe siempre en minúsculas y sin @.
    this.form.controls.handle.valueChanges.subscribe((value) => {
      const clean = value.toLowerCase().replace(/^@/, '');
      if (clean !== value) this.form.controls.handle.setValue(clean, { emitEvent: false });
    });
    this.form.controls.bio.valueChanges.subscribe((value) => {
      this.bio.set(value);
    });
  }

  /** Error de un campo: el local tras tocarlo o enviar, o el que devolvió la API. */
  protected errorOf(field: FieldName): string | null {
    const control = this.form.controls[field];
    if (control.errors && (control.touched || this.submitted())) {
      return profileFieldErrorKey(Object.keys(control.errors)[0] ?? 'invalid');
    }
    const issue = this.store.saveError()?.problem?.errors?.find((e) => e.path === field);
    if (issue) return profileFieldErrorKey(issue.code);
    if (field === 'handle' && this.store.saveError()?.code === 'handle_taken') {
      return 'fieldErrors.handle_taken';
    }
    return null;
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstError();
      return;
    }
    const value = this.form.getRawValue();
    const saved = await this.store.save({
      handle: value.handle,
      displayName: value.displayName.trim() || null,
      bio: value.bio.trim() || null,
      country: value.country,
    });
    if (saved) this.form.markAsPristine();
  }
}
