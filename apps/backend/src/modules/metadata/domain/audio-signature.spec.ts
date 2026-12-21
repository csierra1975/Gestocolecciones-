import { detectAudioType } from './audio-signature.js';

const bytes = (...parts: (string | number[])[]): Uint8Array =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === 'string' ? Array.from(new TextEncoder().encode(part)) : part,
    ),
  );

describe('detectAudioType', () => {
  it('reconoce lo que graban los navegadores por su firma', () => {
    expect(detectAudioType(bytes([0x1a, 0x45, 0xdf, 0xa3, 0x9f]))).toBe('audio/webm');
    expect(detectAudioType(bytes('OggS', [0, 2]))).toBe('audio/ogg');
    expect(detectAudioType(bytes([0, 0, 0, 0x20], 'ftypM4A '))).toBe('audio/mp4');
  });

  it('reconoce WAV y MP3', () => {
    expect(detectAudioType(bytes('RIFF', [0x24, 0, 0, 0], 'WAVEfmt '))).toBe('audio/wav');
    expect(detectAudioType(bytes('ID3', [4, 0]))).toBe('audio/mpeg');
    expect(detectAudioType(bytes([0xff, 0xfb, 0x90]))).toBe('audio/mpeg');
  });

  it('rechaza lo demás, aunque se le parezca', () => {
    expect(detectAudioType(bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 '))).toBeNull();
    expect(detectAudioType(bytes('no soy audio'))).toBeNull();
    expect(detectAudioType(new Uint8Array())).toBeNull();
  });
});
