import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { SessionStore } from '../../core/auth/session.store';
import { aSession } from '../../core/auth/session.testing';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { ModerationPage } from './moderation.page';

const API = '/api/v1';
const R1 = '01940000-0000-7000-8000-0000000a0001';
const C = '01940000-0000-7000-8000-00000000c001';
const I = '01940000-0000-7000-8000-0000000a00b1';
const stamp = new Date(Date.now() - 3600 * 1000).toISOString();

const report = (overrides: object = {}) => ({
  id: R1,
  kind: 'comment',
  reason: 'harassment',
  details: 'me insulta',
  status: 'open',
  label: 'Un comentario muy feo',
  context: { collectionId: C, itemId: I, handle: null },
  reporter: { handle: 'ada', displayName: null },
  owner: { handle: 'bob', displayName: null },
  createdAt: stamp,
  resolution: null,
  ...overrides,
});

async function setup(role: 'moderator' | 'admin' = 'moderator') {
  await render(ModerationPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  TestBed.inject(SessionStore).start(
    aSession({
      user: { id: 'u-2', email: 'mod@example.com', emailVerified: true, locale: 'es', role },
    }),
  );
  const http = TestBed.inject(HttpTestingController);
  http
    .expectOne((r) => r.url === `${API}/moderation/reports` && r.params.get('status') === 'open')
    .flush({ items: [report()], nextCursor: null });
  return http;
}

describe('ModerationPage', () => {
  it('enseña la denuncia con lo denunciado y el enlace al contexto', async () => {
    await setup();
    expect(await screen.findByText('Un comentario muy feo')).toBeTruthy();
    expect(screen.getByText('me insulta')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver en contexto' }).getAttribute('href')).toBe(
      `/c/${C}/items/${I}`,
    );
    expect(screen.queryByRole('button', { name: 'Diario' })).toBeNull();
  });

  it('cierra la denuncia con infracción y la quita de la cola', async () => {
    const http = await setup();
    await userEvent.type(await screen.findByLabelText('Nota (opcional)'), 'Insulta');
    await userEvent.click(
      screen.getByRole('button', { name: 'Hay infracción: retirar comentario' }),
    );
    const req = http.expectOne(`${API}/moderation/reports/${R1}/resolve`);
    expect(req.request.body).toEqual({ resolution: 'actioned', note: 'Insulta' });
    req.flush(report({ status: 'actioned' }));
    await vi.waitFor(() => expect(screen.queryByText('Un comentario muy feo')).toBeNull());
    expect(screen.getByText('No hay denuncias aquí.')).toBeTruthy();
  });

  it('descarta sin nota y cambia de pestaña a las resueltas', async () => {
    const http = await setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    const req = http.expectOne(`${API}/moderation/reports/${R1}/resolve`);
    expect(req.request.body).toEqual({ resolution: 'dismissed', note: null });
    req.flush(report({ status: 'dismissed' }));

    await userEvent.click(screen.getByRole('button', { name: 'Descartadas' }));
    http
      .expectOne(
        (r) => r.url === `${API}/moderation/reports` && r.params.get('status') === 'dismissed',
      )
      .flush({
        items: [
          report({
            status: 'dismissed',
            resolution: {
              at: stamp,
              by: { handle: 'mod_team', displayName: null },
              note: 'Sin motivo',
            },
          }),
        ],
        nextCursor: null,
      });
    expect(await screen.findByText(/Sin motivo/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Descartar' })).toBeNull();
  });

  it('administración ve además el diario de accesos', async () => {
    const http = await setup('admin');
    await userEvent.click(await screen.findByRole('button', { name: 'Diario' }));
    http
      .expectOne((r) => r.url === `${API}/moderation/audit`)
      .flush({
        items: [
          {
            id: '01940000-0000-7000-8000-0000000b0001',
            action: 'view_report',
            actor: { handle: 'mod_team', displayName: null },
            reportId: R1,
            createdAt: stamp,
          },
        ],
        nextCursor: null,
      });
    expect(await screen.findByText('Abrió una denuncia')).toBeTruthy();
    expect(screen.getByText(/@mod_team/)).toBeTruthy();
  });

  it('avisa si no se pueden cargar las denuncias', async () => {
    await render(ModerationPage, {
      imports: [provideTestingI18n()],
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        provideApiConfiguration(API),
        provideRouter([]),
      ],
    });
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url === `${API}/moderation/reports`)
      .flush(null, { status: 500, statusText: 'x' });
    expect(await screen.findByText(/conexión|servidor|red/i)).toBeTruthy();
  });
});
