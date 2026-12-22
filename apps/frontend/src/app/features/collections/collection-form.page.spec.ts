import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { AgentDrafts } from '../../core/agent/agent-drafts';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { CollectionFormPage } from './collection-form.page';
import {
  aCollection,
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  problem,
  VIDEOGAMES,
} from './collections.testing';

async function setup(collectionId?: string) {
  await render(CollectionFormPage, {
    imports: [provideTestingI18n()],
    providers: collectionsTestingProviders(),
    inputs: collectionId ? { collectionId } : {},
  });
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  return { http: backend(), navigate };
}

describe('CollectionFormPage', () => {
  it('rellena el borrador de un agente sin guardar y rechaza opciones inventadas', async () => {
    const { http } = await setup();
    http.expectOne(`${API}/collection-types`).flush({ items: [VIDEOGAMES] });
    await screen.findByRole('textbox', { name: /Nombre/ });

    const result = await TestBed.inject(AgentDrafts).offer({
      form: 'collection',
      name: 'Retro PAL',
      currency: 'XXX',
    });

    expect(result).toEqual({ filled: ['name'], rejected: ['currency'] });
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: /Nombre/ }).value).toBe(
      'Retro PAL',
    );
    http.verify();
  });

  it('crea una colección del único tipo disponible y abre su página', async () => {
    const user = userEvent.setup();
    const { http, navigate } = await setup();
    http.expectOne(`${API}/collection-types`).flush({ items: [VIDEOGAMES] });

    await user.type(await screen.findByRole('textbox', { name: /Nombre/ }), 'Retro PAL');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const request = http.expectOne(`${API}/collections`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      typeId: 'videogames',
      name: 'Retro PAL',
      currency: 'EUR',
      description: null,
    });
    request.flush(aCollection({ name: 'Retro PAL' }));

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/collections', COLLECTION_ID]);
    });
  });

  it('no envía el formulario sin nombre', async () => {
    const user = userEvent.setup();
    const { http } = await setup();
    http.expectOne(`${API}/collection-types`).flush({ items: [VIDEOGAMES] });

    await user.click(await screen.findByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Este campo es obligatorio.')).toBeTruthy();
    http.expectNone(`${API}/collections`);
  });

  it('edita con la versión cargada y muestra los errores de campo del servidor', async () => {
    const user = userEvent.setup();
    const { http } = await setup(COLLECTION_ID);
    http.expectOne(`${API}/collection-types`).flush({ items: [VIDEOGAMES] });
    http.expectOne(`${API}/collections/${COLLECTION_ID}`).flush(aCollection({ version: 3 }));

    const name = await screen.findByRole('textbox', { name: /Nombre/ });
    expect((name as HTMLInputElement).value).toBe('Mis juegos');
    expect(screen.queryByRole('combobox', { name: /Tipo/ })).toBeNull();
    await user.clear(name);
    await user.type(name, 'Mis juegos de PS2');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const request = http.expectOne(`${API}/collections/${COLLECTION_ID}`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.headers.get('If-Match')).toBe('W/"3"');
    expect(request.request.body).toMatchObject({ name: 'Mis juegos de PS2' });
    request.flush(problem(422, 'validation_failed', [{ path: 'name', code: 'too_long' }]), {
      status: 422,
      statusText: 'Unprocessable',
    });

    expect(await screen.findByText('Revisa los campos marcados.')).toBeTruthy();
    expect(screen.getByText('El texto es demasiado largo.')).toBeTruthy();
  });

  it('al editar, comparte la colección cambiando quién la ve', async () => {
    const user = userEvent.setup();
    const { http, navigate } = await setup(COLLECTION_ID);
    http.expectOne(`${API}/collection-types`).flush({ items: [VIDEOGAMES] });
    http.expectOne(`${API}/collections/${COLLECTION_ID}`).flush(aCollection({ version: 2 }));

    await user.click(await screen.findByRole('combobox', { name: /Quién la ve/ }));
    await user.click(await screen.findByRole('option', { name: 'Pública' }));
    expect(screen.getByText(/Nunca se comparten precios/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const request = http.expectOne(`${API}/collections/${COLLECTION_ID}`);
    expect(request.request.body).toMatchObject({ visibility: 'public' });
    request.flush(aCollection({ version: 3, visibility: 'public' }));
    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/collections', COLLECTION_ID]);
    });
  });

  it('si la colección no existe, lo dice sin ofrecer reintentar', async () => {
    const { http } = await setup(COLLECTION_ID);
    http.expectOne(`${API}/collection-types`).flush({ items: [VIDEOGAMES] });
    http
      .expectOne(`${API}/collections/${COLLECTION_ID}`)
      .flush(problem(404, 'collection_not_found'), { status: 404, statusText: 'Not Found' });

    expect(await screen.findByText('Esta colección no existe o no es tuya.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });
});
