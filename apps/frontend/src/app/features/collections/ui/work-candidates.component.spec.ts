import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../../../shared/testing/i18n.testing';
import { WorkCandidatesComponent, type CandidateView } from './work-candidates.component';

const BLADE_RUNNER: CandidateView = {
  externalId: '78',
  title: 'Blade Runner',
  meta: ['1982', 'The Final Cut'],
  tags: ['Ciencia ficción', 'Drama'],
  coverUrl: 'https://image.tmdb.org/t/p/w342/p.jpg',
  sourceUrl: 'https://www.themoviedb.org/movie/78',
};

async function setup(
  inputs: Partial<{ picking: string; cover: { ratio: string; crop: boolean } }>,
) {
  const used: string[] = [];
  const view = await render(WorkCandidatesComponent, {
    imports: [provideTestingI18n()],
    inputs: {
      candidates: [BLADE_RUNNER],
      provider: 'TMDB',
      useKey: 'collectionTypes.movies.search.use',
      ...inputs,
    },
    on: { use: (id: string) => used.push(id) },
  });
  return { used, image: view.container.querySelector('img') };
}

describe('WorkCandidatesComponent', () => {
  it('enseña lo que distingue a la obra, la enlaza a su proveedor y emite la elegida', async () => {
    const { used } = await setup({});

    expect(screen.getByText('1982')).toBeTruthy();
    expect(screen.getByText('The Final Cut')).toBeTruthy();
    expect(screen.getByText(/Ciencia ficción · Drama/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver en TMDB' }).getAttribute('href')).toBe(
      BLADE_RUNNER.sourceUrl,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Usar esta película: Blade Runner' }));
    expect(used).toEqual(['78']);
  });

  it('no recorta la portada si el tipo no lo permite', async () => {
    const { image } = await setup({ cover: { ratio: '63 / 88', crop: false } });

    expect(image?.style.objectFit).toBe('contain');
  });

  it('bloquea los botones mientras se trae una ficha', async () => {
    await setup({ picking: '78' });

    expect(screen.getByRole<HTMLButtonElement>('button').disabled).toBe(true);
  });
});
