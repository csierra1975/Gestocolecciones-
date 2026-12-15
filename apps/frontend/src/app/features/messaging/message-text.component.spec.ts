import { render, screen } from '@testing-library/angular';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { MessageTextComponent } from './message-text.component';

describe('MessageTextComponent', () => {
  it('marca los enlaces como externos, sin vista previa, y no interpreta HTML', async () => {
    await render(MessageTextComponent, {
      imports: [provideTestingI18n()],
      inputs: {
        text: 'Mira https://ejemplo.es/x <img src=x onerror=alert(1)> y javascript:alert(1)',
      },
    });
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('https://ejemplo.es/x');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow ugc');
    expect(link.textContent).toContain('enlace externo a ejemplo.es');
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText(/onerror=alert\(1\)/)).toBeTruthy();
  });
});
