import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';

/** Lo mínimo de la API `BarcodeDetector` del navegador que usamos (no está en los tipos del DOM). */
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

/** Formatos de los códigos de las cajas de juegos (EAN y UPC). */
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
/** Cada cuánto se mira un fotograma: suficiente para leer un código sin gastar batería. */
export const SCAN_INTERVAL_MS = 300;

/** ¿Puede este navegador leer códigos con la cámara? (Chrome y Edge; Safari y Firefox, no). */
export function cameraScanSupported(): boolean {
  const detector = (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
  return (
    typeof detector === 'function' &&
    !!(navigator as { mediaDevices?: MediaDevices }).mediaDevices?.getUserMedia
  );
}

/**
 * Lee un código de barras con la cámara trasera (si el navegador sabe) o lo recibe escrito a
 * mano. La imagen nunca sale del dispositivo: solo se emite el número leído (ADR 054).
 */
@Component({
  selector: 'app-barcode-scanner',
  imports: [FormsModule, TranslocoPipe, ButtonModule, MessageModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="scanner">
      @if (supported) {
        @if (scanning()) {
          <video
            #video
            class="scanner__video"
            playsinline
            muted
            [attr.aria-label]="'scanner.videoLabel' | transloco"
          ></video>
          <p class="scanner__hint" role="status">{{ 'scanner.pointing' | transloco }}</p>
          <p-button
            icon="pi pi-stop"
            type="button"
            [outlined]="true"
            [label]="'scanner.stop' | transloco"
            (onClick)="stop()"
          />
        } @else {
          <p-button
            type="button"
            icon="pi pi-camera"
            [outlined]="true"
            [label]="'scanner.start' | transloco"
            (onClick)="start()"
          />
        }
      } @else {
        <p class="scanner__hint">{{ 'scanner.unsupported' | transloco }}</p>
      }
      @if (errorKey(); as key) {
        <p-message severity="warn" role="alert">{{ key | transloco }}</p-message>
      }
      <form class="scanner__manual" (ngSubmit)="submitManual()">
        <label for="scanner-code">{{ 'scanner.manual' | transloco }}</label>
        <div class="scanner__row">
          <input
            id="scanner-code"
            name="code"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="14"
            [ngModel]="manual()"
            (ngModelChange)="manual.set($event)"
          />
          <p-button
            icon="pi pi-check"
            type="submit"
            [label]="'scanner.use' | transloco"
            [disabled]="manual().trim() === ''"
          />
        </div>
      </form>
    </div>
  `,
  styles: `
    .scanner {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      align-items: flex-start;
    }
    .scanner__video {
      width: 100%;
      max-width: 28rem;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-ink, #1f1633);
    }
    .scanner__hint {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .scanner__manual {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      width: 100%;
    }
    .scanner__manual label {
      font-weight: 700;
    }
    .scanner__row {
      display: flex;
      gap: 0.5rem;
    }
    .scanner__row input {
      min-height: 44px;
      flex: 1;
      min-width: 0;
    }
  `,
})
export class BarcodeScannerComponent {
  /** El número leído o escrito (sin espacios). */
  readonly code = output<string>();

  protected readonly supported = cameraScanSupported();
  protected readonly scanning = signal(false);
  protected readonly manual = signal('');
  protected readonly errorKey = signal<string | null>(null);

  private readonly app = inject(ApplicationRef);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private stream: MediaStream | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.release();
    });
  }

  protected async start(): Promise<void> {
    this.errorKey.set(null);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
    } catch {
      this.errorKey.set('scanner.errors.camera');
      return;
    }
    this.scanning.set(true);
    // El <video> solo existe tras pintar: se fuerza ese ciclo en vez de confiar en el reloj.
    this.app.tick();
    const element = this.video()?.nativeElement;
    if (!element) {
      this.release();
      return;
    }
    element.srcObject = this.stream;
    await element.play().catch(() => undefined);
    const Detector = (globalThis as { BarcodeDetector?: BarcodeDetectorConstructor })
      .BarcodeDetector;
    if (!Detector) return;
    const detector = new Detector({ formats: FORMATS });
    this.timer = setInterval(() => {
      void detector
        .detect(element)
        .then((found) => {
          const value = found[0]?.rawValue;
          if (value) {
            this.stop();
            this.code.emit(value.trim());
          }
        })
        .catch(() => undefined);
    }, SCAN_INTERVAL_MS);
  }

  protected stop(): void {
    this.release();
    this.scanning.set(false);
  }

  protected submitManual(): void {
    const value = this.manual().replace(/\s+/g, '');
    if (value === '') return;
    this.manual.set('');
    this.code.emit(value);
  }

  /** Apaga la cámara y el temporizador: la cámara no debe quedarse encendida. */
  private release(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
  }
}
