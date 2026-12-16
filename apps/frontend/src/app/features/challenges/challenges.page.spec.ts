import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import { SessionStore } from '../../core/auth/session.store';
import { aSession } from '../../core/auth/session.testing';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { ChallengesPage } from './challenges.page';
import { aChallenge, CHALLENGE_ID } from './challenges.testing';

const API = '/api/v1';
async function setup() {
  await render(ChallengesPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('ChallengesPage', () => {
  it('lista los retos con su fase y enlaza a cada uno', async () => {
    const http = await setup();
    http.expectOne(`${API}/challenges`).flush({ items: [aChallenge()] });
    const link = await screen.findByRole('link', { name: 'Mi estantería retro' });
    expect(link.getAttribute('href')).toBe(`/challenges/${CHALLENGE_ID}`);
    expect(screen.getByText('Inscripción abierta')).toBeTruthy();
    expect(screen.getByText(/3 inscripciones/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Crear un reto' })).toBeNull();
  });

  it('avisa cuando no hay retos', async () => {
    const http = await setup();
    http.expectOne(`${API}/challenges`).flush({ items: [] });
    expect(await screen.findByText('Todavía no hay retos.')).toBeTruthy();
  });

  it('moderación ve el enlace para crear un reto', async () => {
    const http = await setup();
    TestBed.inject(SessionStore).start(
      aSession({ user: { ...aSession().user, role: 'moderator' } }),
    );
    http.expectOne(`${API}/challenges`).flush({ items: [] });
    expect(await screen.findByRole('link', { name: 'Crear un reto' })).toBeTruthy();
  });

  it('enseña un error si no carga', async () => {
    const http = await setup();
    http.expectOne(`${API}/challenges`).flush(null, { status: 500, statusText: 'Error' });
    expect(await screen.findByText('No se han podido cargar los retos.')).toBeTruthy();
  });
});
