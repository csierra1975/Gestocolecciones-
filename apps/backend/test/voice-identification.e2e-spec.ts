import {
  problemDetailsSchema,
  VOICE_NOTE_MAX_BYTES,
  voiceIdentificationSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { SHADOW_OF_THE_COLOSSUS } from '../src/modules/metadata/testing/game.fixtures.js';
import { signInAs } from './support/auth.js';
import { ADA } from './support/personas.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const URL = '/api/v1/metadata/voice-identifications';
/** Cabecera WebM (lo que graba Chrome) seguida de relleno. */
const RECORDING = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0, 0, 0, 0]);

describe('Identificación de juegos por voz (e2e)', () => {
  let t: TestApp;
  let headers: { authorization: string };

  beforeEach(async () => {
    t = await createTestApp();
    headers = await signInAs(t, ADA);
    t.speech.text = 'Tengo el Shadow of the Colossus de la Play 2, precintado, del 2005';
  });

  afterEach(async () => {
    await t.close();
  });

  const send = (body: Buffer, auth: object = headers, contentType = 'audio/webm;codecs=opus') =>
    t.app.inject({
      method: 'POST',
      url: URL,
      headers: { ...auth, 'content-type': contentType },
      payload: body,
    });

  it('exige sesión', async () => {
    expect((await send(RECORDING, {})).statusCode).toBe(401);
  });

  it('transcribe, entiende los detalles y devuelve los juegos que encajan', async () => {
    const res = await send(RECORDING);

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(voiceIdentificationSchema.parse(res.json())).toEqual({
      transcript: 'Tengo el Shadow of the Colossus de la Play 2, precintado, del 2005',
      query: 'Shadow of the Colossus',
      platformId: PS2.id,
      releaseYear: 2005,
      copy: { format: 'physical', completeness: 'sealed', edition: null },
      provider: 'igdb',
      source: 'provider',
      items: [expect.objectContaining({ externalId: SHADOW_OF_THE_COLOSSUS.externalId })],
    });
  });

  it.each(['audio/mp4', 'audio/ogg', 'application/octet-stream'])(
    'acepta la grabación como %s',
    async (contentType) => {
      expect((await send(RECORDING, headers, contentType)).statusCode).toBe(200);
    },
  );

  it('rechaza lo que no es audio con un código traducible y sin transcribir', async () => {
    const res = await send(Buffer.from('no soy audio'), headers, 'application/octet-stream');

    expect(res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(res.json()).errors?.[0]).toMatchObject({
      path: 'audio',
      code: 'unsupported_type',
    });
    expect(t.speech.requests).toHaveLength(0);
  });

  it('rechaza las grabaciones de más tamaño del permitido', async () => {
    const big = Buffer.concat([RECORDING, Buffer.alloc(VOICE_NOTE_MAX_BYTES)]);

    const res = await send(big);

    expect([400, 413]).toContain(res.statusCode);
    expect(t.speech.requests).toHaveLength(0);
  });

  it('sin servicio de transcripción, 503 con su código', async () => {
    t.speech.failure = 'not_configured';

    const res = await send(RECORDING);

    expect(res.statusCode).toBe(503);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('voice.not_configured');
  });
});
