import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom } from 'rxjs';
import { hasRole, SessionStore } from '../../../core/auth/session.store';
import { ApiError } from '../../../core/http/api-error';
import {
  COMMENT_MAX_LENGTH,
  SocialApi,
  type Comment,
  type SocialTargetKind,
} from '../../../data-access/social/social-api.service';
import { ProfilesApi } from '../../../data-access/profiles/profiles-api.service';
import { relativeTime } from '../../../shared/format/relative-time';
import { AvatarComponent } from '../../../shared/ui/avatar.component';
import { Reporting } from '../../../data-access/moderation/reporting.service';
import { ReportButtonComponent } from '../../../shared/ui/report-button.component';
import { CommentBodyComponent } from './comment-body.component';
import { RatingPanelComponent } from './rating-panel.component';

const ERROR_KEYS: Readonly<Partial<Record<string, string>>> = {
  comment_empty: 'social.errors.comment_empty',
  comment_too_long: 'social.errors.comment_too_long',
  interaction_not_allowed: 'errors.interaction_not_allowed',
  profile_required: 'social.errors.profile_required',
  too_many_requests: 'errors.too_many_requests',
  target_not_found: 'social.errors.target_not_found',
};

function errorKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'errors.unexpected_error';
  const code = error.problem?.errors?.[0]?.code ?? error.code;
  return ERROR_KEYS[code] ?? ERROR_KEYS[error.code] ?? 'errors.unexpected_error';
}

/** Me gusta y comentarios de una colección o un ítem públicos. */
@Component({
  selector: 'app-social-panel',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    TextareaModule,
    AvatarComponent,
    CommentBodyComponent,
    RatingPanelComponent,
    ReportButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="social" [attr.aria-label]="'social.title' | transloco">
      <div class="like">
        @if (session.isAuthenticated()) {
          <button
            pButton
            type="button"
            [outlined]="!liked()"
            [attr.aria-pressed]="liked()"
            [disabled]="liking()"
            (click)="toggleLike()"
          >
            <i [class]="liked() ? 'pi pi-heart-fill' : 'pi pi-heart'" aria-hidden="true"></i>
            {{ 'social.like.' + (liked() ? 'on' : 'off') | transloco }}
          </button>
        } @else {
          <a
            pButton
            severity="contrast"
            [outlined]="true"
            routerLink="/auth/login"
            [queryParams]="{ returnUrl: router.url }"
            ><i class="pi pi-sign-in" aria-hidden="true"></i
            >{{ 'social.like.login' | transloco }}</a
          >
        }
        <span class="like__count" aria-live="polite">{{
          'social.like.count' | transloco: { count: likeCount() }
        }}</span>
        @if (likeError(); as key) {
          <span class="like__error" role="alert">{{ key | transloco }}</span>
        }
      </div>

      <app-rating-panel [kind]="kind()" [targetId]="targetId()" />

      <h2 class="section-title">{{ 'social.comments.title' | transloco }}</h2>

      @if (session.isAuthenticated()) {
        @if (myHandle() === null && profileChecked()) {
          <p class="panel">
            <a pButton severity="contrast" [outlined]="true" routerLink="/account/profile"
              ><i class="pi pi-user-plus" aria-hidden="true"></i
              >{{ 'social.comments.needProfile' | transloco }}</a
            >
          </p>
        } @else {
          <form class="form panel" (ngSubmit)="send()">
            <label class="form__label" for="comment-body">{{
              'social.comments.label' | transloco
            }}</label>
            <textarea
              pTextarea
              id="comment-body"
              name="body"
              rows="3"
              [maxlength]="max"
              [(ngModel)]="draft"
              [placeholder]="'social.comments.placeholder' | transloco"
            ></textarea>
            <small class="form__hint">{{ 'social.comments.hint' | transloco }}</small>
            @if (sendError(); as key) {
              <p-message severity="error">{{ key | transloco }}</p-message>
            }
            <div class="form__actions">
              <small>{{ draft.length }} / {{ max }}</small>
              <p-button
                icon="pi pi-send"
                type="submit"
                [label]="'social.comments.send' | transloco"
                [loading]="sending()"
                [disabled]="draft.trim().length === 0"
              />
            </div>
          </form>
        }
      } @else {
        <p class="panel">
          <a
            pButton
            severity="contrast"
            [outlined]="true"
            routerLink="/auth/login"
            [queryParams]="{ returnUrl: router.url }"
            ><i class="pi pi-sign-in" aria-hidden="true"></i
            >{{ 'social.comments.login' | transloco }}</a
          >
        </p>
      }

      @if (loadFailed()) {
        <p-message severity="error">{{ 'errors.network_error' | transloco }}</p-message>
      }
      @if (comments(); as list) {
        @if (list.length === 0) {
          <p class="empty">{{ 'social.comments.empty' | transloco }}</p>
        } @else {
          <ol class="comments">
            @for (comment of list; track comment.id) {
              <li class="comment gc-card">
                <app-avatar
                  [handle]="comment.author.handle"
                  [name]="comment.author.displayName"
                  size="2.25rem"
                />
                <div class="comment__main">
                  <p class="comment__head">
                    <a [routerLink]="['/u', comment.author.handle]">{{
                      comment.author.displayName || '@' + comment.author.handle
                    }}</a>
                    <time [attr.datetime]="comment.createdAt">{{ when(comment.createdAt) }}</time>
                  </p>
                  <app-comment-body [body]="comment.body" />
                  @if (session.isAuthenticated() && comment.author.handle !== myHandle()) {
                    <app-report-button
                      kind="comment"
                      [target]="comment.id"
                      [submit]="reporting.report"
                    />
                  }
                  @if (canRemove(comment)) {
                    <p-button
                      class="comment__remove"
                      [label]="'social.comments.remove' | transloco"
                      icon="pi pi-trash"
                      [outlined]="true"
                      severity="secondary"
                      (onClick)="remove(comment)"
                    />
                  }
                </div>
              </li>
            }
          </ol>
        }
        @if (nextCursor()) {
          <p-button
            icon="pi pi-chevron-down"
            class="load-more"
            [label]="'collections.items.loadMore' | transloco"
            [outlined]="true"
            [loading]="loadingMore()"
            (onClick)="loadMore()"
          />
        }
      }
      @if (session.isAuthenticated()) {
        <app-report-button
          [kind]="kind() === 'collections' ? 'collection' : 'item'"
          [target]="targetId()"
          [submit]="reporting.report"
          [label]="
            kind() === 'collections' ? 'moderation.report.collection' : 'moderation.report.item'
          "
        />
      }
    </section>
  `,
  styles: `
    .social {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .like {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
    .like__count {
      font-weight: 700;
    }
    .like__error {
      color: var(--p-red-600, #b42318);
    }
    .section-title {
      margin: 0.5rem 0 0;
      font-size: 1.5rem;
    }
    .panel {
      margin: 0;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .form__label {
      font-weight: 700;
    }
    .form__hint {
      color: var(--p-text-muted-color);
    }
    .form__actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    .empty {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .comments {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .comment {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      padding: 0.75rem 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .comment__main {
      min-width: 0;
      flex: 1;
    }
    .comment__head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.5rem;
      margin: 0 0 0.25rem;
    }
    .comment__head a {
      font-weight: 800;
    }
    .comment__head time {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .load-more {
      align-self: center;
    }
  `,
})
export class SocialPanelComponent {
  readonly kind = input.required<SocialTargetKind>();
  readonly targetId = input.required<string>();

  protected readonly session = inject(SessionStore);
  protected readonly router = inject(Router);
  protected readonly reporting = inject(Reporting);
  private readonly api = inject(SocialApi);
  private readonly profiles = inject(ProfilesApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly max = COMMENT_MAX_LENGTH;
  protected draft = '';
  protected readonly likeCount = signal(0);
  protected readonly liked = signal(false);
  protected readonly liking = signal(false);
  /** Clave del error del me gusta, si el último falló. */
  protected readonly likeError = signal<string | null>(null);
  protected readonly comments = signal<Comment[] | null>(null);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly myHandle = signal<string | null>(null);
  protected readonly profileChecked = signal(false);
  private readonly isModerator = computed(() => {
    const role = this.session.user()?.role;
    return hasRole(role, 'moderator', 'admin');
  });

  constructor() {
    effect(() => {
      void this.loadPublic(this.kind(), this.targetId());
    });
    effect(() => {
      if (this.session.isAuthenticated()) {
        void this.loadViewer(this.kind(), this.targetId());
      } else {
        this.liked.set(false);
        this.myHandle.set(null);
        this.profileChecked.set(false);
      }
    });
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  protected canRemove(comment: Comment): boolean {
    return this.isModerator() || comment.author.handle === this.myHandle();
  }

  private async loadPublic(kind: SocialTargetKind, id: string): Promise<void> {
    this.comments.set(null);
    this.loadFailed.set(false);
    try {
      const [likes, page] = await Promise.all([
        firstValueFrom(this.api.likeCount(kind, id)),
        firstValueFrom(this.api.comments(kind, id)),
      ]);
      this.likeCount.set(likes.count);
      this.comments.set(page.items);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.comments.set([]);
      this.loadFailed.set(true);
    }
  }

  private async loadViewer(kind: SocialTargetKind, id: string): Promise<void> {
    try {
      this.liked.set((await firstValueFrom(this.api.likeStatus(kind, id))).liked);
    } catch {
      this.liked.set(false);
    }
    try {
      this.myHandle.set((await firstValueFrom(this.profiles.mine())).handle);
    } catch {
      this.myHandle.set(null);
    }
    this.profileChecked.set(true);
  }

  protected async toggleLike(): Promise<void> {
    if (this.liking()) return;
    const kind = this.kind();
    const id = this.targetId();
    const next = !this.liked();
    this.liking.set(true);
    this.likeError.set(null);
    try {
      await firstValueFrom(next ? this.api.like(kind, id) : this.api.unlike(kind, id));
      this.liked.set(next);
      this.likeCount.set((await firstValueFrom(this.api.likeCount(kind, id))).count);
    } catch (error) {
      this.likeError.set(
        error instanceof ApiError && error.code === 'interaction_not_allowed'
          ? 'errors.interaction_not_allowed'
          : 'errors.unexpected_error',
      );
    } finally {
      this.liking.set(false);
    }
  }

  protected async send(): Promise<void> {
    const body = this.draft.trim();
    if (body.length === 0 || this.sending()) return;
    this.sending.set(true);
    this.sendError.set(null);
    try {
      const created = await firstValueFrom(this.api.comment(this.kind(), this.targetId(), body));
      this.comments.update((current) => [...(current ?? []), created]);
      this.draft = '';
    } catch (error) {
      this.sendError.set(errorKey(error));
    } finally {
      this.sending.set(false);
    }
  }

  protected async remove(comment: Comment): Promise<void> {
    try {
      await firstValueFrom(this.api.removeComment(comment.id));
      this.comments.update((current) => (current ?? []).filter((c) => c.id !== comment.id));
    } catch {
      this.loadFailed.set(true);
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) return;
    this.loadingMore.set(true);
    try {
      const page = await firstValueFrom(this.api.comments(this.kind(), this.targetId(), cursor));
      this.comments.update((current) => [...(current ?? []), ...page.items]);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.loadFailed.set(true);
    } finally {
      this.loadingMore.set(false);
    }
  }
}
