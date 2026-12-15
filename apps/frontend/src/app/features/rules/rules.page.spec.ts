import { render, screen } from '@testing-library/angular';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { RulesPage } from './rules.page';

describe('RulesPage', () => {
  it('enseña las normas y cómo se actúa', async () => {
    await render(RulesPage, { imports: [provideTestingI18n()] });
    expect(screen.getByRole('heading', { name: 'Normas de la comunidad' })).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText(/Quien modera nunca lee mensajes privados/)).toBeTruthy();
  });
});
