import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { Platform } from '../domain/platform.js';
import type { PlatformCatalog } from './ports/platform-catalog.js';

/** Busca una plataforma por id; la usa el módulo de colecciones al guardar un ítem. */
export class FindPlatform {
  constructor(private readonly catalog: PlatformCatalog) {}

  async execute(query: { platformId: string }): Promise<Result<Platform, NotFoundError>> {
    const platform = await this.catalog.findById(query.platformId);
    return platform ? ok(platform) : err(new NotFoundError('platform_not_found'));
  }
}
