import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideApiConfiguration } from '../../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../../shared/testing/i18n.testing';
import { ValueHistoryPanelComponent } from './value-history-panel.component';

const API = '/api/v1';
const ID = '0194a000-0000-7000-8000-000000000001';
const URL = `${API}/collections/${ID}/value-history`;

async function setup() {
  await render(ValueHistoryPanelComponent, {
    imports: [provideTestingI18n()],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration(API)],
    inputs: { collectionId: ID },
  });
  return TestBed.inject(HttpTestingController);
}

const text = (s: string) => s.replace(/\s+/gu, ' ').trim();

describe('ValueHistoryPanelComponent', () => {
  it('enseña el valor estimado frente a lo pagado, la gráfica y su tabla', async () => {
    const http = await setup();
    http.expectOne(URL).flush({
      currency: 'EUR',
      heldItems: 4,
      cataloguedItems: 3,
      points: [
        { takenAt: '2026-12-07T00:00:00.000Z', valueMinor: 8000, paidMinor: 6000, valuedItems: 2 },
        { takenAt: '2026-12-14T00:00:00.000Z', valueMinor: 9000, paidMinor: 6000, valuedItems: 2 },
      ],
    });
    expect(await screen.findByText('Plusvalía')).toBeTruthy();
    expect(text(document.body.textContent)).toContain('Estimación con 2 de 4 ítems');
    expect(screen.getByText('Estimación')).toBeTruthy();
    expect(screen.getByRole('img', { name: /Valor estimado de la colección/ })).toBeTruthy();
    await userEvent.click(screen.getByText('Ver los datos en tabla'));
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('con pérdidas lo dice', async () => {
    const http = await setup();
    http.expectOne(URL).flush({
      currency: 'EUR',
      heldItems: 1,
      cataloguedItems: 1,
      points: [
        { takenAt: '2026-12-14T00:00:00.000Z', valueMinor: 1000, paidMinor: 6000, valuedItems: 1 },
      ],
    });
    expect(await screen.findByText('Minusvalía')).toBeTruthy();
  });

  it('sin estimaciones explica por qué', async () => {
    const http = await setup();
    http.expectOne(URL).flush({ currency: 'EUR', heldItems: 2, cataloguedItems: 2, points: [] });
    expect(
      await screen.findByText('Aún no hay datos suficientes para estimar el valor de tus ítems.'),
    ).toBeTruthy();
  });
});
