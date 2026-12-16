import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { provideApiConfiguration } from '../../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../../shared/testing/i18n.testing';
import { MarketValuePanelComponent } from './market-value-panel.component';

const API = '/api/v1';
const COLLECTION = '0194a000-0000-7000-8000-000000000001';
const ITEM = '0194a000-0000-7000-8000-000000000002';
const URL = `${API}/collections/${COLLECTION}/items/${ITEM}/market-value`;

async function setup(paid: { amountMinor: number; currency: string } | null = null) {
  await render(MarketValuePanelComponent, {
    imports: [provideTestingI18n()],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration(API)],
    inputs: { collectionId: COLLECTION, itemId: ITEM, paid },
  });
  return TestBed.inject(HttpTestingController);
}

const text = () => document.body.textContent.replace(/\s+/gu, ' ');

describe('MarketValuePanelComponent', () => {
  it('enseña la estimación con su fuente, sus datos y la diferencia con lo pagado', async () => {
    const http = await setup({ amountMinor: 3000, currency: 'EUR' });
    http.expectOne(URL).flush({
      catalogued: true,
      currency: 'EUR',
      estimate: {
        valueMinor: 4000,
        currency: 'EUR',
        sampleSize: 7,
        sources: { community: 5, board: 2 },
        scope: 'platform',
        takenAt: '2026-12-14T00:00:00.000Z',
      },
      history: [{ takenAt: '2026-12-14T00:00:00.000Z', valueMinor: 4000 }],
    });
    expect(await screen.findByText('Estimación')).toBeTruthy();
    expect(text()).toContain('Mediana de 7 datos: 5 de lo pagado por la comunidad y 2 de anuncios');
    expect(text()).toContain('Para esta plataforma.');
    expect(text()).toMatch(/10,00\s€ más de lo que pagaste \(30,00\s€\)/u);
  });

  it('sin ficha del catálogo invita a ligarla', async () => {
    const http = await setup();
    http.expectOne(URL).flush({ catalogued: false, currency: 'EUR', estimate: null, history: [] });
    expect(
      await screen.findByText('Liga este ítem a una ficha del catálogo para estimar su valor.'),
    ).toBeTruthy();
  });

  it('sin datos suficientes lo dice', async () => {
    const http = await setup();
    http.expectOne(URL).flush({ catalogued: true, currency: 'EUR', estimate: null, history: [] });
    expect(
      await screen.findByText('Aún no hay datos suficientes para estimar su valor.'),
    ).toBeTruthy();
  });
});
