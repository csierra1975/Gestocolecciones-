import type { GetCatalogEntry } from '../../catalog/index.js';
import type { FindProfiles } from '../../profiles/index.js';
import type { Catalog, Directory, PersonRef } from '../application/ports/directory.js';

/** Perfiles públicos, a través del caso de uso que exporta profiles. */
export class ProfilesDirectory implements Directory {
  constructor(private readonly findProfiles: FindProfiles) {}

  async find(userIds: readonly string[]): Promise<PersonRef[]> {
    const profiles = await this.findProfiles.execute({ userIds });
    return profiles.map((profile) => {
      const p = profile.toProps();
      return { userId: p.userId, handle: p.handle, displayName: p.displayName, since: p.createdAt };
    });
  }
}

/** Fichas del catálogo, a través del caso de uso que exporta catalog. */
export class CatalogEntries implements Catalog {
  constructor(private readonly getEntry: GetCatalogEntry) {}

  async exists(entryId: string): Promise<boolean> {
    return (await this.getEntry.execute({ entryId })).ok;
  }
}
