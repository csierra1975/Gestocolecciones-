import { Controller, Get, Header, Inject } from '@nestjs/common';
import type { Platform as PlatformDto, PlatformList } from '@gestocolecciones/contracts';
import { Public } from '../../../shared-kernel/interface/http/auth-context.js';
import { ListPlatforms } from '../application/list-platforms.use-case.js';
import type { Platform } from '../domain/platform.js';

/** Catálogo de plataformas compartido. Público: las vistas públicas lo usan sin cuenta. */
@Public()
@Controller('platforms')
export class PlatformsController {
  constructor(@Inject(ListPlatforms) private readonly listPlatforms: ListPlatforms) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=3600')
  async list(): Promise<PlatformList> {
    return { items: (await this.listPlatforms.execute()).map(toPlatformDto) };
  }
}

export function toPlatformDto(platform: Platform): PlatformDto {
  return {
    id: platform.id,
    slug: platform.slug,
    name: platform.name,
    manufacturer: platform.manufacturer,
    generation: platform.generation,
    platformType: platform.platformType,
  };
}
