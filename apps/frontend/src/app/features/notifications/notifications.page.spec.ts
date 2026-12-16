import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { NotificationsStore } from '../../data-access/notifications/notifications.store';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { NotificationsPage } from './notifications.page';

const API = '/api/v1';
const C = '01940000-0000-7000-8000-00000000c001';
const I = '01940000-0000-7000-8000-0000000a0001';
const base = {
  createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
  actor: { handle: 'bob', displayName: 'Bob' },
  collectionId: null,
  itemId: null,
  adId: null,
  adTitle: null,
  achievement: null,
};
const follower = {
  ...base,
  id: '01940000-0000-7000-8000-0000000b0001',
  type: 'new_follower' as const,
  read: false,
};
const comment = {
  ...base,
  id: '01940000-0000-7000-8000-0000000b0002',
  type: 'new_comment' as const,
  read: true,
  collectionId: C,
  itemId: I,
};

async function setup() {
  await render(NotificationsPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('NotificationsPage', () => {
  it('lista los avisos con enlaces y marca como leído', async () => {
    const http = await setup();
    const load = TestBed.inject(NotificationsStore).load();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({ items: [follower, comment], nextCursor: null, unread: 1 });
    await load;

    expect(await screen.findByText('ha empezado a seguirte')).toBeTruthy();
    expect(screen.getByText('ha comentado en tu ítem')).toBeTruthy();
    const links = screen.getAllByRole('link', { name: 'Ver' });
    expect(links[0]?.getAttribute('href')).toBe('/u/bob');
    expect(links[1]?.getAttribute('href')).toBe(`/c/${C}/items/${I}`);

    await userEvent.click(screen.getByRole('button', { name: 'Marcar como leído' }));
    http
      .expectOne(`${API}/me/notifications/${follower.id}/read`)
      .flush(null, { status: 204, statusText: '' });
    await vi.waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Marcar como leído' })).toBeNull(),
    );
    expect(screen.queryByRole('button', { name: 'Marcar todo como leído' })).toBeNull();
  });

  it('un aviso de la lista de deseos lleva al tablón', async () => {
    const http = await setup();
    const load = TestBed.inject(NotificationsStore).load();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({
        items: [
          {
            ...base,
            id: '01940000-0000-7000-8000-0000000b0003',
            type: 'wishlist_match',
            read: false,
            adId: '01940000-0000-7000-8000-00000000d001',
            adTitle: 'Chrono Trigger PAL',
          },
        ],
        nextCursor: null,
        unread: 1,
      });
    await load;
    expect(await screen.findByText('ha publicado un anuncio que buscabas')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver' }).getAttribute('href')).toBe('/board');
  });

  it('un aviso de préstamo vencido nombra el ítem y lleva a los préstamos', async () => {
    const http = await setup();
    const load = TestBed.inject(NotificationsStore).load();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({
        items: [
          {
            ...base,
            id: '01940000-0000-7000-8000-0000000b0004',
            type: 'loan_overdue',
            read: false,
            itemId: '01940000-0000-7000-8000-00000000a001',
            adTitle: 'Ico',
          },
        ],
        nextCursor: null,
        unread: 1,
      });
    await load;
    expect(await screen.findByText(/Ha vencido el préstamo de «Ico»/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver' }).getAttribute('href')).toBe('/loans');
  });

  it('un aviso de logro nombra el logro y lleva a mis logros', async () => {
    const http = await setup();
    const load = TestBed.inject(NotificationsStore).load();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({
        items: [
          {
            ...base,
            id: '01940000-0000-7000-8000-0000000b0005',
            type: 'achievement_unlocked',
            read: false,
            achievement: 'first_trade',
          },
        ],
        nextCursor: null,
        unread: 1,
      });
    await load;
    expect(await screen.findByText(/Has conseguido el logro «Primer cambio»/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver' }).getAttribute('href')).toBe('/achievements');
  });

  it('marca todo como leído y enseña el vacío', async () => {
    const http = await setup();
    const store = TestBed.inject(NotificationsStore);
    const load = store.load();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({ items: [follower], nextCursor: null, unread: 1 });
    await load;
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar todo como leído' }));
    http.expectOne(`${API}/me/notifications/read`).flush(null, { status: 204, statusText: '' });
    await vi.waitFor(() => expect(store.unread()).toBe(0));

    const empty = store.load();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({ items: [], nextCursor: null, unread: 0 });
    await empty;
    expect(await screen.findByText('Todavía no tienes avisos.')).toBeTruthy();
  });
});
