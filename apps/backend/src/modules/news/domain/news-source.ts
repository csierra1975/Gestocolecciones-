import { NEWS_SOURCE_NAME_MAX_LENGTH } from '@gestocolecciones/contracts';
import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { toPlainText } from './feed-parser.js';
import { parseFeedUrl } from './feed-url.js';

export interface NewsSourceProps {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly lastFetchedAt: Date | null;
  readonly lastError: string | null;
  readonly consecutiveFailures: number;
  readonly createdAt: Date;
}

/** Con tantos fallos seguidos, la pasada automática deja de intentarlo (el refresco manual sí). */
export const MAX_AUTOMATIC_FAILURES = 10;

/** Fuente de noticias (RSS o Atom) dada de alta por un administrador (ADR 047). */
export class NewsSource {
  private constructor(private readonly props: NewsSourceProps) {}

  static register(input: {
    readonly id: string;
    readonly name: string;
    readonly url: string;
    readonly now: Date;
  }): Result<NewsSource, ValidationError> {
    const issues: FieldIssue[] = [];
    const name = toPlainText(input.name, NEWS_SOURCE_NAME_MAX_LENGTH + 1);
    if (name === '' || name.length > NEWS_SOURCE_NAME_MAX_LENGTH) {
      issues.push({ path: 'name', code: 'invalid_name' });
    }
    const url = parseFeedUrl(input.url);
    if (!url.ok) issues.push({ path: 'url', code: url.error });
    if (issues.length > 0 || !url.ok) return err(new ValidationError(issues));
    return ok(
      new NewsSource({
        id: input.id,
        name,
        url: url.value.toString(),
        lastFetchedAt: null,
        lastError: null,
        consecutiveFailures: 0,
        createdAt: input.now,
      }),
    );
  }

  static restore(props: NewsSourceProps): NewsSource {
    return new NewsSource({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get url(): string {
    return this.props.url;
  }

  get consecutiveFailures(): number {
    return this.props.consecutiveFailures;
  }

  get shouldAutoRefresh(): boolean {
    return this.props.consecutiveFailures < MAX_AUTOMATIC_FAILURES;
  }

  succeeded(now: Date): NewsSource {
    return new NewsSource({
      ...this.props,
      lastFetchedAt: now,
      lastError: null,
      consecutiveFailures: 0,
    });
  }

  failed(code: string): NewsSource {
    return new NewsSource({
      ...this.props,
      lastError: code,
      consecutiveFailures: this.props.consecutiveFailures + 1,
    });
  }

  toProps(): NewsSourceProps {
    return { ...this.props };
  }
}
