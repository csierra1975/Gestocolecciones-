import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { VOICE_NOTE_MAX_BYTES, VOICE_NOTE_MAX_SECONDS } from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';

/**
 * Formatos que se piden al navegador, por orden: WebM/Opus (Chrome, Firefox, Edge) y MP4/AAC
 * (Safari). El servidor admite los dos (ADR 072).
 */
const PREFERRED_TYPES = [
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/webm',
];
/** Calidad de voz de sobra para transcribir: 30 s ocupan unos 120 KB. */
const AUDIO_BITS_PER_SECOND = 32_000;
/** Por debajo de esto la grabación está vacía o se pulsó sin querer. */
export const VOICE_NOTE_MIN_MS = 700;

type RecorderState = 'idle' | 'starting' | 'recording';

function supportedType(): string | undefined {
  return PREFERRED_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

/**
 * Graba lo que la persona dice con el micrófono y emite la grabación al terminar (ADR 072).
 * Corta sola a los 30 s. Si el navegador no puede grabar o no hay permiso, lo explica; el
 * buscador por título sigue al lado.
 */
@Component({
  selector: 'app-voice-recorder',
  imports: [TranslocoPipe, ButtonModule, MessageModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="voice-recorder">
      @if (!supported) {
        <p-message severity="info">{{ 'voiceNote.unsupported' | transloco }}</p-message>
      } @else {
        @if (state() === 'recording') {
          <p-button
            type="button"
            icon="pi pi-stop-circle"
            severity="danger"
            [label]="'voiceNote.stop' | transloco"
            (onClick)="stop()"
          />
          <p class="voice-recorder__status" role="status">
            <span class="voice-recorder__dot" aria-hidden="true"></span>
            {{ 'voiceNote.recording' | transloco: { elapsed: elapsedLabel(), max: maxLabel } }}
          </p>
        } @else {
          <p-button
            styleClass="gc-has-icon"
            type="button"
            icon="pi pi-microphone"
            [outlined]="true"
            [label]="'voiceNote.start' | transloco"
            [loading]="busy() || state() === 'starting'"
            [disabled]="busy() || state() === 'starting'"
            (onClick)="start()"
          />
        }
        <p class="voice-recorder__hint">{{ 'voiceNote.hint' | transloco }}</p>
      }
      @if (errorKey(); as key) {
        <p-message severity="warn" role="alert">{{ key | transloco }}</p-message>
      }
    </div>
  `,
  styles: `
    .voice-recorder {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      align-items: flex-start;
    }
    .voice-recorder__hint {
      margin: 0;
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .voice-recorder__status {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      font-variant-numeric: tabular-nums;
    }
    .voice-recorder__dot {
      width: 0.75rem;
      height: 0.75rem;
      border-radius: 50%;
      border: var(--gc-outline);
      background: var(--gc-coral);
      animation: voice-recorder-pulse 1.2s ease-in-out infinite;
    }
    @keyframes voice-recorder-pulse {
      50% {
        opacity: 0.35;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .voice-recorder__dot {
        animation: none;
      }
    }
  `,
})
export class VoiceRecorderComponent {
  /** El contenedor está identificando la grabación anterior. */
  readonly busy = input(false);
  /** La grabación terminada, lista para enviar. */
  readonly audio = output<Blob>();

  protected readonly supported =
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    // Sin HTTPS, el navegador no expone `mediaDevices`.
    'mediaDevices' in navigator &&
    typeof navigator.mediaDevices.getUserMedia === 'function';
  protected readonly state = signal<RecorderState>('idle');
  protected readonly elapsed = signal(0);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly maxLabel = clock(VOICE_NOTE_MAX_SECONDS);
  protected readonly elapsedLabel = computed(() => clock(this.elapsed()));

  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private startedAt = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.discard();
    });
  }

  protected async start(): Promise<void> {
    this.errorKey.set(null);
    this.state.set('starting');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (error) {
      this.state.set('idle');
      this.errorKey.set(
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'voiceNote.errors.denied'
          : 'voiceNote.errors.noMicrophone',
      );
      return;
    }

    const mimeType = supportedType();
    const recorder = new MediaRecorder(this.stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      const duration = Date.now() - this.startedAt;
      this.release();
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
      if (duration < VOICE_NOTE_MIN_MS || blob.size === 0) {
        this.errorKey.set('voiceNote.errors.tooShort');
      } else if (blob.size > VOICE_NOTE_MAX_BYTES) {
        this.errorKey.set('voiceNote.errors.tooLong');
      } else {
        this.audio.emit(blob);
      }
    };
    this.recorder = recorder;
    this.startedAt = Date.now();
    this.elapsed.set(0);
    recorder.start();
    this.state.set('recording');
    this.timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - this.startedAt) / 1000);
      this.elapsed.set(Math.min(seconds, VOICE_NOTE_MAX_SECONDS));
      // Corta sola al llegar al máximo.
      if (seconds >= VOICE_NOTE_MAX_SECONDS) this.stop();
    }, 250);
  }

  protected stop(): void {
    if (this.recorder?.state === 'recording') this.recorder.stop();
  }

  /** Para el temporizador y apaga el micrófono. */
  private release(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
    this.recorder = null;
    this.state.set('idle');
  }

  /** Al salir de la pantalla: se apaga el micrófono sin emitir nada. */
  private discard(): void {
    if (this.recorder) this.recorder.onstop = null;
    if (this.recorder?.state === 'recording') this.recorder.stop();
    this.release();
  }
}

/** Segundos como «0:05». */
function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
