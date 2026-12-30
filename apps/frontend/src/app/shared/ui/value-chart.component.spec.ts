import { fireEvent, render, screen } from '@testing-library/angular';
import { provideTestingI18n } from '../testing/i18n.testing';
import { ValueChartComponent, type ValueChartPoint } from './value-chart.component';

const POINTS: ValueChartPoint[] = [
  { takenAt: '2026-03-02T00:00:00.000Z', valueMinor: 1000, paidMinor: 2000 },
  { takenAt: '2026-03-09T00:00:00.000Z', valueMinor: 3000, paidMinor: 2000 },
];

async function setup(points = POINTS) {
  const view = await render(ValueChartComponent, {
    imports: [provideTestingI18n()],
    inputs: { points, currency: 'EUR', locale: 'es' },
  });
  const chart = view.container.querySelector('svg')!;
  // jsdom no maqueta: se le da al SVG el mismo ancho que su viewBox.
  chart.getBoundingClientRect = () => ({ left: 0, width: 640 }) as DOMRect;
  return { ...view, chart };
}

const tooltip = () => screen.queryByRole('status')?.textContent ?? null;

describe('ValueChartComponent', () => {
  it('ofrece los mismos datos en una tabla', async () => {
    await setup();
    expect(screen.getByRole('table', { hidden: true }).textContent).toContain('30,00');
  });

  it('con las flechas recorre las semanas sin salirse, y al perder el foco se quita', async () => {
    const { chart, fixture } = await setup();
    const press = (key: string) => {
      fireEvent.keyDown(chart, { key });
      fixture.detectChanges();
    };

    press('ArrowRight');
    expect(tooltip()).toContain('10,00');
    press('ArrowRight');
    press('ArrowRight');
    expect(tooltip()).toContain('30,00');
    press('ArrowLeft');
    expect(tooltip()).toContain('10,00');
    press('a');
    expect(tooltip()).toContain('10,00');
    fireEvent.blur(chart);
    fixture.detectChanges();
    expect(tooltip()).toBeNull();
    press('ArrowLeft');
    expect(tooltip()).toContain('30,00');
  });

  it('al pasar el puntero enseña la semana más cercana', async () => {
    const { chart, fixture } = await setup();
    fireEvent(chart, new MouseEvent('pointermove', { clientX: 600, bubbles: true }));
    fixture.detectChanges();
    expect(tooltip()).toContain('30,00');
    fireEvent(chart, new MouseEvent('pointerleave'));
    fixture.detectChanges();
    expect(tooltip()).toBeNull();
  });

  it('sin puntos no dibuja series ni responde al teclado', async () => {
    const { chart, container } = await setup([]);
    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(container.querySelector('polyline')).toBeNull();
    expect(tooltip()).toBeNull();
  });
});
