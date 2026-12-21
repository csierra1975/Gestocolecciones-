import type { ConditionReport } from '../domain/condition-report.js';
import { Item, type ItemProps } from '../domain/item.js';

const DEFAULT_NOW = new Date('2026-01-01T00:00:00.000Z');
export const PS2_ID = '01940000-0000-7000-8000-000000000202';

/** Builder de ítems para tests: `anItem().inCollection(id).ownedBy(userId).build()`. */
export class ItemBuilder {
  private props: ItemProps = {
    id: '00000000-0000-7000-8000-0000000a0001',
    collectionId: '00000000-0000-7000-8000-00000000c001',
    ownerId: '00000000-0000-7000-8000-000000000001',
    kind: 'game',
    title: 'Final Fantasy X',
    description: null,
    status: 'owned',
    quantity: 1,
    condition: null,
    acquiredAt: null,
    tags: [],
    purchasePrice: null,
    purchasePlace: null,
    attributes: { platform: PS2_ID, format: 'physical' },
    customValues: {},
    platformId: PS2_ID,
    catalogEntryId: null,
    source: 'manual',
    hidden: false,
    lockedBy: null,
    version: 1,
    createdAt: DEFAULT_NOW,
    updatedAt: DEFAULT_NOW,
  };

  withId(id: string): this {
    this.props = { ...this.props, id };
    return this;
  }

  inCollection(collectionId: string): this {
    this.props = { ...this.props, collectionId };
    return this;
  }

  ownedBy(ownerId: string): this {
    this.props = { ...this.props, ownerId };
    return this;
  }

  titled(title: string): this {
    this.props = { ...this.props, title };
    return this;
  }

  withCondition(condition: ConditionReport): this {
    this.props = { ...this.props, condition };
    return this;
  }

  with(overrides: Partial<ItemProps>): this {
    this.props = { ...this.props, ...overrides };
    return this;
  }

  build(): Item {
    return Item.restore(this.props);
  }
}

export const anItem = (): ItemBuilder => new ItemBuilder();
