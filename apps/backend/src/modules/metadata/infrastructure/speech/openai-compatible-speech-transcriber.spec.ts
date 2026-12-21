import { Logger } from '@nestjs/common';
import { detectAudioType } from '../../domain/audio-signature.js';
import { FakeSpeechTranscriber } from '../../testing/fake-speech-transcriber.js';
import {
  speechTranscriberContract,
  TEST_RECORDING,
} from '../../testing/speech-transcriber.contract.js';
import type { HttpFetch } from '../http/allowlisted-fetch.js';
import {
  OpenAiCompatibleSpeechTranscriber,
  UnconfiguredSpeechTranscriber,
} from './openai-compatible-speech-transcriber.js';

const OPTIONS = {
  baseUrl: 'https://whisper.example.com/v1/',
  apiKey: 'test-key',
  model: 'whisper-1',
  language: 'es',
  timeoutMs: 1_000,
};

interface Captured {
  url: string;
  init: RequestInit;
  form: FormData;
}

/**
 * Servicio simulado con el comportamiento de `/audio/transcriptions`: 400 con el error de
 * OpenAI si el fichero no es audio y `{ text }` si lo es.
 */
function recorded(text: string, status = 200) {
  const calls: Captured[] = [];
  const http: HttpFetch = async (url, init) => {
    const form = init.body as FormData;
    calls.push({ url, init, form });
    if (status !== 200) return new Response('Bad gateway', { status });
    const file = form.get('file') as File;
    if (!detectAudioType(new Uint8Array(await file.arrayBuffer()))) {
      return Response.json(
        { error: { message: 'Invalid file format.', type: 'invalid_request_error' } },
        { status: 400 },
      );
    }
    return Response.json({ text: ` ${text} ` });
  };
  return { http, calls };
}

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

speechTranscriberContract('OpenAI compatible (respuestas grabadas)', {
  working: (text) => new OpenAiCompatibleSpeechTranscriber(recorded(text).http, OPTIONS),
  failing: () => new OpenAiCompatibleSpeechTranscriber(recorded('', 502).http, OPTIONS),
});

speechTranscriberContract('fake', {
  working: (text) => new FakeSpeechTranscriber(text),
  failing: () => {
    const fake = new FakeSpeechTranscriber();
    fake.failure = 'unavailable';
    return fake;
  },
});

describe('OpenAiCompatibleSpeechTranscriber', () => {
  it('manda la grabación con su extensión, el modelo, el idioma y el vocabulario', async () => {
    const service = recorded('Ico');
    const transcriber = new OpenAiCompatibleSpeechTranscriber(service.http, OPTIONS);

    await transcriber.transcribe({
      audio: TEST_RECORDING,
      type: 'audio/webm',
      vocabulary: ['PS2', 'precintado'],
    });

    const [call] = service.calls;
    expect(call?.url).toBe('https://whisper.example.com/v1/audio/transcriptions');
    expect(call?.init.redirect).toBe('error');
    expect((call?.init.headers as Record<string, string>)['authorization']).toBe('Bearer test-key');
    expect((call?.form.get('file') as File).name).toBe('voice.webm');
    expect(call?.form.get('model')).toBe('whisper-1');
    expect(call?.form.get('language')).toBe('es');
    expect(call?.form.get('prompt')).toBe('PS2, precintado');
  });

  it('sin clave no manda la cabecera de autorización (Whisper propio)', async () => {
    const service = recorded('Ico');
    const transcriber = new OpenAiCompatibleSpeechTranscriber(service.http, {
      ...OPTIONS,
      apiKey: undefined,
    });

    await transcriber.transcribe({ audio: TEST_RECORDING, type: 'audio/mp4', vocabulary: [] });

    const headers = service.calls[0]?.init.headers as Record<string, string>;
    expect(headers['authorization']).toBeUndefined();
    expect((service.calls[0]?.form.get('file') as File).name).toBe('voice.m4a');
    expect(service.calls[0]?.form.has('prompt')).toBe(false);
  });

  it('una respuesta con otra forma o un fallo de red cuentan como no disponible', async () => {
    const odd = new OpenAiCompatibleSpeechTranscriber(
      () => Promise.resolve(Response.json({ transcript: 'Ico' })),
      OPTIONS,
    );
    const down = new OpenAiCompatibleSpeechTranscriber(
      () => Promise.reject(new TypeError('fetch failed')),
      OPTIONS,
    );
    const request = { audio: TEST_RECORDING, type: 'audio/webm' as const, vocabulary: [] };

    expect(await odd.transcribe(request)).toEqual({ ok: false, error: 'unavailable' });
    expect(await down.transcribe(request)).toEqual({ ok: false, error: 'unavailable' });
  });

  it.each([
    ['modelo que falta', () => Promise.resolve(new Response('', { status: 404 })), 'SPEECH_MODEL'],
    ['clave rechazada', () => Promise.resolve(new Response('', { status: 401 })), 'SPEECH_API_KEY'],
    [
      'servicio apagado',
      () =>
        Promise.reject(
          new TypeError('fetch failed', {
            cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }),
          }),
        ),
      'ECONNREFUSED',
    ],
    [
      'tiempo agotado',
      () => Promise.reject(new DOMException('timeout', 'TimeoutError')),
      'SPEECH_TIMEOUT_MS',
    ],
  ] satisfies [string, HttpFetch, string][])(
    'el log explica el fallo sin enseñar credenciales: %s',
    async (_case, http, expected) => {
      const transcriber = new OpenAiCompatibleSpeechTranscriber(http, {
        ...OPTIONS,
        baseUrl: 'https://user:secret@whisper.example.com/v1',
      });

      const result = await transcriber.transcribe({
        audio: TEST_RECORDING,
        type: 'audio/webm',
        vocabulary: [],
      });

      expect(result).toEqual({ ok: false, error: 'unavailable' });
      const logged = String(vi.mocked(Logger.prototype.warn).mock.lastCall?.[0]);
      expect(logged).toContain(expected);
      expect(logged).toContain('https://whisper.example.com');
      expect(logged).not.toContain('secret');
      expect(logged).not.toContain(OPTIONS.apiKey);
    },
  );

  it('sin servicio configurado responde not_configured', async () => {
    const result = await new UnconfiguredSpeechTranscriber().transcribe();

    expect(result).toEqual({ ok: false, error: 'not_configured' });
  });
});
