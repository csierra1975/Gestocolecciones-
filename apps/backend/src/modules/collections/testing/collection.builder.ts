import type { CurrencyCode } from '../../../shared-kernel/domain/currency.js';
import { Collection, type CollectionProps } from '../domain/collection.js';

const DEFAULT_NOW = new Date('2026-01-01T00:00:00.000Z');

/** Builder de colecciones para tests: `aCollection().ownedBy(userId).build()`. */
export class CollectionBuilder {
  private props: CollectionProps = {
    id: '00000000-0000-7000-8000-00000000c001',
    ownerId: '00000000-0000-7000-8000-000000000001',
    typeId: 'videogames',
    typeVersion: 1,
    name: 'Mis videojuegos',
    description: null,
    currency: 'EUR' as CurrencyCode,
    customFields: [],
    visibility: 'private',
    shareId: '00000000-0000-7000-8000-00000000c001',
    publishedAt: null,
    version: 1,
    createdAt: DEFAULT_NOW,
    updatedAt: DEFAULT_NOW,
  };

  withId(id: string): this {
    // Como en una colección nueva: el enlace secreto empieza siendo el id.
    this.props = { ...this.props, id, shareId: id };
    return this;
  }

  withShareId(shareId: string): this {
    this.props = { ...this.props, shareId };
    return this;
  }

  ownedBy(ownerId: string): this {
    this.props = { ...this.props, ownerId };
    return this;
  }

  ofType(typeId: string): this {
    this.props = { ...this.props, typeId };
    return this;
  }

  withCustomFields(customFields: CollectionProps['customFields']): this {
    this.props = { ...this.props, customFields };
    return this;
  }

  withVisibility(visibility: CollectionProps['visibility'], publishedAt: Date | null = null): this {
    this.props = { ...this.props, visibility, publishedAt };
    return this;
  }

  named(name: string): this {
    this.props = { ...this.props, name };
    return this;
  }

  createdAt(createdAt: Date): this {
    this.props = { ...this.props, createdAt, updatedAt: createdAt };
    return this;
  }

  build(): Collection {
    return Collection.restore(this.props);
  }
}

export const aCollection = (): CollectionBuilder => new CollectionBuilder();
