import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { SetsPage } from './sets.page';

const API = '/api/v1';
const SETS = `${API}/me/sets`;
const COLLECTION = '01940000-0000-7000-8000-0000000000c1';
const SET_ID = '01940000-0000-7000-8000-0000000f0001';
const CARD = '01940000-0000-7000-8000-00000000e001';

const summary = (over: Record<string, unknown> = {}) => ({
  id: SET_ID,
  collectionId: COLLECTION,
  name: 'Zelda',
  progress: { total: 2, owned: 1, percent: 50 },
  createdAt: '2026-06-01T10:00:00.000Z',
  ...over,
});
const detail = (over: Record<string, unknown> = {}) => ({
  ...summary(),
  entries: [
    { title: 'Ocarina of Time', catalogEntryId: CARD, owned: true },
    { title: 'Majora', catalogEntryId: null, owned: false },
  ],
  ...over,
});
const collection = () => ({
  id: COLLECTION,
  typeId: 'videogames',
  name: 'Retro',
  description: null,
  currency: 'EUR',
  archivedAt: null,
  version: 1,
  createdAt: '2026-06-01T10:00:00.000Z',
  updatedAt: '2026-06-01T10:00:00.000Z',
  itemCount: 0,
  isPublic: false,
  customFields: [],
});

async function setup(sets: object[] = []) {
  await render(SetsPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  http.expectOne({ method: 'GET', url: SETS }).flush({ items: sets });
  http
    .expectOne((r) => r.method === 'GET' && r.url === `${API}/collections`)
    .flush({ items: [collection()] });
  return http;
}

describe('SetsPage', () => {
  it('lista los sets con su progreso', async () => {
    await setup([summary()]);
    expect(await screen.findByText('Zelda')).toBeTruthy();
    expect(screen.getByText('1 de 2')).toBeTruthy();
  });

  it('enseña qué entradas se tienen al abrir un set', async () => {
    const http = await setup([summary()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Ver lista' }));
    http.expectOne({ method: 'GET', url: `${SETS}/${SET_ID}` }).flush(detail());
    expect(await screen.findByText('Ocarina of Time')).toBeTruthy();
    expect(screen.getByText('Lo tienes')).toBeTruthy();
    expect(screen.getByText('Te falta')).toBeTruthy();
  });

  it('crea un set con un título por línea', async () => {
    const http = await setup();
    await userEvent.type(await screen.findByLabelText('Nombre'), 'Zelda');
    await userEvent.type(screen.getByLabelText(/Qué incluye/), 'Ocarina of Time{enter}Majora');
    await userEvent.click(screen.getByRole('button', { name: 'Crear set' }));
    const req = http.expectOne({ method: 'POST', url: SETS });
    expect(req.request.body).toEqual({
      collectionId: COLLECTION,
      name: 'Zelda',
      entries: [{ title: 'Ocarina of Time' }, { title: 'Majora' }],
    });
    req.flush(detail(), { status: 201, statusText: 'Created' });
    (await vi.waitFor(() => http.expectOne({ method: 'GET', url: SETS }))).flush({
      items: [summary()],
    });
    expect(await screen.findByText('1 de 2')).toBeTruthy();
  });

  it('al editar conserva la ficha del catálogo de las entradas que no cambian', async () => {
    const http = await setup([summary()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    http.expectOne({ method: 'GET', url: `${SETS}/${SET_ID}` }).flush(detail());
    const entries = await screen.findByLabelText<HTMLTextAreaElement>(/Qué incluye/);
    expect(entries.value).toBe('Ocarina of Time\nMajora');
    await userEvent.type(entries, '{enter}Wind Waker');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    const req = http.expectOne({ method: 'PUT', url: `${SETS}/${SET_ID}` });
    expect(req.request.body).toEqual({
      collectionId: COLLECTION,
      name: 'Zelda',
      entries: [
        { title: 'Ocarina of Time', catalogEntryId: CARD },
        { title: 'Majora' },
        { title: 'Wind Waker' },
      ],
    });
    req.flush(detail());
    (await vi.waitFor(() => http.expectOne({ method: 'GET', url: SETS }))).flush({
      items: [summary()],
    });
  });

  it('borra un set', async () => {
    const http = await setup([summary()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar' }));
    http
      .expectOne({ method: 'DELETE', url: `${SETS}/${SET_ID}` })
      .flush(null, { status: 204, statusText: 'No Content' });
    expect(await screen.findByText('Todavía no tienes ningún set.')).toBeTruthy();
  });

  it('enseña el motivo si el servidor rechaza el set', async () => {
    const http = await setup();
    await userEvent.type(await screen.findByLabelText('Nombre'), 'Zelda');
    await userEvent.click(screen.getByRole('button', { name: 'Crear set' }));
    http.expectOne({ method: 'POST', url: SETS }).flush(
      {
        type: 'x',
        title: 'x',
        status: 400,
        code: 'validation_failed',
        errors: [{ path: 'entries.0.title', code: 'duplicate' }],
      },
      {
        status: 400,
        statusText: 'Bad Request',
        headers: { 'content-type': 'application/problem+json' },
      },
    );
    expect(await screen.findByText('Hay un título repetido.')).toBeTruthy();
  });
});
