import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { NewAdPage } from './new-ad.page';

const API = '/api/v1';

async function setup(inputs: { entry?: string; title?: string } = {}) {
  await render(NewAdPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
    inputs,
  });
  return TestBed.inject(HttpTestingController);
}

describe('NewAdPage', () => {
  it('publica con el precio en unidades mínimas y va a mis anuncios', async () => {
    const http = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(screen.getByRole('button', { name: 'Publicar' }).hasAttribute('disabled')).toBe(true);
    await userEvent.type(screen.getByLabelText('Título'), 'Chrono Trigger');
    await userEvent.type(screen.getByLabelText('Descripción (opcional)'), 'Con caja');
    await userEvent.type(screen.getByLabelText('Precio (opcional)'), '45.5');
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    const req = http.expectOne(`${API}/me/ads`);
    expect(req.request.body).toEqual({
      type: 'sell',
      title: 'Chrono Trigger',
      description: 'Con caja',
      price: { amountMinor: 4550, currency: 'EUR' },
    });
    req.flush({}, { status: 201, statusText: 'Created' });
    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/board/mine']);
    });
  });

  it('un cambio no envía precio', async () => {
    const http = await setup();
    await userEvent.selectOptions(screen.getByLabelText('Tipo de anuncio'), 'swap');
    expect(screen.queryByLabelText('Precio (opcional)')).toBeNull();
    await userEvent.type(screen.getByLabelText('Título'), 'Earthbound');
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    expect(http.expectOne(`${API}/me/ads`).request.body).toEqual({
      type: 'swap',
      title: 'Earthbound',
    });
  });

  it('muestra el motivo si el servidor rechaza el anuncio', async () => {
    const http = await setup();
    await userEvent.type(screen.getByLabelText('Título'), 'Algo');
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    http.expectOne(`${API}/me/ads`).flush(
      {
        type: 'about:blank',
        title: 'x',
        status: 400,
        code: 'validation_failed',
        instance: '/x',
        errors: [{ path: 'description', code: 'links_not_allowed' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    expect(await screen.findByText('No se admiten enlaces.')).toBeTruthy();
  });

  it('llega relleno desde un ítem y publica ligado a su ficha de catálogo', async () => {
    const entry = '01940000-0000-7000-8000-00000000e001';
    const http = await setup({ entry, title: 'Chrono Trigger' });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(screen.getByLabelText<HTMLInputElement>('Título').value).toBe('Chrono Trigger');
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    const req = http.expectOne(`${API}/me/ads`);
    expect(req.request.body).toMatchObject({ title: 'Chrono Trigger', catalogEntryId: entry });
    req.flush({}, { status: 201, statusText: 'Created' });
  });
});
