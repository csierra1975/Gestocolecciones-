import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../testing/i18n.testing';
import {
  ReportButtonComponent,
  type ReportKindValue,
  type ReportReasonValue,
} from './report-button.component';

type Submit = (
  kind: ReportKindValue,
  target: string,
  reason: ReportReasonValue,
  details: string | null,
) => Promise<string | null>;

async function setup(submit: Submit) {
  await render(ReportButtonComponent, {
    imports: [provideTestingI18n()],
    providers: [provideRouter([])],
    inputs: { kind: 'comment', target: 'c-1', submit },
  });
  await userEvent.click(screen.getByRole('button', { name: 'Denunciar' }));
}

describe('ReportButtonComponent', () => {
  it('pide un motivo, envía la denuncia y da las gracias', async () => {
    const submit = vi.fn<Submit>().mockResolvedValue(null);
    await setup(submit);
    const send = await screen.findByRole('button', { name: 'Enviar denuncia' });
    expect((send as HTMLButtonElement).disabled).toBe(true);

    await userEvent.click(screen.getByLabelText('Acoso o insultos'));
    await userEvent.type(screen.getByLabelText('Cuéntanos más (opcional)'), '  me insulta ');
    await userEvent.click(send);

    expect(submit).toHaveBeenCalledWith('comment', 'c-1', 'harassment', 'me insulta');
    expect(await screen.findByText('Gracias, la revisaremos.')).toBeTruthy();
  });

  it('enseña el error si no se pudo enviar y deja reintentar', async () => {
    const submit = vi.fn<Submit>().mockResolvedValue('moderation.errors.already_reported');
    await setup(submit);
    await userEvent.click(await screen.findByLabelText('Spam'));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar denuncia' }));
    expect(await screen.findByText('Ya has denunciado esto y sigue en revisión.')).toBeTruthy();
    expect(screen.queryByText('Gracias, la revisaremos.')).toBeNull();
  });
});
