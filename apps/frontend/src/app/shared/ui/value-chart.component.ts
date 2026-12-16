import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Un punto de la serie: semana, valor estimado y lo pagado por lo mismo (unidades mínimas). */
export interface ValueChartPoint {
  readonly takenAt: string;
  readonly valueMinor: number;
  readonly paidMinor: number;
}

const WIDTH = 640;
const HEIGHT = 240;
const PAD = { top: 28, right: 16, bottom: 28, left: 16 };

/**
 * Gráfica de líneas del valor estimado frente a lo pagado (ADR 062): dos series con leyenda,
 * la de lo pagado también discontinua (no depende solo del color), guía al pasar el ratón o
 * el foco, y la tabla con los mismos datos.
 */
@Component({
  selector: 'app-value-chart',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="legend">
      <li><span class="swatch swatch--value"></span>{{ 'valuation.series.value' | transloco }}</li>
      <li><span class="swatch swatch--paid"></span>{{ 'valuation.series.paid' | transloco }}</li>
    </ul>
    <div class="plot">
      <svg
        [attr.viewBox]="'0 0 ' + width + ' ' + height"
        role="img"
        [attr.aria-label]="'valuation.chartLabel' | transloco"
        tabindex="0"
        (pointermove)="hover($event)"
        (pointerleave)="active.set(null)"
        (keydown)="key($event)"
        (blur)="active.set(null)"
      >
        <line
          class="baseline"
          [attr.x1]="pad.left"
          [attr.x2]="width - pad.right"
          [attr.y1]="height - pad.bottom"
          [attr.y2]="height - pad.bottom"
        />
        @if (geometry(); as g) {
          <polyline class="line line--paid" [attr.points]="g.paid" />
          <polyline class="line line--value" [attr.points]="g.value" />
          @for (p of g.dots; track p.x) {
            <circle class="dot dot--paid" [attr.cx]="p.x" [attr.cy]="p.paidY" r="4" />
            <circle class="dot dot--value" [attr.cx]="p.x" [attr.cy]="p.valueY" r="4" />
          }
          @if (g.end; as e) {
            <text class="end-label" [attr.x]="e.x" [attr.y]="e.valueY" text-anchor="end">
              {{ e.value }}
            </text>
            <text class="end-label" [attr.x]="e.x" [attr.y]="e.paidY" text-anchor="end">
              {{ e.paid }}
            </text>
          }
          @if (g.first; as f) {
            <text class="tick" [attr.x]="f.x" [attr.y]="height - 8" text-anchor="start">
              {{ f.label }}
            </text>
          }
          @if (g.last; as l) {
            <text class="tick" [attr.x]="l.x" [attr.y]="height - 8" text-anchor="end">
              {{ l.label }}
            </text>
          }
          @if (activePoint(); as a) {
            <line
              class="crosshair"
              [attr.x1]="a.x"
              [attr.x2]="a.x"
              [attr.y1]="pad.top"
              [attr.y2]="height - pad.bottom"
            />
          }
        }
      </svg>
      @if (activePoint(); as a) {
        <div class="tooltip" role="status" [style.left.%]="(a.x / width) * 100">
          <strong>{{ a.label }}</strong>
          <span>{{ 'valuation.series.value' | transloco }}: {{ a.value }}</span>
          <span>{{ 'valuation.series.paid' | transloco }}: {{ a.paid }}</span>
        </div>
      }
    </div>
    <details class="table-view">
      <summary>{{ 'valuation.showTable' | transloco }}</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">{{ 'valuation.week' | transloco }}</th>
            <th scope="col">{{ 'valuation.series.value' | transloco }}</th>
            <th scope="col">{{ 'valuation.series.paid' | transloco }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.label) {
            <tr>
              <th scope="row">{{ row.label }}</th>
              <td>{{ row.value }}</td>
              <td>{{ row.paid }}</td>
            </tr>
          }
        </tbody>
      </table>
    </details>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      --value-color: light-dark(#7048e8, #9d7fff);
      --paid-color: light-dark(#e0663f, #f2704e);
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
      font-weight: 700;
    }
    .legend li {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
    }
    .swatch {
      width: 1.25rem;
      height: 0;
      border-top: 3px solid var(--value-color);
    }
    .swatch--paid {
      border-top: 3px dashed var(--paid-color);
    }
    .plot {
      position: relative;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
    }
    svg:focus-visible {
      outline: 2px solid var(--gc-ink);
      outline-offset: 4px;
    }
    .baseline {
      stroke: var(--gc-ink-soft);
      stroke-width: 1;
    }
    .line {
      fill: none;
      stroke-width: 2;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
    .line--value {
      stroke: var(--value-color);
    }
    .line--paid {
      stroke: var(--paid-color);
      stroke-dasharray: 6 4;
    }
    .dot {
      stroke: var(--gc-card);
      stroke-width: 2;
    }
    .dot--value {
      fill: var(--value-color);
    }
    .dot--paid {
      fill: var(--paid-color);
    }
    .crosshair {
      stroke: var(--gc-ink);
      stroke-width: 1;
      stroke-dasharray: 2 3;
    }
    .end-label {
      fill: var(--gc-ink);
      font-size: 13px;
      font-weight: 700;
    }
    .tick {
      fill: var(--p-text-muted-color);
      font-size: 12px;
    }
    .tooltip {
      position: absolute;
      top: 0;
      transform: translateX(-50%);
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      padding: 0.5rem 0.75rem;
      border: var(--gc-outline);
      border-radius: 0.75rem;
      background: var(--gc-card);
      font-size: 0.875rem;
      pointer-events: none;
      white-space: nowrap;
    }
    .table-view table {
      width: 100%;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }
    .table-view th,
    .table-view td {
      padding: 0.25rem 0.5rem;
      text-align: start;
    }
  `,
})
export class ValueChartComponent {
  readonly points = input.required<readonly ValueChartPoint[]>();
  readonly currency = input.required<string>();
  readonly locale = input.required<string>();

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly pad = PAD;
  protected readonly active = signal<number | null>(null);

  private readonly money = computed(() => {
    const format = new Intl.NumberFormat(this.locale(), {
      style: 'currency',
      currency: this.currency(),
    });
    const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
    return (minor: number) => format.format(minor / 10 ** digits);
  });
  private readonly day = computed(() => {
    const format = new Intl.DateTimeFormat(this.locale(), { dateStyle: 'medium', timeZone: 'UTC' });
    return (iso: string) => format.format(new Date(iso));
  });

  protected readonly rows = computed(() =>
    this.points().map((p) => ({
      label: this.day()(p.takenAt),
      value: this.money()(p.valueMinor),
      paid: this.money()(p.paidMinor),
    })),
  );

  protected readonly geometry = computed(() => {
    const points = this.points();
    if (points.length === 0) return null;
    const max = Math.max(1, ...points.flatMap((p) => [p.valueMinor, p.paidMinor]));
    const innerW = WIDTH - PAD.left - PAD.right;
    const innerH = HEIGHT - PAD.top - PAD.bottom;
    const x = (i: number) =>
      PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
    const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
    const dots = points.map((p, i) => ({
      x: x(i),
      valueY: y(p.valueMinor),
      paidY: y(p.paidMinor),
    }));
    const rows = this.rows();
    const [first] = dots;
    const last = dots.length > 1 ? dots.at(-1) : undefined;
    const lastDot = dots.at(-1);
    const lastPoint = points.at(-1);
    // Rótulos de la última semana junto a su punto: el más alto encima, el otro debajo.
    const valueOnTop = (lastPoint?.valueMinor ?? 0) >= (lastPoint?.paidMinor ?? 0);
    const end =
      lastDot && lastPoint
        ? {
            x: lastDot.x - 8,
            valueY: lastDot.valueY + (valueOnTop ? -10 : 20),
            paidY: lastDot.paidY + (valueOnTop ? 20 : -10),
            value: this.money()(lastPoint.valueMinor),
            paid: this.money()(lastPoint.paidMinor),
          }
        : null;
    return {
      dots,
      value: dots.map((d) => `${String(d.x)},${String(d.valueY)}`).join(' '),
      paid: dots.map((d) => `${String(d.x)},${String(d.paidY)}`).join(' '),
      end,
      first: { x: first.x, label: rows[0].label },
      last: last ? { x: last.x, label: rows.at(-1)?.label ?? '' } : null,
    };
  });

  protected readonly activePoint = computed(() => {
    const index = this.active();
    const g = this.geometry();
    if (index === null || !g || index >= g.dots.length) return null;
    const dot = g.dots[index];
    const row = this.rows()[index];
    return { x: dot.x, ...row };
  });

  protected hover(event: PointerEvent): void {
    const g = this.geometry();
    const svg = event.currentTarget as SVGSVGElement | null;
    if (!g || !svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * WIDTH;
    let nearest = 0;
    g.dots.forEach((d, i) => {
      if (Math.abs(d.x - x) < Math.abs((g.dots[nearest]?.x ?? 0) - x)) nearest = i;
    });
    this.active.set(nearest);
  }

  /** Con el teclado: flechas para recorrer las semanas. */
  protected key(event: KeyboardEvent): void {
    const count = this.points().length;
    if (count === 0) return;
    const current = this.active();
    if (event.key === 'ArrowRight') {
      this.active.set(current === null ? 0 : Math.min(count - 1, current + 1));
    } else if (event.key === 'ArrowLeft') {
      this.active.set(current === null ? count - 1 : Math.max(0, current - 1));
    } else {
      return;
    }
    event.preventDefault();
  }
}
