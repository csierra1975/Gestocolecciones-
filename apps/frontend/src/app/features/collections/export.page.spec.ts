import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import type { ExportJob } from '../../data-access/exports/exports-api.service';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import {
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  problem,
} from './collections.testing';
import { ExportPage } from './export.page';
import { EXPORT_POLL_MS } from './export.store';

const EXPORTS_URL = `${API}/collections/${COLLECTION_ID}/exports`;
const EXPORT_ID = '0194a000-0000-7000-8000-0000000f0001';
const EXPORT_URL = `${EXPORTS_URL}/${EXPORT_ID}`;

const aJob = (overrides: Partial<ExportJob> = {}): ExportJob => ({
  id: EXPORT_ID,
  collectionId: COLLECTION_ID,
  format: 'csv',
  status: 'preparing',
  fileName: null,
  itemCount: null,
  createdAt: '2026-03-01T10:00:00.000Z',
  completedAt: null,
  expiresAt: null,
  ...overrides,
});

async function setup() {
  await render(ExportPage, {
    imports: [provideTestingI18n()],
    providers: [...collectionsTestingProviders(), { provide: EXPORT_POLL_MS, useValue: 5 }],
    inputs: { collectionId: COLLECTION_ID },
  });
  return backend();
}

describe('ExportPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('pide el formato elegido, espera a que esté lista y descarga el fichero', async () => {
    const user = userEvent.setup();
    const http = await setup();
    const createObjectURL = vi.fn(() => 'blob:export');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await user.click(screen.getByRole('radio', { name: /Copia completa \(JSON\)/ }));
    await user.click(screen.getByRole('button', { name: 'Preparar exportación' }));
    const start = http.expectOne(EXPORTS_URL);
    expect(start.request.method).toBe('POST');
    expect(start.request.body).toEqual({ format: 'json' });
    start.flush(aJob({ format: 'json' }));

    expect(await screen.findByText('Preparando tu exportación…')).toBeTruthy();
    const poll = await vi.waitFor(() => http.expectOne(EXPORT_URL));
    poll.flush(
      aJob({
        format: 'json',
        status: 'ready',
        fileName: 'mis-juegos-2026-03-01.json',
        itemCount: 12,
        completedAt: '2026-03-01T10:00:05.000Z',
        expiresAt: '2026-03-02T10:00:05.000Z',
      }),
    );
    expect(await screen.findByText('¡Lista! 12 ítems exportados')).toBeTruthy();
    expect(screen.getByText(/Puedes descargarla durante 24 horas/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Descargar mis-juegos-2026-03-01.json' }));
    http.expectOne(`${EXPORT_URL}/file`).flush(new Blob(['{}'], { type: 'application/json' }));
    await vi.waitFor(() => {
      expect(click).toHaveBeenCalledTimes(1);
    });
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:export');
  });

  it('si ya ha caducado al descargar, lo explica', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await user.click(screen.getByRole('button', { name: 'Preparar exportación' }));
    http.expectOne(EXPORTS_URL).flush(
      aJob({
        status: 'ready',
        fileName: 'a.csv',
        itemCount: 1,
        expiresAt: '2026-03-02T10:00:00.000Z',
      }),
    );
    await user.click(await screen.findByRole('button', { name: 'Descargar a.csv' }));
    http.expectOne(`${EXPORT_URL}/file`).flush(
      new Blob([JSON.stringify(problem(404, 'export_not_found'))], {
        type: 'application/problem+json',
      }),
      {
        status: 404,
        statusText: 'Not Found',
      },
    );
    expect(await screen.findByText(/ya no existe o ha caducado/)).toBeTruthy();
  });

  it('muestra el error si no se puede pedir', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await user.click(screen.getByRole('button', { name: 'Preparar exportación' }));
    http.expectOne(EXPORTS_URL).flush(problem(404, 'collection_not_found'), {
      status: 404,
      statusText: 'Not Found',
    });
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Esta colección no existe o no es tuya.')).toBeTruthy();
  });

  it('una exportación fallida lo dice', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await user.click(screen.getByRole('button', { name: 'Preparar exportación' }));
    http.expectOne(EXPORTS_URL).flush(aJob({ status: 'failed' }));
    expect(await screen.findByText('No hemos podido preparar la exportación')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Preparar exportación' })).toBeTruthy();
  });
});
