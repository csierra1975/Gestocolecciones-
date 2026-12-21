/**
 * Micrófono y `MediaRecorder` simulados para probar la grabación por voz (jsdom no los
 * tiene). Al parar, la grabación «contiene» `recording`.
 */
export function stubMicrophone(
  recording: Blob = new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], { type: 'audio/webm' }),
) {
  const stopTrack = vi.fn();
  const stream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });

  class FakeMediaRecorder {
    static isTypeSupported = (type: string) => type.startsWith('audio/webm');
    state: 'inactive' | 'recording' = 'inactive';
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;

    constructor(
      readonly stream: MediaStream,
      readonly options: { mimeType?: string } = {},
    ) {}

    get mimeType(): string {
      return this.options.mimeType ?? 'audio/webm';
    }

    start(): void {
      this.state = 'recording';
    }

    stop(): void {
      this.state = 'inactive';
      this.ondataavailable?.({ data: recording });
      this.onstop?.();
    }
  }
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
  return { getUserMedia, stopTrack, recording };
}
