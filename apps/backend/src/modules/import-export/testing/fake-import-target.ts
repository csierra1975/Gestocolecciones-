import {
  ExternalServiceUnavailableError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ImportItemCommand, ImportTarget } from '../application/ports/import-target.js';
import type { ImportSchema } from '../domain/import-schema.js';
import { PlatformMatcher } from '../domain/platform-matcher.js';

export const TARGET_COLLECTION = '00000000-0000-7000-8000-0000000c0001';
export const TARGET_OWNER = '00000000-0000-7000-8000-000000000001';
export const PS2_ID = '01940000-0000-7000-8000-000000000202';
export const SWITCH_ID = '01940000-0000-7000-8000-000000000307';

/** Esquema de una colección de videojuegos con un campo propio de dinero y otro de lista. */
export function videogamesSchema(): ImportSchema {
  return {
    kinds: ['game', 'hardware'],
    defaultKind: 'game',
    defaults: { game: { format: 'physical' } },
    attributes: [
      { key: 'platform', dataType: 'platform', kinds: ['game', 'hardware'] },
      {
        key: 'region',
        dataType: 'select',
        options: [{ value: 'pal' }, { value: 'ntsc_j' }],
        kinds: ['game', 'hardware'],
      },
      {
        key: 'format',
        dataType: 'select',
        options: [{ value: 'physical' }, { value: 'digital' }],
        kinds: ['game'],
      },
      { key: 'barcode', dataType: 'text', kinds: ['game'] },
      { key: 'hasManual', dataType: 'boolean', kinds: ['game'] },
      {
        key: 'languages',
        dataType: 'multiselect',
        options: [{ value: 'es' }, { value: 'en' }],
        kinds: ['game'],
      },
      { key: 'modded', dataType: 'boolean', kinds: ['hardware'] },
    ],
    customFields: [
      { key: 'cf_value0001', label: 'Tasación', dataType: 'money' },
      {
        key: 'cf_shelf0001',
        label: 'Balda',
        dataType: 'select',
        options: [
          { value: 'o_top00001', label: 'Arriba' },
          { value: 'o_down0001', label: 'Abajo' },
        ],
      },
    ],
    currency: 'EUR',
    statuses: ['owned', 'wishlist', 'sold', 'lent', 'ordered'],
    conditionGrades: ['sealed', 'like_new', 'very_good', 'good', 'fair', 'poor', 'for_parts'],
    platforms: new PlatformMatcher([
      { id: PS2_ID, slug: 'ps2', name: 'PlayStation 2', manufacturer: 'Sony' },
      { id: SWITCH_ID, slug: 'switch', name: 'Nintendo Switch', manufacturer: 'Nintendo' },
    ]),
  };
}

/** Colección de destino en memoria: guarda las altas y las bajas que recibe. */
export class FakeImportTarget implements ImportTarget {
  readonly added: (ImportItemCommand & { readonly itemId: string })[] = [];
  readonly removed: string[] = [];
  /** Títulos cuyo alta falla con un error de validación (o de proveedor caído). */
  readonly rejectTitles = new Set<string>();
  readonly unavailableTitles = new Set<string>();
  private next = 0;

  constructor(private readonly schema: ImportSchema = videogamesSchema()) {}

  schemaFor(collectionId: string, userId: string): Promise<Result<ImportSchema, NotFoundError>> {
    return Promise.resolve(
      collectionId === TARGET_COLLECTION && userId === TARGET_OWNER
        ? ok(this.schema)
        : err(new NotFoundError('collection_not_found')),
    );
  }

  addItem(
    command: ImportItemCommand,
  ): Promise<Result<string, NotFoundError | ValidationError | ExternalServiceUnavailableError>> {
    const title = command.values.title ?? '';
    if (this.rejectTitles.has(title)) {
      return Promise.resolve(
        err(new ValidationError([{ path: 'attributes.platform', code: 'required' }])),
      );
    }
    if (this.unavailableTitles.has(title)) {
      return Promise.resolve(err(new ExternalServiceUnavailableError('igdb')));
    }
    this.next++;
    const itemId = `00000000-0000-7000-8000-${String(this.next).padStart(12, '0')}`;
    this.added.push({ ...command, itemId });
    return Promise.resolve(ok(itemId));
  }

  removeItem(command: { itemId: string }): Promise<void> {
    this.removed.push(command.itemId);
    return Promise.resolve();
  }
}
