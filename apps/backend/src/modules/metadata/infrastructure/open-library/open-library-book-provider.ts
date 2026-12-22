import { Logger } from '@nestjs/common';
import type * as z from 'zod';
import { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../../shared-kernel/domain/result.js';
import type { WorkProvider } from '../../application/ports/work-provider.js';
import { toIsbn13 } from '../../domain/isbn.js';
import type { ProviderWork, ProviderWorkDetails } from '../../domain/work-metadata.js';
import type { WorkQuery } from '../../domain/work-query.js';
import type { HttpFetch } from '../http/allowlisted-fetch.js';
import {
  booksResponseSchema,
  searchResponseSchema,
  type BookDetails,
  type SearchEdition,
} from './open-library.schemas.js';

export const OPEN_LIBRARY_PROVIDER_ID = 'openlibrary';
export const OPEN_LIBRARY_URL = 'https://openlibrary.org';
export const OPEN_LIBRARY_HOSTS = ['openlibrary.org'] as const;
/** Las portadas antiguas redirigen a los servidores de Internet Archive. */
export const OPEN_LIBRARY_IMAGE_HOSTS = [
  'covers.openlibrary.org',
  'archive.org',
  '*.archive.org',
] as const;
const COVERS_URL = 'https://covers.openlibrary.org/b/id';
/** Id de una edición (`OL37070014M`); los de obra (`...W`) y autor (`...A`) no valen. */
const EDITION_ID = /^OL\d{1,12}M$/;
const SEARCH_FIELDS = [
  // Sin la clave de la obra, Open Library devuelve sus ediciones vacías.
  'key',
  'author_name',
  'editions',
  ...['key', 'title', 'subtitle', 'isbn', 'publisher', 'publish_year', 'language', 'cover_i'].map(
    (field) => `editions.${field}`,
  ),
].join(',');
const MAX_AUTHORS = 10;
const MAX_TITLE_LENGTH = 200;

/** Código MARC del idioma, que usa Open Library, y el de nuestros campos. */
const LANGUAGES: Readonly<Record<string, string>> = {
  spa: 'es',
  eng: 'en',
  cat: 'ca',
  glg: 'gl',
  baq: 'eu',
  fre: 'fr',
  ger: 'de',
  ita: 'it',
  por: 'pt',
  lat: 'la',
  jpn: 'ja',
  chi: 'zh',
  rus: 'ru',
};

export interface OpenLibraryOptions {
  /** Idioma preferido (`es`): entre las ediciones de un libro, la que sale. */
  readonly language: string;
  /** Con un contacto, Open Library admite tres peticiones por segundo en vez de una. */
  readonly userAgent: string;
  readonly timeoutMs: number;
}

/**
 * Adaptador de Open Library para los libros (ADR 086). Una ficha es una edición, así que el id es
 * el de la edición y no el de la obra. La búsqueda da una edición por libro: la que mejor encaja
 * con el idioma, la editorial y el año; el ISBN lleva a la exacta. Las portadas se enlazan a su
 * servidor, sin copiarlas.
 */
export class OpenLibraryBookProvider implements WorkProvider {
  readonly id = OPEN_LIBRARY_PROVIDER_ID;
  private readonly logger = new Logger('OpenLibraryBookProvider');

  constructor(
    private readonly http: HttpFetch,
    private readonly options: OpenLibraryOptions,
  ) {}

  async search(
    query: WorkQuery,
  ): Promise<Result<readonly ProviderWork[], ExternalServiceUnavailableError>> {
    const isbn = toIsbn13(query.text);
    const { author, publisher, year } = query.filters;
    const words = query.text.split(' ').flatMap(quoted);
    const terms = isbn
      ? [`isbn:${isbn}`]
      : [
          ...words,
          ...filter('author', author),
          ...filter('publisher', publisher),
          ...(typeof year === 'number' ? [`publish_year:${String(year)}`] : []),
        ];
    if (!isbn && words.length === 0) return ok([]);
    const found = await this.searchDocs(terms, query.limit);
    if (!found.ok) return found;
    const works = found.value.flatMap(({ author_name: authors, editions }) => {
      const edition = editions.docs[0];
      return edition && EDITION_ID.test(idOf(edition.key))
        ? [this.fromSearch(edition, authors ?? [], isbn)]
        : [];
    });
    return ok(works.slice(0, query.limit));
  }

  async getDetails(
    externalId: string,
  ): Promise<Result<ProviderWorkDetails | null, ExternalServiceUnavailableError>> {
    if (!EDITION_ID.test(externalId)) return ok(null);
    const key = `OLID:${externalId}`;
    const params = new URLSearchParams({ bibkeys: key, jscmd: 'details', format: 'json' });
    const found = await this.get(`api/books?${params.toString()}`, booksResponseSchema);
    if (!found.ok) return found;
    const book = found.value[key]?.details;
    if (!book) return ok(null);
    let authors = (book.authors ?? []).map(({ name }) => name);
    if (authors.length === 0) {
      // Muchas ediciones no los repiten: están en la obra, que es lo que mira el buscador.
      const works = await this.searchDocs([`edition_key:${externalId}`], 1);
      if (!works.ok) return works;
      authors = works.value[0]?.author_name ?? [];
    }
    return ok(this.fromDetails(externalId, book, authors));
  }

  private async searchDocs(terms: readonly string[], limit: number) {
    const params = new URLSearchParams({
      q: terms.join(' '),
      fields: SEARCH_FIELDS,
      lang: this.options.language,
      limit: String(limit),
    });
    const found = await this.get(`search.json?${params.toString()}`, searchResponseSchema);
    return found.ok ? ok(found.value.docs.filter(isPresent)) : found;
  }

  private async get<T>(
    path: string,
    schema: z.ZodType<T>,
  ): Promise<Result<T, ExternalServiceUnavailableError>> {
    try {
      const response = await this.http(`${OPEN_LIBRARY_URL}/${path}`, {
        method: 'GET',
        headers: { accept: 'application/json', 'user-agent': this.options.userAgent },
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (!response.ok) {
        this.logger.warn(`Open Library respondió ${String(response.status)}`);
        return err(
          new ExternalServiceUnavailableError(
            this.id,
            response.status === 429 ? 'metadata.rate_limited' : undefined,
          ),
        );
      }
      const parsed = schema.safeParse(await response.json());
      if (parsed.success) return ok(parsed.data);
      this.logger.warn('Respuesta de Open Library inesperada');
    } catch (error) {
      this.logger.warn(
        `Open Library no disponible: ${error instanceof Error ? error.name : 'error'}`,
      );
    }
    return err(new ExternalServiceUnavailableError(this.id));
  }

  private fromSearch(
    edition: SearchEdition,
    authors: readonly string[],
    wantedIsbn: string | null,
  ): ProviderWork {
    return this.toWork(idOf(edition.key), edition, {
      authors,
      publisher: edition.publisher?.[0],
      // Una edición puede traer varios ISBN: si se buscó por uno, es ese.
      isbn13: wantedIsbn ?? isbnOf(edition.isbn),
      language: edition.language?.[0],
      releaseYear: edition.publish_year?.[0],
      coverId: edition.cover_i,
    });
  }

  private fromDetails(
    externalId: string,
    book: BookDetails,
    authors: readonly string[],
  ): ProviderWorkDetails {
    const work = this.toWork(externalId, book, {
      authors,
      publisher: book.publishers?.[0],
      isbn13: isbnOf([...(book.isbn_13 ?? []), ...(book.isbn_10 ?? [])]),
      language: book.languages?.[0] ? idOf(book.languages[0].key) : null,
      releaseYear: yearIn(book.publish_date),
      coverId: book.covers?.find((id) => id !== null && id > 0),
    });
    return {
      ...work,
      facts: {
        ...work.facts,
        pageCount: book.number_of_pages ?? null,
        series: book.series?.[0] ?? null,
      },
      summary: book.description?.trim() || null,
      // La fecha es un texto libre y casi siempre solo el año, que va en la ficha.
      releaseDate: null,
    };
  }

  private toWork(
    externalId: string,
    titled: { readonly title: string; readonly subtitle?: string | null | undefined },
    data: {
      readonly authors: readonly string[];
      readonly publisher: string | undefined;
      readonly isbn13: string | null;
      readonly language: string | null | undefined;
      readonly releaseYear: number | null | undefined;
      readonly coverId: number | null | undefined;
    },
  ): ProviderWork {
    const releaseYear = data.releaseYear ?? null;
    return {
      provider: this.id,
      externalId,
      title: fullTitle(titled.title, titled.subtitle),
      releaseYear,
      coverUrl:
        data.coverId && data.coverId > 0 ? `${COVERS_URL}/${String(data.coverId)}-L.jpg` : null,
      sourceUrl: `${OPEN_LIBRARY_URL}/books/${externalId}`,
      facts: {
        authors: data.authors.slice(0, MAX_AUTHORS),
        publisher: data.publisher ?? null,
        releaseYear,
        isbn13: data.isbn13,
        language: data.language ? (LANGUAGES[data.language] ?? 'other') : null,
      },
    };
  }
}

/** `/books/OL1M` → `OL1M`; `/languages/spa` → `spa`. */
const idOf = (key: string): string => key.slice(key.lastIndexOf('/') + 1);

/** Entre comillas, un término es siempre texto y nunca un operador de búsqueda. */
function quoted(term: string): string[] {
  const text = term.replace(/["\\]/g, '').trim();
  return text ? [`"${text}"`] : [];
}

function filter(key: string, value: unknown): string[] {
  return typeof value === 'string' ? quoted(value).map((text) => `${key}:${text}`) : [];
}

function isbnOf(codes: readonly string[] | null | undefined): string | null {
  return codes?.map(toIsbn13).find(isPresent) ?? null;
}

/** El subtítulo distingue tomos y volúmenes; no se añade si no cabe en el título de un ítem. */
function fullTitle(title: string, subtitle: string | null | undefined): string {
  const full = subtitle ? `${title}: ${subtitle}` : title;
  return full.length <= MAX_TITLE_LENGTH ? full : title;
}

/** Año de una fecha escrita de cualquier manera: «Oct 11, 2016», «2001», «marzo de 2005». */
function yearIn(date: string | null | undefined): number | null {
  const [, year] = /(?:^|\D)(1\d{3}|20\d{2})(?:\D|$)/.exec(date ?? '') ?? [];
  return year ? Number(year) : null;
}

function isPresent<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}
