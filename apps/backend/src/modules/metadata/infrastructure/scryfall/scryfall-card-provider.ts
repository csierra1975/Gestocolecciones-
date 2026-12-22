import { Logger } from '@nestjs/common';
import { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../../shared-kernel/domain/result.js';
import type { WorkProvider } from '../../application/ports/work-provider.js';
import { rankByName } from '../../domain/card-text.js';
import type { ProviderWork, ProviderWorkDetails } from '../../domain/work-metadata.js';
import type { WorkQuery } from '../../domain/work-query.js';
import type { HttpFetch } from '../http/allowlisted-fetch.js';
import { scryfallListSchema, type ScryfallCard } from './scryfall.schemas.js';

export const SCRYFALL_PROVIDER_ID = 'scryfall';
export const SCRYFALL_API_URL = 'https://api.scryfall.com';
export const SCRYFALL_HOSTS = ['api.scryfall.com'] as const;
export const SCRYFALL_IMAGE_HOSTS = ['cards.scryfall.io'] as const;
const SITE_URL = 'https://scryfall.com/card';
const FALLBACK_LANGUAGE = 'en';
/** `blb-1`, `plst-CLB-662`, `sld-1410★`: expansión y número, sin el idioma. */
const EXTERNAL_ID = /^([a-z0-9]{2,8})-([\w★†‡Φ-]{1,20})$/u;
/** Estados de imagen en los que Scryfall no tiene la carta de verdad. */
const NO_IMAGE = ['missing', 'placeholder'];

export interface ScryfallOptions {
  /** Idioma preferido (`es`); si la carta no existe en él, sale en inglés. */
  readonly language: string;
  /** Scryfall exige que cada aplicación se identifique. */
  readonly userAgent: string;
  readonly timeoutMs: number;
}

/** Una carta de una expansión, con sus impresiones: la del idioma preferido delante. */
type Printing = readonly [ScryfallCard, ...ScryfallCard[]];

/**
 * Adaptador de Scryfall para las cartas Magic (ADR 085). Scryfall da un id distinto a cada idioma,
 * pero nuestra ficha es la carta de una expansión, tenga el idioma que tenga la copia: por eso el
 * id es la expansión y el número, y las impresiones de una misma carta se juntan. Solo cartas de
 * papel. Las imágenes se enlazan enteras a su CDN, sin copiarlas ni recortarlas.
 */
export class ScryfallCardProvider implements WorkProvider {
  readonly id = SCRYFALL_PROVIDER_ID;
  private readonly logger = new Logger('ScryfallCardProvider');

  constructor(
    private readonly http: HttpFetch,
    private readonly options: ScryfallOptions,
  ) {}

  async search(
    query: WorkQuery,
  ): Promise<Result<readonly ProviderWork[], ExternalServiceUnavailableError>> {
    const words = query.text.split(' ').map(quoted).filter(isPresent);
    if (words.length === 0) return ok([]);
    const { set, collectorNumber } = query.filters;
    const found = await this.printings([
      ...words,
      ...filter('set', set),
      ...filter('cn', collectorNumber),
    ]);
    if (!found.ok) return found;
    const ranked = rankByName(found.value, query.text, (cards) => cards.flatMap(namesOf));
    return ok(ranked.slice(0, query.limit).map((cards) => this.toWork(cards)));
  }

  async getDetails(
    externalId: string,
  ): Promise<Result<ProviderWorkDetails | null, ExternalServiceUnavailableError>> {
    const [, set, number] = EXTERNAL_ID.exec(externalId) ?? [];
    if (!set || !number) return ok(null);
    const found = await this.printings([...filter('set', set), ...filter('cn', number)]);
    if (!found.ok) return found;
    const cards = found.value.find((printing) => externalIdOf(printing[0]) === externalId);
    return ok(
      cards
        ? { ...this.toWork(cards), summary: null, releaseDate: isoDate(cards[0].released_at) }
        : null,
    );
  }

  private async printings(
    terms: readonly string[],
  ): Promise<Result<readonly Printing[], ExternalServiceUnavailableError>> {
    const languages = [...new Set([this.options.language, FALLBACK_LANGUAGE])];
    const params = new URLSearchParams({
      q: [
        ...terms,
        `(${languages.map((language) => `lang:${language}`).join(' or ')})`,
        'game:paper',
      ].join(' '),
      unique: 'prints',
      order: 'released',
      include_multilingual: 'true',
    });
    const found = await this.get(`cards/search?${params.toString()}`);
    if (!found.ok) return found;
    const byId = new Map<string, Printing>();
    for (const card of found.value) {
      const id = externalIdOf(card);
      if (!EXTERNAL_ID.test(id)) continue;
      const known = byId.get(id);
      if (!known) byId.set(id, [card]);
      else byId.set(id, card.lang === this.options.language ? [card, ...known] : [...known, card]);
    }
    return ok([...byId.values()]);
  }

  /** Lista vacía si Scryfall responde 404 (ninguna carta coincide). */
  private async get(
    path: string,
  ): Promise<Result<readonly ScryfallCard[], ExternalServiceUnavailableError>> {
    try {
      const response = await this.http(`${SCRYFALL_API_URL}/${path}`, {
        method: 'GET',
        headers: { accept: 'application/json', 'user-agent': this.options.userAgent },
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (response.status === 404) return ok([]);
      if (!response.ok) {
        this.logger.warn(`Scryfall respondió ${String(response.status)}`);
        return err(
          new ExternalServiceUnavailableError(
            this.id,
            response.status === 429 ? 'metadata.rate_limited' : undefined,
          ),
        );
      }
      const parsed = scryfallListSchema.safeParse(await response.json());
      if (!parsed.success) {
        this.logger.warn('Respuesta de Scryfall inesperada');
        return err(new ExternalServiceUnavailableError(this.id));
      }
      return ok(parsed.data.data.filter(isPresent));
    } catch (error) {
      this.logger.warn(`Scryfall no disponible: ${error instanceof Error ? error.name : 'error'}`);
      return err(new ExternalServiceUnavailableError(this.id));
    }
  }

  private toWork(cards: Printing): ProviderWork {
    const [card] = cards;
    const title = printedName(card) ?? card.name;
    const releaseDate = isoDate(card.released_at);
    const faces = card.card_faces ?? [];
    const colors = card.colors ?? faces.flatMap((face) => face.colors ?? []);
    const manaCost = card.mana_cost ?? faces.map((face) => face.mana_cost).filter(isPresent)[0];
    return {
      provider: this.id,
      externalId: externalIdOf(card),
      title,
      releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
      coverUrl: cards.map(imageOf).find(isPresent) ?? null,
      sourceUrl: `${SITE_URL}/${card.set}/${encodeURIComponent(card.collector_number)}`,
      facts: {
        setName: card.set_name,
        setCode: card.set.toUpperCase(),
        collectorNumber: card.collector_number,
        originalTitle: title === card.name ? null : card.name,
        rarity: card.rarity,
        manaCost: manaCost ?? null,
        typeLine: card.printed_type_line ?? card.type_line ?? null,
        colors: [...new Set(colors)],
        artist: card.artist ?? null,
      },
    };
  }
}

const externalIdOf = (card: ScryfallCard): string => `${card.set}-${card.collector_number}`;

/** Entre comillas, un término es siempre texto y nunca un operador de búsqueda. */
function quoted(term: string): string | null {
  const text = term.replace(/["\\]/g, '').trim();
  return text ? `"${text}"` : null;
}

function filter(key: string, value: unknown): string[] {
  const text = typeof value === 'string' ? quoted(value) : null;
  return text ? [`${key}:${text}`] : [];
}

/** Nombre en el idioma de la carta; el de las de dos caras se compone con el de cada una. */
function printedName(card: ScryfallCard): string | null {
  if (card.printed_name) return card.printed_name;
  const faces = card.card_faces ?? [];
  return faces.some((face) => face.printed_name)
    ? faces.map((face) => face.printed_name ?? face.name).join(' // ')
    : null;
}

function namesOf(card: ScryfallCard): string[] {
  const faces = (card.card_faces ?? []).flatMap((face) => [face.name, face.printed_name]);
  return [card.name, card.printed_name, ...faces].filter(isPresent);
}

/** Imagen de la cara delantera, si Scryfall la tiene y viene de su CDN. */
function imageOf(card: ScryfallCard): string | null {
  if (NO_IMAGE.includes(card.image_status ?? '')) return null;
  const url = card.image_uris?.normal ?? card.card_faces?.[0]?.image_uris?.normal;
  return url && SCRYFALL_IMAGE_HOSTS.some((host) => new URL(url).hostname === host) ? url : null;
}

function isoDate(value: string | null | undefined): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function isPresent<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined && value !== '';
}
