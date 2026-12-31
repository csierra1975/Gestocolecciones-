import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { GuidePage } from './guide.page';

describe('GuidePage', () => {
  it('cada tarjeta abre el dibujo de sus pasos', async () => {
    const user = userEvent.setup();
    await render(GuidePage, { imports: [provideTestingI18n()], providers: [provideRouter([])] });

    await user.click(await screen.findByRole('button', { name: /Añadir un ítem/ }));

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Pulsa «Añadir ítem»/)).toBeTruthy();
    expect(screen.getByText(/Código de barras/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir allí' })).toBeTruthy();
  });
});
