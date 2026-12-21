import type { SpeechTranscriber } from '../application/ports/speech-transcriber.js';

/** Grabación de prueba: cabecera WebM (EBML) seguida de relleno. */
export const TEST_RECORDING = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]);
/** Algo que no es audio aunque se presente como tal. */
export const NOT_AUDIO = new TextEncoder().encode('no soy una grabación');

export const SPOKEN_TEXT = 'Tengo el Ico de la Play 2 precintado';

export interface SpeechTranscriberFactories {
  /** Transcriptor que «oye» `text` en cualquier grabación válida. */
  readonly working: (text: string) => SpeechTranscriber;
  /** Transcriptor cuyo servicio no responde. */
  readonly failing: () => SpeechTranscriber;
}

/** Batería de contrato de `SpeechTranscriber`: la cumplen el fake y el adaptador HTTP. */
export function speechTranscriberContract(
  name: string,
  factories: SpeechTranscriberFactories,
): void {
  describe(`SpeechTranscriber (${name})`, () => {
    it('devuelve el texto dicho en la grabación', async () => {
      const result = await factories.working(SPOKEN_TEXT).transcribe({
        audio: TEST_RECORDING,
        type: 'audio/webm',
        vocabulary: ['PS2', 'precintado'],
      });

      expect(result.ok && result.value).toBe(SPOKEN_TEXT);
    });

    it('rechaza lo que no es audio como invalid_audio', async () => {
      const result = await factories.working(SPOKEN_TEXT).transcribe({
        audio: NOT_AUDIO,
        type: 'audio/webm',
        vocabulary: [],
      });

      expect(result.ok ? null : result.error).toBe('invalid_audio');
    });

    it('si el servicio no responde devuelve unavailable', async () => {
      const result = await factories.failing().transcribe({
        audio: TEST_RECORDING,
        type: 'audio/webm',
        vocabulary: [],
      });

      expect(result.ok ? null : result.error).toBe('unavailable');
    });
  });
}
