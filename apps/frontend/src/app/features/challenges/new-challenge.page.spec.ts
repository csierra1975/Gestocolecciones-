import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { aChallenge, CHALLENGE_ID } from './challenges.testing';
import { NewChallengePage } from './new-challenge.page';

const API = '/api/v1';

async function setup() {
  await render(NewChallengePage, {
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

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Título'), 'Mi estantería retro');
  await user.type(screen.getByLabelText('Tema (opcional)'), 'Enseña tus clásicos.');
  await user.selectOptions(screen.getByLabelText('Qué se inscribe'), 'item');
  await user.type(screen.getByLabelText('Abre la inscripción'), '2030-01-01T10:00');
  await user.type(screen.getByLabelText('Empieza la votación'), '2030-01-08T10:00');
  await user.type(screen.getByLabelText('Acaba la votación'), '2030-01-15T10:00');
}

describe('NewChallengePage', () => {
  it('crea el reto con las fechas en ISO y va a su página', async () => {
    const user = userEvent.setup();
    const http = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(screen.getByRole('button', { name: 'Crear reto' }).hasAttribute('disabled')).toBe(true);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Crear reto' }));
    const req = http.expectOne(`${API}/challenges`);
    expect(req.request.body).toEqual({
      title: 'Mi estantería retro',
      theme: 'Enseña tus clásicos.',
      entryKind: 'item',
      entriesOpenAt: new Date('2030-01-01T10:00').toISOString(),
      votingOpensAt: new Date('2030-01-08T10:00').toISOString(),
      votingClosesAt: new Date('2030-01-15T10:00').toISOString(),
    });
    req.flush(aChallenge(), { status: 201, statusText: 'Created' });
    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/challenges', CHALLENGE_ID]);
    });
  });

  it('muestra el motivo si las fechas no valen', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Crear reto' }));
    http.expectOne(`${API}/challenges`).flush(
      {
        type: 'about:blank',
        title: 'x',
        status: 400,
        code: 'validation_failed',
        instance: '/x',
        errors: [{ path: 'votingOpensAt', code: 'phase_too_short' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    expect(await screen.findByText('Cada fase debe durar al menos una hora.')).toBeTruthy();
  });
});
