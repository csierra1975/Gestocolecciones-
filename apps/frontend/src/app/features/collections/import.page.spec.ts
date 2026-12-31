import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import type { ImportJob, ImportRow } from '../../data-access/imports/imports-api.service';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import {
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  problem,
} from './collections.testing';
import { ImportPage } from './import.page';
import { IMPORT_POLL_MS } from './import.store';

const IMPORTS_URL = `${API}/collections/${COLLECTION_ID}/imports`;
const IMPORT_ID = '0194a000-0000-7000-8000-0000000d0001';
const IMPORT_URL = `${IMPORTS_URL}/${IMPORT_ID}`;

const aRow = (overrides: Partial<ImportRow>): ImportRow => ({
  line: 2,
  title: 'Ico',
  barcode: null,
  platformText: 'PS2',
  platformId: null,
  kind: 'game',
  purchasePrice: null,
  match: 'matched',
  unmatchedReason: null,
  candidates: [],
  selection: null,
  issues: [],
  outcome: null,
  itemId: null,
  ...overrides,
});

const candidate = (externalId: string, title: string) => ({
  provider: 'igdb',
  externalId,
  title,
  releaseYear: 2001,
  platformIds: [],
  coverUrl: null,
  score: 0.8,
});

const REVIEW_ROWS: ImportRow[] = [
  aRow({
    line: 2,
    purchasePrice: { amountMinor: 120_000, currency: 'EUR' },
    candidates: [candidate('1', 'Ico')],
    selection: { kind: 'candidate', provider: 'igdb', externalId: '1' },
  }),
  aRow({
    line: 3,
    title: 'Zelda',
    platformText: 'Switch',
    match: 'ambiguous',
    candidates: [
      candidate('2', 'Zelda: Breath of the Wild'),
      candidate('3', 'Zelda: Tears of the Kingdom'),
    ],
  }),
  aRow({
    line: 4,
    title: 'Roto',
    platformText: 'Dreamcast',
    match: 'invalid',
    selection: { kind: 'skip' },
    issues: [{ path: 'platform', code: 'unknown_platform' }],
  }),
];

const aJob = (overrides: Partial<ImportJob> = {}): ImportJob => ({
  id: IMPORT_ID,
  collectionId: COLLECTION_ID,
  status: 'review',
  fileName: 'juegos.csv',
  totalRows: 3,
  identifiedRows: 3,
  processedRows: 0,
  importedRows: 0,
  failedRows: 0,
  ignoredColumns: [],
  createdAt: '2026-03-01T10:00:00.000Z',
  completedAt: null,
  undoableUntil: null,
  rows: REVIEW_ROWS,
  ...overrides,
});

async function setup(importId?: string) {
  await render(ImportPage, {
    imports: [provideTestingI18n()],
    providers: [...collectionsTestingProviders(), { provide: IMPORT_POLL_MS, useValue: 5 }],
    inputs: { collectionId: COLLECTION_ID, ...(importId ? { import: importId } : {}) },
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return { http: backend(), navigate };
}

const csv = (name = 'juegos.csv', type = 'text/csv') => new File(['title\nIco'], name, { type });

describe('ImportPage', () => {
  it('sube el CSV como text/csv, espera a la identificación y lo deja en la URL', async () => {
    const user = userEvent.setup();
    const { http, navigate } = await setup();

    await user.upload(
      screen.getByLabelText('Elegir fichero CSV'),
      csv('juegos.csv', 'application/vnd.ms-excel'),
    );
    const upload = http.expectOne((req) => req.url === IMPORTS_URL && req.method === 'POST');
    expect(upload.request.params.get('fileName')).toBe('juegos.csv');
    expect((upload.request.body as Blob).type).toBe('text/csv');
    upload.flush(aJob({ status: 'identifying', identifiedRows: 1, rows: [] }));

    expect(await screen.findByText('1 de 3 filas')).toBeTruthy();
    expect(navigate).toHaveBeenCalledWith([], {
      queryParams: { import: IMPORT_ID },
      replaceUrl: true,
    });
    const poll = await vi.waitFor(() => http.expectOne(IMPORT_URL));
    poll.flush(aJob());
    expect(await screen.findByRole('button', { name: 'Importar 2 ítems' })).toBeTruthy();
  });

  it('explica por qué no acepta un fichero', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { http } = await setup();

    await user.upload(screen.getByLabelText('Elegir fichero CSV'), csv('foto.png', 'image/png'));
    expect(await screen.findByText('Elige un fichero .csv.')).toBeTruthy();
    http.expectNone((req) => req.url === IMPORTS_URL);

    await user.upload(screen.getByLabelText('Elegir fichero CSV'), csv());
    http
      .expectOne((req) => req.url === IMPORTS_URL)
      .flush(problem(400, 'validation_failed', [{ path: 'file', code: 'missing_title_column' }]), {
        status: 400,
        statusText: 'Bad Request',
      });
    expect(
      await screen.findByText('Falta una columna de título o de código de barras.'),
    ).toBeTruthy();
  });

  it('revisa: elige candidato, decide las filas pendientes y confirma', async () => {
    const user = userEvent.setup();
    const { http } = await setup(IMPORT_ID);
    http.expectOne(IMPORT_URL).flush(aJob());

    const zelda = await screen.findByRole('group', { name: /Fila 3/ });
    expect(within(zelda).getByText('Elige uno')).toBeTruthy();
    const invalid = screen.getByRole('group', { name: /Fila 4/ });
    expect(invalid.textContent).toContain('plataforma desconocida');
    expect(screen.getByText('Quedan 1 filas sin decidir. ¿Qué hacemos con ellas?')).toBeTruthy();

    await user.click(within(zelda).getByRole('radio', { name: /Tears of the Kingdom/ }));
    const select = http.expectOne(`${IMPORT_URL}/rows/3/selection`);
    expect(select.request.body).toEqual({
      selection: { kind: 'candidate', provider: 'igdb', externalId: '3' },
    });
    select.flush({ ...REVIEW_ROWS[1], selection: select.request.body.selection });
    await vi.waitFor(() => {
      expect(screen.queryByText(/sin decidir/)).toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'Con errores 1' }));
    expect(screen.queryByRole('group', { name: /Fila 3/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Todas 3' }));

    await user.click(screen.getByRole('button', { name: 'Importar 2 ítems' }));
    const confirm = http.expectOne(`${IMPORT_URL}/confirm`);
    expect(confirm.request.body).toEqual({ unresolved: 'manual' });
    confirm.flush(aJob({ status: 'importing', processedRows: 1 }));
    expect(await screen.findByText('Creando tus ítems…')).toBeTruthy();
    const poll = await vi.waitFor(() => http.expectOne(IMPORT_URL));
    poll.flush(
      aJob({
        status: 'completed',
        processedRows: 3,
        importedRows: 1,
        failedRows: 1,
        undoableUntil: '2026-03-02T10:00:00.000Z',
        rows: [
          aRow({ line: 2, outcome: 'imported' }),
          aRow({
            line: 3,
            title: 'Zelda',
            outcome: 'failed',
            issues: [{ path: 'attributes.platform', code: 'required' }],
          }),
        ],
      }),
    );
    expect(await screen.findByText('¡Listo! 1 ítems importados')).toBeTruthy();
    expect(screen.getByText(/platform \(falta\)/)).toBeTruthy();
  });

  it('enseña el precio leído de cada fila para revisarlo antes de importar', async () => {
    const { http } = await setup(IMPORT_ID);
    http.expectOne(IMPORT_URL).flush(aJob());

    expect(await screen.findByText(/Precio: 1200,00\s€/)).toBeTruthy();
    expect(screen.getAllByText(/^Precio:/)).toHaveLength(1);
  });

  it('si la API rechaza una elección, la deshace y lo dice', async () => {
    const user = userEvent.setup();
    const { http } = await setup(IMPORT_ID);
    http.expectOne(IMPORT_URL).flush(aJob());

    const ico = await screen.findByRole('group', { name: /Fila 2/ });
    await user.click(within(ico).getByRole('radio', { name: 'No importar' }));
    http
      .expectOne(`${IMPORT_URL}/rows/2/selection`)
      .flush(problem(409, 'import_wrong_status'), { status: 409, statusText: 'Conflict' });
    expect(await screen.findByText(/ya no está en ese paso/)).toBeTruthy();
    expect(within(ico).getByRole<HTMLInputElement>('radio', { name: /Ico/ }).checked).toBe(true);
  });

  it('una importación ajena o inexistente muestra el error sin reintento', async () => {
    const { http } = await setup(IMPORT_ID);
    http.expectOne(IMPORT_URL).flush(problem(404, 'import_not_found'), {
      status: 404,
      statusText: 'Not Found',
    });
    expect(await screen.findByText('Esa importación no existe.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('descarga la plantilla y, si falla, dice por qué', async () => {
    const user = userEvent.setup();
    const { http } = await setup();
    const createUrl = vi.fn(() => 'blob:plantilla');
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await user.click(screen.getByRole('button', { name: /plantilla/i }));
    http.expectOne(`${IMPORTS_URL}/template`).flush(new Blob(['title']));
    await vi.waitFor(() => expect(click).toHaveBeenCalled());
    expect(createUrl).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /plantilla/i }));
    http
      .expectOne(`${IMPORTS_URL}/template`)
      .flush(new Blob(), { status: 500, statusText: 'Error' });
    expect(await screen.findByRole('alert')).toBeTruthy();
    click.mockRestore();
  });

  it('una importación terminada se puede deshacer, y luego empezar otra', async () => {
    const user = userEvent.setup();
    const { http, navigate } = await setup(IMPORT_ID);
    http.expectOne(IMPORT_URL).flush(
      aJob({
        status: 'completed',
        processedRows: 3,
        importedRows: 3,
        undoableUntil: '2026-03-02T10:00:00.000Z',
        rows: [],
      }),
    );

    await user.click(await screen.findByRole('button', { name: /Deshacer/ }));
    expect(
      await screen.findByText('Se borrarán los 3 ítems que se crearon con ella.'),
    ).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: /^Deshacer importación$/ });
    await user.click(buttons.at(-1) as HTMLElement);
    http.expectOne(`${IMPORT_URL}/undo`).flush(aJob({ status: 'undone', rows: [] }));

    await user.click(await screen.findByRole('button', { name: 'Importar otro fichero' }));
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { import: null },
      replaceUrl: true,
    });
    expect(await screen.findByLabelText('Elegir fichero CSV')).toBeTruthy();
  });
});
