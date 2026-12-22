import { render, screen, within } from '@testing-library/angular';
import type { CatalogEntry } from '../../../data-access/catalog/catalog-api.service';
import { provideTestingI18n } from '../../../shared/testing/i18n.testing';
import { MAGIC_CARDS, MOVIES } from '../collections.testing';
import { CatalogEntryCardComponent } from './catalog-entry-card.component';

const BLADE_RUNNER: CatalogEntry = {
  id: '0194a000-0000-7000-8000-00000000e078',
  kind: 'movie',
  title: 'Blade Runner',
  coverUrl: null,
  summary: 'Los Ángeles, 2019.',
  releaseDate: '1982-06-25',
  genres: ['Ciencia ficción'],
  developers: [],
  publishers: [],
  originalTitle: 'Blade Runner: The Final Cut',
  runtimeMinutes: 117,
  directors: ['Ridley Scott'],
  cast: ['Harrison Ford', 'Rutger Hauer'],
  facts: {
    genres: ['Ciencia ficción'],
    originalTitle: 'Blade Runner: The Final Cut',
    runtimeMinutes: 117,
    directors: ['Ridley Scott'],
    cast: ['Harrison Ford', 'Rutger Hauer'],
  },
  sources: [{ provider: 'tmdb', url: 'https://www.themoviedb.org/movie/78' }],
  fetchedAt: null,
};

describe('CatalogEntryCardComponent', () => {
  it('muestra la ficha de una película con dirección, reparto y duración, citando a TMDB', async () => {
    await render(CatalogEntryCardComponent, {
      imports: [provideTestingI18n()],
      inputs: { entry: BLADE_RUNNER, typeId: 'movies', work: MOVIES.work },
    });

    const work = screen.getByRole('region', { name: 'Sobre la película' });
    expect(within(work).getByText('Ridley Scott')).toBeTruthy();
    expect(within(work).getByText('Harrison Ford y Rutger Hauer')).toBeTruthy();
    expect(within(work).getByText('117 minutos')).toBeTruthy();
    expect(within(work).getByText('Blade Runner: The Final Cut')).toBeTruthy();
    expect(within(work).getByRole('link', { name: 'Datos de TMDB' }).getAttribute('href')).toBe(
      'https://www.themoviedb.org/movie/78',
    );
  });

  it('traduce los datos con opciones de una carta y no recorta su imagen', async () => {
    await render(CatalogEntryCardComponent, {
      imports: [provideTestingI18n()],
      inputs: {
        entry: {
          ...BLADE_RUNNER,
          kind: 'card',
          title: 'Relámpago',
          coverUrl: 'https://cards.scryfall.io/normal/front/a.jpg',
          facts: { setName: 'Magic 2010', rarity: 'uncommon', colors: ['R', 'G', 'otro'] },
          sources: [{ provider: 'scryfall', url: 'https://scryfall.com/card/m10/146' }],
        },
        typeId: 'magic_cards',
        work: MAGIC_CARDS.work,
      },
    });

    const work = screen.getByRole('region', { name: 'Sobre la carta' });
    expect(within(work).getByText('Magic 2010')).toBeTruthy();
    expect(within(work).getByText('Infrecuente')).toBeTruthy();
    expect(within(work).getByText(/^\s*Rojo,\s+Verde\s*$/)).toBeTruthy();
    expect(work.querySelector('img')?.style.objectFit).toBe('contain');
  });
});
