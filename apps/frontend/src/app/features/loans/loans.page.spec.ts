import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { LoansPage } from './loans.page';

const API = '/api/v1';
const URL = `${API}/me/loans`;
const ITEM = '01940000-0000-7000-8000-00000000a001';

const loan = (over: Record<string, unknown> = {}) => ({
  id: '01940000-0000-7000-8000-0000000f0001',
  itemId: ITEM,
  itemTitle: 'Ico',
  borrower: 'Marta',
  note: null,
  lentAt: '2026-06-01T10:00:00.000Z',
  dueDate: null,
  returnedAt: null,
  overdue: false,
  ...over,
});

async function setup(inputs: { item?: string; title?: string } = {}, loans: object[] = []) {
  await render(LoansPage, {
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
  http.expectOne({ method: 'GET', url: `${URL}?status=active` }).flush({ items: loans });
  return http;
}

describe('LoansPage', () => {
  it('lista los préstamos activos y marca los vencidos', async () => {
    await setup({}, [
      loan({ dueDate: '2026-06-05', overdue: true, note: 'con caja' }),
      loan({ id: 'b', itemTitle: 'Okami', borrower: 'Luis' }),
    ]);
    expect(await screen.findByText('Ico')).toBeTruthy();
    expect(screen.getByText('Okami')).toBeTruthy();
    expect(screen.getAllByText('Vencido')).toHaveLength(1);
    expect(screen.getByText('con caja')).toBeTruthy();
    expect(screen.getByText(/Para prestar un ítem/)).toBeTruthy();
  });

  it('presta el ítem que llega por la ruta y vacía el formulario', async () => {
    const http = await setup({ item: ITEM, title: 'Ico' });
    expect(await screen.findByText(/Vas a prestar: Ico/)).toBeTruthy();
    await userEvent.type(screen.getByLabelText('A quién se lo prestas'), 'Marta');
    await userEvent.click(screen.getByRole('button', { name: 'Prestar' }));
    const req = http.expectOne({ method: 'POST', url: URL });
    expect(req.request.body).toEqual({ itemId: ITEM, borrower: 'Marta' });
    req.flush(loan(), { status: 201, statusText: 'Created' });
    expect(await screen.findByText('Ico', { selector: 'strong' })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('A quién se lo prestas').value).toBe('');
  });

  it('marca un préstamo como devuelto y sale de la lista', async () => {
    const http = await setup({}, [loan()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar como devuelto' }));
    http
      .expectOne({ method: 'POST', url: `${URL}/${loan().id}/return` })
      .flush(loan({ returnedAt: '2026-06-02T10:00:00.000Z' }));
    expect(await screen.findByText('No tienes nada prestado.')).toBeTruthy();
  });

  it('enseña el historial de devueltos', async () => {
    const http = await setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Historial' }));
    http
      .expectOne({ method: 'GET', url: `${URL}?status=returned` })
      .flush({ items: [loan({ returnedAt: '2026-06-02T10:00:00.000Z' })] });
    expect(await screen.findByText('Ico')).toBeTruthy();
    expect(screen.getByText(/Devuelto el/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Marcar como devuelto' })).toBeNull();
  });

  it('al cambiar de pestaña conserva la lista anterior hasta que llega la nueva', async () => {
    const http = await setup({}, [loan()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Historial' }));
    expect(screen.getByText('Ico')).toBeTruthy();
    expect(screen.getByRole('list').getAttribute('aria-busy')).toBe('true');

    http.expectOne({ method: 'GET', url: `${URL}?status=returned` }).flush({ items: [] });
    await vi.waitFor(() => expect(screen.queryByText('Ico')).toBeNull());
  });

  it('enseña el motivo si el servidor rechaza el préstamo', async () => {
    const http = await setup({ item: ITEM, title: 'Ico' });
    await userEvent.type(await screen.findByLabelText('A quién se lo prestas'), 'Marta');
    await userEvent.click(screen.getByRole('button', { name: 'Prestar' }));
    http.expectOne({ method: 'POST', url: URL }).flush(
      {
        type: 'x',
        title: 'x',
        status: 409,
        code: 'item_already_lent',
      },
      {
        status: 409,
        statusText: 'Conflict',
        headers: { 'content-type': 'application/problem+json' },
      },
    );
    expect(await screen.findByText('Ese ítem ya está prestado.')).toBeTruthy();
  });
});
