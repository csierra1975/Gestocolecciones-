import { Logger } from '@nestjs/common';
import type { ZodType } from 'zod';
import { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../../shared-kernel/domain/result.js';
import type { WorkProvider } from '../../application/ports/work-provider.js';
import { foldCardName, rankByName } from '../../domain/card-text.js';
import type { ProviderWork, ProviderWorkDetails } from '../../domain/work-metadata.js';
import type { WorkQuery } from '../../domain/work-query.js';
import type { HttpFetch } from '../http/allowlisted-fetch.js';
import {
  tcgdexDetailsSchema,
  tcgdexSearchSchema,
  type TcgdexCard,
  type TcgdexCardDetails,
  type TcgdexSet,
} from './tcgdex.schemas.js';

export const TCGDEX_PROVIDER_ID = 'tcgdex';
export const TCGDEX_API_URL = 'https://api.tcgdex.net/v2/graphql';
export const TCGDEX_HOSTS = ['api.tcgdex.net'] as const;
export const TCGDEX_IMAGE_HOSTS = ['assets.tcgdex.net'] as const;
const SITE_URL = 'https://www.tcgdex.net/database';
const IMAGE_URL = 'https://assets.tcgdex.net/';
/** `sv03.5-025`: expansión (que puede llevar guiones) y número. */
const EXTERNAL_ID = /^[\w.-]{1,20}-[\w.!]{1,18}$/;
/** Cartas que se piden por idioma antes de filtrar por expansión y número. */
const MAX_CARDS = 500;
/** Serie de Pokémon TCG Pocket: son cartas de un juego de móvil, no de papel. */
const DIGITAL_SERIE = 'tcgp';

// Los dos idiomas en una sola petición: una carta sin traducir sale en inglés. La fecha y la serie
// solo vienen en la expansión, no dentro de la carta.
const SEARCH = `query ($name: String!, $lang: String!, $max: Int!) {
  local: cards(filters: { name: $name }, pagination: { page: 1, itemsPerPage: $max }) @locale(lang: $lang) { ...card }
  fallback: cards(filters: { name: $name }, pagination: { page: 1, itemsPerPage: $max }) @locale(lang: "en") { ...card }
  sets @locale(lang: "en") { id releaseDate serie { id } }
}
fragment card on Card { id localId name image set { id name } }`;

const DETAILS = `query ($id: ID!, $set: String!, $lang: String!) {
  local: card(filters: { id: $id }) @locale(lang: $lang) { ...card }
  fallback: card(filters: { id: $id }) @locale(lang: "en") { ...card }
  set(filters: { id: $set }) @locale(lang: "en") { id releaseDate serie { id } }
}
fragment card on Card {
  id localId name image rarity category illustrator description effect hp types set { id name }
}`;

export interface TcgdexOptions {
  /** Idioma preferido (`es`); si la carta no existe en él, sale en inglés. */
  readonly language: string;
  readonly timeoutMs: number;
}

/**
 * Adaptador de TCGdex para las cartas Pokémon (ADR 085). Una carta tiene el mismo id en todos los
 * idiomas, así que la ficha es la misma sea cual sea el de la copia. Las imágenes se enlazan a su
 * CDN, sin copiarlas.
 */
export class TcgdexCardProvider implements WorkProvider {
  readonly id = TCGDEX_PROVIDER_ID;
  private readonly logger = new Logger('TcgdexCardProvider');

  constructor(
    private readonly http: HttpFetch,
    private readonly options: TcgdexOptions,
  ) {}

  async search(
    query: WorkQuery,
  ): Promise<Result<readonly ProviderWork[], ExternalServiceUnavailableError>> {
    const name = literal(query.text);
    if (!name) return ok([]);
    const found = await this.post(
      SEARCH,
      { name: `like:${name}`, lang: this.options.language, max: MAX_CARDS },
      tcgdexSearchSchema,
    );
    if (!found.ok) return found;
    const { local, fallback, sets } = found.value.data;
    const setsById = new Map((sets ?? []).filter(isPresent).map((set) => [set.id, set]));
    const cards = new Map<string, Localized<TcgdexCard>>();
    for (const card of (local ?? []).filter(isPresent)) cards.set(card.id, { card });
    for (const english of (fallback ?? []).filter(isPresent)) {
      const known = cards.get(english.id);
      cards.set(english.id, known ? { ...known, english } : { card: english, english });
    }
    const matching = [...cards.values()]
      .filter(({ card }) => EXTERNAL_ID.test(card.id))
      .filter(({ card }) => setsById.get(card.set.id)?.serie.id !== DIGITAL_SERIE)
      .filter((one) => inSet(one, query.filters['set']))
      .filter(({ card }) => hasNumber(card, query.filters['collectorNumber']))
      // De la expansión más reciente a la más antigua.
      .sort((a, b) => dateOf(setsById, b.card).localeCompare(dateOf(setsById, a.card)));
    return ok(
      rankByName(matching, query.text, ({ card, english }) =>
        [card.name, english?.name].filter(isPresent),
      )
        .slice(0, query.limit)
        .map((one) => this.toWork(one, setsById.get(one.card.set.id), 'low')),
    );
  }

  async getDetails(
    externalId: string,
  ): Promise<Result<ProviderWorkDetails | null, ExternalServiceUnavailableError>> {
    if (!EXTERNAL_ID.test(externalId)) return ok(null);
    const set = externalId.slice(0, externalId.lastIndexOf('-'));
    const found = await this.post(
      DETAILS,
      { id: `eq:${externalId}`, set: `eq:${set}`, lang: this.options.language },
      tcgdexDetailsSchema,
    );
    if (!found.ok) return found;
    const { local, fallback, set: ownSet } = found.value.data;
    const card = local ?? fallback;
    if (!card || ownSet?.serie.id === DIGITAL_SERIE) return ok(null);
    const work = this.toWork({ card, english: fallback ?? undefined }, ownSet ?? undefined, 'high');
    return ok({
      ...work,
      summary: card.description?.trim() || card.effect?.trim() || null,
      releaseDate: isoDate(ownSet?.releaseDate),
      facts: { ...work.facts, ...detailFacts(card) },
    });
  }

  private async post<T>(
    query: string,
    variables: Readonly<Record<string, unknown>>,
    schema: ZodType<T>,
  ): Promise<Result<T, ExternalServiceUnavailableError>> {
    try {
      const response = await this.http(TCGDEX_API_URL, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (!response.ok) {
        this.logger.warn(`TCGdex respondió ${String(response.status)}`);
        return err(
          new ExternalServiceUnavailableError(
            this.id,
            response.status === 429 ? 'metadata.rate_limited' : undefined,
          ),
        );
      }
      const parsed = schema.safeParse(await response.json());
      if (!parsed.success) {
        this.logger.warn('Respuesta de TCGdex inesperada');
        return err(new ExternalServiceUnavailableError(this.id));
      }
      return ok(parsed.data);
    } catch (error) {
      this.logger.warn(`TCGdex no disponible: ${error instanceof Error ? error.name : 'error'}`);
      return err(new ExternalServiceUnavailableError(this.id));
    }
  }

  private toWork(
    { card, english }: Localized<TcgdexCard>,
    set: TcgdexSet | undefined,
    quality: 'low' | 'high',
  ): ProviderWork {
    const releaseDate = isoDate(set?.releaseDate);
    return {
      provider: this.id,
      externalId: card.id,
      title: card.name,
      releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
      coverUrl: imageUrl(card.image, quality) ?? imageUrl(english?.image, quality),
      sourceUrl: set
        ? `${SITE_URL}/${[set.serie.id, set.id, card.localId].map(encodeURIComponent).join('/')}`
        : SITE_URL,
      facts: {
        setName: card.set.name,
        setCode: card.set.id,
        collectorNumber: card.localId,
        originalTitle: english && english.name !== card.name ? english.name : null,
      },
    };
  }
}

/** Una carta en el idioma preferido (o en inglés si no existe en él) y su versión inglesa. */
interface Localized<C> {
  readonly card: C;
  readonly english?: C | undefined;
}

function detailFacts(card: TcgdexCardDetails): Record<string, unknown> {
  return {
    rarity: card.rarity ?? null,
    cardCategory: card.category ?? null,
    pokemonTypes: card.types ?? null,
    hp: card.hp ?? null,
    artist: card.illustrator ?? null,
  };
}

/** `,`, `|` y `:` son operadores de los filtros de TCGdex; en un nombre no hacen falta. */
function literal(text: string): string {
  return text.replace(/[,|:]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** La expansión se puede escribir en cualquiera de los dos idiomas o con su código. */
function inSet({ card, english }: Localized<TcgdexCard>, wanted: unknown): boolean {
  if (typeof wanted !== 'string') return true;
  const text = foldCardName(wanted);
  if (foldCardName(card.set.id) === text) return true;
  return [card.set.name, english?.set.name]
    .filter(isPresent)
    .some((name) => foldCardName(name).includes(text));
}

/** `25`, `025` y `25/165` son la misma carta. */
function hasNumber(card: TcgdexCard, wanted: unknown): boolean {
  if (typeof wanted !== 'string') return true;
  const plain = (text: string): string =>
    (text.split('/')[0] ?? '')
      .trim()
      .toLowerCase()
      .replace(/^0+(?=.)/, '');
  return plain(card.localId) === plain(wanted);
}

const dateOf = (sets: ReadonlyMap<string, TcgdexSet>, card: TcgdexCard): string =>
  sets.get(card.set.id)?.releaseDate ?? '';

/** Dirección base de una imagen de TCGdex más su calidad y formato. */
function imageUrl(base: string | null | undefined, quality: 'low' | 'high'): string | null {
  return base?.startsWith(IMAGE_URL) && URL.canParse(base) ? `${base}/${quality}.webp` : null;
}

function isoDate(value: string | null | undefined): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function isPresent<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined && value !== '';
}
