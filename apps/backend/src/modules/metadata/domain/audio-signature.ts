/** Formatos de audio que se aceptan al dictar un juego (ADR 071). */
export type AudioType = 'audio/webm' | 'audio/ogg' | 'audio/mp4' | 'audio/mpeg' | 'audio/wav';

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + signature.length &&
  signature.every((byte, i) => bytes[offset + i] === byte);

const ascii = (text: string): number[] => Array.from(new TextEncoder().encode(text));

const EBML = [0x1a, 0x45, 0xdf, 0xa3];
const OGG = ascii('OggS');
const FTYP = ascii('ftyp');
const RIFF = ascii('RIFF');
const WAVE = ascii('WAVE');
const ID3 = ascii('ID3');

/** Extensión con la que se nombra el fichero al transcribirlo: los servicios la miran. */
export const AUDIO_EXTENSIONS: Readonly<Record<AudioType, string>> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
};

/**
 * Tipo real de una grabación por su firma. Es lo que graban los navegadores: WebM/Opus
 * (Chrome, Firefox, Edge), MP4/AAC (Safari) u Ogg; MP3 y WAV para quien suba un fichero.
 * El `Content-Type` del cliente no cuenta.
 */
export function detectAudioType(bytes: Uint8Array): AudioType | null {
  if (startsWith(bytes, EBML)) return 'audio/webm';
  if (startsWith(bytes, OGG)) return 'audio/ogg';
  if (startsWith(bytes, FTYP, 4)) return 'audio/mp4';
  if (startsWith(bytes, RIFF) && startsWith(bytes, WAVE, 8)) return 'audio/wav';
  // MP3: con etiqueta ID3 o empezando directamente por una trama (11 bits de sincronía).
  if (startsWith(bytes, ID3)) return 'audio/mpeg';
  if (bytes.length >= 2 && bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0) {
    return 'audio/mpeg';
  }
  return null;
}
