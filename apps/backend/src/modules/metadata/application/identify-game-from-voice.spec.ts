import { VOICE_NOTE_MAX_BYTES } from '@gestocolecciones/contracts';
import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../../shared-kernel/testing/in-memory-rate-limiter.js';
import type { GameDetails } from '../domain/game-metadata.js';
import { FakeLocalGameCatalog } from '../testing/fake-local-game-catalog.js';
import { FakeMetadataProvider } from '../testing/fake-metadata-provider.js';
import { FakeSpeechTranscriber } from '../testing/fake-speech-transcriber.js';
import { ICO, SHADOW_OF_THE_COLOSSUS } from '../testing/game.fixtures.js';
import { TEST_RECORDING } from '../testing/speech-transcriber.contract.js';
import { IdentifyGameFromVoice } from './identify-game-from-voice.use-case.js';
import { MetadataProviderChain } from './metadata-provider-chain.js';
import type { PlatformSlugs } from './ports/platform-slugs.js';
import { SearchGames } from './search-games.use-case.js';

const PS2_ID = '01940000-0000-7000-8000-000000000202';
const PS4_ID = '01940000-0000-7000-8000-000000000204';
const DAY_MS = 24 * 60 * 60 * 1000;

const platforms: PlatformSlugs = {
  idOf: (slug) => Promise.resolve({ ps2: PS2_ID, ps4: PS4_ID }[slug] ?? null),
};

/** Dos juegos con el mismo título: el original de PS2 y el remake de PS4. */
const REMAKE: GameDetails = {
  ...SHADOW_OF_THE_COLOSSUS,
  externalId: '2001',
  releaseYear: 2018,
  platformIds: [PS4_ID],
  sourceUrl: 'https://metadata.example.com/games/shadow-of-the-colossus-2018',
};

function setup(text: string, notesPerDay = 3) {
  const clock = new FixedClock();
  const transcriber = new FakeSpeechTranscriber(text);
  const provider = new FakeMetadataProvider([SHADOW_OF_THE_COLOSSUS, REMAKE, ICO]);
  const local = new FakeLocalGameCatalog();
  const useCase = new IdentifyGameFromVoice({
    transcriber,
    searchGames: new SearchGames(new MetadataProviderChain([provider]), local),
    platforms,
    limiter: new InMemoryRateLimiter(clock),
    notesPerDay,
  });
  return { clock, transcriber, provider, local, useCase };
}

describe('IdentifyGameFromVoice', () => {
  it('transcribe, saca el título y los detalles de la copia y busca el juego', async () => {
    const { useCase, transcriber } = setup(
      'Tengo el Shadow of the Colossus de la Play 2 y está precintado',
    );

    const result = await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });

    expect(result.ok && result.value).toEqual({
      transcript: 'Tengo el Shadow of the Colossus de la Play 2 y está precintado',
      query: 'Shadow of the Colossus',
      platformId: PS2_ID,
      releaseYear: null,
      copy: { format: 'physical', completeness: 'sealed', edition: null },
      provider: 'fake',
      source: 'provider',
      items: [expect.objectContaining({ externalId: SHADOW_OF_THE_COLOSSUS.externalId })],
    });
    expect(transcriber.requests[0]).toMatchObject({ type: 'audio/webm' });
    expect(transcriber.requests[0]?.vocabulary).toContain('precintado');
  });

  it('con varios candidatos pone primero el del año dicho', async () => {
    const { useCase } = setup('Shadow of the Colossus, el que salió en 2018');

    const result = await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });

    expect(result.ok && result.value.releaseYear).toBe(2018);
    expect(result.ok && result.value.items.map((game) => game.externalId)).toEqual([
      '2001',
      '1001',
    ]);
  });

  it('busca primero en el catálogo compartido', async () => {
    const { useCase, local, provider } = setup('Ico de PS2');
    local.games = [{ ...ICO, provider: 'igdb' }];

    const result = await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });

    expect(result.ok && result.value).toMatchObject({ source: 'catalog', provider: 'igdb' });
    expect(provider.calls).toEqual([]);
  });

  it('si no se entiende ningún título devuelve la transcripción sin buscar', async () => {
    const { useCase, provider } = setup('Tengo uno de la Play 2');

    const result = await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });

    expect(result.ok && result.value).toMatchObject({
      transcript: 'Tengo uno de la Play 2',
      query: null,
      platformId: PS2_ID,
      source: null,
      items: [],
    });
    expect(provider.calls).toEqual([]);
  });

  it('rechaza lo que no es audio o es demasiado grande sin gastar cupo ni transcribir', async () => {
    const { useCase, transcriber } = setup('Ico');
    const big = new Uint8Array(VOICE_NOTE_MAX_BYTES + 1);
    big.set(TEST_RECORDING);

    const notAudio = await useCase.execute({
      userId: 'ada',
      audio: new TextEncoder().encode('hola'),
    });
    const tooBig = await useCase.execute({ userId: 'ada', audio: big });

    expect(!notAudio.ok && notAudio.error).toMatchObject({
      kind: 'validation',
      issues: [{ path: 'audio', code: 'unsupported_type' }],
    });
    expect(!tooBig.ok && tooBig.error).toMatchObject({
      issues: [{ path: 'audio', code: 'too_large' }],
    });
    expect(transcriber.requests).toHaveLength(0);
  });

  it('agotado el cupo diario responde 429 con su código hasta el día siguiente', async () => {
    const { useCase, clock } = setup('Ico', 2);
    await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });
    await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });

    const limited = await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });
    const other = await useCase.execute({ userId: 'bob', audio: TEST_RECORDING });
    clock.advance(DAY_MS);
    const nextDay = await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });

    expect(!limited.ok && limited.error).toMatchObject({
      kind: 'too_many_requests',
      code: 'voice.daily_limit',
    });
    expect(other.ok).toBe(true);
    expect(nextDay.ok).toBe(true);
  });

  it.each([
    ['unavailable', 'voice.unavailable'],
    ['not_configured', 'voice.not_configured'],
  ] as const)('si el transcriptor responde %s, 503 con %s', async (failure, code) => {
    const { useCase, transcriber } = setup('Ico');
    transcriber.failure = failure;

    const result = await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });

    expect(!result.ok && result.error).toBeInstanceOf(ExternalServiceUnavailableError);
    expect(!result.ok && result.error.code).toBe(code);
  });

  it('un audio que el transcriptor no entiende es un error de validación', async () => {
    const { useCase, transcriber } = setup('Ico');
    transcriber.failure = 'invalid_audio';

    const result = await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });

    expect(!result.ok && result.error).toMatchObject({
      issues: [{ path: 'audio', code: 'invalid_audio' }],
    });
  });

  it('si el proveedor falla, el error sube para que la interfaz ofrezca el alta manual', async () => {
    const { useCase, provider } = setup('Ico');
    provider.failing = true;

    const result = await useCase.execute({ userId: 'ada', audio: TEST_RECORDING });

    expect(!result.ok && result.error).toBeInstanceOf(ExternalServiceUnavailableError);
  });
});
