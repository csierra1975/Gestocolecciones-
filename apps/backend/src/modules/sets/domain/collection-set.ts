import {
  MAX_SET_ENTRIES,
  SET_ENTRY_TITLE_MAX_LENGTH,
  SET_NAME_MAX_LENGTH,
} from '@gestocolecciones/contracts';
import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

export interface SetEntryProps {
  readonly title: string;
  readonly catalogEntryId: string | null;
}

export interface CollectionSetProps {
  readonly id: string;
  readonly ownerId: string;
  readonly collectionId: string;
  readonly name: string;
  readonly entries: readonly SetEntryProps[];
  readonly createdAt: Date;
}

export interface SaveSetProps {
  readonly name: string;
  readonly entries: readonly { title: string; catalogEntryId?: string | undefined }[];
}

/** Lo que se tiene en la colección: lo único que hace falta para comparar con un set. */
export interface Holding {
  readonly title: string;
  readonly catalogEntryId: string | null;
  /** Lo que la distingue de otra con el mismo título: «151 · 025» en una carta. */
  readonly subtitle?: string | null;
  /** Hay obras distintas con el mismo título (cartas): el título solo no dice cuál es. */
  readonly ambiguousTitle?: boolean;
}

export interface SetProgress {
  readonly total: number;
  readonly owned: number;
  readonly percent: number;
}

const LINK = /https?:\/\/|www\./i;

/** Texto plano: sin caracteres de control y sin espacios de más. */
function plain(raw: string): string {
  let text = '';
  for (const char of raw.replace(/\r\n?/g, '\n')) {
    const code = char.charCodeAt(0);
    if (code === 10 || code === 9 || (code >= 32 && code !== 127)) text += char;
  }
  return text.replace(/\s+/g, ' ').trim();
}

/** Para comparar títulos: sin tildes, mayúsculas ni signos. */
export function normalizeTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function validated(
  input: SaveSetProps,
): Result<{ name: string; entries: SetEntryProps[] }, ValidationError> {
  const issues: FieldIssue[] = [];
  const name = plain(input.name);
  if (name === '') issues.push({ path: 'name', code: 'required' });
  else if (name.length > SET_NAME_MAX_LENGTH) issues.push({ path: 'name', code: 'too_long' });
  else if (LINK.test(name)) issues.push({ path: 'name', code: 'links_not_allowed' });

  if (input.entries.length > MAX_SET_ENTRIES) issues.push({ path: 'entries', code: 'too_many' });
  const seen = new Set<string>();
  const entries: SetEntryProps[] = [];
  input.entries.forEach((entry, i) => {
    const path = `entries.${String(i)}.title`;
    const title = plain(entry.title);
    if (title === '') issues.push({ path, code: 'required' });
    else if (title.length > SET_ENTRY_TITLE_MAX_LENGTH) issues.push({ path, code: 'too_long' });
    else if (LINK.test(title)) issues.push({ path, code: 'links_not_allowed' });
    else {
      const key = entry.catalogEntryId ?? normalizeTitle(title);
      if (seen.has(key)) issues.push({ path, code: 'duplicate' });
      seen.add(key);
    }
    entries.push({ title, catalogEntryId: entry.catalogEntryId ?? null });
  });
  return issues.length > 0 ? err(new ValidationError(issues)) : ok({ name, entries });
}

/**
 * Un set que una persona quiere completar dentro de una de sus colecciones (ADR 052): un nombre
 * y una lista de entradas (títulos, con ficha de catálogo opcional). El progreso no se guarda:
 * se calcula comparando con lo que hay en la colección.
 */
export class CollectionSet {
  private constructor(private readonly props: CollectionSetProps) {}

  static create(
    input: SaveSetProps & { id: string; ownerId: string; collectionId: string; now: Date },
  ): Result<CollectionSet, ValidationError> {
    const checked = validated(input);
    if (!checked.ok) return checked;
    return ok(
      new CollectionSet({
        id: input.id,
        ownerId: input.ownerId,
        collectionId: input.collectionId,
        name: checked.value.name,
        entries: checked.value.entries,
        createdAt: input.now,
      }),
    );
  }

  static restore(props: CollectionSetProps): CollectionSet {
    return new CollectionSet({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get ownerId(): string {
    return this.props.ownerId;
  }

  get collectionId(): string {
    return this.props.collectionId;
  }

  /** Sustituye el nombre y la lista; la colección no cambia. */
  replace(input: SaveSetProps): Result<CollectionSet, ValidationError> {
    const checked = validated(input);
    if (!checked.ok) return checked;
    return ok(
      new CollectionSet({
        ...this.props,
        name: checked.value.name,
        entries: checked.value.entries,
      }),
    );
  }

  /**
   * Cada entrada, con si hay un ítem que encaje: misma ficha de catálogo o mismo título. Si el
   * título no identifica la obra (cartas), una entrada con ficha solo encaja con su ficha; sin
   * ella, «Pikachu» vale para cualquiera y «Pikachu 151 025», solo para esa.
   */
  progressAgainst(holdings: readonly Holding[]): {
    entries: (SetEntryProps & { owned: boolean })[];
    progress: SetProgress;
  } {
    const cards = new Set(holdings.flatMap((h) => (h.catalogEntryId ? [h.catalogEntryId] : [])));
    const exactTitles = new Set(
      holdings.flatMap((h) => (h.ambiguousTitle ? [] : [normalizeTitle(h.title)])),
    );
    const anyTitles = new Set(
      holdings.flatMap((h) => [
        normalizeTitle(h.title),
        ...(h.subtitle ? [normalizeTitle(`${h.title} ${h.subtitle}`)] : []),
      ]),
    );
    const entries = this.props.entries.map((entry) => ({
      ...entry,
      owned:
        entry.catalogEntryId === null
          ? anyTitles.has(normalizeTitle(entry.title))
          : cards.has(entry.catalogEntryId) || exactTitles.has(normalizeTitle(entry.title)),
    }));
    const owned = entries.filter((e) => e.owned).length;
    const total = entries.length;
    return {
      entries,
      progress: { total, owned, percent: total === 0 ? 0 : Math.round((owned / total) * 100) },
    };
  }

  toProps(): CollectionSetProps {
    return { ...this.props, entries: this.props.entries.map((e) => ({ ...e })) };
  }
}
