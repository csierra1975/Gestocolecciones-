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
import { ChallengePage } from './challenge.page';
import { aChallenge, CHALLENGE_ID } from './challenges.testing';

const API = '/api/v1';
const COLLECTION_ID = '01940000-0000-7000-8000-0000000d0001';
const OTHER_COLLECTION = '01940000-0000-7000-8000-0000000d0002';
const ENTRY_ID = '01940000-0000-7000-8000-0000000e0001';
const MY_ENTRY = '01940000-0000-7000-8000-0000000e0002';

const anEntry = (over: Record<string, unknown> = {}) => ({
  id: ENTRY_ID,
  kind: 'collection',
  collectionId: OTHER_COLLECTION,
  itemId: null,
  title: 'Retro de Bob',
  owner: { handle: 'bob', displayName: 'Bob' },
  votes: null,
  winner: false,
  ...over,
});

const aCollection = (id: string, name: string, visibility: string) => ({
  id,
  name,
  visibility,
});

async function setup() {
  await render(ChallengePage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
    inputs: { id: CHALLENGE_ID },
  });
  return TestBed.inject(HttpTestingController);
}

const detail = (over: Record<string, unknown> = {}) => ({
  ...aChallenge(),
  entries: [anEntry()],
  ...over,
});

describe('ChallengePage', () => {
  it('sin cuenta enseña el reto y las inscripciones e invita a entrar', async () => {
    const http = await setup();
    http.expectOne(`${API}/challenges/${CHALLENGE_ID}`).flush(detail());
    expect(await screen.findByRole('heading', { name: 'Mi estantería retro' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Retro de Bob' }).getAttribute('href')).toBe(
      `/c/${OTHER_COLLECTION}`,
    );
    expect(screen.getByRole('link', { name: 'Inicia sesión para participar' })).toBeTruthy();
    http.verify();
  });

  it('con cuenta inscribe una colección propia y pública', async () => {
    const user = userEvent.setup();
    const http = await setup();
    TestBed.inject(SessionStore).start(aSession());
    http.expectOne(`${API}/challenges/${CHALLENGE_ID}`).flush(detail());
    (await vi.waitFor(() => http.expectOne(`${API}/challenges/${CHALLENGE_ID}/me`))).flush({
      entryId: null,
      votedEntryId: null,
    });
    (await vi.waitFor(() => http.expectOne(`${API}/collections`))).flush({
      items: [
        aCollection(COLLECTION_ID, 'Mi retro', 'public'),
        aCollection('01940000-0000-7000-8000-0000000d0003', 'Privada', 'private'),
      ],
    });

    const select = await screen.findByLabelText('Colección pública');
    expect(screen.queryByRole('option', { name: 'Privada' })).toBeNull();
    await user.selectOptions(select, COLLECTION_ID);
    await user.click(screen.getByRole('button', { name: 'Inscribir' }));
    const post = http.expectOne(`${API}/challenges/${CHALLENGE_ID}/entries`);
    expect(post.request.body).toEqual({ targetId: COLLECTION_ID });
    post.flush({ id: MY_ENTRY }, { status: 201, statusText: 'Created' });
    (await vi.waitFor(() => http.expectOne(`${API}/challenges/${CHALLENGE_ID}`))).flush(
      detail({
        entries: [
          anEntry(),
          anEntry({ id: MY_ENTRY, collectionId: COLLECTION_ID, title: 'Mi retro' }),
        ],
      }),
    );
    expect(await screen.findByText('Tu inscripción')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Inscribir' })).toBeNull();
  });

  it('en votación vota una vez y no a lo propio', async () => {
    const user = userEvent.setup();
    const http = await setup();
    TestBed.inject(SessionStore).start(aSession());
    http.expectOne(`${API}/challenges/${CHALLENGE_ID}`).flush(
      detail({
        phase: 'voting',
        entries: [
          anEntry(),
          anEntry({ id: MY_ENTRY, title: 'Mi retro', owner: { handle: 'ada', displayName: null } }),
        ],
      }),
    );
    (await vi.waitFor(() => http.expectOne(`${API}/challenges/${CHALLENGE_ID}/me`))).flush({
      entryId: MY_ENTRY,
      votedEntryId: null,
    });
    const vote = await screen.findByRole('button', { name: 'Votar «Retro de Bob»' });
    expect(screen.queryByRole('button', { name: 'Votar «Mi retro»' })).toBeNull();
    await user.click(vote);
    const post = http.expectOne(`${API}/challenges/${CHALLENGE_ID}/votes`);
    expect(post.request.body).toEqual({ entryId: ENTRY_ID });
    post.flush(null, { status: 204, statusText: 'No Content' });
    expect(await screen.findByText('Tu voto')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Votar/ })).toBeNull();
  });

  it('cerrado enseña los votos y quién ganó', async () => {
    const http = await setup();
    http
      .expectOne(`${API}/challenges/${CHALLENGE_ID}`)
      .flush(detail({ phase: 'closed', entries: [anEntry({ votes: 4, winner: true })] }));
    expect(await screen.findByText('Ganador')).toBeTruthy();
    expect(screen.getByText(/4 votos/)).toBeTruthy();
  });

  it('explica el motivo si el servidor rechaza el voto', async () => {
    const user = userEvent.setup();
    const http = await setup();
    TestBed.inject(SessionStore).start(aSession());
    http.expectOne(`${API}/challenges/${CHALLENGE_ID}`).flush(detail({ phase: 'voting' }));
    (await vi.waitFor(() => http.expectOne(`${API}/challenges/${CHALLENGE_ID}/me`))).flush({
      entryId: null,
      votedEntryId: null,
    });
    await user.click(await screen.findByRole('button', { name: 'Votar «Retro de Bob»' }));
    http.expectOne(`${API}/challenges/${CHALLENGE_ID}/votes`).flush(
      {
        type: 'about:blank',
        title: 'x',
        status: 403,
        code: 'interaction_not_allowed',
        instance: '/x',
      },
      { status: 403, statusText: 'Forbidden' },
    );
    expect(await screen.findByText('No puedes votar a esta persona.')).toBeTruthy();
  });
});
