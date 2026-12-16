import { WISH_NOTE_MAX_LENGTH, WISH_TITLE_MAX_LENGTH } from '@gestocolecciones/contracts';
import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { Money } from '../../../shared-kernel/domain/money.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

export interface WishProps {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly catalogEntryId: string | null;
  readonly note: string | null;
  readonly maxPrice: Money | null;
  readonly createdAt: Date;
}

export interface CreateWishProps {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly catalogEntryId?: string | undefined;
  readonly note?: string | undefined;
  readonly maxPrice?: { readonly amountMinor: number; readonly currency: string } | undefined;
  readonly now: Date;
}

/** Lo que importa de un anuncio publicado para saber si encaja con un deseo. */
export interface PublishedAd {
  readonly type: string;
  readonly catalogEntryId: string | null;
  readonly priceMinor: number | null;
  readonly currency: string | null;
}

const LINK = /https?:\/\/|www\./i;

/** Texto plano: sin caracteres de control y sin espacios de más. */
function plain(raw: string): string {
  let text = '';
  for (const char of raw.replace(/\r\n?/g, '\n')) {
    const code = char.charCodeAt(0);
    if (code === 10 || code === 9 || (code >= 32 && code !== 127)) text += char;
  }
  return text.trim();
}

/**
 * Un deseo de la lista de una persona (ADR 049). Con ficha de catálogo, la app avisa de los
 * anuncios de venta o cambio de esa ficha, y de su precio si hay un máximo.
 */
export class Wish {
  private constructor(private readonly props: WishProps) {}

  static create(input: CreateWishProps): Result<Wish, ValidationError> {
    const issues: FieldIssue[] = [];
    const title = plain(input.title).replace(/\s+/g, ' ');
    if (title === '') issues.push({ path: 'title', code: 'required' });
    else if (title.length > WISH_TITLE_MAX_LENGTH) issues.push({ path: 'title', code: 'too_long' });
    else if (LINK.test(title)) issues.push({ path: 'title', code: 'links_not_allowed' });

    const note = input.note === undefined ? '' : plain(input.note);
    if (note.length > WISH_NOTE_MAX_LENGTH) issues.push({ path: 'note', code: 'too_long' });
    else if (LINK.test(note)) issues.push({ path: 'note', code: 'links_not_allowed' });

    let maxPrice: Money | null = null;
    if (input.maxPrice) {
      const money = Money.of(input.maxPrice.amountMinor, input.maxPrice.currency);
      if (money.ok) maxPrice = money.value;
      else issues.push(...money.error.issues.map((i) => ({ ...i, path: `maxPrice.${i.path}` })));
    }
    if (issues.length > 0) return err(new ValidationError(issues));
    return ok(
      new Wish({
        id: input.id,
        ownerId: input.ownerId,
        title,
        catalogEntryId: input.catalogEntryId ?? null,
        note: note === '' ? null : note,
        maxPrice,
        createdAt: input.now,
      }),
    );
  }

  static restore(props: WishProps): Wish {
    return new Wish({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get ownerId(): string {
    return this.props.ownerId;
  }

  /**
   * ¿Encaja el anuncio? Solo ventas y cambios de la misma ficha. Con precio máximo, el anuncio
   * debe costar eso o menos en la misma moneda; sin precio («a convenir») encaja.
   */
  matches(ad: PublishedAd): boolean {
    if (!this.props.catalogEntryId || ad.catalogEntryId !== this.props.catalogEntryId) return false;
    if (ad.type !== 'sell' && ad.type !== 'swap') return false;
    const max = this.props.maxPrice;
    if (!max || ad.priceMinor === null) return true;
    return ad.currency === max.currency && ad.priceMinor <= max.amountMinor;
  }

  toProps(): WishProps {
    return { ...this.props };
  }
}
