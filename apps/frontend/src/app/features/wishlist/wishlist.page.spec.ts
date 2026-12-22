import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { AgentDrafts } from '../../core/agent/agent-drafts';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { WishlistPage } from './wishlist.page';

const API = '/api/v1';
const URL = `${API}/me/wishlist`;
const ENTRY = '01940000-0000-7000-8000-00000000e001';
const stamp = new Date(Date.now() - 3600 * 1000).toISOString();

const wish = (over: Record<string, unknown> = {}) => ({
  id: '01940000-0000-7000-8000-0000000f0001',
  title: 'Chrono Trigger',
  catalogEntryId: null,
  note: null,
  maxPrice: null,
  createdAt: stamp,
  ...over,
});

async function setup(inputs: { entry?: string; title?: string } = {}, wishes: object[] = []) {
  await render(WishlistPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
    inputs,
  });
  const http = TestBed.inject(HttpTestingController);
  http.expectOne({ method: 'GET', url: URL }).flush({ items: wishes });
  return http;
}

describe('WishlistPage', () => {
  it('lista los deseos, con aviso solo en los ligados a una ficha, y precio máximo', async () => {
    await setup({}, [
      wish({ catalogEntryId: ENTRY, maxPrice: { amountMinor: 3500, currency: 'EUR' } }),
      wish({ id: 'b', title: 'Earthbound', note: 'con caja' }),
    ]);
    expect(await screen.findByText('Chrono Trigger')).toBeTruthy();
    expect(screen.getAllByText('Con avisos')).toHaveLength(1);
    expect(screen.getByText(/35,00/)).toBeTruthy();
    expect(screen.getByText('con caja')).toBeTruthy();
  });

  it('escribe el título que propone un agente sin añadir el deseo', async () => {
    const http = await setup();
    const result = await TestBed.inject(AgentDrafts).offer({ form: 'wish', title: 'Ico' });

    expect(result).toEqual({ filled: ['title'], rejected: [] });
    await vi.waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>('Qué buscas').value).toBe('Ico');
    });
    http.verify();
  });

  it('añade un deseo suelto y vacía el formulario', async () => {
    const http = await setup();
    await userEvent.type(await screen.findByLabelText('Qué buscas'), 'Earthbound');
    await userEvent.type(screen.getByLabelText('Precio máximo (opcional)'), '20');
    await userEvent.click(screen.getByRole('button', { name: 'Añadir' }));
    const req = http.expectOne({ method: 'POST', url: URL });
    expect(req.request.body).toEqual({
      title: 'Earthbound',
      maxPrice: { amountMinor: 2000, currency: 'EUR' },
    });
    req.flush(wish({ title: 'Earthbound' }), { status: 201, statusText: 'Created' });
    expect(await screen.findByText('Earthbound')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Qué buscas').value).toBe('');
  });

  it('desde la ficha de un ítem llega relleno y se liga a la ficha del catálogo', async () => {
    const http = await setup({ entry: ENTRY, title: 'Chrono Trigger' });
    expect((await screen.findByLabelText<HTMLInputElement>('Qué buscas')).value).toBe(
      'Chrono Trigger',
    );
    expect(screen.getByText(/recibirás avisos del tablón/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Añadir' }));
    const req = http.expectOne({ method: 'POST', url: URL });
    expect(req.request.body).toEqual({ title: 'Chrono Trigger', catalogEntryId: ENTRY });
    req.flush(wish({ catalogEntryId: ENTRY }), { status: 201, statusText: 'Created' });
  });

  it('quita un deseo', async () => {
    const http = await setup({}, [wish()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar' }));
    http
      .expectOne({ method: 'DELETE', url: `${URL}/${wish().id}` })
      .flush(null, { status: 204, statusText: 'No Content' });
    expect(await screen.findByText('Todavía no has anotado nada.')).toBeTruthy();
  });

  it('enseña el motivo si el servidor rechaza el deseo', async () => {
    const http = await setup();
    await userEvent.type(await screen.findByLabelText('Qué buscas'), 'mira https://tienda.test');
    await userEvent.click(screen.getByRole('button', { name: 'Añadir' }));
    http.expectOne({ method: 'POST', url: URL }).flush(
      {
        type: 'x',
        title: 'x',
        status: 400,
        code: 'validation_failed',
        errors: [{ path: 'title', code: 'links_not_allowed' }],
      },
      {
        status: 400,
        statusText: 'Bad Request',
        headers: { 'content-type': 'application/problem+json' },
      },
    );
    expect(await screen.findByText('No se admiten enlaces.')).toBeTruthy();
  });
});
