import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../testing/i18n.testing';
import { BarcodeScannerComponent, SCAN_INTERVAL_MS } from './barcode-scanner.component';

function fakeStream() {
  const stop = vi.fn();
  return { stop, stream: { getTracks: () => [{ stop }] } as unknown as MediaStream };
}

async function setup() {
  const codes: string[] = [];
  await render(BarcodeScannerComponent, {
    imports: [provideTestingI18n()],
    on: { code: (value: string) => codes.push(value) },
  });
  return codes;
}

describe('BarcodeScannerComponent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sin soporte de cámara avisa y deja escribir el número', async () => {
    vi.stubGlobal('BarcodeDetector', undefined);
    const codes = await setup();
    expect(screen.getByText(/no puede leer códigos con la cámara/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Activar la cámara' })).toBeNull();

    await userEvent.type(screen.getByRole('textbox', { name: /escribe el número/ }), '8 0 0 0 0 0');
    await userEvent.click(screen.getByRole('button', { name: 'Usar código' }));
    expect(codes).toEqual(['800000']);
  });

  it('no emite nada con el campo vacío', async () => {
    vi.stubGlobal('BarcodeDetector', undefined);
    await setup();
    expect(screen.getByRole('button', { name: 'Usar código' }).hasAttribute('disabled')).toBe(true);
  });

  describe('con cámara', () => {
    function stubCamera(detect: () => Promise<{ rawValue: string }[]>) {
      const { stop, stream } = fakeStream();
      const getUserMedia = vi.fn().mockResolvedValue(stream);
      vi.stubGlobal(
        'BarcodeDetector',
        class {
          detect = detect;
        },
      );
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia },
      });
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
      return { stop, getUserMedia };
    }

    it('lee un código, lo emite y apaga la cámara', async () => {
      const { stop, getUserMedia } = stubCamera(() =>
        Promise.resolve([{ rawValue: ' 4006381333931 ' }]),
      );
      const codes = await setup();

      vi.useFakeTimers({ shouldAdvanceTime: true });
      await userEvent.click(screen.getByRole('button', { name: 'Activar la cámara' }));
      expect(getUserMedia).toHaveBeenCalledWith(
        expect.objectContaining({ video: { facingMode: { ideal: 'environment' } }, audio: false }),
      );
      await vi.advanceTimersByTimeAsync(SCAN_INTERVAL_MS + 10);

      expect(codes).toEqual(['4006381333931']);
      expect(stop).toHaveBeenCalled();
      expect(await screen.findByRole('button', { name: 'Activar la cámara' })).toBeTruthy();
    });

    it('apaga la cámara al pulsar el botón', async () => {
      const { stop } = stubCamera(() => Promise.resolve([]));
      await setup();
      await userEvent.click(screen.getByRole('button', { name: 'Activar la cámara' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Apagar la cámara' }));
      expect(stop).toHaveBeenCalled();
    });

    it('si el permiso se deniega muestra el aviso y deja escribir', async () => {
      stubCamera(() => Promise.resolve([]));
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn().mockRejectedValue(new Error('denied')) },
      });
      await setup();
      await userEvent.click(screen.getByRole('button', { name: 'Activar la cámara' }));
      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Activar la cámara' })).toBeTruthy();
    });
  });
});
