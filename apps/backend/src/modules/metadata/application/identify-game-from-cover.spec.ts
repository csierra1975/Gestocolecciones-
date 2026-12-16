import { COVER_PHOTO_MAX_BYTES } from '@gestocolecciones/contracts';
import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../../shared-kernel/testing/in-memory-rate-limiter.js';
import type { RecognizedLine } from '../domain/cover-text.js';
import { FakeMetadataProvider } from '../testing/fake-metadata-provider.js';
import { FakeLocalGameCatalog } from '../testing/fake-local-game-catalog.js';
import { FakeTextRecognizer } from '../testing/fake-text-recognizer.js';
import { ICO, SHADOW_OF_THE_COLOSSUS } from '../testing/game.fixtures.js';
import { IdentifyGameFromCover } from './identify-game-from-cover.use-case.js';
import { MetadataProviderChain } from './metadata-provider-chain.js';
import type { PlatformSlugs } from './ports/platform-slugs.js';
import { SearchGames } from './search-games.use-case.js';

const PS2_ID = '01940000-0000-7000-8000-000000000202';
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const DAY_MS = 24 * 60 * 60 * 1000;

const line = (text: string, height: number, top: number): RecognizedLine => ({
  text,
  height,
  top,
  confidence: 90,
});

const platforms: PlatformSlugs = {
  idOf: (slug) => Promise.resolve(slug === 'ps2' ? PS2_ID : null),
};

function setup(lines: RecognizedLine[] = [], scansPerDay = 3) {
  const clock = new FixedClock();
  const recognizer = new FakeTextRecognizer(lines);
  const provider = new FakeMetadataProvider();
  const local = new FakeLocalGameCatalog();
  const useCase = new IdentifyGameFromCover({
    recognizer,
    local,
    searchGames: new SearchGames(new MetadataProviderChain([provider])),
    platforms,
    limiter: new InMemoryRateLimiter(clock),
    scansPerDay,
  });
  return { clock, recognizer, provider, local, useCase };
}

describe('IdentifyGameFromCover', () => {
  it('lee el título y la plataforma de la portada y devuelve los juegos que encajan', async () => {
    const { useCase } = setup([
      line('PlayStation 2', 20, 10),
      line('Shadow of the', 60, 300),
      line('Colossus', 70, 380),
    ]);

    const result = await useCase.execute({ userId: 'ada', image: JPEG });

    expect(result.ok && result.value).toMatchObject({
      query: 'Shadow of the Colossus',
      platformId: PS2_ID,
      provider: 'fake',
      source: 'provider',
      items: [{ externalId: SHADOW_OF_THE_COLOSSUS.externalId }],
    });
  });

  it('busca primero en el catálogo compartido y, si está, no llama al proveedor', async () => {
    const { useCase, local, provider } = setup([
      line('Coleccionista', 80, 0),
      line('Ico', 70, 300),
    ]);
    local.games = [{ ...ICO, provider: 'igdb' }];

    const result = await useCase.execute({ userId: 'ada', image: JPEG });

    expect(result.ok && result.value).toMatchObject({
      query: 'Ico',
      provider: 'igdb',
      source: 'catalog',
      items: [{ externalId: ICO.externalId }],
    });
    // Prueba todos los títulos leídos en local antes de ir fuera.
    expect(local.calls).toEqual(['search:Coleccionista Ico', 'search:Coleccionista', 'search:Ico']);
    expect(provider.calls).toEqual([]);
  });

  it('prueba el siguiente título candidato si el primero no da resultados', async () => {
    const { useCase, provider } = setup([line('Ico', 80, 100), line('Edición especial', 50, 300)]);

    const result = await useCase.execute({ userId: 'ada', image: JPEG });

    expect(result.ok && result.value.query).toBe('Ico');
    expect(result.ok && result.value.items.map((game) => game.title)).toEqual([ICO.title]);
    expect(provider.calls).toHaveLength(2);
  });

  it('sin coincidencias devuelve los títulos leídos para que la persona busque a mano', async () => {
    const { useCase } = setup([line('Juego Inexistente', 80, 0)]);

    const result = await useCase.execute({ userId: 'ada', image: JPEG });

    expect(result.ok && result.value).toEqual({
      titles: ['Juego Inexistente'],
      query: 'Juego Inexistente',
      platformId: null,
      provider: 'fake',
      source: 'provider',
      items: [],
    });
  });

  it('si no se lee texto no llama al proveedor', async () => {
    const { useCase, provider } = setup([]);

    const result = await useCase.execute({ userId: 'ada', image: JPEG });

    expect(result.ok && result.value).toEqual({
      titles: [],
      query: null,
      platformId: null,
      provider: null,
      source: null,
      items: [],
    });
    expect(provider.calls).toEqual([]);
  });

  it('rechaza lo que no es una imagen y las fotos demasiado grandes sin gastar el cupo', async () => {
    const { useCase, recognizer } = setup([line('Ico', 80, 0)], 1);
    const tooLarge = new Uint8Array(COVER_PHOTO_MAX_BYTES + 1);
    tooLarge.set(JPEG);

    const text = await useCase.execute({ userId: 'ada', image: new TextEncoder().encode('hola') });
    const large = await useCase.execute({ userId: 'ada', image: tooLarge });
    const valid = await useCase.execute({ userId: 'ada', image: JPEG });

    expect(text.ok ? null : text.error.kind).toBe('validation');
    expect(large.ok ? null : large.error.kind).toBe('validation');
    expect(valid.ok).toBe(true);
    expect(recognizer.calls).toBe(1);
  });

  it('limita las fotos por persona y día', async () => {
    const { useCase, clock, recognizer } = setup([line('Ico', 80, 0)], 2);

    await useCase.execute({ userId: 'ada', image: JPEG });
    await useCase.execute({ userId: 'ada', image: JPEG });
    const third = await useCase.execute({ userId: 'ada', image: JPEG });
    const other = await useCase.execute({ userId: 'grace', image: JPEG });
    clock.advance(DAY_MS);
    const nextDay = await useCase.execute({ userId: 'ada', image: JPEG });

    expect(third.ok ? null : third.error.code).toBe('cover.daily_limit');
    expect(other.ok).toBe(true);
    expect(nextDay.ok).toBe(true);
    expect(recognizer.calls).toBe(4);
  });

  it('distingue una imagen ilegible de un OCR caído', async () => {
    const { useCase, recognizer } = setup();
    recognizer.failing = true;

    const result = await useCase.execute({ userId: 'ada', image: JPEG });

    expect(result.ok ? null : result.error).toBeInstanceOf(ExternalServiceUnavailableError);
    expect(result.ok ? null : result.error.code).toBe('cover.ocr_unavailable');
  });

  it('propaga que el proveedor de metadatos no está disponible', async () => {
    const { useCase, provider } = setup([line('Ico', 80, 0)]);
    provider.failing = true;

    const result = await useCase.execute({ userId: 'ada', image: JPEG });

    expect(result.ok ? null : result.error.kind).toBe('external_service_unavailable');
  });
});
