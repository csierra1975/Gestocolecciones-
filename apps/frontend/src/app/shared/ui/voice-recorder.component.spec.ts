import { VOICE_NOTE_MAX_SECONDS } from '@gestocolecciones/contracts';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../testing/i18n.testing';
import { stubMicrophone } from '../testing/media-recorder.testing';
import { VoiceRecorderComponent } from './voice-recorder.component';

async function setup() {
  const recordings: Blob[] = [];
  await render(VoiceRecorderComponent, {
    imports: [provideTestingI18n()],
    on: { audio: (blob: Blob) => recordings.push(blob) },
  });
  return recordings;
}

describe('VoiceRecorderComponent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sin soporte para grabar lo dice y no ofrece el botón', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    await setup();

    expect(screen.getByText(/no puede grabar audio/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dictar el juego' })).toBeNull();
  });

  it('graba, muestra el tiempo, emite la grabación al terminar y apaga el micrófono', async () => {
    const { getUserMedia, stopTrack, recording } = stubMicrophone();
    const recordings = await setup();
    vi.useFakeTimers({ shouldAdvanceTime: true });

    await userEvent.click(screen.getByRole('button', { name: 'Dictar el juego' }));
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true, video: false });
    await vi.advanceTimersByTimeAsync(2_100);
    expect(await screen.findByText('Grabando 0:02 de 0:30')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Terminar' }));

    expect(recordings).toHaveLength(1);
    expect(recordings[0]?.size).toBe(recording.size);
    expect(stopTrack).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Dictar el juego' })).toBeTruthy();
  });

  it('corta sola al llegar al máximo', async () => {
    stubMicrophone();
    const recordings = await setup();
    vi.useFakeTimers({ shouldAdvanceTime: true });

    await userEvent.click(screen.getByRole('button', { name: 'Dictar el juego' }));
    await vi.advanceTimersByTimeAsync(VOICE_NOTE_MAX_SECONDS * 1000 + 300);

    expect(recordings).toHaveLength(1);
  });

  it('una grabación demasiado corta no se envía', async () => {
    stubMicrophone();
    const recordings = await setup();
    vi.useFakeTimers({ shouldAdvanceTime: true });

    await userEvent.click(screen.getByRole('button', { name: 'Dictar el juego' }));
    await userEvent.click(screen.getByRole('button', { name: 'Terminar' }));

    expect(recordings).toEqual([]);
    expect(await screen.findByText(/demasiado corta/)).toBeTruthy();
  });

  it('sin permiso para el micrófono explica cómo activarlo', async () => {
    const { getUserMedia } = stubMicrophone();
    getUserMedia.mockRejectedValue(new DOMException('denegado', 'NotAllowedError'));
    await setup();

    await userEvent.click(screen.getByRole('button', { name: 'Dictar el juego' }));

    expect(await screen.findByText(/No tenemos permiso para usar el micrófono/)).toBeTruthy();
  });
});
