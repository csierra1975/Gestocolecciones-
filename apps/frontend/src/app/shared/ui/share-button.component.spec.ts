import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../testing/i18n.testing';
import { ShareButtonComponent } from './share-button.component';

const PATH = '/c/01940000-0000-7000-8000-0000000d0001';

async function setup() {
  await render(ShareButtonComponent, {
    imports: [provideTestingI18n()],
    inputs: { path: PATH, title: 'Mi retro' },
  });
}

describe('ShareButtonComponent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'share');
  });

  it('usa la hoja de compartir del sistema con el enlace para redes', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    await setup();
    await userEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    expect(share).toHaveBeenCalledWith({
      title: 'Mi retro',
      url: `${location.origin}/s${PATH}?lang=es`,
    });
    expect(screen.getByRole('status').textContent.trim()).toBe('');
  });

  it('sin hoja de compartir, copia el enlace y lo dice', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(screen.getByRole('button', { name: 'Compartir' }));
    expect(await navigator.clipboard.readText()).toBe(`${location.origin}/s${PATH}?lang=es`);
    expect(await screen.findByText('Enlace copiado')).toBeTruthy();
  });

  it('cerrar la hoja de compartir no copia nada', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('cancel', 'AbortError'));
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    await setup();
    await userEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    expect(screen.queryByText('Enlace copiado')).toBeNull();
  });
});
