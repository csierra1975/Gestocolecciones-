import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import {
  aCollection,
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  CUSTOM_FIELDS,
  problem,
  VIDEOGAMES,
} from './collections.testing';
import { CustomFieldsPage } from './custom-fields.page';

const COLLECTION_URL = `${API}/collections/${COLLECTION_ID}`;
const FIELDS_URL = `${COLLECTION_URL}/custom-fields`;

async function setup(customFields = CUSTOM_FIELDS) {
  await render(CustomFieldsPage, {
    imports: [provideTestingI18n()],
    providers: collectionsTestingProviders(),
    inputs: { collectionId: COLLECTION_ID },
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const http = backend();
  http.expectOne(COLLECTION_URL).flush(aCollection({ version: 3, customFields }));
  const type = await vi.waitFor(() => http.expectOne(`${API}/collection-types/videogames`));
  type.flush(VIDEOGAMES);
  return { http, navigate };
}

async function choose(label: RegExp | string, option: string): Promise<void> {
  await userEvent.click(await screen.findByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

describe('CustomFieldsPage', () => {
  it('añade un campo con opciones y guarda la lista completa con la versión', async () => {
    const user = userEvent.setup();
    const { http, navigate } = await setup();

    expect(await screen.findAllByRole('textbox', { name: 'Nombre del campo' })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Añadir campo' }));
    const labels = screen.getAllByRole('textbox', { name: 'Nombre del campo' });
    await user.type(labels[2], 'Edición');
    const types = screen.getAllByRole('combobox', { name: 'Tipo de dato' });
    await userEvent.click(types[2]);
    await userEvent.click(await screen.findByRole('option', { name: 'Una opción de una lista' }));
    const addOption = screen.getAllByRole('button', { name: 'Añadir opción' });
    await user.click(addOption[1]);
    // La «Opción 1» de «Balda» va antes que la del campo nuevo.
    const options = screen.getAllByRole('textbox', { name: 'Opción 1' });
    await user.type(options[1], 'Coleccionista');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const request = http.expectOne(FIELDS_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('If-Match')).toBe('W/"3"');
    expect(request.request.body.fields).toHaveLength(3);
    expect(request.request.body.fields[2]).toEqual({
      label: 'Edición',
      dataType: 'select',
      required: false,
      public: true,
      options: [{ label: 'Coleccionista' }],
    });
    request.flush(aCollection({ version: 4 }));
    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/collections', COLLECTION_ID]);
    });
  });

  it('añade una plantilla del tipo con las etiquetas en el idioma de la persona', async () => {
    const user = userEvent.setup();
    const { http } = await setup([]);

    expect(await screen.findByText('Esta colección aún no tiene campos propios.')).toBeTruthy();
    await choose('Empieza desde una sugerencia', 'Horas jugadas');
    await user.click(screen.getByRole('button', { name: 'Añadir sugerencia' }));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Nombre del campo' }).value).toBe(
      'Horas jugadas',
    );
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(http.expectOne(FIELDS_URL).request.body).toEqual({
      fields: [
        {
          label: 'Horas jugadas',
          dataType: 'number',
          required: false,
          public: true,
          constraints: { integer: true, min: 0, max: 100000 },
        },
      ],
    });
  });

  it('avisa al quitar un campo guardado y no envía nombres vacíos', async () => {
    const user = userEvent.setup();
    const { http } = await setup();
    await screen.findAllByRole('textbox', { name: 'Nombre del campo' });

    await user.click(screen.getAllByRole('button', { name: 'Quitar' })[0]);
    expect(screen.getByText(/dejarán de verse en los ítems/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Añadir campo' }));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Este campo es obligatorio.')).toBeTruthy();
    http.expectNone(FIELDS_URL);
  });

  it('muestra en su campo el error que da el servidor', async () => {
    const user = userEvent.setup();
    const { http } = await setup();
    await screen.findAllByRole('textbox', { name: 'Nombre del campo' });
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    http
      .expectOne(FIELDS_URL)
      .flush(
        problem(400, 'validation_failed', [
          { path: 'customFields.1.label', code: 'duplicate_label' },
        ]),
        { status: 400, statusText: 'Bad Request' },
      );

    expect(await screen.findByText('Ya hay otro campo o una opción con ese nombre.')).toBeTruthy();
  });
});
