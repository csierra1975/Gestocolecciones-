import {
  AD_DESCRIPTION_MAX_LENGTH,
  AD_LIFETIME_DAYS,
  AD_TITLE_MAX_LENGTH,
  type AdType,
} from '@gestocolecciones/contracts';
import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { Money } from '../../../shared-kernel/domain/money.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

export type { AdType };
export type AdStatus = 'open' | 'closed';

export interface AdProps {
  readonly id: string;
  readonly ownerId: string;
  readonly type: AdType;
  readonly status: AdStatus;
  readonly title: string;
  readonly description: string | null;
  readonly catalogEntryId: string | null;
  readonly price: Money | null;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly expiresAt: Date;
}

export interface CreateAdProps {
  readonly id: string;
  readonly ownerId: string;
  readonly type: string;
  readonly title: string;
  readonly description?: string | undefined;
  readonly catalogEntryId?: string | undefined;
  readonly price?: { readonly amountMinor: number; readonly currency: string } | undefined;
  readonly now: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const LINK = /https?:\/\/|www\./i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const isType = (value: string): value is AdType => ['sell', 'buy', 'swap'].includes(value);

/** Texto plano: sin caracteres de control y sin espacios de más. */
export function sanitizeText(raw: string): string {
  let text = '';
  for (const char of raw.replace(/\r\n?/g, '\n')) {
    const code = char.charCodeAt(0);
    if (code === 10 || code === 9 || (code >= 32 && code !== 127)) text += char;
  }
  return text.trim();
}

/**
 * Anuncio del tablón (agregado raíz, ADR 046). Los anuncios son de texto plano, sin enlaces ni
 * correos, para que el trato pase por los mensajes de la plataforma.
 */
export class Ad {
  private constructor(private readonly props: AdProps) {}

  static create(input: CreateAdProps): Result<Ad, ValidationError> {
    const issues: FieldIssue[] = [];
    if (!isType(input.type)) issues.push({ path: 'type', code: 'invalid_value' });
    const title = sanitizeText(input.title);
    if (!title) issues.push({ path: 'title', code: 'required' });
    else if (title.length > AD_TITLE_MAX_LENGTH) issues.push({ path: 'title', code: 'too_long' });
    const description = sanitizeText(input.description ?? '') || null;
    if (description && description.length > AD_DESCRIPTION_MAX_LENGTH) {
      issues.push({ path: 'description', code: 'too_long' });
    }
    for (const [path, text] of [
      ['title', title],
      ['description', description ?? ''],
    ] as const) {
      if (LINK.test(text)) issues.push({ path, code: 'links_not_allowed' });
      else if (EMAIL.test(text)) issues.push({ path, code: 'contact_info_not_allowed' });
    }
    let price: Money | null = null;
    if (input.price) {
      if (input.type === 'swap') issues.push({ path: 'price', code: 'not_allowed_in_swap' });
      const money = Money.of(input.price.amountMinor, input.price.currency);
      if (money.ok) price = money.value;
      else issues.push(...money.error.issues.map((i) => ({ ...i, path: `price.${i.path}` })));
    }
    if (issues.length > 0 || !isType(input.type)) return err(new ValidationError(issues));
    return ok(
      new Ad({
        id: input.id,
        ownerId: input.ownerId,
        type: input.type,
        status: 'open',
        title,
        description,
        catalogEntryId: input.catalogEntryId ?? null,
        price,
        version: 1,
        createdAt: input.now,
        updatedAt: input.now,
        expiresAt: new Date(input.now.getTime() + AD_LIFETIME_DAYS * DAY_MS),
      }),
    );
  }

  static restore(props: AdProps): Ad {
    return new Ad({ ...props });
  }

  /** Cierra el anuncio (vendido, encontrado o retirado). Cerrar uno cerrado no cambia nada. */
  close(now: Date): Ad {
    if (this.props.status === 'closed') return this;
    return new Ad({
      ...this.props,
      status: 'closed',
      version: this.props.version + 1,
      updatedAt: now,
    });
  }

  isOpenAt(now: Date): boolean {
    return this.props.status === 'open' && this.props.expiresAt.getTime() > now.getTime();
  }

  get id(): string {
    return this.props.id;
  }
  get ownerId(): string {
    return this.props.ownerId;
  }
  get version(): number {
    return this.props.version;
  }

  toProps(): AdProps {
    return { ...this.props };
  }
}
